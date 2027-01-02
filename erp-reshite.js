/* rt: «✅ Решите сегодня» — дела на сегодня из данных ERP. Кнопки только открывают заказ или раздел, данные не меняют.
   02.01.2027: у директора, Дархана и тех, кто видит все бригады, на Сводке короткий вариант (просроченные отгрузки итогом, долг поставщикам, закрытие периода, уведомления),
   а производственные карточки (просроченные и скорые отгрузки, заявки, расчёт бригад, склад, уведомления) — в блоке над Рабочим листом производства (#pwb-today). У остальных Сводка как раньше. */
(function(){
var RT={at:0,busy:null,data:null,err:""};
var TTL=3*60*1000,SHOW=5;
var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
var MNG=["январе","феврале","марте","апреле","мае","июне","июле","августе","сентябре","октябре","ноябре","декабре"];
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function J(s){return E(JSON.stringify(String(s==null?"":s)))}
function p2(n){return(n<10?"0":"")+n}
function iso(d){return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())}
function today(){var d=new Date;return new Date(d.getFullYear(),d.getMonth(),d.getDate())}
function addD(d,n){var x=new Date(d);x.setDate(x.getDate()+n);return x}
function dm(s){s=String(s||"").slice(0,10);var p=s.split("-");return p.length===3?p[2]+"."+p[1]:s}
function days(a,b){return Math.round((new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/864e5)}
function fm(n){return Math.round(+n||0).toLocaleString("ru-RU")+" ₸"}
function mln(n){n=+n||0;return Math.abs(n)>=1e6?(n/1e6).toLocaleString("ru-RU",{maximumFractionDigits:1})+" млн ₸":fm(n)}
function pl(n,a,b,c){return typeof svdPl==="function"?svdPl(n,a,b,c):(n===1?a:n>=2&&n<=4?b:c)}
function me(){return String(window._currentUser||"").toLowerCase()}
/* Кто видит всё производство: директор, Дархан и те, кому открыты все бригады. Им производственные карточки показываются в Рабочем листе, а на Сводке остаётся короткий вариант. Дилеры и салоны не входят. */
function role(){try{return(typeof getCurrentRole==="function"&&getCurrentRole())||window._currentRole||{}}catch(e){return{}}}
function canMrp(){if(typeof isErpAdmin==="function"&&isErpAdmin())return true;var p=role().pages||[];return p.indexOf("mrp")>=0}
function prodBoss(){var r=role();if(!window._currentUser||r.channel||r.isManager)return false;if(!canMrp())return false;try{return(typeof ptCanAdmit==="function"&&ptCanAdmit())||(typeof brgCanViewAll==="function"&&brgCanViewAll())}catch(e){return false}}
window.rtProdBoss=prodBoss;
function inList(a){return"("+a.map(function(x){return'"'+String(x).replace(/"/g,'\\"')+'"'}).join(",")+")"}
async function getAll(tbl,params){return await sbFetchAllPages(tbl,params)}
async function byOrders(tbl,sel,nums,extra){var out=[];for(var i=0;i<nums.length;i+=40){var part=nums.slice(i,i+40);var r=await getAll(tbl,"select="+sel+"&order_num=in."+encodeURIComponent(inList(part))+(extra||""));out=out.concat(r||[])}return out}
function ordName(num,row){try{var o=(typeof ordersData!=="undefined"&&ordersData||[]).find(function(x){return x.num===num});if(o&&typeof resolveCustomerName==="function"){var n=resolveCustomerName(o);if(n)return n}}catch(e){}return row&&(row.end_client||row.customer)||""}

/* 1–2. Заказы: просроченная отгрузка и отгрузка в ближайшие 7 дней */
async function loadOrders(){
  var t=today(),T=iso(t),from=iso(addD(t,-30)),to=iso(addD(t,7));
  var ords=await getAll("orders","select=num,customer,end_client,channel,status,real_date&status=eq.queue&archived=not.is.true&real_date=gte."+from+"&real_date=lte."+to+"&order=real_date");
  ords=(ords||[]).filter(function(o){return o.num&&o.real_date});
  var nums=ords.map(function(o){return o.num});
  if(!nums.length)return{late:[],soon:[]};
  var R=await Promise.all([byOrders("realizations","order_num",nums),byOrders("order_items","order_num,qty,price",nums),byOrders("production_progress","order_num,completed",nums)]);
  var real={},sum={},pOpen={},pAny={};
  R[0].forEach(function(r){real[r.order_num]=1});
  R[1].forEach(function(r){sum[r.order_num]=(sum[r.order_num]||0)+(+r.qty||0)*(+r.price||0)});
  R[2].forEach(function(r){pAny[r.order_num]=1;if(r.completed!==true)pOpen[r.order_num]=(pOpen[r.order_num]||0)+1});
  var late=[],soon=[];
  ords.forEach(function(o){if(real[o.num])return;var d=String(o.real_date).slice(0,10);var x={num:o.num,name:ordName(o.num,o),date:d,sum:sum[o.num]||0,open:pOpen[o.num]||0,started:!!pAny[o.num]};
    if(d<T)late.push(x);else if(!pAny[o.num]||pOpen[o.num])soon.push(x)});
  late.sort(function(a,b){return a.date<b.date?-1:a.date>b.date?1:0});
  return{late:late,soon:soon,T:T};
}
/* 3. Долг поставщикам по ЭСФ — тот же расчёт, что «Мы должны» */
function loadAp(){
  if(typeof apCollect!=="function")return null;
  var rows=apCollect().filter(function(r){return r.debt>0});
  rows.sort(function(a,b){return(b.overdue>0)-(a.overdue>0)||b.debt-a.debt});
  return rows;
}
/* 4. Заявки на материал, которые ждут снабжения или склада */
async function loadMreq(){
  var r=await getAll("material_requests","select=id,material_name,qty,unit,order_num,status,need_by,urgent,created_at&status=in.(requested,in_purchase,ordered,received)&order=created_at");
  var T=iso(today());
  (r||[]).forEach(function(x){x.late=!!(x.need_by&&String(x.need_by).slice(0,10)<T)});
  return(r||[]).sort(function(a,b){return(b.urgent?1:0)-(a.urgent?1:0)||(b.late?1:0)-(a.late?1:0)});
}
/* 5. Мои уведомления без ответа */
async function loadNotify(){
  if(!me())return null;
  return await getAll("erp_notify","select=id,at,title,order_num&to_login=eq."+encodeURIComponent(me())+"&done_at=is.null&order=at.desc");
}
/* 6. Расчёт бригад: прошлые месяцы не закрыты; текущий — с 25-го числа */
async function loadBrig(){
  var canC=typeof brgCanClose==="function"&&brgCanClose(),canV=canC||(typeof brgCanViewAll==="function"&&brgCanViewAll());if(!canV)return null;
  var t=today(),cur=t.getFullYear()+"-"+p2(t.getMonth()+1);
  var R=await Promise.all([sbFetch("brigades","select=id,name,active"),getAll("brigade_months","select=id,brigade_id,period,closed,status")]);
  var br={};(R[0]||[]).forEach(function(b){br[b.id]=b});
  var out=[];
  (R[1]||[]).forEach(function(m){if(m.closed||m.period>=cur)return;var b=br[m.brigade_id];if(!b||b.active===false)return;out.push({id:b.id,name:b.name,period:m.period,posted:m.status==="posted"})});
  if(t.getDate()>=25){var done={};(R[1]||[]).forEach(function(m){if(m.period===cur&&m.closed)done[m.brigade_id]=1});
    Object.keys(br).forEach(function(id){var b=br[id];if(b.active===false||done[id])return;out.push({id:b.id,name:b.name,period:cur,posted:false,cur:true})})}
  out.sort(function(a,b){return a.period<b.period?-1:a.period>b.period?1:0});
  out.canClose=canC;return out;
}
/* 7. Закрытие периода — только директору */
async function loadLock(){
  if(!(typeof isErpAdmin==="function"&&isErpAdmin()))return null;
  if(!window._erpLock&&typeof erpLockLoad==="function"){try{await erpLockLoad()}catch(e){}}
  var L=window._erpLock;if(!L||!L.lock_date)return null;
  var ld=new Date(String(L.lock_date).slice(0,10)+"T00:00:00"),t=today();
  var m=new Date(ld.getFullYear(),ld.getMonth()+1,1),stop=new Date(t.getFullYear(),t.getMonth(),1),open=[];
  while(m<stop){open.push({y:m.getFullYear(),m:m.getMonth()});m=new Date(m.getFullYear(),m.getMonth()+1,1)}
  if(open.length<2)return[];
  return[{open:open,lock:String(L.lock_date).slice(0,10),enabled:L.enabled!==false}];
}
/* 8. Склад ниже минимума */
async function loadWh(){
  var r=await getAll("warehouse","select=id,name,unit,qty,min_qty&min_qty=gt.0");
  return(r||[]).filter(function(x){return(+x.qty||0)<(+x.min_qty||0)}).sort(function(a,b){return(a.qty/a.min_qty)-(b.qty/b.min_qty)});
}

async function load(){
  if(RT.busy)return RT.busy;
  RT.busy=(async function(){
    var D={},safe=async function(k,f){try{D[k]=await f()}catch(e){D[k]=null;console.warn("Решите сегодня: "+k,e)}};
    await Promise.all([safe("orders",loadOrders),safe("ap",async function(){return loadAp()}),safe("mreq",loadMreq),safe("notify",loadNotify),safe("brig",loadBrig),safe("lock",loadLock),safe("wh",loadWh)]);
    RT.data=D;RT.at=Date.now();RT.busy=null;
  })();
  return RT.busy;
}

/* Переходы: только открывают, ничего не меняют */
function go(key,arg){
  try{
    if(key==="order"){if((typeof ordersData!=="undefined"&&ordersData||[]).some(function(o){return o.num===arg})&&typeof openEditOrderModal==="function"){openEditOrderModal(arg);return}showPage("crm",svdNavEl("crm"));return}
    if(key==="orders"){showPage("crm",svdNavEl("crm"));return}
    if(key==="supp"){svdGo("supp");return}
    if(key==="mreq"){if(typeof mrqOpen==="function")mrqOpen("all");return}
    if(key==="notify"){if(typeof ntOpen==="function")ntOpen();return}
    if(key==="brig"){try{if(typeof _brg!=="undefined"&&_brg&&arg){_brg.brigadeId=arg.id;_brg.period=arg.period}}catch(e){}showPage("brigades",svdNavEl("brigades"));return}
    if(key==="lock"){showPage("money",svdNavEl("money"));return}
    if(key==="wh"){showPage("warehouse",svdNavEl("warehouse"));return}
    if(key==="ws"){showPage("mrp",svdNavEl("mrp"));var t=document.getElementById("mrp-tab-worksheet");if(t&&!t.classList.contains("active"))showMrpTab("worksheet",t);setTimeout(function(){var b=document.getElementById("pwb-today");if(b&&b.scrollIntoView)b.scrollIntoView({block:"start"})},50);return}
    if(key==="md"){if(typeof mdPanel==="function")mdPanel();return}
  }catch(e){console.warn("Решите сегодня: переход",e);alert("Не удалось открыть: "+e.message)}
}
window.rtGo=function(key,arg){go(key,arg?JSON.parse(arg):null)};
window.rtRefresh=async function(){return rtRender(true)};
window.rtMore=function(k){RT.more=RT.more||{};RT.more[k]=!RT.more[k];paint()};

function row(text,sub,key,arg,tone){
  return'<div class="rt-row"><div class="rt-row-t"><div>'+text+'</div>'+(sub?'<div class="rt-sub"'+(tone?' style="color:'+tone+'"':'')+'>'+sub+'</div>':'')+'</div>'+
    '<button class="btn btn-ghost btn-sm" onclick="rtGo(\''+key+'\','+(arg==null?"null":E(JSON.stringify(JSON.stringify(arg))))+')">Открыть</button></div>';
}
function card(k,icon,title,count,lead,rows,tone,allKey,allLabel){
  var more=RT.more&&RT.more[k],shown=more?rows:rows.slice(0,SHOW);
  return'<div class="rt-card" style="border-top:3px solid '+tone+'">'+
    '<div class="rt-head"><span>'+icon+' <b>'+E(title)+'</b></span><span class="rt-n" style="background:'+tone+'">'+count+'</span></div>'+
    '<div class="rt-lead">'+lead+'</div>'+shown.join("")+
    '<div class="rt-foot">'+(rows.length>SHOW?'<a href="javascript:void 0" onclick="rtMore(\''+k+'\')">'+(more?"Свернуть":"Ещё "+(rows.length-SHOW))+'</a>':'<span></span>')+
    (allKey?'<button class="btn btn-ghost btn-sm" onclick="rtGo(\''+allKey+'\',null)">'+E(allLabel)+' →</button>':'')+'</div></div>';
}
function cards(D,mode){
  mode=mode||"full";var SH=mode==="short",WS=mode==="ws";
  var C=[],empty=[],RED="var(--red)",AMB="var(--amber)",ACC="var(--accent)",GRY="var(--text3)";
  var O=D.orders;
  var K={},put=function(k,h){K[k]=h};
  if(O&&SH){
    if(O.late.length){var s0=O.late.reduce(function(a,x){return a+x.sum},0),old=O.late[0];
      put("late",card("late","🚚","Просроченные отгрузки",O.late.length,"Срок отгрузки прошёл, а реализации нет: "+O.late.length+" "+pl(O.late.length,"заказ","заказа","заказов")+" на "+mln(s0)+". Самый ранний срок "+dm(old.date)+". По заказам разбирается начальник производства в Рабочем листе.",[],RED,"ws","Рабочий лист"))}
    else empty.push("Просроченные отгрузки");
  }
  if(O&&!SH){
    if(O.late.length){var s=O.late.reduce(function(a,x){return a+x.sum},0);
      put("late",card("late","🚚","Просроченные отгрузки",O.late.length,"Срок отгрузки прошёл за последние 30 дней, а реализации нет: "+O.late.length+" "+pl(O.late.length,"заказ","заказа","заказов")+" на "+mln(s)+".",
        O.late.map(function(x){var d=days(x.date,O.T);return row(E(x.num)+(x.name?" · "+E(x.name):""),"срок "+dm(x.date)+", просрочено "+d+" дн."+(x.sum?" · "+fm(x.sum):""),"order",x.num,d>7?RED:AMB)}),RED,"orders","Все заказы"))}
    else empty.push("Просроченные отгрузки");
    if(O.soon.length){
      put("soon",card("soon","⏳","Скоро отгрузка, не готово",O.soon.length,"Отгрузка до "+dm(iso(addD(today(),7)))+", а производство не закрыто.",
        O.soon.map(function(x){return row(E(x.num)+(x.name?" · "+E(x.name):""),"отгрузка "+dm(x.date)+" · "+(x.started?"в работе "+x.open+" "+pl(x.open,"позиция","позиции","позиций"):"в производство не запущен"),"order",x.num,x.started?"":AMB)}),AMB,"orders","Все заказы"))}
    else empty.push("Скоро отгрузка, не готово");
  }
  var A=WS?null:D.ap;
  if(A&&A.length){var tot=A.reduce(function(a,r){return a+r.debt},0),od=A.filter(function(r){return r.overdue>0});
    put("ap",card("ap","🧾","Долг поставщикам по ЭСФ",A.length,"Мы должны "+A.length+" "+pl(A.length,"поставщику","поставщикам","поставщикам")+" "+mln(tot)+(od.length?", из них просрочено у "+od.length+".":"."),
      A.map(function(r){return row(E(r.name),"долг "+fm(r.debt)+(r.overdue>0?" · просрочено "+fm(r.overdue)+(r.maxOverdue>0?", до "+r.maxOverdue+" дн.":""):(r.oldest?" · срок "+dm(r.oldest.due):"")),"supp",null,r.overdue>0?RED:"")}),od.length?RED:ACC,"supp","«Мы должны»"))}
  else if(A)empty.push("Долг поставщикам");
  var M=SH?null:D.mreq;
  if(M&&M.length){var ST={requested:"заявлено",in_purchase:"взято в закупку",ordered:"заказано",received:"пришло на склад, ждёт выдачи"};
    put("mreq",card("mreq","🛒","Заявки на материал",M.length,M.length+" "+pl(M.length,"заявка ждёт","заявки ждут","заявок ждут")+" снабжения или склада.",
      M.map(function(x){return row(E(x.material_name||"материал")+(x.qty?" · "+E(x.qty)+" "+E(x.unit||""):"")+(x.urgent?' <b style="color:var(--red)">срочно</b>':""),(ST[x.status]||E(x.status))+(x.order_num?" · заказ "+E(x.order_num):"")+(x.need_by?" · нужно к "+dm(x.need_by):""),"mreq",null,x.late?RED:"")}),M.some(function(x){return x.urgent||x.late})?RED:AMB,"mreq","Все заявки"))}
  else if(M)empty.push("Заявки на материал");
  var N=D.notify;
  if(N&&N.length){
    put("nt",card("nt","📬","Уведомления без ответа",N.length,"Ждут вашего ответа.",
      N.map(function(x){return row(E(x.title||"уведомление"),(x.order_num?"заказ "+E(x.order_num)+" · ":"")+dm(String(x.at).slice(0,10)),"notify",null,"")}),ACC,"notify","Открыть 📬"))}
  else if(N)empty.push("Уведомления");
  var B=SH?null:D.brig;if(B&&!WS&&!B.canClose)B=null;
  if(B&&B.length){var cm=B.filter(function(x){return x.cur}).length;
    put("brig",card("brig","👷","Расчёт бригад",B.length,"Расчёт не закрыт: "+B.length+" "+pl(B.length,"бригада","бригады","бригад")+(cm?", из них за текущий месяц "+cm:"")+"."+(B.canClose?"":" Закрывают расчёт директор и главный бухгалтер."),
      B.map(function(x){var p=x.period.split("-");return row(E(x.name),"за "+MN[+p[1]-1]+" "+p[0]+(x.cur?"":x.posted?" · проведён, не закрыт":" · не проведён"),"brig",{id:x.id,period:x.period},x.cur?"":RED)}),B.some(function(x){return!x.cur})?RED:AMB,"brig","Бригады"))}
  else if(B)empty.push("Расчёт бригад");
  var L=WS?null:D.lock;
  if(L&&L.length){var l=L[0],a=l.open[0],z=l.open[l.open.length-1];var txt=a.y===z.y?MN[a.m]+"–"+MN[z.m]+" "+z.y:MN[a.m]+" "+a.y+" – "+MN[z.m]+" "+z.y;
    put("lock",card("lock","🔒","Закрытие периода",l.open.length+" мес.","Закрыто по "+dm(l.lock)+"."+l.lock.slice(0,4)+". Открыты "+E(txt)+": документы этих месяцев пока можно менять.",
      [row("Перенести дату закрытого периода","меняет только директор, в разделе «Деньги»","lock",null,"")],AMB,null,null))}
  else if(L)empty.push("Закрытие периода");
  var W=SH?null:D.wh;
  if(W&&W.length){
    put("wh",card("wh","📦","Склад ниже минимума",W.length,W.length+" "+pl(W.length,"позиция","позиции","позиций")+" на складе меньше минимума.",
      W.map(function(x){return row(E(x.name),"есть "+E(+x.qty||0)+" "+E(x.unit||"")+", минимум "+E(x.min_qty),"wh",null,(+x.qty||0)<=0?RED:"")}),RED,"wh","Склад"))}
  else if(W)empty.push("Склад ниже минимума");
  var ORD=WS?["late","soon","mreq","brig","wh","nt"]:SH?["late","ap","lock","nt"]:["late","soon","ap","mreq","nt","brig","lock","wh"];
  ORD.forEach(function(k){if(K[k])C.push(K[k])});
  return{C:C,empty:empty};
}
function box(title,r,extra){
  var n=r.C.length,at=new Date(RT.at),t=p2(at.getHours())+":"+p2(at.getMinutes());
  return'<div class="rt-title">'+title+(n?' <span class="rt-n" style="background:var(--accent)">'+n+'</span>':'')+
    '<span style="margin-left:auto;font-size:11px;color:var(--text3);font-weight:400">'+(RT.busy?'обновляю…':'обновлено '+t)+'</span>'+(extra||"")+'<button class="btn btn-ghost btn-sm" onclick="rtRefresh()" title="Пересчитать">🔄</button></div>';
}
function wsHidden(){try{return localStorage.getItem("rt_ws_hide")==="1"}catch(e){return false}}
window.rtWsToggle=function(){try{localStorage.setItem("rt_ws_hide",wsHidden()?"0":"1")}catch(e){}paint()};
function paintSvd(){
  var el=document.getElementById("svd-today");if(!el)return;
  if(!RT.data){el.innerHTML='<div class="rt-box"><div class="rt-title">✅ Решите сегодня</div><div style="color:var(--text3);font-size:13px">Собираю дела…</div></div>';return}
  var sh=prodBoss(),r=cards(RT.data,sh?"short":"full"),n=r.C.length;
  el.innerHTML='<div class="rt-box">'+box("✅ Решите сегодня",r)+
    (n?'<div class="rt-grid">'+r.C.join("")+'</div>':'<div style="font-size:13px;color:var(--green)">✓ Сегодня решать нечего.</div>')+
    (r.empty.length?'<div style="font-size:11px;color:var(--text3);margin-top:6px">Без дел: '+E(r.empty.join(", "))+'.</div>':'')+
    (sh?'<div style="font-size:11px;color:var(--text3);margin-top:4px">Дела производства (скоро отгрузка, заявки на материал, расчёт бригад, склад) собраны в Рабочем листе производства.</div>':'')+'</div>';
}
function paintWs(){
  var el=document.getElementById("pwb-today");if(!el)return;
  if(!prodBoss()){el.innerHTML="";return}
  var hid=wsHidden(),md=typeof mdPanel==="function"&&document.getElementById("md-bell")?'<button class="btn btn-ghost btn-sm" onclick="rtGo(\'md\',null)" title="Позиции по этапам: К.Т.О. готов, пора начинать, опаздывают">🔔 Мои дела</button>':"";
  var tg='<button class="btn btn-ghost btn-sm" onclick="rtWsToggle()" title="'+(hid?"Показать карточки":"Свернуть карточки")+'">'+(hid?"▾ Показать":"▴ Свернуть")+'</button>';
  if(!RT.data){el.innerHTML='<div class="rt-box"><div class="rt-title">✅ Решите сегодня: производство'+tg+'</div><div style="color:var(--text3);font-size:13px">Собираю дела…</div></div>';return}
  var r=cards(RT.data,"ws"),n=r.C.length;
  el.innerHTML='<div class="rt-box">'+box("✅ Решите сегодня: производство",r,md+tg)+
    (hid?'':(n?'<div class="rt-grid">'+r.C.join("")+'</div>':'<div style="font-size:13px;color:var(--green)">✓ Сегодня решать нечего.</div>')+
    (r.empty.length?'<div style="font-size:11px;color:var(--text3);margin-top:6px">Без дел: '+E(r.empty.join(", "))+'.</div>':''))+'</div>';
}
function paint(){paintSvd();paintWs()}
async function rtRender(force){
  var a=document.getElementById("svd-today"),b=document.getElementById("pwb-today");if(!a&&!b)return;
  if(!window._currentUser||window._currentUser==="__pin__"){if(a)a.innerHTML="";if(b)b.innerHTML="";return}
  if(RT.user!==window._currentUser){RT.user=window._currentUser;RT.data=null;RT.at=0}
  if(force||!RT.data||Date.now()-RT.at>TTL){var pr=load();paint();await pr;paint()}else paint();
}
window.rtRender=rtRender;
(function(){try{var st=document.createElement("style");st.textContent=
  ".rt-box{border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:14px;background:var(--bg2)}"+
  ".rt-title{display:flex;align-items:center;gap:8px;font-weight:700;font-size:14px;margin-bottom:10px}"+
  ".rt-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:10px}"+
  ".rt-card{border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--bg);display:flex;flex-direction:column;gap:6px}"+
  ".rt-head{display:flex;justify-content:space-between;align-items:center;font-size:13px}"+
  ".rt-n{color:#fff;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:700}"+
  ".rt-lead{font-size:12px;color:var(--text2)}"+
  ".rt-row{display:flex;gap:8px;align-items:center;border-top:1px solid var(--border);padding-top:6px;font-size:12px}"+
  ".rt-row-t{flex:1;min-width:0}.rt-row-t>div:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"+
  ".rt-sub{font-size:11px;color:var(--text3)}"+
  ".rt-foot{display:flex;justify-content:space-between;align-items:center;font-size:12px;margin-top:auto;padding-top:4px}";
  document.head.appendChild(st)}catch(e){}})();
function wrap(){
  if(typeof svdRender!=="function"||svdRender._rtWrapped)return!!(typeof svdRender==="function");
  var orig=svdRender;
  svdRender=function(){var r=orig.apply(this,arguments);try{rtRender()}catch(e){console.warn("Решите сегодня:",e)}return r};
  svdRender._rtWrapped=true;svdRender._cpuWrapped=orig._cpuWrapped;return true;
}
function wrapTab(){
  if(typeof showMrpTab!=="function")return false;if(showMrpTab._rtWrapped)return true;
  var o=showMrpTab;showMrpTab=function(tab){var r=o.apply(this,arguments);if(tab==="worksheet"){try{rtRender()}catch(e){console.warn("Решите сегодня: рабочий лист",e)}}return r};showMrpTab._rtWrapped=true;return true;
}
if(!wrap()){var tries=0,iv=setInterval(function(){if(wrap()||++tries>60)clearInterval(iv)},500)}
if(!wrapTab()){var tries2=0,iv2=setInterval(function(){if(wrapTab()||++tries2>60)clearInterval(iv2)},500)}
try{var ws=document.getElementById("mrp-worksheet");if(ws&&ws.style.display!=="none")rtRender()}catch(e){}
})();
