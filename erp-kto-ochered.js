/* kq: «📥 Очередь КТО» и «🧮 Просчёты» в Техподготовке (этап 1, 28.12.2026).
   Очередь = корпусные позиции Рабочего листа (витрины, комоды, шкафы, консоли, кухни, другая корпусная), которые КТО ещё не взял.
   КТО отмечает позиции из разных заказов → «Взять в просчёт» (КР-NNNN) или «КТО не нужен / уже сделано».
   Пишут только функции базы erp_kto_take / erp_kto_skip / erp_kto_release / erp_kto_drop. */
(function(){
var KQ={loaded:false,loading:false,err:"",notable:false,can:false,wb:[],lines:[],calcs:[],sel:new Set(),open:{},busy:false,msg:"",
  f:{days:"14",std:"all",q:"",showTaken:false,kinds:{vit:1,kom:1,shk:1,kon:1,kuh:1,oth:1}}};
window.KQ=KQ;
var KINDS=[["vit","Витрины",/витрин/i],["kom","Комоды",/комод/i],["shk","Шкафы",/шкаф|гардероб|гордероб|пенал/i],["kon","Консоли",/консол/i],["kuh","Кухни",/кухн/i],["oth","Другая корпусная",null]];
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
function kindOf(it){var n=String(it&&it.name||""),c=String(it&&it.category||"");if(/реставрац/i.test(n)||/реставрац|услуг/i.test(c))return"";if(it&&it.attributes&&it.attributes._rest_of)return"";for(var i=0;i<KINDS.length-1;i++)if(KINDS[i][2].test(n))return KINDS[i][0];if(/корпус/i.test(c))return"oth";return""}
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
function setView(v){["board","table","kq","kc"].forEach(function(x){var b=document.getElementById("tp-v-"+x);if(b)b.classList.toggle("btn-primary",TP.view===x)});var fq=document.getElementById("tp-f-q");if(fq&&fq.parentElement)fq.parentElement.style.display=(v==="kq"||v==="kc")?"none":""}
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
  var h='<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><span style="font-size:13px;color:var(--text3)">Просчёты КТО: позиции из разных заказов в одном просчёте. Сам расчёт фасадов, деталей и стёкол добавится следующим этапом.</span><span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="kqRefresh()">↻ Обновить</button></div>';
  if(KQ.msg)h+='<div id="kq-msg" style="margin-bottom:8px;font-size:13px">'+KQ.msg+"</div>";
  if(!KQ.calcs.length){box.innerHTML=h+'<div class="card" style="padding:18px;color:var(--text3)">Просчётов пока нет. Отметьте позиции в «📥 Очередь КТО» и нажмите «🧮 Взять в новый просчёт».</div>';return}
  h+='<div class="card" style="padding:0;overflow:auto"><table class="data-table" id="kq-calcs"><thead><tr><th>№</th><th>Дата</th><th>Конструктор</th><th>Позиций</th><th>Заказы</th><th>Статус</th></tr></thead><tbody>'+
    KQ.calcs.map(function(c){var ls=(lm[c.id]||[]).slice().sort(function(a,b){return String(a.order_num).localeCompare(String(b.order_num))||a.item_idx-b.item_idx});var ords=[];ls.forEach(function(l){if(ords.indexOf(l.order_num)<0)ords.push(l.order_num)});var op=!!KQ.open[c.id];
      var r='<tr style="cursor:pointer" data-calc="'+c.id+'" onclick="kqToggle('+c.id+')"><td><b>'+(op?"▾ ":"▸ ")+E(c.num)+"</b></td><td>"+dmy(almatyIso(c.created_at))+"</td><td>"+E(c.designer||"")+"</td><td>"+ls.length+'</td><td style="font-size:12px">'+E(ords.join(", "))+'</td><td><span class="badge '+(c.status==="draft"?"badge-amber":"badge-green")+'">'+E(ST[c.status]||c.status)+"</span></td></tr>";
      if(op){var dr=c.status==="draft"&&KQ.can;r+='<tr class="kq-det" data-calc-det="'+c.id+'"><td colspan="6" style="background:var(--bg3)"><table class="data-table" style="margin:4px 0"><thead><tr><th>Заказ</th><th>Поз.</th><th>Изделие</th><th>Кол-во</th><th>Срок</th>'+(dr?"<th></th>":"")+"</tr></thead><tbody>"+
        ls.map(function(l){var o=oi.get(l.order_num),it=o&&(o.items||[])[l.item_idx];return"<tr><td>"+E(l.order_num)+'<div style="font-size:11px;color:var(--text3)">'+E(o?(o.salonClientName||o.customer||""):"")+"</div></td><td>"+(l.item_idx+1)+"</td><td>"+E(it&&it.name||l.item_name||"")+"</td><td>"+E(it?it.qty||1:l.qty||"")+"</td><td>"+dmy(o?shipIso(o):"")+"</td>"+(dr?'<td><button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();kqRelease(['+l.id+'])" title="Убрать из просчёта, позиция вернётся в очередь">↩ в очередь</button></td>':"")+"</tr>"}).join("")+"</tbody></table>"+
        '<div style="font-size:12px;color:var(--text3);margin:4px 0">Взял: '+E(c.created_by||"")+" · "+dmy(almatyIso(c.created_at))+(c.note?" · "+E(c.note):"")+"</div>"+
        (dr?'<button class="btn btn-ghost btn-sm" onclick="event.stopPropagation();kqDrop('+c.id+')">✕ Отменить просчёт (позиции вернутся в очередь)</button>':"")+"</td></tr>"}
      return r}).join("")+"</tbody></table></div>";
  box.innerHTML=h}
function kqRender(){var box=document.getElementById("tp-body");if(!box)return;setView(TP.view);var cnt=document.getElementById("tp-count");if(cnt)cnt.textContent="";
  if(!KQ.loaded&&!KQ.err&&!KQ.notable){box.innerHTML='<div style="padding:24px;color:var(--text3)">Загрузка очереди…</div>';kqLoad().then(function(){if(TP.view==="kq"||TP.view==="kc")kqRender();updBtn()});return}
  if(KQ.notable){box.innerHTML='<div class="card" style="padding:18px;font-size:14px">Очередь КТО ещё не включена в базе (скрипт <b>1_vnesti.sql</b> из папки «kto-ochered»). Остальная Техподготовка работает как раньше.</div>';return}
  if(KQ.err){box.innerHTML='<div class="card" style="padding:18px;color:var(--red)">Не удалось загрузить очередь: '+E(KQ.err)+' <button class="btn btn-ghost btn-sm" onclick="kqRefresh()">Повторить</button></div>';return}
  if(TP.view==="kc")renderCalcs(box);else renderQueue(box);updBtn()}
window.kqRerender=function(){if(TP.view==="kq"||TP.view==="kc")kqRender()};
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
function install(){var o=window.tpRender;if(typeof o!=="function"||o._kq)return;var w=function(){if(typeof TP!=="undefined"&&(TP.view==="kq"||TP.view==="kc"))return kqRender();setView(TP.view);var res=o.apply(this,arguments);if(!KQ.loaded&&!KQ.loading){if(typeof ordersData!=="undefined"&&ordersData.length)kqLoad().then(updBtn)}else updBtn();return res};w._kq=1;window.tpRender=w}
install();if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install);
})();
