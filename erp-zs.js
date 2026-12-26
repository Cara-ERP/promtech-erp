/* zs: ПФ этап 1 «📦 Заказы на склад» — заказ на склад полуфабрикатов и привязка к нему строк журнала выработки и расчёта бригады */
(function(){
var ZS={list:[],prog:{},loaded:false,loading:null,filter:"open",q:"",sel:null,nm:null};
var BOSS=["darhan","demesinov","director","accountant"];
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function me(){return String(window._currentUser||"").toLowerCase()}
function isBoss(){return BOSS.indexOf(me())>=0}
function n(v){v=parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(v)?v:0}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function today(){var d=new Date(Date.now()+5*3600e3);return d.toISOString().slice(0,10)}
function dmy(d){return d?String(d).slice(0,10).split("-").reverse().join("."):""}
function nk(t){return String(t||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
function WM(){try{return typeof _wsMeta!=="undefined"&&_wsMeta||{}}catch(e){return{}}}
function wsList(){var m=WM();return Object.keys(m).map(function(k){return{id:k,name:m[k].name||k,sort:m[k].sort||0}}).sort(function(a,b){return a.sort-b.sort})}
function wsN(id){return id?(typeof wsName==="function"?wsName(id):id):""}
async function rpc(name,body){var res=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+name,{method:"POST",headers:Object.assign({},sbHeaders),body:JSON.stringify(body||{})});if(!res.ok)throw new Error(res.status+" "+res.statusText);return res.json()}
async function load(force){
  if(ZS.loaded&&!force)return;
  if(ZS.loading&&!force)return ZS.loading;
  ZS.loading=(async function(){
    try{ZS.list=await sbFetch("erp_stock_orders","select=*&order=id.desc")||[]}catch(e){ZS.list=[];ZS.err="Не удалось прочитать заказы на склад: "+e.message}
    ZS.prog={};
    try{(await rpc("erp_zs_progress",{p_nums:null})||[]).forEach(function(p){(ZS.prog[p.num]||(ZS.prog[p.num]=[])).push(p)})}catch(e){}
    if(typeof wsLoadWorkshops==="function"&&!Object.keys(WM()).length){try{await wsLoadWorkshops()}catch(e){}}
    ZS.loaded=true;ZS.loading=null;
  })();
  return ZS.loading;
}
function byNum(num){return ZS.list.find(function(z){return z.num===num})}
function openList(){return ZS.list.filter(function(z){return z.status==="open"})}
/* сделано по ЗС по операциям; skipId — не считать журнал (он сейчас открыт и считается отдельно) */
function doneByOp(num,skip){var o={};(ZS.prog[num]||[]).forEach(function(p){if(skip&&skip(p))return;o[p.op]=(o[p.op]||0)+(+p.qty||0)});return o}
function progText(z,skip,extra){var o=doneByOp(z.num,skip);if(extra)Object.keys(extra).forEach(function(k){o[k]=(o[k]||0)+extra[k]});var ks=Object.keys(o);if(!ks.length)return'<span style="color:var(--text3)">ещё не начат</span>';return ks.map(function(k){var v=o[k],over=v>+z.qty;return'<div style="white-space:nowrap'+(over?";color:var(--red)":v>=+z.qty?";color:var(--green)":"")+'">'+E(k)+": <b>"+fq(v)+"</b> из "+fq(z.qty)+(over?" ⚠ больше заказа":"")+"</div>"}).join("")}
function stBadge(z){if(z.status==="done")return'<span class="badge badge-green">Выполнен</span>';if(z.status==="cancelled")return'<span class="badge" style="background:rgba(127,127,127,.15)">Отменён</span>';var late=z.due&&z.due<today();return'<span class="badge '+(late?"badge-red":"badge-amber")+'">'+(late?"Просрочен":"Открыт")+"</span>"}

/* ---------- окно «Заказы на склад» ---------- */
function ov(){var o=document.getElementById("zs-ov");if(o)return o;o=document.createElement("div");o.id="zs-ov";o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:24px 8px;overflow:auto";o.innerHTML='<div id="zs-box" style="background:var(--surface,#fff);color:var(--text);border-radius:12px;max-width:1100px;width:100%;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.3)"></div>';o.addEventListener("click",function(e){if(e.target===o)zsClose()});document.body.appendChild(o);return o}
window.zsClose=function(){var o=document.getElementById("zs-ov");if(o)o.remove();ZS.sel=null;ZS.nm=null};
window.zsOpen=async function(num){ov();document.getElementById("zs-box").innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';await load(true);if(num)ZS.sel=num;render()};
function head(t){return'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">'+t+'</div><button class="btn btn-ghost btn-sm" onclick="zsClose()">✕</button></div>'}
function render(){
  var box=document.getElementById("zs-box");if(!box)return;
  if(ZS.nm){box.innerHTML=formHtml();return}
  if(ZS.sel){var z=byNum(ZS.sel);if(z){box.innerHTML=cardHtml(z);return}ZS.sel=null}
  var q=nk(ZS.q),rows=ZS.list.filter(function(z){return(ZS.filter==="all"||z.status==="open")&&(!q||nk(z.num+" "+z.item_name+" "+wsN(z.workshop)+" "+(z.created_name||"")+" "+(z.basis||"")).indexOf(q)>=0)});
  var h=head("📦 Заказы на склад (полуфабрикаты)");
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Заказ на склад говорит цеху, что и сколько сделать на склад. В журнале выработки и в расчёте бригады строку без заказа покупателя привязывают к заказу на склад, иначе нужна причина. Так видно, что работа шла по заказу.</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><select id="zs-f" style="width:auto" onchange="zsSet(\'filter\',this.value)"><option value="open"'+(ZS.filter==="open"?" selected":"")+'>Открытые</option><option value="all"'+(ZS.filter==="all"?" selected":"")+'>Все</option></select><input id="zs-q" type="search" placeholder="🔍 ПФ, номер, цех" value="'+E(ZS.q)+'" style="width:220px" oninput="zsSet(\'q\',this.value,1)">'+(isBoss()?'<button class="btn btn-primary btn-sm" onclick="zsNew()">＋ Новый заказ на склад</button>':'<span style="font-size:12px;color:var(--text3)">Открывают: начальник производства, Демесинов, директор, гл. бухгалтер</span>')+'<button class="btn btn-ghost btn-sm" onclick="zsNoOrderOpen()">⚠ Работа без заказа</button><button class="btn btn-ghost btn-sm" onclick="zsCatOpen()" title="Одно название на каждый полуфабрикат и его синонимы">📚 Каталог ПФ</button><button class="btn btn-ghost btn-sm" onclick="zsChainOpen()" title="Где на следующем этапе больше, чем сделано на предыдущем">🔗 Цепочка ПФ</button></div>';
  if(ZS.err)h+='<div style="color:var(--red);font-size:12px;margin-bottom:6px">'+E(ZS.err)+"</div>";
  h+='<div style="overflow:auto"><table class="data-table" style="min-width:820px;font-size:13px"><thead><tr><th>№</th><th>Полуфабрикат</th><th style="text-align:right">Заказано</th><th>Сделано по этапам</th><th>Срок</th><th>Цех</th><th>Открыл</th><th>Статус</th></tr></thead><tbody>';
  h+=rows.length?rows.map(function(z){return'<tr style="cursor:pointer" onclick="zsSel(\''+E(z.num)+'\')"><td><b>'+E(z.num)+"</b></td><td>"+E(z.item_name)+(z.basis?'<div style="font-size:11px;color:var(--text3)">'+E(z.basis)+"</div>":"")+'</td><td style="text-align:right">'+fq(z.qty)+" "+E(z.unit)+"</td><td style=\"font-size:12px\">"+progText(z)+"</td><td>"+dmy(z.due)+"</td><td>"+E(wsN(z.workshop))+'</td><td style="font-size:12px">'+E(z.created_name||"")+'<div style="color:var(--text3)">'+dmy(z.created_at)+"</div></td><td>"+stBadge(z)+"</td></tr>"}).join(""):'<tr><td colspan="8" style="text-align:center;color:var(--text3);padding:16px">'+(ZS.list.length?"Ничего не найдено.":"Заказов на склад ещё нет."+(isBoss()?" Нажмите «＋ Новый заказ на склад».":""))+"</td></tr>";
  h+="</tbody></table></div>";
  box.innerHTML=h;
}
var _qT=0;
window.zsSet=function(k,v,deb){ZS[k]=v;if(deb){clearTimeout(_qT);_qT=setTimeout(function(){render();var q=document.getElementById("zs-q");if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},250)}else render()};
window.zsSel=function(num){ZS.sel=num;render()};
window.zsBack=function(){ZS.sel=null;ZS.nm=null;render()};
function cardHtml(z){
  var h=head("📦 "+E(z.num)+" · "+E(z.item_name));
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin-bottom:10px;font-size:13px"><div>Заказано: <b>'+fq(z.qty)+" "+E(z.unit)+"</b></div><div>Срок: <b>"+(dmy(z.due)||"—")+"</b></div><div>Цех: <b>"+E(wsN(z.workshop)||"—")+"</b></div><div>Статус: "+stBadge(z)+"</div><div>Открыл: "+E(z.created_name||"")+" "+dmy(z.created_at)+"</div>"+(z.closed_by?"<div>"+(z.status==="cancelled"?"Отменил":"Закрыл")+": "+E(z.closed_by)+" "+dmy(z.closed_at)+"</div>":"")+"</div>";
  if(z.basis||z.note)h+='<div style="font-size:12px;margin-bottom:8px">'+(z.basis?"Основание: "+E(z.basis)+"<br>":"")+(z.note?"Примечание: "+E(z.note):"")+"</div>";
  h+='<div style="font-weight:600;margin:6px 0 4px">Сделано по этапам</div><div style="font-size:13px;margin-bottom:8px">'+progText(z)+"</div>"+(window.zsChainNote?zsChainNote(z):"")+(window.zsStockNote?zsStockNote(z):"");
  var pr=(ZS.prog[z.num]||[]).slice().sort(function(a,b){return String(a.period).localeCompare(String(b.period))||String(a.op).localeCompare(String(b.op))});
  h+='<table class="data-table" style="font-size:12px"><thead><tr><th>Месяц</th><th>Кто</th><th>Этап</th><th style="text-align:right">Кол-во</th><th>Журнал</th></tr></thead><tbody>'+(pr.length?pr.map(function(p){return"<tr><td>"+E(p.period)+"</td><td>"+(p.src==="b"?"👥 ":"")+E(p.who)+"</td><td>"+E(p.op)+'</td><td style="text-align:right">'+fq(p.qty)+"</td><td>"+(p.posted?'<span class="badge badge-green">проведено</span>':'<span class="badge badge-amber">черновик</span>')+"</td></tr>"}).join(""):'<tr><td colspan="5" style="color:var(--text3);text-align:center">Строк журналов по этому заказу пока нет.</td></tr>')+"</tbody></table>";
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn btn-ghost btn-sm" onclick="zsBack()">← Все заказы на склад</button>';
  if(isBoss()){
    if(z.status==="open")h+='<button class="btn btn-ghost btn-sm" onclick="zsEdit(\''+E(z.num)+'\')">✏ Изменить</button><button class="btn btn-primary btn-sm" onclick="zsStatus(\''+E(z.num)+'\',\'done\')">✅ Выполнен</button><button class="btn btn-ghost btn-sm" style="color:var(--red)" onclick="zsStatus(\''+E(z.num)+'\',\'cancelled\')">Отменить</button>';
    else h+='<button class="btn btn-ghost btn-sm" onclick="zsStatus(\''+E(z.num)+'\',\'open\')">↩ Открыть снова</button>';
  }
  h+='<button class="btn btn-ghost btn-sm" onclick="zsPrint(\''+E(z.num)+'\')">🖨 Печать</button></div>';
  return h;
}
function itemNames(){var s={};try{(typeof srRateNames==="function"?srRateNames():[]).forEach(function(x){s[x]=1})}catch(e){}((typeof warehouseData!=="undefined"&&warehouseData)||[]).forEach(function(w){if(w.warehouse_id==="wh_semi")s[w.name]=1});ZS.list.forEach(function(z){s[z.item_name]=1});return Object.keys(s).sort()}
function formHtml(){
  var f=ZS.nm,ed=!!f.num,mine=me()==="demesinov";
  var h=head(ed?"✏ "+E(f.num)+" · изменить":"＋ Новый заказ на склад");
  var ws=wsList(),wsel=f.workshop||(ed?"":mine?"cut":"");
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-size:13px">';
  h+='<label>Полуфабрикат<input id="zs-item" list="zs-items" type="text" value="'+E(f.item_name||"")+'" placeholder="напр. Каркас стула Verona" style="width:100%"></label><datalist id="zs-items">'+itemNames().map(function(x){return'<option value="'+E(x)+'">'}).join("")+"</datalist>";
  h+='<label>Количество<div style="display:flex;gap:6px"><input id="zs-qty" type="text" inputmode="decimal" value="'+E(f.qty||"")+'" style="flex:1"><input id="zs-unit" type="text" value="'+E(f.unit||"шт")+'" style="width:60px"></div></label>';
  h+='<label>Срок<input id="zs-due" type="date" value="'+E(f.due||"")+'" style="width:100%"></label>';
  h+='<label>Цех<select id="zs-ws" style="width:100%"><option value="">—</option>'+ws.map(function(w){return'<option value="'+E(w.id)+'"'+(w.id===wsel?" selected":"")+">"+E(w.name)+"</option>"}).join("")+"</select></label>";
  h+='<label>Основание<input id="zs-basis" list="zs-basis-l" type="text" value="'+E(f.basis||"")+'" placeholder="на склад по норме / под заказ НФНФ-…" style="width:100%"></label><datalist id="zs-basis-l"><option value="Запас на склад по норме"><option value="Под заказ покупателя"><option value="По заданию начальника производства"></datalist>';
  h+='<label>Примечание<input id="zs-note" type="text" value="'+E(f.note||"")+'" style="width:100%"></label></div>';
  h+='<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" onclick="zsSave()">💾 '+(ed?"Сохранить":"Открыть заказ")+'</button><button class="btn btn-ghost" onclick="zsBack()">Отмена</button></div>';
  return h;
}
window.zsNew=function(){if(!isBoss())return;ZS.nm={unit:"шт"};render();setTimeout(function(){var i=document.getElementById("zs-item");if(i)i.focus()},30)};
window.zsEdit=function(num){var z=byNum(num);if(!z||!isBoss())return;ZS.nm=Object.assign({},z);render()};
window.zsSave=async function(){
  var g=function(id){return(document.getElementById(id)||{}).value||""};
  var body={item_name:(window.zsCanon?zsCanon(g("zs-item")):g("zs-item").trim()),qty:n(g("zs-qty")),unit:g("zs-unit").trim()||"шт",due:g("zs-due")||null,workshop:g("zs-ws")||null,basis:g("zs-basis").trim()||null,note:g("zs-note").trim()||null};
  if(!body.item_name){alert("Впишите полуфабрикат.");return}
  if(!(body.qty>0)){alert("Количество должно быть больше нуля.");return}
  try{var num;if(ZS.nm.num){await sbPatch("erp_stock_orders","id=eq."+ZS.nm.id,body);num=ZS.nm.num}else{var r=await sbInsert("erp_stock_orders",body);num=(Array.isArray(r)?r[0]:r||{}).num}
    ZS.nm=null;await load(true);ZS.sel=num||null;render();if(typeof brdToast==="function")brdToast("✓ Заказ на склад "+(num||"")+" сохранён")}
  catch(e){alert("Не удалось сохранить заказ на склад: "+e.message+(/403|401|42501/.test(e.message)?"\nОткрывать заказы на склад могут начальник производства, Демесинов, директор и гл. бухгалтер.":""))}
};
window.zsStatus=async function(num,st){var z=byNum(num);if(!z)return;
  var txt={done:"Отметить "+num+" выполненным?",cancelled:"Отменить "+num+"? Строки журналов, привязанные к нему, останутся.",open:"Открыть "+num+" снова?"}[st];
  if(!confirm(txt))return;
  try{await sbPatch("erp_stock_orders","id=eq."+z.id,{status:st});await load(true);render()}catch(e){alert("Не удалось: "+e.message)}};
window.zsPrint=function(num){var z=byNum(num);if(!z)return;var w=window.open("","_blank");if(!w)return;
  w.document.write('<html><head><meta charset="utf-8"><title>'+E(z.num)+'</title><style>body{font-family:Arial;font-size:14px;padding:20px}td,th{border:1px solid #999;padding:6px 8px}table{border-collapse:collapse;width:100%;margin-top:10px}</style></head><body><h2>Заказ на склад '+E(z.num)+"</h2><p><b>"+E(z.item_name)+"</b> — "+fq(z.qty)+" "+E(z.unit)+"<br>Срок: "+(dmy(z.due)||"—")+" · Цех: "+E(wsN(z.workshop)||"—")+"<br>Открыл: "+E(z.created_name||"")+" "+dmy(z.created_at)+(z.basis?"<br>Основание: "+E(z.basis):"")+(z.note?"<br>Примечание: "+E(z.note):"")+'</p><table><tr><th>Дата</th><th>Этап</th><th>Кто делал</th><th>Кол-во</th><th>Подпись</th></tr>'+"<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>".repeat(10)+"</table></body></html>");w.document.close();w.print()};

/* ---------- журнал выработки: ячейка «Заказ» у строки без заказа покупателя ---------- */
window.zsCell=function(j,i,posted){
  if(!ZS.loaded){load().then(function(){try{if(document.getElementById("ej-body"))ejRender()}catch(e){}})}
  var z=j.zs?byNum(j.zs):null;
  if(posted)return j.zs?'<span title="заказ на склад">📦 <b>'+E(j.zs)+"</b></span>":'<span style="color:var(--text3)">без заказа</span>'+(j.why?'<div style="font-size:11px;color:var(--text3)">'+E(j.why)+"</div>":"");
  var ops=openList();if(z&&ops.indexOf(z)<0)ops=[z].concat(ops);if(j.zs&&!z)ops=[{num:j.zs,item_name:"?",qty:0}].concat(ops);
  var k=nk(j.item);ops=ops.slice().sort(function(a,b){return(nk(b.item_name)===k)-(nk(a.item_name)===k)});
  var h='<select style="font-size:12px;width:150px'+(!j.zs&&!String(j.why||"").trim()?";border-color:var(--red)":"")+'" onchange="zsPickLine('+i+',this.value)"><option value="">без заказа…</option>'+ops.map(function(o){return'<option value="'+E(o.num)+'"'+(o.num===j.zs?" selected":"")+">📦 "+E(o.num)+" · "+E(o.item_name)+"</option>"}).join("")+"</select>";
  if(!j.zs)h+='<input type="text" value="'+E(j.why||"")+'" placeholder="причина: почему без заказа" style="width:150px;font-size:11px;margin-top:2px;display:block'+(!String(j.why||"").trim()?";border-color:var(--red)":"")+'" onchange="zsWhy('+i+',this.value)">';
  else if(z){var other=doneByOp(z.num,function(p){return p.src==="j"&&_ej.rec&&p.who===_ej.rec.emp_name&&p.period===_ej.rec.period}),op=ejOp(_ej.rec,j),here=(_ej.rec.jobs||[]).filter(function(x){return x.zs===z.num&&ejOp(_ej.rec,x)===op}).reduce(function(a,x){return a+n(x.qty)},0),tot=(other[op]||0)+here;h+='<div style="font-size:11px;margin-top:2px;color:'+(tot>+z.qty?"var(--red)":"var(--text3)")+'">«'+E(op)+"»: "+fq(tot)+" из "+fq(z.qty)+(tot>+z.qty?" ⚠ больше заказа":"")+"</div>"}
  return h;
};
window.zsPickLine=function(i,v){var r=_ej.rec;if(!r||r.status==="posted")return;var j=r.jobs[i];if(!j)return;if(v){j.zs=v;delete j.why;var z=byNum(v);if(z&&!String(j.item||"").trim()){j.item=z.item_name;try{var rt=ejRateFor(r,j);if(rt!=null){j.rate=rt;j.rateAuto=true}}catch(e){}}}else delete j.zs;j.noStage=true;ejMarkDirty();ejRender()};
window.zsWhy=function(i,v){var r=_ej.rec;if(!r||r.status==="posted")return;var j=r.jobs[i];if(!j)return;v=String(v||"").trim();if(v)j.why=v;else delete j.why;ejMarkDirty();ejRender()};
/* «＋ По заказу на склад»: строка с ПФ из заказа и остатком по этапу журнала */
window.zsAddLine=async function(){var r=_ej.rec;if(!r||r.status==="posted")return;if(typeof ejCanEdit==="function"&&!ejCanEdit()){if(typeof ejRoSay==="function")ejRoSay();return}await load();var ops=openList();if(!ops.length){alert("Открытых заказов на склад нет."+(isBoss()?" Откройте его в «📦 Заказы на склад».":" Их открывают начальник производства, Демесинов, директор или гл. бухгалтер."));return}
  var txt="Номер заказа на склад:\n\n"+ops.slice(0,25).map(function(z){var d=doneByOp(z.num)[r.operation]||0;return z.num+" · "+z.item_name+" · "+fq(z.qty)+" "+z.unit+" (по «"+r.operation+"» сделано "+fq(d)+")"}).join("\n")+(ops.length>25?"\n… и ещё "+(ops.length-25):"");
  var v=(prompt(txt,ops[0].num)||"").trim().toUpperCase();if(!v)return;if(/^\d+$/.test(v))v="ЗС-"+("0000"+v).slice(-4);var z=byNum(v);if(!z||z.status!=="open"){alert("Открытый заказ на склад «"+v+"» не найден.");return}
  var other=doneByOp(z.num,function(p){return p.src==="j"&&p.who===r.emp_name&&p.period===r.period})[r.operation]||0,here=(r.jobs||[]).filter(function(x){return x.zs===z.num&&ejOp(r,x)===r.operation}).reduce(function(a,x){return a+n(x.qty)},0),left=Math.max(0,+z.qty-other-here);
  var j={order:"",itemIdx:null,item:z.item_name,qty:left||1,rate:0,noStage:true,zs:z.num};try{var rt=ejRateFor(r,j);if(rt!=null){j.rate=rt;j.rateAuto=true}}catch(e){}
  r.jobs.push(j);ejMarkDirty();ejRender()};
/* проведение журнала: строка без заказа — только с заказом на склад или с причиной; перебор по ЗС — предупреждение */
(function(){var orig=window.ejPost;if(typeof orig!=="function")return;window.ejPost=async function(){var r=_ej.rec;if(r&&r.status!=="posted"){
  var bad=(r.jobs||[]).filter(function(j){return!j.order&&!j.zs&&!String(j.why||"").trim()&&(n(j.qty)>0)});
  if(bad.length){alert("Строки без заказа: "+bad.length+" ("+bad.slice(0,5).map(function(j){return j.item||"без названия"}).join(", ")+").\n\nВ колонке «Заказ» выберите заказ на склад или впишите причину, почему работа без заказа. Потом проведите журнал.");return}
  try{await load(true)}catch(e){}
  var over=[],seen={};(r.jobs||[]).forEach(function(j){if(!j.zs)return;var op=ejOp(r,j),key=j.zs+"|"+op;if(seen[key])return;seen[key]=1;var z=byNum(j.zs);if(!z)return;var other=doneByOp(z.num,function(p){return p.src==="j"&&p.who===r.emp_name&&p.period===r.period})[op]||0,here=r.jobs.filter(function(x){return x.zs===j.zs&&ejOp(r,x)===op}).reduce(function(a,x){return a+n(x.qty)},0);if(other+here>+z.qty)over.push(z.num+" «"+op+"»: будет "+fq(other+here)+" из "+fq(z.qty))});
  if(over.length&&!confirm("Больше, чем в заказе на склад:\n"+over.join("\n")+"\n\nПровести всё равно?"))return}
  return orig.apply(this,arguments)}})();

/* ---------- расчёт бригады: строка без заказа покупателя ---------- */
window.zsBrgCell=function(j,i,dis){
  if(!ZS.loaded){load().then(function(){try{if(typeof renderBrigades==="function"&&document.getElementById("brg-body"))renderBrigades()}catch(e){}})}
  var z=j.zs?byNum(j.zs):null,ops=openList();if(z&&ops.indexOf(z)<0)ops=[z].concat(ops);if(j.zs&&!z)ops=[{num:j.zs,item_name:"?"}].concat(ops);
  var k=nk(j.item);ops=ops.slice().sort(function(a,b){return(nk(b.item_name)===k)-(nk(a.item_name)===k)});
  return'<div style="margin-top:2px"><select style="font-size:11px;max-width:260px'+(!j.zs&&(+j.qty||0)>0?";border-color:var(--amber,#f5a623)":"")+'"'+dis+' onchange="zsBrgPick('+i+',this.value)"><option value="">📦 заказ на склад: —</option>'+ops.map(function(o){return'<option value="'+E(o.num)+'"'+(o.num===j.zs?" selected":"")+">📦 "+E(o.num)+" · "+E(o.item_name)+"</option>"}).join("")+"</select></div>"};
window.zsBrgPick=function(i,v){var m=_brg&&_brg.month;if(!m||(typeof _brgLocked==="function"&&_brgLocked(m)))return;var j=(m.jobs||[])[i];if(!j)return;if(v){j.zs=v;var z=byNum(v);if(z&&!String(j.item||"").trim())j.item=z.item_name}else delete j.zs;brgMarkDirty();renderBrigades()};
(function(){var orig=window.brgPost;if(typeof orig!=="function")return;window.brgPost=async function(){var m=_brg&&_brg.month;if(m&&m.status!=="posted"){var bad=(m.jobs||[]).filter(function(j){return!j.order&&!j.zs&&(+j.qty||0)>0&&String(j.item||"").trim()});if(bad.length&&!confirm("Строк без заказа и без заказа на склад: "+bad.length+" ("+bad.slice(0,5).map(function(j){return j.item}).join(", ")+").\nЛучше выбрать заказ на склад под изделием.\n\nПровести всё равно?"))return}return orig.apply(this,arguments)}})();

/* ---------- «⚠ Работа без заказа» за месяц ---------- */
window.zsNoOrderOpen=async function(per){ov();var box=document.getElementById("zs-box");per=per||(document.getElementById("ejp-month")||{}).value||today().slice(0,7);box.innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';await load();
  var ej=[],bm=[],err="";try{ej=await sbFetch("emp_jobs","select=emp_name,operation,jobs,status,period&period=eq."+per)||[]}catch(e){err+=" журналы: "+e.message}try{bm=await sbFetch("brigade_months","select=brigade_id,period,jobs,status&period=eq."+per)||[]}catch(e){err+=" бригады: "+e.message}
  var bn={};((typeof _sr!=="undefined"&&_sr&&_sr.brigades)||[]).forEach(function(b){bn[b.id]=b.name});if(bm.length&&!Object.keys(bn).length){try{(await sbFetch("brigades","select=id,name")||[]).forEach(function(b){bn[b.id]=b.name})}catch(e){}}
  var rows=[],tot={all:0,no:0,zs:0,why:0};
  ej.forEach(function(r){(r.jobs||[]).forEach(function(j){var s=n(j.qty)*n(j.rate);tot.all+=s;if(j.order)return;var kind=j.zs?"zs":String(j.why||"").trim()?"why":"no";tot[kind]+=s;if(kind!=="zs")rows.push({who:r.emp_name,op:j.op||r.operation,item:j.item,qty:n(j.qty),sum:s,why:j.why||"",posted:r.status==="posted",kind:kind})})});
  bm.forEach(function(m){(m.jobs||[]).forEach(function(j){if(j.order||j.zs||!(n(j.qty)>0))return;rows.push({who:"👥 "+(bn[m.brigade_id]||"бригада "+m.brigade_id),op:j.op||"Работа бригады",item:j.item,qty:n(j.qty),sum:null,why:"",posted:m.status==="posted",kind:"no"})})});
  rows.sort(function(a,b){return(a.kind==="no"?0:1)-(b.kind==="no"?0:1)||String(a.who).localeCompare(String(b.who))});
  var money=function(v){return v==null?"—":"₸"+Math.round(v).toLocaleString("ru-RU")};
  var h=head("⚠ Работа без заказа · "+E(per));
  h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input type="month" value="'+E(per)+'" style="width:auto" onchange="zsNoOrderOpen(this.value)"><button class="btn btn-ghost btn-sm" onclick="zsOpen()">📦 Заказы на склад</button></div>';
  if(err)h+='<div style="color:var(--red);font-size:12px">Не всё прочиталось:'+E(err)+"</div>";
  h+='<div style="font-size:13px;margin-bottom:8px">Сдельная по журналам выработки за месяц: <b>'+money(tot.all)+"</b>. Из неё без заказа покупателя: по заказу на склад "+money(tot.zs)+", с причиной "+money(tot.why)+', <span style="color:var(--red)">без заказа и без причины '+money(tot.no)+"</span>. Строки бригад здесь без суммы: она в пуле бригады.</div>";
  h+='<div style="overflow:auto"><table class="data-table" style="font-size:12px;min-width:760px"><thead><tr><th>Кто</th><th>Этап</th><th>Изделие / деталь</th><th style="text-align:right">Кол-во</th><th style="text-align:right">Сумма</th><th>Причина</th><th>Журнал</th></tr></thead><tbody>'+(rows.length?rows.map(function(x){return"<tr"+(x.kind==="no"?' style="background:rgba(229,72,77,.06)"':"")+"><td>"+E(x.who)+"</td><td>"+E(x.op)+"</td><td>"+E(x.item||"")+'</td><td style="text-align:right">'+fq(x.qty)+'</td><td style="text-align:right;font-family:monospace">'+money(x.sum)+"</td><td>"+(x.why?E(x.why):x.kind==="no"?'<span style="color:var(--red)">нет</span>':"")+"</td><td>"+(x.posted?"проведено":"черновик")+"</td></tr>"}).join(""):'<tr><td colspan="7" style="text-align:center;color:var(--text3);padding:14px">Вся работа за месяц идёт по заказам покупателей или по заказам на склад.</td></tr>')+"</tbody></table></div>";
  box.innerHTML=h};
window.zsData=function(){return ZS};
})();
