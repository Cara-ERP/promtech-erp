/* kpi: «📊 Показатели» — шесть показателей по месяцам против целей (директор и гл. бухгалтер).
   Только чтение данных ERP. Цели — общая настройка kpi_targets (если она есть в базе), иначе значения по умолчанию из финансового анализа 2021–2026. */
(function(){
var KPI={at:0,busy:null,data:null,err:"",sel:"",tg:null};
var TTL=5*60*1000;
var WHO=["director","accountant"];
var DEF={be_month:54e6,be_goal:42e6,zp_pct:44,mat_pct:30,stock_max:60e6,own_pct:50,reserve:30e6,nolink_pct:10,margin_min:5.4,
  margin2025:{"Стул":8.8,"Стол":5.2,"Мягкая мебель":6.1,"Корпусная мебель":0.4,"Кровать":-0.8}};
var MN=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
var MNs=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
var START="2025-12";
var OWN_CATS=["construction","dividend","director_out"];
var SKIP_OUT=["transfer_out","salary_transfer","transfer","deposit_out","loan_out"];
var BUYER_IN=["order_payment","other_in"];
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function me(){return String(window._currentUser||"").toLowerCase()}
function can(){return WHO.indexOf(me())>=0}
function mln(n){n=+n||0;return(n/1e6).toLocaleString("ru-RU",{minimumFractionDigits:1,maximumFractionDigits:1})+" млн"}
function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toLocaleString("ru-RU")+"%"}
function ym(s){s=String(s||"");if(/^\d{4}-\d{2}/.test(s))return s.slice(0,7);var m=s.match(/^(\d{2})\.(\d{2})\.(\d{4})/);return m?m[3]+"-"+m[2]:""}
function curYm(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
function prevYm(k){var y=+k.slice(0,4),m=+k.slice(5,7)-1;if(m<1){m=12;y--}return y+"-"+String(m).padStart(2,"0")}
function months(){var out=[],k=START,c=curYm(),g=0;while(k<=c&&g++<60){out.push(k);var y=+k.slice(0,4),m=+k.slice(5,7)+1;if(m>12){m=1;y++}k=y+"-"+String(m).padStart(2,"0")}return out}
function mLabel(k,short){var i=+k.slice(5,7)-1;return short?MNs[i]+" "+k.slice(2,4):MN[i]+" "+k.slice(0,4)}
function targets(){var v=null;try{if(typeof erpSetVal==="function")v=erpSetVal("kpi_targets")}catch(e){}var t=JSON.parse(JSON.stringify(DEF));if(!tgStored()&&typeof window.erpBudgetKpi==="function"){try{var bk=window.erpBudgetKpi();if(bk){if(bk.zp_pct)t.zp_pct=bk.zp_pct;if(bk.mat_pct)t.mat_pct=bk.mat_pct;if(bk.be_month)t.be_month=bk.be_month}}catch(e){}}if(v&&typeof v==="object"){Object.keys(DEF).forEach(function(k){if(v[k]!=null&&k!=="margin2025"&&isFinite(+v[k]))t[k]=+v[k]});if(v.margin2025&&typeof v.margin2025==="object")Object.keys(v.margin2025).forEach(function(k){if(isFinite(+v.margin2025[k]))t.margin2025[k]=+v.margin2025[k]})}return t}
function tgStored(){try{return!!(window._erpSet&&window._erpSet.kpi_targets)}catch(e){return false}}
function tgCanEdit(){try{return tgStored()&&typeof erpSetCan==="function"&&erpSetCan("kpi_targets")}catch(e){return false}}
async function all(tbl,params){return(await sbFetchAllPages(tbl,params))||[]}
function kindOf(cat,map){cat=String(cat||"").trim();var a=map[cat]||cat;if(/^Корпусная мебель/.test(a))a="Корпусная мебель";if(a==="Стулья")a="Стул";if(a==="Столы")a="Стол";if(a==="Мягкая")a="Мягкая мебель";if(a==="Кровати")a="Кровать";return a||"Без вида"}
function norm(s){return String(s||"").trim().toLowerCase().replace(/\s+/g," ")}

async function load(force){
  if(KPI.busy)return KPI.busy;
  if(KPI.data&&!force&&Date.now()-KPI.at<TTL)return;
  KPI.busy=(async function(){try{
    var from=START+"-01";
    var r=await Promise.all([
      all("realizations","select=acc_date,doc_date,order_num,name,revenue&acc_date=gte."+from),
      all("salary_accruals","select=date,amount&type=eq.salary&date=gte."+from),
      all("money_tx","select=id,acc_date,date,account_id,account_ref,flow,category,amount,order_num"),
      all("bank_accounts","select=id,name,currency,opening_balance"),
      all("order_payments","select=tx_id,amount"),
      all("order_items","select=order_num,name,category"),
      all("products","select=name,category"),
      all("erp_category_tech","select=category,activity"),
      all("warehouse","select=qty,price,warehouse_id&qty=gt.0"),
      all("v_channel_report","select=*").catch(function(){return[]})
    ]);
    KPI.data=build({real:r[0],zp:r[1],tx:r[2],acc:r[3],op:r[4],oi:r[5],pr:r[6],ct:r[7],wh:r[8],ch:r[9]});
    KPI.at=Date.now();KPI.err="";
  }catch(e){KPI.err=e&&e.message||String(e)}finally{KPI.busy=null}})();
  return KPI.busy;
}
window.kpiLoad=load;

function build(D){
  var M={};months().forEach(function(k){M[k]={rev:0,zp:0,zpN:0,inb:0,mat:0,cur:0,own:0,nolink:0,kinds:{},bal:null}});
  /* виды продукции */
  var cmap={};D.ct.forEach(function(c){if(c.category&&c.activity)cmap[String(c.category).trim()]=c.activity});
  var byItem={};D.oi.forEach(function(i){if(i.order_num&&i.name)byItem[i.order_num+"|"+norm(i.name)]=i.category});
  var byProd={};D.pr.forEach(function(p){var n=norm(p.name);if(n&&byProd[n]==null)byProd[n]=p.category});
  D.real.forEach(function(x){var k=ym(x.acc_date||x.doc_date);var m=M[k];if(!m)return;var v=+x.revenue||0;m.rev+=v;
    var cat=x.order_num?byItem[x.order_num+"|"+norm(x.name)]:null;if(cat==null)cat=byProd[norm(x.name)];
    var kd=kindOf(cat,cmap);m.kinds[kd]=(m.kinds[kd]||0)+v});
  D.zp.forEach(function(x){var m=M[ym(x.date)];if(m){m.zp+=+x.amount||0;m.zpN++}});
  /* деньги */
  var accs={};D.acc.forEach(function(a){if(String(a.currency||"KZT")==="KZT")accs[a.id]={ob:+a.opening_balance||0,name:a.name}});
  var alloc={};D.op.forEach(function(p){if(p.tx_id)alloc[p.tx_id]=(alloc[p.tx_id]||0)+(+p.amount||0)});
  var delta={};
  D.tx.forEach(function(t){var k=ym(t.acc_date||t.date);var amt=+t.amount||0;var inc=t.flow==="income";var cat=t.category||"";
    var a=t.account_ref||t.account_id;if(accs[a]&&k){delta[k]=(delta[k]||0)+(inc?amt:-amt)}
    var m=M[k];if(!m)return;
    if(inc){if(BUYER_IN.indexOf(cat)>=0){m.inb+=amt;var linked=String(t.order_num||"").trim()?amt:(alloc[t.id]||0);if(amt-linked>1)m.nolink+=amt-linked}}
    else{if(SKIP_OUT.indexOf(cat)>=0)return;if(OWN_CATS.indexOf(cat)>=0){m.own+=amt;return}m.cur+=amt;if(["supplier","production","advance_out","material"].indexOf(cat)>=0)m.mat+=amt}});
  var ob=0;Object.keys(accs).forEach(function(a){ob+=accs[a].ob});
  var ks=Object.keys(delta).sort(),run=ob,bal={};ks.forEach(function(k){run+=delta[k];bal[k]=run});
  var last=ob;months().forEach(function(k){Object.keys(bal).forEach(function(b){if(b<=k)last=bal[b]});M[k].bal=last});
  /* склад сейчас */
  var stock=0,stockBy={};D.wh.forEach(function(w){var v=(+w.qty||0)*(+w.price||0);stock+=v;var id=w.warehouse_id||"—";stockBy[id]=(stockBy[id]||0)+v});
  /* дебиторка по каналам (на сегодня, за всё время в ERP) */
  var debt=0,prepay=0,unassigned=0,debtors=[];D.ch.forEach(function(c){var s=+c.saldo_paid_minus_shipped||0;if(c.channel==="(не распределено)"){unassigned+=+c.paid||0;return}if(c.channel==="(канал не определён)")return;if(s<0){debt+=-s;debtors.push({ch:c.channel,v:-s})}else prepay+=s});
  debtors.sort(function(a,b){return b.v-a.v});
  return{M:M,stock:stock,stockBy:stockBy,debt:debt,prepay:prepay,unassigned:unassigned,debtors:debtors,chOk:D.ch.length>0};
}

/* расчёт показателей месяца */
function calc(k,T){var D=KPI.data,m=D.M[k];if(!m)return null;var cur=k===curYm();
  var r={k:k,cur:cur,m:m};
  r.rev=m.rev;r.be=m.rev>=T.be_month;
  r.zpPct=m.rev>0&&m.zpN?m.zp/m.rev*100:null;
  r.matPct=m.inb>0?m.mat/m.inb*100:null;
  var ks=months().filter(function(x){return x<=k}).slice(-3),ms=0,n=0;ks.forEach(function(x){if(D.M[x].mat>0){ms+=D.M[x].mat;n++}});
  r.matAvg=n?ms/n:0;r.stockDays=r.matAvg?D.stock/r.matAvg*30:null;
  var tot=0,est=0,weak=0,known=0;Object.keys(m.kinds).forEach(function(kd){var v=m.kinds[kd];tot+=v;if(T.margin2025[kd]!=null){known+=v;est+=v*T.margin2025[kd]/100;if(T.margin2025[kd]<T.margin_min)weak+=v}});
  r.kTot=tot;r.mEst=known>0?est/known*100:null;r.weakPct=tot>0?weak/tot*100:null;r.knownPct=tot>0?known/tot*100:null;
  r.flow=m.inb-m.cur;r.own=m.own;r.ownPct=r.flow>0?m.own/r.flow*100:(m.own>0?Infinity:0);
  r.bal=m.bal;
  r.nolink=m.nolink;r.nolinkPct=m.inb>0?m.nolink/m.inb*100:null;
  return r}
function ok(v){return v===true?"g":v===false?"r":"n"}
function st(r,T){return{
  be:ok(r.rev>=T.be_month),
  zp:r.zpPct==null?"n":ok(r.zpPct<=T.zp_pct),
  mat:r.matPct==null?"n":ok(r.matPct<=T.mat_pct),
  stock:ok(KPI.data.stock<=T.stock_max),
  marg:r.mEst==null?"n":ok(r.mEst>=T.margin_min),
  own:ok(r.own===0||r.flow>0&&r.ownPct<=T.own_pct),
  res:ok(r.bal>=T.reserve),
  nolink:r.nolinkPct==null?"n":ok(r.nolinkPct<=T.nolink_pct)}}
function worst(a){return a.indexOf("r")>=0?"r":a.indexOf("g")>=0?"g":"n"}

/* разметка */
function css(){if(document.getElementById("kpi-css"))return;var s=document.createElement("style");s.id="kpi-css";s.textContent=
".kpi-wrap{max-width:1200px}.kpi-top{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}"+
".kpi-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:12px}"+
".kpi-c{border:1px solid var(--border);border-radius:10px;padding:12px 14px;background:var(--bg2);border-left:5px solid var(--border)}"+
".kpi-c.g{border-left-color:var(--green)}.kpi-c.r{border-left-color:var(--red)}"+
".kpi-c h4{margin:0 0 6px;font-size:13px;font-weight:600;color:var(--text2)}"+
".kpi-v{font-size:22px;font-weight:700;margin:2px 0}.kpi-s{font-size:12px;color:var(--text3);line-height:1.5}"+
".kpi-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;background:var(--text3);vertical-align:middle}"+
".kpi-dot.g{background:var(--green)}.kpi-dot.r{background:var(--red)}"+
".kpi-line{font-size:13px;margin-top:4px}.kpi-line b{font-weight:600}"+
".kpi-tbl{border-collapse:collapse;font-size:12px;margin-top:16px;width:100%}.kpi-tbl th,.kpi-tbl td{border:1px solid var(--border);padding:5px 7px;text-align:right;white-space:nowrap}"+
".kpi-tbl th{color:var(--text3);font-weight:500;text-align:center}.kpi-tbl td:first-child{text-align:left}"+
".kpi-tbl td.g{background:rgba(61,214,140,.12)}.kpi-tbl td.r{background:rgba(245,92,92,.13)}.kpi-tbl tr.sel td{font-weight:700}.kpi-tbl tr{cursor:pointer}"+
".kpi-note{font-size:12px;color:var(--text3);line-height:1.55;margin-top:12px}"+
".kpi-kinds{width:100%;border-collapse:collapse;font-size:12px;margin-top:6px}.kpi-kinds td{padding:2px 4px;border-top:1px solid var(--border)}.kpi-kinds td+td{text-align:right}"+
".kpi-tg label{display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13px;margin:6px 0}.kpi-tg input{width:120px}";
document.head.appendChild(s)}
function card(cls,title,big,lines){return'<div class="kpi-c '+cls+'"><h4><span class="kpi-dot '+cls+'"></span>'+title+'</h4><div class="kpi-v">'+big+"</div>"+lines.map(function(l){return'<div class="kpi-s">'+l+"</div>"}).join("")+"</div>"}
function line(cls,html){return'<div class="kpi-line"><span class="kpi-dot '+cls+'"></span>'+html+"</div>"}

function render(){
  var host=document.getElementById("kpi-body");if(!host)return;css();
  if(KPI.user!==me()){KPI.data=null;KPI.user=me()}
  if(!can()){host.innerHTML='<div class="kpi-note">Показатели видят директор и главный бухгалтер.</div>';return}
  if(KPI.err){host.innerHTML='<div class="kpi-note" style="color:var(--red)">Данные не загрузились: '+E(KPI.err)+' <button class="btn btn-ghost btn-sm" onclick="kpiRefresh()">Повторить</button></div>';return}
  if(!KPI.data){host.innerHTML='<div class="kpi-note">Загружаю данные…</div>';load().then(render);return}
  var T=targets(),ms=months(),c=curYm();
  if(!KPI.sel||ms.indexOf(KPI.sel)<0)KPI.sel=ms.length>1?prevYm(c):c;
  var r=calc(KPI.sel,T),s=st(r,T),D=KPI.data;
  var h='<div class="kpi-wrap"><div class="kpi-top"><b>Месяц:</b><select id="kpi-month" onchange="kpiPick(this.value)" style="width:auto">'+ms.slice().reverse().map(function(k){return'<option value="'+k+'"'+(k===KPI.sel?" selected":"")+">"+mLabel(k)+(k===c?" (идёт)":"")+"</option>"}).join("")+"</select>"+
   '<button class="btn btn-ghost btn-sm" onclick="kpiRefresh()">🔄 Обновить</button><button class="btn btn-ghost btn-sm" onclick="kpiTargets()">⚙ Цели</button>'+
   '<span class="kpi-s" style="margin-left:auto">'+(r.cur?"Месяц ещё идёт, цифры неполные. ":"")+"Обновлено "+new Date(KPI.at).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"})+"</span></div>";
  h+='<div class="kpi-cards">';
  /* 1 */
  h+=card(s.be,"1. Реализация против точки безубыточности",mln(r.rev),[
    "Точка безубыточности: "+mln(T.be_month)+" в месяц. Цель на 2027 год: снизить её до "+mln(T.be_goal)+".",
    r.rev>=T.be_month?"Выше точки на "+mln(r.rev-T.be_month)+" ("+pc((r.rev/T.be_month-1)*100)+").":"Ниже точки на "+mln(T.be_month-r.rev)+"."]);
  /* 2 */
  h+=card(s.zp,"2. Фонд ЗП к реализации",r.zpPct==null?"—":pc(r.zpPct),[
    r.m.zpN?"Начислено ЗП "+mln(r.m.zp)+" при реализации "+mln(r.rev)+".":"ЗП за этот месяц ещё не начислена.",
    "Цель: не выше "+pc(T.zp_pct)+". Сдельная входит, когда Рабочий лист проведён."]);
  /* 3 */
  h+=card(worst([s.mat,s.stock]),"3. Материалы и склад",r.matPct==null?"—":pc(r.matPct),[
    "Оплачено поставщикам, на производство и подотчёт "+mln(r.m.mat)+" из "+mln(r.m.inb)+" поступлений от покупателей. Цель: около "+pc(T.mat_pct)+".",
    line(s.stock,"Склад сейчас <b>"+mln(D.stock)+"</b>"+(r.stockDays?", это около "+Math.round(r.stockDays)+" дн. закупок":"")+". Цель: не больше "+mln(T.stock_max)+".")]);
  /* 4 */
  var kinds=Object.keys(r.m.kinds).sort(function(a,b){return r.m.kinds[b]-r.m.kinds[a]});
  var kt='<table class="kpi-kinds">'+kinds.map(function(kd){var v=r.m.kinds[kd],mg=T.margin2025[kd];var cls=mg==null?"n":mg>=T.margin_min?"g":"r";return"<tr><td><span class=\"kpi-dot "+cls+"\"></span>"+E(kd)+"</td><td>"+mln(v)+"</td><td>"+pc(r.kTot?v/r.kTot*100:0)+"</td><td>"+(mg==null?"—":"прибыль 2025: "+pc(mg))+"</td></tr>"}).join("")+"</table>";
  h+=card(s.marg,"4. Маржа по видам продукции",r.mEst==null?"—":pc(r.mEst),[
    "Оценка прибыли месяца по составу продаж и прибыли каждого вида в 2025 году. Цель: не ниже "+pc(T.margin_min)+" (средняя 2025 года).",
    r.weakPct!=null?"Виды с прибылью ниже цели (красные) дают "+pc(r.weakPct)+" реализации.":"",kt,
    "Настоящая маржа по видам появится, когда материалы и сдельная будут списываться на заказы."]);
  /* 5 */
  h+=card(worst([s.own,s.res]),"5. Деньги от основной работы",(r.flow<0?"−":"")+mln(Math.abs(r.flow)),[
    "Поступления от покупателей "+mln(r.m.inb)+" минус текущие платежи "+mln(r.m.cur)+" (без стройки, учредителя и переводов между своими счетами).",
    line(s.own,"Стройка и учредитель: <b>"+mln(r.own)+"</b>"+(r.flow>0?", "+pc(r.ownPct)+" от денег основной работы":r.own>0?", хотя основная работа денег не дала":"")+". Цель: не больше "+pc(T.own_pct)+"."),
    line(s.res,"Деньги на счетах и в кассах на конец месяца: <b>"+mln(r.bal)+"</b>. Резерв: не меньше "+mln(T.reserve)+".")]);
  /* 6 */
  h+=card(s.nolink,"6. Оплаты без заказа и дебиторка",r.nolinkPct==null?"—":pc(r.nolinkPct),[
    "Поступления без номера заказа: "+mln(r.nolink)+" из "+mln(r.m.inb)+". Цель: не больше "+pc(T.nolink_pct)+".",
    D.chOk?"На сегодня по каналам: должны нам "+mln(D.debt)+(D.debtors.length?" ("+D.debtors.slice(0,3).map(function(x){return E(chName(x.ch))+" "+mln(x.v)}).join(", ")+")":"")+", предоплата сверх отгрузок "+mln(D.prepay)+", оплаты с неизвестным каналом "+mln(D.unassigned)+".":""]);
  h+="</div>";
  /* таблица по месяцам */
  h+='<table class="kpi-tbl"><tr><th>Месяц</th><th>Реализация</th><th>ЗП к реализации</th><th>Материалы</th><th>Оценка маржи</th><th>Деньги осн. работы</th><th>Стройка и учредитель</th><th>Деньги на конец</th><th>Без заказа</th></tr>';
  ms.slice().reverse().forEach(function(k){var x=calc(k,T),y=st(x,T);
    h+='<tr onclick="kpiPick(\''+k+'\')"'+(k===KPI.sel?' class="sel"':"")+"><td>"+mLabel(k,true)+(x.cur?" (идёт)":"")+'</td><td class="'+y.be+'">'+mln(x.rev)+'</td><td class="'+y.zp+'">'+pc(x.zpPct)+'</td><td class="'+y.mat+'">'+pc(x.matPct)+'</td><td class="'+y.marg+'">'+pc(x.mEst)+"</td><td>"+(x.flow<0?"−":"")+mln(Math.abs(x.flow))+'</td><td class="'+y.own+'">'+mln(x.own)+'</td><td class="'+y.res+'">'+mln(x.bal)+'</td><td class="'+y.nolink+'">'+pc(x.nolinkPct)+"</td></tr>"});
  h+="</table>";
  h+='<div class="kpi-note">Зелёный: цель выполнена, красный: нет. Реализация по документам реализации, ЗП по начислениям, деньги по разделу «Деньги» (поступления от покупателей: «От покупателя» и «Прочее поступление»; материалы: поставщики, производственные и подотчёт). '+
     (tgStored()?"Цели берутся из общей настройки «Цели показателей».":"Цели пока по умолчанию, из финансового анализа 2021–2026.")+"</div></div>";
  host.innerHTML=h;
}
function chName(c){var M={salon_armada:"Армада",salon_nazarbayeva:"Назарбаева",dealer_astana:"Астана",dealer_aktau:"Актау",dealer_shymkent:"Шымкент",dealer_atyrau:"Атырау",dealer_aktobe:"Актобе",office:"офис"};return M[c]||c}

window.kpiPick=function(k){KPI.sel=k;render()};
window.kpiRefresh=function(){KPI.data=null;KPI.err="";render();load(true).then(render)};
window.kpiRender=render;

/* цели */
var TG=[["be_month","Точка безубыточности в месяц, ₸"],["be_goal","Цель 2027: точка безубыточности, ₸"],["zp_pct","ЗП к реализации, не выше, %"],["mat_pct","Материалы к поступлениям, не выше, %"],["stock_max","Склад, не больше, ₸"],["margin_min","Оценка маржи, не ниже, %"],["own_pct","Стройка и учредитель от денег осн. работы, не больше, %"],["reserve","Резерв денег на конец месяца, не меньше, ₸"],["nolink_pct","Оплаты без заказа, не больше, %"]];
window.kpiTargets=function(){var T=targets(),ed=tgCanEdit();var box=document.getElementById("kpi-tg-modal");if(!box){box=document.createElement("div");box.id="kpi-tg-modal";document.body.appendChild(box)}
  box.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10050;display:flex;align-items:center;justify-content:center";box.onclick=function(e){if(e.target===box)box.style.display="none"};
  var h='<div class="kpi-tg" style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:16px 18px;width:520px;max-width:96vw;max-height:90vh;overflow:auto"><div style="display:flex;align-items:center"><b style="font-size:15px">⚙ Цели показателей</b><button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="document.getElementById(\'kpi-tg-modal\').style.display=\'none\'">✕</button></div>';
  h+=TG.map(function(f){return"<label>"+E(f[1])+'<input type="number" id="kpi-tg-'+f[0]+'" value="'+T[f[0]]+'"'+(ed?"":" disabled")+"></label>"}).join("");
  h+='<div style="font-size:12px;color:var(--text3);margin:10px 0 4px">Прибыль по видам 2025 года, % (для оценки маржи):</div>'+Object.keys(T.margin2025).map(function(k){return"<label>"+E(k)+'<input type="number" step="0.1" data-kind="'+E(k)+'" class="kpi-tg-kind" value="'+T.margin2025[k]+'"'+(ed?"":" disabled")+"></label>"}).join("");
  h+=ed?'<div style="margin-top:12px;text-align:right"><button class="btn btn-primary btn-sm" onclick="kpiTargetsSave()">Сохранить для всех</button></div>':'<div style="font-size:12px;color:var(--text3);margin-top:10px">'+(tgStored()?"Цели меняют директор и главный бухгалтер.":"Это значения по умолчанию. Менять их можно будет после того, как в базе появится общая настройка «Цели показателей».")+"</div>";
  box.innerHTML=h+"</div>"};
window.kpiTargetsSave=async function(){var v={};TG.forEach(function(f){var x=+document.getElementById("kpi-tg-"+f[0]).value;if(isFinite(x))v[f[0]]=x});v.margin2025={};document.querySelectorAll(".kpi-tg-kind").forEach(function(i){var x=+i.value;if(isFinite(x))v.margin2025[i.getAttribute("data-kind")]=x});
  try{await erpSetSave("kpi_targets",v);document.getElementById("kpi-tg-modal").style.display="none";render()}catch(e){alert("Цели не сохранены: "+e.message)}};

/* страница и меню */
var ICON='<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="12" width="4" height="9"/><rect x="10" y="7" width="4" height="14"/><rect x="17" y="3" width="4" height="18"/></svg>';
function mount(){
  if(!document.getElementById("page-kpi")){var sv=document.getElementById("page-svodka");if(!sv)return;var p=document.createElement("div");p.className="page";p.id="page-kpi";p.innerHTML='<div id="kpi-body"></div>';sv.parentNode.insertBefore(p,sv.nextSibling)}
  var dir=document.getElementById("nav-dir");if(dir&&!dir.querySelector('[data-kpi]')){var a=dir.querySelector('[data-dir="svodka"]');var n=document.createElement("div");n.className="nav-item";n.setAttribute("data-kpi","1");n.title="Показатели";n.innerHTML=ICON+"<span>Показатели</span>";n.onclick=function(){kpiOpen(n)};if(a&&a.nextSibling)dir.insertBefore(n,a.nextSibling);else dir.appendChild(n)}
  var fin=document.querySelector('#sidebar .nav-item[onclick*="showPage(\'finance\'"]');if(fin&&!document.getElementById("nav-kpi")){var m=document.createElement("div");m.className="nav-item";m.id="nav-kpi";m.innerHTML=ICON+"<span>Показатели</span>";m.onclick=function(){kpiOpen(m)};fin.parentNode.insertBefore(m,fin);}
  var bar=document.querySelector("#page-svodka .svd-bar");if(bar&&!document.getElementById("svd-kpi-btn")){var b=document.createElement("button");b.className="btn btn-ghost btn-sm";b.id="svd-kpi-btn";b.textContent="📊 Показатели";b.title="Шесть показателей по месяцам против целей";b.onclick=function(){kpiOpen()};bar.insertBefore(b,bar.querySelector('[onclick="erpSetOpen()"]'))}
  vis();
}
function vis(){var on=can();var m=document.getElementById("nav-kpi");if(m)m.style.display=on&&!(me()==="director"&&document.getElementById("nav-dir")&&document.getElementById("nav-dir").style.display!=="none")?"":"none";var b=document.getElementById("svd-kpi-btn");if(b)b.style.display=on?"":"none"}
window.kpiOpen=function(el){if(typeof showPage!=="function")return;showPage("kpi",el||null);try{if(el)el.classList.add("active");var t=document.getElementById("topbar-title");if(t)t.textContent="Показатели"}catch(e){}render();if(can()&&!KPI.busy&&(!KPI.data||Date.now()-KPI.at>TTL))load(true).then(render)};
function init(){mount();if(typeof erpAfterLogin==="function")erpAfterLogin(function(){KPI.data=null;vis();if(typeof erpSetReady==="function")erpSetReady().catch(function(){})});setInterval(vis,3000)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window._kpi=KPI;window._kpiCalc=calc;window._kpiTargets=targets;
})();
