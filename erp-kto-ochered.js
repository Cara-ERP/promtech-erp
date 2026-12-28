/* kq: «📥 Очередь КТО» и «🧮 Просчёты» в Техподготовке (этап 1, 28.12.2026).
   Очередь = корпусные позиции Рабочего листа (витрины, комоды, шкафы, консоли, кухни, другая корпусная), которые КТО ещё не взял.
   КТО отмечает позиции из разных заказов → «Взять в просчёт» (КР-NNNN) или «КТО не нужен / уже сделано».
   Пишут только функции базы erp_kto_take / erp_kto_skip / erp_kto_release / erp_kto_drop. */
(function(){
var KQ={loaded:false,loading:false,err:"",notable:false,can:false,wb:[],lines:[],calcs:[],sel:new Set(),open:{},busy:false,msg:"",
  f:{days:"14",std:"all",q:"",showTaken:false,kinds:{vit:1,kom:1,shk:1,kon:1,kuh:1,kro:1,oth:1}}};
window.KQ=KQ;
var KINDS=[["vit","Витрины",/витрин/i],["kom","Комоды",/комод/i],["shk","Шкафы",/шкаф|гардероб|гордероб|пенал/i],["kon","Консоли",/консол/i],["kuh","Кухни",/кухн/i],["kro","Кровати",/кроват/i],["oth","Другая корпусная",null]];
var NONSTD=/по\s*дизайн|по\s*образц|по\s*фото|по\s*эскиз|по\s*чертеж|нестанд|индивидуал|по\s*размер/i;
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function iso(v){if(!v)return"";var s=String(v);var m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);if(m)return m[0];m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(m){var y=m[3].length===2?"20"+m[3]:m[3];return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}return""}
function dmy(i){return i?i.slice(8,10)+"."+i.slice(5,7)+"."+i.slice(0,4):"—"}
function almatyIso(ts){if(!ts)return"";try{var d=new Date(new Date(ts).getTime()+5*3600e3);return d.toISOString().slice(0,10)}catch(e){return""}}
function today(){return almatyIso(Date.now())}
function addDays(i,n){var d=new Date(i+"T00:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
function key(o,i){return o+"|"+i}
async function get(p){var r=await fetch(SUPABASE_URL+"/rest/v1/"+p,{headers:sbHeaders});var t=await r.text();if(!r.ok){var x=t,code="";try{var j=JSON.parse(t);x=j.message||t;code=j.code||""}catch(e){}if(r.status===404||code==="PGRST205"||code==="42P01"){var er=new Error("__notable__");throw er}throw new Error(x)}return JSON.parse(t||"[]")}
async function getAll(p){var out=[],off=0;for(;;){var part=await get(p+(p.indexOf("?")<0?"?":"&")+"limit=1000&offset="+off);out=out.concat(part||[]);if(!part||part.length<1000)break;off+=1000}return out}
async function rpc(fn,b){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(b||{})});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"null")}
function kindOf(it){var n=String(it&&it.name||""),c=String(it&&it.category||"");if(/реставрац/i.test(n)||/реставрац|услуг/i.test(c))return"";if(it&&it.attributes&&it.attributes._rest_of)return"";for(var i=0;i<KINDS.length-1;i++)if(KINDS[i][2].test(n))return KINDS[i][0];if(/корпус/i.test(c))return"oth";if(/^кроват/i.test(c))return"kro";return""}
function isNonStd(it){return NONSTD.test(String(it.name||""))||/с установкой/i.test(String(it.category||""))}
function ordIdx(){var m=new Map();(typeof ordersData!=="undefined"&&ordersData||[]).forEach(function(o){if(o&&o.num&&!m.has(o.num))m.set(o.num,o)});return m}
function struck(it){try{return typeof ozStruck==="function"&&ozStruck(it)}catch(e){return false}}
function closedWhy(o){try{return typeof orderClosedReason==="function"&&orderClosedReason(o)||""}catch(e){return""}}
function cardOf(o,i){try{if(typeof tpCoveredIdx==="function"){var c=tpCoveredIdx(o)[i];return c||null}}catch(e){}return null}
function shipIso(o){var d=iso(o.deliveryDate||o.delivery_date);if(d)return d;var s=iso(o.date),c=iso(o.createdDate||o.created_date);return s&&c&&s>c?s:""}
async function kqLoad(force){if(KQ.loading||(KQ.loaded&&!force))return;KQ.loading=true;KQ.err="";KQ.notable=false;
  try{
    if((typeof ordersData==="undefined"||!ordersData.length)&&typeof loadOrdersFromDB==="function")await loadOrdersFromDB();
    try{if(typeof hideLoading==="function")hideLoading()}catch(e){}
    if(typeof TP!=="undefined"&&TP.ok==null&&typeof tpLoad==="function")await tpLoad();
    var r=await Promise.all([getAll("production_worksheet?select=order_num,item_idx,tech,added_at&order=id"),getAll("erp_kto_lines?select=*&order=id"),getAll("erp_kto_calcs?select=*&order=id.desc")]);
    KQ.wb=r[0]||[];KQ.lines=r[1]||[];KQ.calcs=r[2]||[];
    try{KQ.can=!!(await rpc("erp_kto_can",{}))}catch(e){KQ.can=false}
    KQ.loaded=true;
  }catch(e){if(e.message==="__notable__")KQ.notable=true;else KQ.err=e.message||String(e)}
  KQ.loading=false}
window.kqLoad=kqLoad;
function lineMap(){var m={};KQ.lines.forEach(function(l){m[key(l.order_num,l.item_idx)]=l});return m}
function calcMap(){var m={};KQ.calcs.forEach(function(c){m[c.id]=c});return m}
function rows(){var oi=ordIdx(),lm=lineMap(),cm=calcMap(),out=[];
  KQ.wb.forEach(function(w){var o=oi.get(w.order_num);if(!o)return;var it=(o.items||[])[w.item_idx];if(!it||struck(it))return;var k=kindOf(it);if(!k)return;
    var kk=key(w.order_num,w.item_idx);var ln=lm[kk]||null;
    if(!ln){if(closedWhy(o))return;try{if(typeof prodProgress!=="undefined"&&prodProgress[kk]&&prodProgress[kk].completed)return}catch(e){}}
    out.push({key:kk,order:o,num:o.num,idx:w.item_idx,item:it,kind:k,nonstd:isNonStd(it),tech:w.tech||"",added:almatyIso(w.added_at),ship:shipIso(o),line:ln,calc:ln&&ln.calc_id?cm[ln.calc_id]||null:null,card:cardOf(o.num,w.item_idx)})});
  out.sort(function(a,b){return(b.added||"").localeCompare(a.added||"")||String(a.num).localeCompare(String(b.num))||a.idx-b.idx});return out}
function taken(r){return!!(r.line||r.card)}
function passF(r){var f=KQ.f;if(!f.kinds[r.kind])return false;if(f.std==="std"&&r.nonstd)return false;if(f.std==="non"&&!r.nonstd)return false;
  if(f.days!=="all"&&r.added&&r.added<addDays(today(),-(+f.days)))return false;
  if(!f.showTaken&&taken(r))return false;
  var q=f.q.trim().toLowerCase().replace(/ё/g,"е");if(q){var hay=[r.num,r.item.name,r.order.customer,r.order.salonClientName].join(" ").toLowerCase().replace(/ё/g,"е");if(!q.split(/\s+/).every(function(w){return hay.indexOf(w)>=0}))return false}
  return true}
function queueCount(){if(!KQ.loaded)return null;return rows().filter(function(r){return!taken(r)}).length}
function updBtn(){var b=document.getElementById("tp-v-kq");if(!b)return;var n=queueCount();b.textContent="📥 Очередь КТО"+(n!=null?" ("+n+")":"")}
function setView(v){["board","table","kq","kc"].forEach(function(x){var b=document.getElementById("tp-v-"+x);if(b)b.classList.toggle("btn-primary",TP.view===x)});var fq=document.getElementById("tp-f-q");if(fq&&fq.parentElement)fq.parentElement.style.display=(v==="kq"||v==="kc"||v==="kp")?"none":""}
function myName(){try{var r=(typeof getCurrentRole==="function"&&getCurrentRole())||{};return r.name||window._currentUser||""}catch(e){return""}}
var KQ_LOGIN_DES={tukeni:"Тукен",nurlanov:"Нурланов",darhan:"Колка"};
function myDesigner(){var me=myName(),l=String(window._currentUser||"").toLowerCase(),ds=window.KTO_DESIGNERS||[];var w=KQ_LOGIN_DES[l];var hit=ds.filter(function(d){var f=d.split(" ")[0];return(w&&d.indexOf(w)===0)||(me&&me.indexOf(f)>=0)})[0];return hit||me}
function designers(){var s=[];(window.KTO_DESIGNERS||[]).forEach(function(d){if(s.indexOf(d)<0)s.push(d)});return s}
function badge(r){if(r.calc)return'<span class="badge badge-blue" style="cursor:pointer" onclick="kqShow(\'kc\',' + r.calc.id + ')">🧮 '+E(r.calc.num)+"</span>";
  if(r.line&&r.line.kind==="skip")return'<span class="badge badge-amber" title="'+E((r.line.created_by||"")+" · "+dmy(almatyIso(r.line.created_at)))+'">🚫 не нужен: '+E(r.line.reason||"")+"</span>";
  if(r.card)return'<span class="badge badge-purple" style="cursor:pointer" onclick="tpOpen('+r.card.id+')">🛠 в карте '+E(r.card.num||"")+"</span>";return""}
function renderQueue(box){var all=rows(),list=all.filter(passF),f=KQ.f,free=all.filter(function(r){return!taken(r)});
  KQ.sel.forEach(function(k){if(!list.some(function(r){return r.key===k&&!taken(r)}))KQ.sel.delete(k)});
  var cnt={};free.forEach(function(r){cnt[r.kind]=(cnt[r.kind]||0)+1});
  var drafts=KQ.calcs.filter(function(c){return c.status==="draft"});
  var h='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'+
    '<input id="kq-q" placeholder="Поиск: заказ, изделие, заказчик" style="width:240px;font-size:13px" value="'+E(f.q)+'" oninput="KQ.f.q=this.value;kqRerender()">'+
    '<select id="kq-days" style="font-size:13px" onchange="KQ.f.days=this.value;kqRerender()" title="Когда позиция попала на Рабочий лист">'+[["3","За 3 дня"],["7","За 7 дней"],["14","За 14 дней"],["30","За 30 дней"],["all","За всё время"]].map(function(o){return"<option value=\""+o[0]+"\""+(f.days===o[0]?" selected":"")+">"+o[1]+"</option>"}).join("")+"</select>"+
    '<select id="kq-std" style="font-size:13px" onchange="KQ.f.std=this.value;kqRerender()">'+[["all","Стандартные и нестандартные"],["std","Только стандартные"],["non","Только нестандартные"]].map(function(o){return"<option value=\""+o[0]+"\""+(f.std===o[0]?" selected":"")+">"+o[1]+"</option>"}).join("")+"</select>"+
    '<label style="font-size:13px"><input type="checkbox" id="kq-taken"'+(f.showTaken?" checked":"")+' onchange="KQ.f.showTaken=this.checked;kqRerender()"> показать взятые</label>'+
    '<button class="btn btn-ghost btn-sm" onclick="kqRefresh()" title="Перечитать Рабочий лист и просчёты">↻ Обновить</button>'+
    '<span style="font-size:12px;color:var(--text3);margin-left:auto">В очереди: '+free.length+" · показано "+list.length+"</span></div>"+
    '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:10px;font-size:13px">'+KINDS.map(function(k){return'<label><input type="checkbox" class="kq-kind" data-k="'+k[0]+'"'+(f.kinds[k[0]]?" checked":"")+' onchange="KQ.f.kinds[this.dataset.k]=this.checked?1:0;kqRerender()"> '+k[1]+' <span style="color:var(--text3)">'+(cnt[k[0]]||0)+"</span></label>"}).join("")+"</div>";
  if(KQ.can){var ds=designers(),me=myDesigner();h+='<div id="kq-bar" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px;padding:8px 10px;background:var(--bg3);border-radius:8px;font-size:13px">'+
    "<b>Отмечено: <span id=\"kq-nsel\">"+KQ.sel.size+"</span></b>"+
    '<select id="kq-des" style="font-size:13px" title="Конструктор просчёта">'+(ds.indexOf(me)<0&&me?"<option>"+E(me)+"</option>":"")+ds.map(function(d){return"<option"+(d===me?" selected":"")+">"+E(d)+"</option>"}).join("")+"</select>"+
    '<button class="btn btn-primary btn-sm" onclick="kqTake(null)"'+(KQ.busy?" disabled":"")+'>🧮 Взять в новый просчёт</button>'+
    (drafts.length?'<select id="kq-calc" style="font-size:13px">'+drafts.map(function(c){return'<option value="'+c.id+'">'+E(c.num)+" · "+E(c.designer||"")+"</option>"}).join("")+'</select><button class="btn btn-ghost btn-sm" onclick="kqTake(+document.getElementById(\'kq-calc\').value)"'+(KQ.busy?" disabled":"")+'>➕ В этот просчёт</button>':"")+
    '<span style="flex:1"></span><input id="kq-reason" style="width:190px;font-size:13px" value="просчитано до ERP" title="Причина, почему КТО не нужен"><button class="btn btn-ghost btn-sm" onclick="kqSkip()"'+(KQ.busy?" disabled":"")+' title="Убрать отмеченные из очереди без просчёта">🚫 КТО не нужен / уже сделано</button></div>'}
  else h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Брать позиции в просчёт может КТО, директор, гл. бухгалтер и начальник производства. Здесь можно только смотреть.</div>';
  if(KQ.msg)h+='<div id="kq-msg" style="margin-bottom:8px;font-size:13px">'+KQ.msg+"</div>";
  if(!list.length){h+='<div class="card" style="padding:18px;color:var(--text3)">'+(free.length?"По этим фильтрам позиций нет.":"Новых корпусных позиций нет: всё взято в просчёт или КТО не нужен.")+"</div>";box.innerHTML=h;return}
  h+='<div class="card" style="padding:0;overflow:auto"><table class="data-table" id="kq-table"><thead><tr>'+(KQ.can?'<th style="width:28px"><input type="checkbox" id="kq-all" onchange="kqAll(this.checked)"></th>':"")+"<th>На листе с</th><th>Заказ</th><th>Изделие</th><th>Кол-во</th><th>Срок</th><th>Вид</th><th>Отметка</th></tr></thead><tbody>"+
    list.map(function(r){var t=taken(r),kn=(KINDS.filter(function(k){return k[0]===r.kind})[0]||[])[1]||"";var late=r.ship&&r.ship<today();
      return'<tr data-key="'+E(r.key)+'"'+(t?' style="opacity:.6"':"")+">"+(KQ.can?'<td>'+(t?"":'<input type="checkbox" class="kq-cb" data-key="'+E(r.key)+'"'+(KQ.sel.has(r.key)?" checked":"")+' onchange="kqTick(this)">')+"</td>":"")+
      "<td>"+dmy(r.added)+"</td><td><b>"+E(r.num)+'</b><div style="font-size:11px;color:var(--text3)">'+E(r.order.salonClientName||r.order.customer||"")+"</div></td>"+
      '<td><span style="font-size:11px;color:var(--text3)">поз.&nbsp;'+(r.idx+1)+"</span> "+E(r.item.name||"")+(r.tech?' <span class="badge" style="font-size:10px">'+E(r.tech)+"</span>":"")+"</td>"+
      "<td>"+E(r.item.qty||1)+"</td><td"+(late?' style="color:var(--red)" title="Срок прошёл"':"")+">"+dmy(r.ship)+"</td>"+
      "<td>"+E(kn)+'<div style="font-size:11px;color:'+(r.nonstd?"var(--amber,#b7791f)":"var(--text3)")+'">'+(r.nonstd?"нестанд.":"станд.")+"</div></td><td>"+badge(r)+
      (KQ.can&&r.line&&r.line.kind==="skip"?' <button class="btn btn-ghost btn-sm" onclick="kqRelease(['+r.line.id+'])" title="Вернуть в очередь">↩</button>':"")+"</td></tr>"}).join("")+"</tbody></table></div>";
  box.innerHTML=h}
function renderCalcs(box){var lm={},oi=ordIdx();KQ.lines.forEach(function(l){if(l.calc_id){(lm[l.calc_id]=lm[l.calc_id]||[]).push(l)}});
  var ST={draft:"Черновик",ready:"Готов",sent:"Отдан в цех",accepted:"Цех принял",cancel:"Отменён"};
  var h='<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><span style="font-size:13px;color:var(--text3)">Просчёты КТО: позиции из разных заказов в одном просчёте. Раскройте просчёт и нажмите «📐 Открыть просчёт»: фасады, детали и стёкла по каждой позиции, печать и передача цеху.</span><span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="kqRefresh()">↻ Обновить</button></div>';
  if(KQ.msg)h+='<div id="kq-msg" style="margin-bottom:8px;font-size:13px">'+KQ.msg+"</div>";
  if(!KQ.calcs.length){box.innerHTML=h+'<div class="card" style="padding:18px;color:var(--text3)">Просчётов пока нет. Отметьте позиции в «📥 Очередь КТО» и нажмите «🧮 Взять в новый просчёт».</div>';return}
  h+='<div class="card" style="padding:0;overflow:auto"><table class="data-table" id="kq-calcs"><thead><tr><th>№</th><th>Дата</th><th>Конструктор</th><th>Позиций</th><th>Заказы</th><th>Статус</th><th>Цех</th></tr></thead><tbody>'+
    KQ.calcs.map(function(c){var ls=(lm[c.id]||[]).slice().sort(function(a,b){return String(a.order_num).localeCompare(String(b.order_num))||a.item_idx-b.item_idx});var ords=[];ls.forEach(function(l){if(ords.indexOf(l.order_num)<0)ords.push(l.order_num)});var op=!!KQ.open[c.id];
      var r='<tr style="cursor:pointer" data-calc="'+c.id+'" onclick="kqToggle('+c.id+')"><td><b>'+(op?"▾ ":"▸ ")+E(c.num)+"</b></td><td>"+dmy(almatyIso(c.created_at))+"</td><td>"+E(c.designer||"")+"</td><td>"+ls.length+'</td><td style="font-size:12px">'+E(ords.join(", "))+'</td><td><span class="badge '+(c.status==="draft"?"badge-amber":"badge-green")+'">'+E(ST[c.status]||c.status)+"</span></td><td style=\"font-size:12px\">"+E(c.workshop?((window.KTO_SHOPS||[]).filter(function(x){return x.login===c.workshop}).map(function(x){return x.name})[0]||c.workshop):"")+"</td></tr>";
      if(op){var dr=c.status==="draft"&&KQ.can;r+='<tr class="kq-det" data-calc-det="'+c.id+'"><td colspan="7" style="background:var(--bg3)"><table class="data-table" style="margin:4px 0"><thead><tr><th>Заказ</th><th>Поз.</th><th>Изделие</th><th>Кол-во</th><th>Срок</th>'+(dr?"<th></th>":"")+"</tr></thead><tbody>"+
        ls.map(function(l){var o=oi.get(l.order_num),it=o&&(o.items||[])[l.item_idx];return"<tr><td>"+E(l.order_num)+'<div style="font-size:11px;color:var(--text3)">'+E(o?(o.salonClientName||o.customer||""):"")+"</div></td><td>"+(l.item_idx+1)+"</td><td>"+E(it&&it.name||l.item_name||"")+"</td><td>"+E(it?it.qty||1:l.qty||"")+"</td><td>"+dmy(o?shipIso(o):"")+"</td>"+(dr?'<td><button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();kqRelease(['+l.id+'])" title="Убрать из просчёта, позиция вернётся в очередь">↩ в очередь</button></td>':"")+"</tr>"}).join("")+"</tbody></table>"+
        '<button class="btn btn-primary btn-sm" style="margin:4px 0" onclick="event.stopPropagation();kpOpen('+c.id+')">📐 Открыть просчёт: фасады, детали, стёкла</button>'+'<div style="font-size:12px;color:var(--text3);margin:4px 0">Взял: '+E(c.created_by||"")+" · "+dmy(almatyIso(c.created_at))+(c.note?" · "+E(c.note):"")+"</div>"+
        (dr?'<button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();kqDrop('+c.id+')">✕ Отменить просчёт (позиции вернутся в очередь)</button>':"")+"</td></tr>"}
      return r}).join("")+"</tbody></table></div>";
  box.innerHTML=h}
function kqRender(){var box=document.getElementById("tp-body");if(!box)return;setView(TP.view);var cnt=document.getElementById("tp-count");if(cnt)cnt.textContent="";
  if(!KQ.loaded&&!KQ.err&&!KQ.notable){box.innerHTML='<div style="padding:24px;color:var(--text3)">Загрузка очереди…</div>';kqLoad().then(function(){if(TP.view==="kq"||TP.view==="kc"||TP.view==="kp")kqRender();updBtn()});return}
  if(KQ.notable){box.innerHTML='<div class="card" style="padding:18px;font-size:14px">Очередь КТО ещё не включена в базе (скрипт <b>1_vnesti.sql</b> из папки «kto-ochered»). Остальная Техподготовка работает как раньше.</div>';return}
  if(KQ.err){box.innerHTML='<div class="card" style="padding:18px;color:var(--red)">Не удалось загрузить очередь: '+E(KQ.err)+' <button class="btn btn-ghost btn-sm" onclick="kqRefresh()">Повторить</button></div>';return}
  if(TP.view==="kp"&&window.kpRender)window.kpRender(box);else if(TP.view==="kc")renderCalcs(box);else renderQueue(box);updBtn()}
window.kqRerender=function(){if(TP.view==="kq"||TP.view==="kc"||TP.view==="kp")kqRender()};
window.kqShow=function(v,calcId){TP.view=v;if(calcId)KQ.open[calcId]=true;KQ.msg="";tpRender()};
window.kqRefresh=async function(){KQ.loaded=false;KQ.err="";KQ.notable=false;try{if(typeof tpLoad==="function")await tpLoad()}catch(e){}await kqLoad(true);kqRender()};
window.kqTick=function(cb){if(cb.checked)KQ.sel.add(cb.dataset.key);else KQ.sel.delete(cb.dataset.key);var n=document.getElementById("kq-nsel");if(n)n.textContent=KQ.sel.size};
window.kqAll=function(on){document.querySelectorAll(".kq-cb").forEach(function(cb){cb.checked=on;if(on)KQ.sel.add(cb.dataset.key);else KQ.sel.delete(cb.dataset.key)});var n=document.getElementById("kq-nsel");if(n)n.textContent=KQ.sel.size};
window.kqToggle=function(id){KQ.open[id]=!KQ.open[id];kqRender()};
function picked(){var m={};rows().forEach(function(r){m[r.key]=r});return[...KQ.sel].map(function(k){return m[k]}).filter(function(r){return r&&!taken(r)}).map(function(r){return{order_num:r.num,item_idx:r.idx,item_name:r.item.name||"",qty:+r.item.qty||1}})}
function say(t,ok){KQ.msg='<span style="color:'+(ok?"var(--green,#2f855a)":"var(--red)")+'">'+E(t)+"</span>"}
async function act(fn){if(KQ.busy)return;KQ.busy=true;try{await fn()}catch(e){say(e.message||String(e),false)}KQ.busy=false;await kqLoad(true);kqRender()}
window.kqTake=function(calcId){var L=picked();if(!L.length){say("Отметьте позиции галочкой.",false);kqRender();return}
  var des=(document.getElementById("kq-des")||{}).value||"";
  return act(async function(){var r=await rpc("erp_kto_take",{p_lines:L,p_calc:calcId||null,p_designer:des||null,p_note:null});KQ.sel.clear();say((calcId?"Добавлено в ":"Создан просчёт ")+r.num+": позиций "+r.count+".",true);KQ.open[r.id]=true})};
window.kqSkip=function(){var L=picked();if(!L.length){say("Отметьте позиции галочкой.",false);kqRender();return}var why=((document.getElementById("kq-reason")||{}).value||"").trim();if(!why){say("Напишите причину.",false);kqRender();return}
  if(!confirm("Убрать из очереди позиций: "+L.length+"? Причина: «"+why+"». Вернуть можно в «показать взятые» кнопкой ↩."))return;
  return act(async function(){var r=await rpc("erp_kto_skip",{p_lines:L,p_reason:why});KQ.sel.clear();say("Убрано из очереди: "+r.count+".",true)})};
window.kqRelease=function(ids){return act(async function(){var r=await rpc("erp_kto_release",{p_ids:ids});say("Вернулось в очередь: "+r.count+".",true)})};
window.kqDrop=function(id){var c=KQ.calcs.filter(function(x){return x.id===id})[0];if(!confirm("Отменить просчёт "+(c?c.num:"")+"? Его позиции вернутся в очередь."))return;
  return act(async function(){var r=await rpc("erp_kto_drop",{p_calc:id});delete KQ.open[id];say("Просчёт "+r.num+" отменён, позиции вернулись в очередь.",true)})};
function install(){var o=window.tpRender;if(typeof o!=="function"||o._kq)return;var w=function(){if(typeof TP!=="undefined"&&(TP.view==="kq"||TP.view==="kc"||TP.view==="kp"))return kqRender();setView(TP.view);var res=o.apply(this,arguments);if(!KQ.loaded&&!KQ.loading){if(typeof ordersData!=="undefined"&&ordersData.length)kqLoad().then(updBtn)}else updBtn();return res};w._kq=1;window.tpRender=w}
install();if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install);
})();
/* kp: этап 2 «📐 Просчёт КР» (28.12.2026): фасады, детали и стёкла по позициям просчёта.
   Позиция с моделью SKY/ANY/AIR/NEO берёт детали из «Спецификации моделей» (их можно поправить под размер заказа),
   остальное КТО вносит вручную тем же способом: фасад по формуле (X×Y, планка, МДФ рамы, что в раме) или детали вручную.
   Сохраняется в erp_kto_calcs.data функцией erp_kto_save; «✔ Готов» закрывает правку (вернуть — «↩ В черновик»). */
(function(){
var KQ=window.KQ;if(!KQ)return;
var MAT={frame:"МДФ рамы",mdf:"МДФ филёнки",glass:"Стекло"};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function N(v){return(Math.round((+v||0)*100)/100).toLocaleString("ru-RU")}
function clone(x){return JSON.parse(JSON.stringify(x))}
async function rpc(fn,b){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(b||{})});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"null")}
function ordIdx(){var m=new Map();(typeof ordersData!=="undefined"&&ordersData||[]).forEach(function(o){if(o&&o.num&&!m.has(o.num))m.set(o.num,o)});return m}
function codeOf(n){try{return typeof fdCode==="function"?fdCode(n):""}catch(e){return""}}
function specOf(c){try{return c&&typeof fdSpecOrDraft==="function"?fdSpecOrDraft(c):null}catch(e){return null}}
function dimsOf(n){try{return typeof fdDims==="function"?fdDims(n):null}catch(e){return null}}
function catOf(c){try{return c&&typeof fdCatalogFor==="function"?fdCatalogFor(c):null}catch(e){return null}}
function pieces(p,coll){try{return fdPartPieces(p,coll||"")}catch(e){return[]}}
var KP={id:null,data:null,seen:null,dirty:false,busy:false,msg:"",ready:false};window.KP=KP;
function calc(){return KQ.calcs.filter(function(c){return c.id===KP.id})[0]||null}
function lines(){var oi=ordIdx();return KQ.lines.filter(function(l){return l.calc_id===KP.id}).slice().sort(function(a,b){return String(a.order_num).localeCompare(String(b.order_num))||a.item_idx-b.item_idx}).map(function(l){var o=oi.get(l.order_num),it=o&&(o.items||[])[l.item_idx]||null;var name=it&&it.name||l.item_name||"";var code=codeOf(name);return{key:l.order_num+"|"+l.item_idx,l:l,o:o,it:it,name:name,qty:+(it&&it.qty||l.qty||1),code:code,coll:code?code.split(" ")[0]:""}})}
function canEdit(){var c=calc();return!!(KQ.can&&c&&c.status==="draft")}
function newLine(x){var sp=specOf(x.code);if(sp)return{code:x.code,src:sp.status==="checked"?"spec":sp.status==="table"?"table":"draft",parts:clone(sp.parts||[])};return{code:x.code,src:"manual",parts:[]}}
function ensure(){KP.data=KP.data||{v:1,lines:{}};KP.data.lines=KP.data.lines||{};lines().forEach(function(x){if(!KP.data.lines[x.key])KP.data.lines[x.key]=newLine(x)})}
function nonstd(x){var d=dimsOf(x.name),c=catOf(x.code),cd=c&&c.dims;return!!(d&&cd&&(d.w!==cd.w||d.d!==cd.d||d.h!==cd.h))||/нестанд|по\s*эскиз|по\s*дизайн|по\s*образц|по\s*фото|по\s*размер/i.test(x.name)}
async function prep(id){KP.id=id;KP.ready=false;
  try{if(typeof erpSection==="function"&&(typeof fdPartPieces!=="function"||fdPartPieces.__erpStub))await erpSection("proizvodstvo")}catch(e){}
  try{if(typeof fdLoad==="function")await fdLoad()}catch(e){}
  try{if((typeof catalogData==="undefined"||!catalogData.length)&&typeof loadCatalogFromDB==="function")await loadCatalogFromDB()}catch(e){}
  try{if(typeof _fd!=="undefined")_fd._cat=null}catch(e){}
  var c=calc();KP.data=clone(c&&c.data&&c.data.lines?c.data:{v:1,lines:{}});KP.seen=c?(c.updated_at||c.created_at):null;KP.dirty=false;ensure();KP.ready=true}
window.kpOpen=async function(id){KP.msg="";KP.id=id;KP.ready=false;TP.view="kp";tpRender();await prep(id);if(TP.view==="kp")tpRender()};
function L(k){return KP.data.lines[k]}
function upd(){KP.dirty=true;kpRender(document.getElementById("tp-body"))}
window.kpSetP=function(k,i,f,v){var p=L(k).parts[i];if(!p)return;if(["x","y","qty","plank","frame","fillThk","shoulder"].indexOf(f)>=0)v=v===""?"":+v;if(f==="formula")v=!!v;p[f]=v;if(f==="fill")p.fillThk=v==="glass"?4:8;L(k).src=L(k).src==="manual"?"manual":"edited";upd()};
window.kpSetE=function(k,i,j,f,v){var e=L(k).parts[i].extras[j];if(["len","wid","qty"].indexOf(f)>=0)v=v===""?"":+v;e[f]=v;L(k).src=L(k).src==="manual"?"manual":"edited";upd()};
window.kpAddPart=function(k,formula){var x=lines().filter(function(y){return y.key===k})[0]||{};L(k).parts.push(formula?{name:"Фасад",kind:"фасад",x:"",y:"",qty:2,plank:x.coll==="ANY"?70:75,frame:"",fill:"mdf",fillThk:8,formula:true,shoulder:x.coll?"":40,extras:[]}:{name:"Детали вручную",kind:"деталь",qty:1,formula:false,extras:[{name:"Деталь",mat:"frame",thk:"",len:"",wid:"",qty:1}]});upd()};
window.kpDelPart=function(k,i){if(!confirm("Убрать «"+(L(k).parts[i].name||"")+"»?"))return;L(k).parts.splice(i,1);upd()};
window.kpCopyPart=function(k,i){L(k).parts.splice(i+1,0,clone(L(k).parts[i]));upd()};
window.kpAddExtra=function(k,i){var p=L(k).parts[i];p.extras=p.extras||[];p.extras.push({name:"",mat:"frame",thk:"",len:"",wid:"",qty:1});upd()};
window.kpDelExtra=function(k,i,j){L(k).parts[i].extras.splice(j,1);upd()};
window.kpFromSpec=function(k){var x=lines().filter(function(y){return y.key===k})[0];if(!x)return;if(L(k).parts.length&&!confirm("Заменить детали этой позиции на спецификацию "+x.code+"?"))return;KP.data.lines[k]=newLine(x);upd()};
function thkOpts(mat,sel){var o=mat==="glass"?["4","5","6","8"]:mat==="mdf"?["6","8","10","12","16"]:["18","22","28"];return'<option value="">—</option>'+o.map(function(t){return'<option value="'+t+'"'+(String(sel)===t?" selected":"")+">"+t+" мм</option>"}).join("")}
function inp(k,i,f,v,w,dis){return'<input type="number" value="'+E(v)+'" style="width:'+(w||84)+'px;font-size:12px"'+(dis?" disabled":"")+' onchange="kpSetP(\''+E(k)+'\','+i+",'"+f+"',this.value)\">"}
function partHtml(x,k,p,i,ed){var D=ed?"":" disabled";var head='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:end">'+
  '<div><div class="label">Деталь</div><input type="text" value="'+E(p.name)+'" style="width:150px;font-size:12px"'+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'name\',this.value)"></div>'+
  '<div><div class="label">Шт на изделие</div>'+inp(k,i,"qty",p.qty,60,!ed)+"</div>"+
  '<label style="font-size:12px;display:flex;gap:4px;align-items:center"><input type="checkbox" style="width:auto;margin:0"'+(p.formula!==false?" checked":"")+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'formula\',this.checked)"> по формуле</label>';
  if(p.formula!==false)head+='<div><div class="label">X, мм</div>'+inp(k,i,"x",p.x,84,!ed)+'</div><div><div class="label">Y, мм</div>'+inp(k,i,"y",p.y,84,!ed)+"</div>"+
    '<div><div class="label">Планка</div><select style="font-size:12px"'+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'plank\',this.value)">'+[45,70,75,80,85].map(function(v){return'<option value="'+v+'"'+(+p.plank===v?" selected":"")+">"+v+"</option>"}).join("")+"</select></div>"+
    '<div><div class="label">МДФ рамы</div><select style="font-size:12px"'+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'frame\',this.value)">'+thkOpts("frame",p.frame)+"</select></div>"+
    '<div><div class="label">В раме</div><select style="font-size:12px"'+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'fill\',this.value)">'+[["none","без заполнения"],["mdf","филёнка МДФ"],["glass","стекло"]].map(function(o){return'<option value="'+o[0]+'"'+((p.fill||"none")===o[0]?" selected":"")+">"+o[1]+"</option>"}).join("")+"</select></div>"+
    ((p.fill==="mdf"||p.fill==="glass")?'<div><div class="label">Толщина</div><select style="font-size:12px"'+D+' onchange="kpSetP(\''+E(k)+'\','+i+',\'fillThk\',this.value)">'+thkOpts(p.fill,p.fillThk)+"</select></div>":"")+
    '<div><div class="label" title="Шип; пусто — по коллекции из «Правил»">Шип</div>'+inp(k,i,"shoulder",p.shoulder,60,!ed)+"</div>";
  if(ed)head+='<span style="flex:1"></span><button class="btn btn-ghost btn-sm" title="Копия" onclick="kpCopyPart(\''+E(k)+'\','+i+')">⧉</button><button class="btn btn-ghost btn-sm" title="Убрать" onclick="kpDelPart(\''+E(k)+'\','+i+')">✕</button>';
  head+="</div>";
  var ex=(p.extras||[]).map(function(e,j){return"<tr><td><input type=\"text\" value=\""+E(e.name)+'" style="width:140px;font-size:12px"'+D+' placeholder="Перемычка, стекло бока…" onchange="kpSetE(\''+E(k)+"',"+i+","+j+',\'name\',this.value)"></td>'+
    '<td><select style="font-size:12px"'+D+' onchange="kpSetE(\''+E(k)+"',"+i+","+j+',\'mat\',this.value)">'+Object.keys(MAT).map(function(m){return'<option value="'+m+'"'+(e.mat===m?" selected":"")+">"+MAT[m]+"</option>"}).join("")+"</select></td>"+
    '<td><select style="font-size:12px"'+D+' onchange="kpSetE(\''+E(k)+"',"+i+","+j+',\'thk\',this.value)">'+thkOpts(e.mat,e.thk)+"</select></td>"+
    ["len","wid","qty"].map(function(f){return'<td><input type="number" value="'+E(e[f])+'" style="width:'+(f==="qty"?56:76)+'px;font-size:12px"'+D+' onchange="kpSetE(\''+E(k)+"',"+i+","+j+",'"+f+"',this.value)\"></td>"}).join("")+
    (ed?'<td><button class="btn btn-ghost btn-sm" onclick="kpDelExtra(\''+E(k)+"',"+i+","+j+')">✕</button></td>':"<td></td>")+"</tr>"}).join("");
  var pcs=pieces(p,x.coll);
  return'<div class="kp-part" style="border:1px solid var(--border);border-radius:8px;padding:8px;margin:6px 0">'+head+
    ((p.extras||[]).length?'<table class="data-table" style="margin-top:6px"><thead><tr><th>Доп. деталь</th><th>Материал</th><th>Толщина</th><th>Длина</th><th>Ширина</th><th>Шт</th><th></th></tr></thead><tbody>'+ex+"</tbody></table>":"")+
    (ed?'<button class="btn btn-ghost btn-sm" style="margin-top:4px" onclick="kpAddExtra(\''+E(k)+"',"+i+')">＋ доп. деталь</button>':"")+
    (pcs.length?'<div style="font-size:11px;color:var(--text3);margin-top:4px">На 1 изделие: '+pcs.map(function(c){return E(c.name)+" "+(c.bad?'<span style="color:var(--red)">нет размера</span>':c.len+"×"+c.wid)+" × "+c.qty}).join(" · ")+"</div>":"")+"</div>"}
var ST3={draft:"Черновик",ready:"Готов",sent:"Отдан в цех",accepted:"Цех принял",cancel:"Отменён"};
var SRC={spec:"по спецификации (проверено)",draft:"по спецификации (черновик)",table:"по черновику из таблицы",edited:"по спецификации, поправлено",manual:"вручную"};
function lineHtml(x,ed){var d=L(x.key),sp=specOf(x.code),ns=nonstd(x);
  return'<div class="card kp-line" data-key="'+E(x.key)+'" style="padding:10px 12px;margin-bottom:10px">'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><b>'+E(x.l.order_num)+'</b><span style="font-size:12px;color:var(--text3)">'+E(x.o?(x.o.salonClientName||x.o.customer||""):"")+'</span><span style="font-size:11px;color:var(--text3)">поз. '+(x.l.item_idx+1)+"</span> "+E(x.name)+" <b>× "+x.qty+"</b>"+
    (x.code?' <span class="badge">'+E(x.code)+"</span>":"")+' <span class="badge '+(d.src==="manual"?"badge-amber":"badge-blue")+'">'+E(SRC[d.src]||d.src)+"</span>"+
    (ns?' <span class="badge badge-red" title="Размер в заказе не как в каталоге или изделие по дизайну">нестанд. — проверьте X/Y</span>':"")+
    '<span style="flex:1"></span>'+(ed&&sp?'<button class="btn btn-ghost btn-sm" onclick="kpFromSpec(\''+E(x.key)+'\')" title="Подставить детали из «Спецификации моделей»">📐 Из спецификации '+E(x.code)+"</button>":"")+"</div>"+
    (d.parts.length?d.parts.map(function(p,i){return partHtml(x,x.key,p,i,ed)}).join(""):'<div style="font-size:12px;color:var(--text3);margin:6px 0">'+(x.code&&!sp?"Спецификации "+E(x.code)+" ещё нет. ":"")+"Добавьте фасады (по формуле) или детали вручную.</div>")+
    (ed?'<div style="display:flex;gap:6px;margin-top:4px"><button class="btn btn-ghost btn-sm" onclick="kpAddPart(\''+E(x.key)+'\',true)">＋ Фасад (по формуле)</button><button class="btn btn-ghost btn-sm" onclick="kpAddPart(\''+E(x.key)+'\',false)">＋ Детали вручную</button></div>':"")+"</div>"}
function summary(ls){var fac=[],planks={},sheets={},issues=[];
  ls.forEach(function(x){var d=L(x.key);if(!d)return;var tag=x.l.order_num+" поз."+(x.l.item_idx+1);
    d.parts.forEach(function(p){if(p.formula!==false&&+p.x&&+p.y)fac.push({tag:tag,name:x.name,part:p.name||"Фасад",x:+p.x,y:+p.y,qty:(+p.qty||0)*x.qty,fill:p.fill==="glass"?"стекло "+(p.fillThk||"?")+" мм":p.fill==="mdf"?"филёнка МДФ "+(p.fillThk||"?")+" мм":"без заполнения"});
      pieces(p,x.coll).forEach(function(pc){var n=pc.qty*x.qty;if(!n)return;if(pc.bad){issues.push(tag+": «"+(pc.part||"")+" — "+pc.name+"» без размера");return}if(!pc.thk)issues.push(tag+": «"+(pc.part||"")+" — "+pc.name+"» без толщины");
        if(pc.mat==="frame"){var g=(pc.thk||"?")+"|"+pc.wid,G=planks[g]||(planks[g]={thk:pc.thk||"?",wid:pc.wid,rows:{},m:0});var r=G.rows[pc.len]||(G.rows[pc.len]={len:pc.len,qty:0,src:{}});r.qty+=n;r.src[x.l.order_num]=1;G.m+=pc.len*n/1e3}
        else{var t=pc.thk==="shelf"?(Math.max(pc.len,pc.wid)>900?8:6):pc.thk;var g2=pc.mat+"|"+(t||"?"),S=sheets[g2]||(sheets[g2]={mat:pc.mat,thk:t||"?",rows:{},m2:0,qty:0});var a=Math.max(pc.len,pc.wid),b=Math.min(pc.len,pc.wid),kk=a+"×"+b;var r2=S.rows[kk]||(S.rows[kk]={a:a,b:b,qty:0,src:{}});r2.qty+=n;r2.src[x.l.order_num]=1;S.m2+=pc.len*pc.wid*n/1e6;S.qty+=n}})})});
  return{fac:fac,planks:planks,sheets:sheets,issues:issues.filter(function(v,i,a){return a.indexOf(v)===i})}}
window.kpSummary=function(){ensure();return summary(lines())};
function sumHtml(s){var h='<div class="card" id="kp-sum" style="padding:10px 12px"><div style="font-weight:600;margin-bottom:6px">Итого по просчёту</div>';
  if(s.issues.length)h+='<div style="color:var(--red);font-size:12px;margin-bottom:6px">⚠ '+s.issues.map(E).join("<br>⚠ ")+"</div>";
  h+='<div style="font-weight:600;font-size:13px;margin:6px 0 2px">Фасады</div>'+(s.fac.length?'<table class="data-table" id="kp-fac"><thead><tr><th>Заказ</th><th>Изделие</th><th>Фасад</th><th>X × Y</th><th>Шт</th><th>Заполнение</th></tr></thead><tbody>'+s.fac.map(function(f){return"<tr><td>"+E(f.tag)+"</td><td>"+E(f.name)+"</td><td>"+E(f.part)+"</td><td>"+f.x+" × "+f.y+"</td><td>"+f.qty+"</td><td>"+E(f.fill)+"</td></tr>"}).join("")+"</tbody></table>":'<div style="font-size:12px;color:var(--text3)">нет</div>');
  var pk=Object.keys(s.planks).sort();h+='<div style="font-weight:600;font-size:13px;margin:10px 0 2px">Детали: планки МДФ</div>'+(pk.length?'<table class="data-table" id="kp-planks"><thead><tr><th>МДФ, мм</th><th>Ширина</th><th>Длина</th><th>Шт</th><th>Заказы</th></tr></thead><tbody>'+pk.map(function(g){var G=s.planks[g];return Object.keys(G.rows).map(Number).sort(function(a,b){return b-a}).map(function(len,i){var r=G.rows[len];return"<tr><td>"+(i?"":E(G.thk))+"</td><td>"+(i?"":G.wid)+"</td><td>"+len+"</td><td>"+r.qty+'</td><td style="font-size:11px">'+E(Object.keys(r.src).join(", "))+"</td></tr>"}).join("")+'<tr><td colspan="5" style="font-size:11px;color:var(--text3);text-align:right">итого '+N(G.m)+" пог. м</td></tr>"}).join("")+"</tbody></table>":'<div style="font-size:12px;color:var(--text3)">нет</div>');
  function sh(mat,title,id){var ks=Object.keys(s.sheets).filter(function(g){return s.sheets[g].mat===mat}).sort();return'<div style="font-weight:600;font-size:13px;margin:10px 0 2px">'+title+"</div>"+(ks.length?'<table class="data-table" id="'+id+'"><thead><tr><th>Толщина</th><th>Размер</th><th>Шт</th><th>Заказы</th></tr></thead><tbody>'+ks.map(function(g){var S=s.sheets[g];return Object.keys(S.rows).sort().map(function(kk,i){var r=S.rows[kk];return"<tr><td>"+(i?"":E(S.thk)+" мм")+"</td><td>"+r.a+" × "+r.b+"</td><td>"+r.qty+'</td><td style="font-size:11px">'+E(Object.keys(r.src).join(", "))+"</td></tr>"}).join("")+'<tr><td colspan="4" style="font-size:11px;color:var(--text3);text-align:right">'+S.qty+" шт · "+N(S.m2)+" м²</td></tr>"}).join("")+"</tbody></table>":'<div style="font-size:12px;color:var(--text3)">нет</div>')}
  h+=sh("mdf","Детали: филёнки и детали МДФ","kp-mdf")+sh("glass","Стёкла","kp-glass")+"</div>";return h}
function kpRender(box){if(!box)return;var c=calc();
  if(!c){box.innerHTML='<div class="card" style="padding:18px">Просчёт не найден. <button class="btn btn-ghost btn-sm" onclick="kqShow(\'kc\')">← К просчётам</button></div>';return}
  if(!KP.ready){box.innerHTML='<div style="padding:24px;color:var(--text3)">Загрузка спецификаций…</div>';return}
  ensure();var ls=lines(),ed=canEdit();
  var h='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><button class="btn btn-ghost btn-sm" onclick="kpBack()">← К просчётам</button>'+
    '<b style="font-size:15px">📐 Просчёт '+E(c.num)+"</b><span style=\"font-size:12px;color:var(--text3)\">"+E(c.designer||"")+" · позиций "+ls.length+'</span><span class="badge '+(c.status==="draft"?"badge-amber":"badge-green")+'">'+E(ST3[c.status]||c.status)+"</span>"+
    (KP.dirty?'<span style="font-size:12px;color:var(--amber,#b7791f)">есть несохранённые изменения</span>':"")+'<span style="flex:1"></span>'+
    (ed?'<button class="btn btn-ghost btn-sm" id="kp-save" onclick="kpSave()"'+(KP.busy?" disabled":"")+'>💾 Сохранить</button><button class="btn btn-primary btn-sm" id="kp-ready" onclick="kpReady()"'+(KP.busy?" disabled":"")+'>✔ Просчёт готов</button>':"")+
    (KQ.can&&c.status==="ready"?'<button class="btn btn-ghost btn-sm" id="kp-draft" onclick="kpDraft()"'+(KP.busy?" disabled":"")+'>↩ В черновик (поправить)</button>':"")+
    '<button class="btn btn-ghost btn-sm" id="kp-print" onclick="kpPrint()">🖨 Печать</button>'+"</div>"+shopBar(c);
  if(KP.msg)h+='<div id="kp-msg" style="margin-bottom:8px;font-size:13px">'+KP.msg+"</div>";
  if(!KQ.can)h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Править просчёт может КТО, директор, гл. бухгалтер и начальник производства.</div>';
  else if(c.status==="ready")h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Просчёт готов, правка закрыта. Чтобы поправить, нажмите «↩ В черновик».</div>';
  h+=ls.map(function(x){return lineHtml(x,ed)}).join("")+sumHtml(summary(ls));box.innerHTML=h}
window.kpRender=kpRender;
function say(t,ok){KP.msg='<span style="color:'+(ok?"var(--green,#2f855a)":"var(--red)")+'">'+E(t)+"</span>"}
function strip(){var out={v:1,lines:{}};var keys=lines().map(function(x){return x.key});keys.forEach(function(k){if(KP.data.lines[k])out.lines[k]=KP.data.lines[k]});return out}
async function save(status,withData){if(KP.busy)return;KP.busy=true;var ok=false;try{var r=await rpc("erp_kto_save",{p_calc:KP.id,p_data:withData?strip():null,p_status:status||null,p_seen:KP.seen});KP.seen=r.updated_at;KP.dirty=false;ok=true;
    say(status==="ready"?"Просчёт "+r.num+" готов.":status==="draft"?"Просчёт "+r.num+" снова черновик, можно править.":"Сохранено.",true)}catch(e){say(e.message||String(e),false)}
  KP.busy=false;var keep=KP.data;await kqLoad(true);if(!ok)KP.data=keep;else{var c=calc();KP.data=clone(c&&c.data&&c.data.lines?c.data:keep)}if(TP.view==="kp")tpRender()}
window.kpSave=function(){return save(null,true)};
window.kpReady=function(){var s=summary(lines());if(s.issues.length&&!confirm("Есть детали без размера или толщины:\n"+s.issues.slice(0,8).join("\n")+"\n\nВсё равно отметить «готов»?"))return;return save("ready",true)};
window.kpDraft=function(){return save("draft",false)};
window.kpBack=function(){if(KP.dirty&&!confirm("Есть несохранённые изменения. Выйти без сохранения?"))return;KP.dirty=false;KQ.open[KP.id]=true;kqShow("kc")};

/* этап 3: печать листа и задание цеху */
var SHOPS=[{login:"aska",name:"Цех Аскара (Абдрахманов Аскар)"},{login:"alimov",name:"Цех Алимова Шынгыса"}];window.KTO_SHOPS=SHOPS;
function shopName(l){var s=SHOPS.filter(function(x){return x.login===l})[0];return s?s.name:(l||"")}
function dmy(ts){if(!ts)return"";var d=new Date(new Date(ts).getTime()+5*3600e3).toISOString();return d.slice(8,10)+"."+d.slice(5,7)+"."+d.slice(0,4)+" "+d.slice(11,16)}
function shopBar(c){var h="";
  if(c.status==="sent"||c.status==="accepted")h+='<div id="kp-shop" style="margin:-4px 0 10px;padding:8px 10px;border-radius:8px;background:var(--bg3);font-size:13px">🏭 Отдан: <b>'+E(shopName(c.workshop))+"</b> · "+E(c.sent_by||"")+" "+dmy(c.sent_at)+(c.status==="accepted"?' · <span style="color:var(--green,#2f855a)">✅ принял '+E(c.accepted_by||"")+" "+dmy(c.accepted_at)+"</span>":' · <span style="color:var(--amber,#b7791f)">ждёт, когда цех примет</span>')+
    (KQ.can&&c.status==="sent"?' <button class="btn btn-ghost btn-sm" id="kp-unsend" onclick="kpUnsend()">↩ Забрать из цеха</button>':"")+"</div>";
  else if(c.status==="ready"&&KQ.can)h+='<div id="kp-shop" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:-4px 0 10px;padding:8px 10px;border-radius:8px;background:var(--bg3);font-size:13px">🏭 Отдать задание: <select id="kp-shop-to" style="font-size:13px">'+SHOPS.map(function(s){return'<option value="'+s.login+'">'+E(s.name)+"</option>"}).join("")+'</select><input id="kp-shop-note" placeholder="Комментарий цеху (необязательно)" style="width:240px;font-size:13px"><button class="btn btn-primary btn-sm" id="kp-send" onclick="kpSend()"'+(KP.busy?" disabled":"")+'>🏭 Отдать в цех</button><span style="font-size:12px;color:var(--text3)">цеху придёт уведомление (и в Telegram, если подключён)</span></div>';
  return h}
function sheetHtml(c){var ls=lines(),s=summary(ls);var st='style="border:1px solid #999;padding:3px 6px;font-size:12px"';
  function tb(head,rows){return'<table style="border-collapse:collapse;width:100%;margin:4px 0 10px"><tr>'+head.map(function(x){return"<th "+st+">"+x+"</th>"}).join("")+"</tr>"+rows.map(function(r){return"<tr>"+r.map(function(x){return"<td "+st+">"+x+"</td>"}).join("")+"</tr>"}).join("")+"</table>"}
  var h='<h2 style="margin:0 0 4px;font-size:18px">Задание КТО '+E(c.num)+"</h2>"+'<div style="font-size:12px;margin-bottom:8px">Конструктор: '+E(c.designer||"")+" · составлено "+dmy(c.created_at)+(c.workshop?" · цех: <b>"+E(shopName(c.workshop))+"</b>":"")+" · статус: "+E(ST3[c.status]||c.status)+(c.status==="draft"?" <b>(ЧЕРНОВИК — не для цеха)</b>":"")+"</div>";
  if(c.data&&c.data.note)h+='<div style="font-size:12px;margin-bottom:6px">Комментарий: '+E(c.data.note)+"</div>";
  h+='<div style="font-weight:600;font-size:13px">Позиции</div>'+tb(["Заказ","Клиент","Поз.","Изделие","Шт","Срок"],ls.map(function(x){var o=x.o||{};var sh=o.deliveryDate||o.date||"";return[E(x.l.order_num),E(o.salonClientName||o.customer||""),String(x.l.item_idx+1),E(x.name),String(x.qty),E(sh)]}));
  h+='<div style="font-weight:600;font-size:13px">Фасады</div>'+(s.fac.length?tb(["Заказ","Изделие","Фасад","X × Y","Шт","Заполнение"],s.fac.map(function(f){return[E(f.tag),E(f.name),E(f.part),f.x+" × "+f.y,String(f.qty),E(f.fill)]})):"<div>нет</div>");
  var pr=[];Object.keys(s.planks).sort().forEach(function(g){var G=s.planks[g];Object.keys(G.rows).map(Number).sort(function(a,b){return b-a}).forEach(function(len){var r=G.rows[len];pr.push([E(G.thk),String(G.wid),String(len),String(r.qty),E(Object.keys(r.src).join(", "))])})});
  h+='<div style="font-weight:600;font-size:13px">Детали: планки МДФ</div>'+(pr.length?tb(["МДФ, мм","Ширина","Длина","Шт","Заказы"],pr):"<div>нет</div>");
  ["mdf","glass"].forEach(function(m){var rr=[];Object.keys(s.sheets).filter(function(g){return s.sheets[g].mat===m}).sort().forEach(function(g){var S=s.sheets[g];Object.keys(S.rows).sort().forEach(function(kk){var r=S.rows[kk];rr.push([E(S.thk)+" мм",r.a+" × "+r.b,String(r.qty),E(Object.keys(r.src).join(", "))])})});
    h+='<div style="font-weight:600;font-size:13px">'+(m==="mdf"?"Детали: филёнки и детали МДФ":"Стёкла")+"</div>"+(rr.length?tb(["Толщина","Размер","Шт","Заказы"],rr):"<div>нет</div>")});
  if(s.issues.length)h+='<div style="font-size:12px;color:#b00">⚠ '+s.issues.map(E).join("<br>⚠ ")+"</div>";
  h+='<div style="margin-top:18px;font-size:13px;display:flex;gap:40px"><div>Выдал (КТО): ____________________</div><div>Принял (цех): ____________________</div></div>';
  return h}
window.kpSheetHtml=function(){var c=calc();return c?sheetHtml(c):""};
function printNow(c){var w=window.open("","_blank");if(!w){alert("Браузер не дал открыть окно печати. Разрешите всплывающие окна для сайта.");return}
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+E(c.num)+'</title><style>body{font-family:Arial,sans-serif;margin:14mm}@page{size:A4;margin:10mm}th{background:#eee}</style></head><body>'+sheetHtml(c)+"</body></html>");w.document.close();try{w.focus();w.print()}catch(e){}}
window.kpPrint=function(){var c=calc();if(!c)return;if(KP.dirty&&!confirm("Есть несохранённые изменения. Печатать то, что на экране?"))return;printNow(c)};
window.kpSend=async function(){var c=calc();if(!c||KP.busy)return;var to=(document.getElementById("kp-shop-to")||{}).value,note=((document.getElementById("kp-shop-note")||{}).value||"").trim();
  if(!confirm("Отдать задание "+c.num+" — "+shopName(to)+"? Цеху придёт уведомление."))return;KP.busy=true;
  try{var r=await rpc("erp_kto_send",{p_calc:c.id,p_to:to,p_note:note||null});say("Задание "+r.num+" отдано: "+shopName(to)+". Уведомление отправлено.",true)}catch(e){say(e.message||String(e),false)}
  KP.busy=false;await kqLoad(true);if(TP.view==="kp")tpRender()};
window.kpUnsend=async function(){var c=calc();if(!c||KP.busy)return;if(!confirm("Забрать задание "+c.num+" из цеха? Оно снова станет «Готов», уведомление цеху закроется."))return;KP.busy=true;
  try{var r=await rpc("erp_kto_unsend",{p_calc:c.id});say("Задание "+r.num+" забрано из цеха.",true)}catch(e){say(e.message||String(e),false)}
  KP.busy=false;await kqLoad(true);if(TP.view==="kp")tpRender()};
/* окно задания для цеха (из 📬 или по ссылке): смотреть, печатать, «✅ Принял» */
function me(){return String(window._currentUser||"").toLowerCase()}
function ensureModal(){var m=document.getElementById("kqTaskModal");if(m)return m;m=document.createElement("div");m.className="modal-overlay";m.id="kqTaskModal";
  m.innerHTML='<div class="modal" style="max-width:980px;width:96vw"><div class="modal-header"><div class="modal-title" id="kqt-title">🧮 Задание КТО</div><button class="modal-close" onclick="closeModal(\'kqTaskModal\')">✕</button></div><div class="modal-body" id="kqt-body" style="max-height:calc(100vh - 140px);overflow:auto"></div></div>';document.body.appendChild(m);return m}
function taskRender(){var b=document.getElementById("kqt-body");if(!b)return;var c=calc();if(!c){b.innerHTML='<div style="padding:12px">Задание не найдено или отменено.</div>';return}
  document.getElementById("kqt-title").textContent="🧮 Задание КТО "+c.num;
  var mine=me()===String(c.workshop||"").toLowerCase()||["director","accountant","darhan"].indexOf(me())>=0;
  var bar='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'+(c.status==="sent"&&mine?'<button class="btn btn-primary btn-sm" id="kqt-accept" onclick="kqTaskAccept()">✅ Принял задание</button>':"")+(c.status==="accepted"?'<span style="color:var(--green,#2f855a);font-size:13px">✅ Принял '+E(c.accepted_by||"")+" "+dmy(c.accepted_at)+"</span>":"")+'<button class="btn btn-ghost btn-sm" onclick="kqTaskPrint()">🖨 Печать</button></div>';
  b.innerHTML=(KP.msg?'<div id="kqt-msg" style="margin-bottom:8px;font-size:13px">'+KP.msg+"</div>":"")+bar+'<div id="kqt-sheet">'+sheetHtml(c)+"</div>"}
window.kqTaskOpen=async function(id){KP.msg="";var m=ensureModal();document.getElementById("kqt-body").innerHTML='<div style="padding:16px;color:var(--text3)">Загрузка…</div>';if(typeof openModal==="function")openModal("kqTaskModal");else m.classList.add("open");
  try{await kqLoad(true)}catch(e){}await prep(id);taskRender()};
window.kqTaskPrint=function(){var c=calc();if(c)printNow(c)};
window.kqTaskAccept=async function(){var c=calc();if(!c||KP.busy)return;KP.busy=true;
  try{var r=await rpc("erp_kto_accept",{p_calc:c.id});say("Задание "+r.num+" принято. КТО получил уведомление.",true)}catch(e){say(e.message||String(e),false)}
  KP.busy=false;await kqLoad(true);taskRender();try{if(typeof ntRefresh==="function")ntRefresh()}catch(e){}};
})();
