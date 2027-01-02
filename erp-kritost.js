/* kr: «Критичные остатки» по расходу (02.01.2027).
   Выдачи со склада в базе пока не записываются, поэтому расход в день считается по закупкам ЭСФ за период
   (материал склада и строка ЭСФ совпадают по названию без регистра, пробелов и знаков).
   Минимум задаётся правилами (app_settings.stock_min_rules, правит директор и бухгалтер в окне «⚙ Правила»):
   для товара → «Мин. запас» в карточке склада (min_qty) → для категории → для склада → по умолчанию (14 дн.).
   Правило: «дней запаса N» (расход в день × N), «минимум N» (только для товара) или «под заказ» (запас не держим).
   Расчётный остаток = остаток ERP + приход по ЭСФ после последнего движения строки склада (инвентаризация 12.12.2026)
   − расход в день × дни с этого движения. Критично: остаток < 60% минимума, мало: < минимума (как whStatus).
   Блок «⚠️ Критичные остатки» на Дашборде показывает этот расчёт. Кнопки «Применить» (запись min_qty)
   больше нет: минимум считается на лету по правилам. */
(function(){
var KR={at:0,busy:null,rows:null,err:"",meta:null,set:null,setAt:""};
var TTL=10*60*1000,SET_KEY="stock_min_rules";
var DEF={period:180,minBuys:2,est:true,rules:[{scope:"default",type:"days",n:14}]};
var NOT_MAT=/кефир|молок|хлеб|сметан|йогурт|творог|масло сливоч|сахар|\bчай\b|кофе|вода питьев|минеральн/i;
var BAD_ST={CANCELED:1,CANCELLED:1,REVOKED:1};
var SCOPES={item:"Товар",cat:"Категория",wh:"Склад",default:"По умолчанию"};
var TYPES={days:"дней запаса",fixed:"минимум, ед.",order:"под заказ"};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function K(s){return String(s||"").toLowerCase().replace(/ё/g,"е").replace(/[^a-zа-я0-9]/g,"")}
function clone(o){return JSON.parse(JSON.stringify(o))}
function norm(v){v=v&&typeof v==="object"?v:{};var o={period:Math.max(30,Math.min(730,+v.period||DEF.period)),minBuys:Math.max(1,Math.min(20,+v.minBuys||DEF.minBuys)),est:v.est==null?DEF.est:!!v.est,by:v.by||"",at:v.at||""};
  var rs=Array.isArray(v.rules)?v.rules.filter(function(r){return r&&SCOPES[r.scope]&&TYPES[r.type]}).map(function(r){return{scope:r.scope,val:String(r.val||""),name:String(r.name||r.val||""),type:r.type,n:+r.n||0}}):[];
  if(!rs.some(function(r){return r.scope==="default"}))rs.push(clone(DEF.rules[0]));
  o.rules=rs;return o}
function cfg(){return KR.set||norm(null)}
function iso(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function today(){var d=new Date;d.setHours(0,0,0,0);return d}
function daysBetween(a,b){return Math.round((new Date(b+"T00:00:00")-new Date(a+"T00:00:00"))/864e5)}
function num(n,dec){if(n==null||!isFinite(n))return"—";var d=dec==null?(Math.abs(n)>=100?0:Math.abs(n)>=10?1:2):dec;return(+n).toLocaleString("ru-RU",{maximumFractionDigits:d,minimumFractionDigits:0})}
function fdate(s){return s?s.slice(8,10)+"."+s.slice(5,7)+"."+s.slice(2,4):"—"}
function whName(id){var m={wh_main:"Основной",wh_plates:"Плиты",wh_paint:"ЛКМ",wh_fabric:"Ткани",wh_wood:"Дерево",wh_semi:"Полуфабрикаты",wh_finished:"Готовая"};return m[id]||(id?id:"без склада")}
function canEdit(){var u=window._currentUser;return u==="director"||u==="accountant"}
function roundMin(x){if(!(x>0))return 0;return x>=10?Math.ceil(x):Math.ceil(x*10)/10}
function ruleText(r){if(!r)return"";var t=r.type==="order"?"под заказ":r.type==="fixed"?"мин. "+num(r.n):r.n+" дн.";return t}
function ruleWhere(r){return r.scope==="default"?"по умолчанию":r.scope==="item"?"товар":r.scope==="cat"?"категория «"+r.val+"»":"склад «"+whName(r.val)+"»"}

async function loadSet(){
  try{var r=await sbFetch("app_settings","select=value,updated_at&key=eq."+SET_KEY);KR.set=norm(r&&r[0]&&r[0].value);KR.setAt=r&&r[0]?r[0].updated_at:""}
  catch(e){if(!KR.set)KR.set=norm(null)}
}
async function loadBase(force){
  if(!force&&KR.meta&&Date.now()-KR.at<TTL)return KR.meta;
  if(typeof warehouseData!=="undefined"&&!warehouseData.length&&typeof loadWarehouseFromDB==="function"){try{await loadWarehouseFromDB()}catch(e){}}
  var since=new Date(today());since.setDate(since.getDate()-730);
  var res=await Promise.all([
    sbFetchAllPages("incoming_invoices","select=id,date,status,supplier_name&date=gte."+iso(since)+"&order=date"),
    sbFetchAllPages("incoming_invoice_items","select=invoice_id,description,qty&order=id"),
    sbFetchAllPages("wh_movements","select=material_id,date&order=id"),
    loadSet()
  ]);
  var inv={};(res[0]||[]).forEach(function(i){if(!BAD_ST[String(i.status||"").toUpperCase()])inv[i.id]=i});
  var buys={};(res[1]||[]).forEach(function(it){var i=inv[it.invoice_id];if(!i||!i.date)return;var k=K(it.description);if(!k)return;(buys[k]=buys[k]||[]).push({d:String(i.date).slice(0,10),q:+it.qty||0,s:i.supplier_name||""})});
  var last={};(res[2]||[]).forEach(function(m){if(!m.material_id||!m.date)return;var d=String(m.date).slice(0,10);if(!last[m.material_id]||last[m.material_id]<d)last[m.material_id]=d});
  KR.meta={buys:buys,last:last};KR.at=Date.now();return KR.meta;
}
function ruleIndex(c){var ix={item:{},cat:{},wh:{},def:null};c.rules.forEach(function(r){if(r.scope==="default")ix.def=r;else if(r.scope==="item")ix.item[K(r.val)]=r;else if(r.scope==="cat")ix.cat[r.val]=r;else ix.wh[r.val]=r});return ix}

function compute(setOverride){
  var c=setOverride||cfg(),meta=KR.meta;if(!meta)return[];
  var ix=ruleIndex(c);
  var t=iso(today()),from=new Date(today());from.setDate(from.getDate()-c.period);var fromS=iso(from);
  var groups={};
  (typeof warehouseData!=="undefined"?warehouseData:[]).forEach(function(w){if(w.warehouse_id==="wh_finished")return;var k=K(w.name);if(!k)return;(groups[k]=groups[k]||[]).push(w)});
  var out=[];
  Object.keys(groups).forEach(function(k){
    var rows=groups[k];
    var main=rows.slice().sort(function(a,b){return(b.minQty>0)-(a.minQty>0)||(b.qty||0)-(a.qty||0)||(!!b.warehouse_id)-(!!a.warehouse_id)})[0];
    var qty=rows.reduce(function(s,w){return s+(+w.qty||0)},0);
    var manMin=rows.reduce(function(s,w){return Math.max(s,+w.minQty||0)},0);
    var b=meta.buys[k]||[];
    var inP=b.filter(function(x){return x.d>fromS&&x.d<=t});
    var q=inP.reduce(function(s,x){return s+x.q},0),days={};inP.forEach(function(x){days[x.d]=1});
    var n=Object.keys(days).length,lastBuy=b.reduce(function(s,x){return x.d>s?x.d:s},"");
    var d=q>0?q/c.period:0;
    var regular=n>=c.minBuys&&d>0&&!NOT_MAT.test(main.name);
    var cat=main.category||"",wh=main.warehouse_id||"";
    var rule=ix.item[k]||null,src="item";
    if(!rule&&manMin>0){rule={scope:"card",type:"fixed",n:manMin};src="card"}
    if(!rule&&ix.cat[cat]){rule=ix.cat[cat];src="cat"}
    if(!rule&&ix.wh[wh]){rule=ix.wh[wh];src="wh"}
    if(!rule){rule=ix.def;src="default"}
    var hasOwn=src==="item"||src==="card";
    if(!regular&&!hasOwn)return;
    var min=0;
    if(rule.type==="fixed")min=+rule.n||0;else if(rule.type==="days")min=regular?roundMin(d*(+rule.n||0)):0;
    var base=rows.reduce(function(s,w){var l=meta.last[w.sbId];return l&&l>s?l:s},"");
    var after=0,est=qty,since=0;
    if(c.est&&base&&d>0){after=b.filter(function(x){return x.d>base&&x.d<=t}).reduce(function(s,x){return s+x.q},0);since=Math.max(0,daysBetween(base,t));est=Math.max(0,qty+after-d*since)}
    var st=!(min>0)?"ok":est<min*0.6?"critical":est<min?"low":"ok";
    var sups={};inP.forEach(function(x){if(x.s)sups[x.s.replace(/\s+/g," ").trim()]=1});
    var rl=src==="card"?"мин. "+num(manMin)+" (карточка склада)":ruleText(rule)+" ("+(src==="item"?"товар":src==="default"?"по умолчанию":src==="cat"?"категория":"склад")+")";
    out.push({k:k,name:main.name,unit:main.unit||"шт",wh:wh,cat:cat,sbId:main.sbId,rows:rows.length,qty:qty,after:after,base:base,since:since,est:est,d:d,n:n,lastBuy:lastBuy,manMin:manMin,min:min,rule:rule,src:src,rl:rl,order:rule.type==="order",st:st,left:d>0?est/d:null,sup:Object.keys(sups).join("; ")});
  });
  var rank={critical:0,low:1,ok:2};
  out.sort(function(a,b){return rank[a.st]-rank[b.st]||((a.left==null?1e9:Math.floor(a.left))-(b.left==null?1e9:Math.floor(b.left)))||(b.d-a.d)||a.name.localeCompare(b.name,"ru")});
  return out;
}

async function ensure(force){
  if(KR.busy)return KR.busy;
  KR.busy=(async function(){try{await loadBase(force);KR.rows=compute();KR.err=""}catch(e){KR.err=e&&e.message||String(e);console.warn("Критичные остатки:",e)}finally{KR.busy=null}return KR.rows})();
  return KR.busy;
}

/* ---------- Дашборд ---------- */
function dashHtml(){
  var rows=(KR.rows||[]).filter(function(r){return r.st!=="ok"});
  var c=cfg(),nr=c.rules.length-1,def=ruleIndex(c).def;
  var head='<div style="font-size:11px;color:var(--text3);margin-bottom:6px">Минимум по правилам: '+E(ruleText(def))+' по умолчанию'+(nr?', своих правил '+nr:'')+'; расход по ЭСФ за '+c.period+' дн.</div>';
  function btn(){return'<div style="margin-top:8px"><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="krOpen()">🧮 Расчёт и правила минимума</button></div>'}
  if(KR.err)return head+'<div style="color:var(--amber);font-size:12px">Не удалось посчитать: '+E(KR.err)+'</div>';
  if(!rows.length)return head+'<div style="color:var(--green);font-size:13px;padding:8px 0">✅ Все материалы выше минимума ('+(KR.rows||[]).length+' под контролем)</div>'+btn();
  var top=rows.slice(0,8);
  return head+top.map(function(r){var red=r.st==="critical";return'<div style="display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:12px;cursor:pointer" onclick="krOpen(\''+E(r.k)+'\')" title="'+E(r.name+"\nПравило: "+r.rl)+'">'+
    '<span style="color:var(--text2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;flex:1">'+(red?'🔴 ':'🟡 ')+E(r.name)+'</span>'+
    '<span style="font-family:monospace;white-space:nowrap;color:'+(red?'var(--red)':'var(--amber)')+';font-weight:700">'+num(r.est)+' / '+num(r.min)+' '+E(r.unit)+'</span>'+
    '<span style="font-size:11px;color:var(--text3);white-space:nowrap;width:62px;text-align:right">'+(r.left==null?'—':r.left<1?'кончился':'≈'+Math.floor(r.left)+' дн.')+'</span></div>'}).join("")+
    (rows.length>top.length?'<div style="font-size:12px;color:var(--text3);padding-top:6px">и ещё '+(rows.length-top.length)+'</div>':'')+btn();
}
function dashRender(){
  var el=document.getElementById("dash-critical");if(!el)return;
  if(KR.rows&&!KR.busy){el.innerHTML=dashHtml();return}
  el.innerHTML='<div style="color:var(--text3);font-size:12px;padding:8px 0">Считаю по закупкам ЭСФ…</div>';
  ensure(false).then(function(){var e2=document.getElementById("dash-critical");if(e2)e2.innerHTML=dashHtml()});
}
function wrapDash(){
  if(typeof renderDashboard!=="function")return false;if(renderDashboard._krWrapped)return true;
  var o=renderDashboard;renderDashboard=function(){var r=o.apply(this,arguments);try{dashRender()}catch(e){console.warn("Критичные остатки: дашборд",e)}return r};
  for(var p in o)if(Object.prototype.hasOwnProperty.call(o,p))try{renderDashboard[p]=o[p]}catch(e){}
  renderDashboard._krWrapped=true;return true;
}

/* ---------- Окно ---------- */
var UI={tab:"calc",f:"bad",q:"",wh:"",focus:"",edit:null,dirty:false};
function modal(){
  var m=document.getElementById("kr-modal");if(m)return m;
  m=document.createElement("div");m.id="kr-modal";
  m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:10050;display:none;align-items:flex-start;justify-content:center;padding:24px 12px;overflow:auto";
  m.innerHTML='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;width:min(1280px,100%);max-width:100%;padding:16px 18px;box-shadow:0 10px 40px rgba(0,0,0,.4)">'+
    '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px"><div><div style="font-size:16px;font-weight:700">🧮 Критичные остатки</div>'+
    '<div style="font-size:12px;color:var(--text3)">Выдачи со склада пока не записываются, поэтому расход считается по закупкам ЭСФ. Минимум задают правила.</div></div>'+
    '<button class="btn btn-ghost btn-sm" onclick="krClose()">✕</button></div><div id="kr-body"></div></div>';
  m.addEventListener("click",function(e){if(e.target===m)krClose()});
  document.body.appendChild(m);return m;
}
function tabs(){var b=function(id,t){return'<button class="btn btn-'+(UI.tab===id?'primary':'ghost')+' btn-sm" style="font-size:12px" onclick="krTab(\''+id+'\')">'+t+'</button>'};
  return'<div style="display:flex;gap:6px;margin-bottom:10px">'+b("calc","📋 Расчёт")+b("rules","⚙ Правила минимума"+(UI.dirty?" •":""))+'</div>'}

function calcHtml(){
  var all=KR.rows||[],q=K(UI.q);
  var cnt={critical:0,low:0,ok:0};all.forEach(function(r){cnt[r.st]++});
  var rows=all.filter(function(r){
    if(UI.focus&&r.k!==UI.focus)return false;
    if(UI.f==="bad"&&r.st==="ok")return false;
    if(UI.f==="critical"&&r.st!=="critical")return false;
    if(UI.f==="own"&&!(r.src==="item"||r.src==="card"))return false;
    if(UI.f==="order"&&!r.order)return false;
    if(UI.wh&&r.wh!==UI.wh)return false;
    if(q&&r.k.indexOf(q)<0)return false;return true});
  var whs={};all.forEach(function(r){whs[r.wh]=(whs[r.wh]||0)+1});
  var h='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:8px;font-size:12px">'+
    '<select onchange="krUi(\'f\',this.value)" style="font-size:12px;width:auto">'+
      [["bad","🔴🟡 Ниже минимума ("+(cnt.critical+cnt.low)+")"],["critical","🔴 Критично ("+cnt.critical+")"],["all","Все под контролем ("+all.length+")"],["own","Со своим правилом товара"],["order","Под заказ"]].map(function(o){return'<option value="'+o[0]+'"'+(UI.f===o[0]?' selected':'')+'>'+o[1]+'</option>'}).join("")+'</select>'+
    '<select onchange="krUi(\'wh\',this.value)" style="font-size:12px;width:auto"><option value="">Все склады</option>'+Object.keys(whs).sort().map(function(w){return'<option value="'+E(w)+'"'+(UI.wh===w?' selected':'')+'>'+E(whName(w))+' ('+whs[w]+')</option>'}).join("")+'</select>'+
    '<input type="text" id="kr-q" placeholder="🔍 материал" value="'+E(UI.q)+'" oninput="krUi(\'q\',this.value,1)" style="font-size:12px;max-width:220px">'+
    (UI.focus?'<button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="krUi(\'focus\',\'\')">показать все</button>':'')+
    '<span style="color:var(--text3)">Показано: '+rows.length+'</span>'+
    '<button class="btn btn-ghost btn-sm" style="font-size:11px;margin-left:auto" onclick="krReload()">↻ Пересчитать</button></div>';
  var th='style="text-align:right;padding:6px 6px;font-size:11px;color:var(--text3);font-weight:600;white-space:nowrap"';
  var thl='style="text-align:left;padding:6px 6px;font-size:11px;color:var(--text3);font-weight:600"';
  h+='<div style="overflow:auto;max-height:60vh;border:1px solid var(--border);border-radius:8px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead style="position:sticky;top:0;background:var(--bg2)"><tr>'+
    '<th '+thl+'>Материал</th><th '+thl+'>Склад · категория</th><th '+th+' title="Остаток в ERP по последнему учёту">Остаток ERP</th><th '+th+' title="Куплено по ЭСФ после последнего учёта этой позиции">Приход после учёта</th>'+
    '<th '+th+'>Остаток расчётный</th><th '+th+' title="Куплено по ЭСФ за период ÷ дней периода">Расход в день</th><th '+th+'>Покупок</th><th '+th+'>Последняя</th>'+
    '<th '+thl+'>Правило</th><th '+th+'>Минимум</th><th '+th+'>Хватит на</th><th '+thl+'>Статус</th><th '+thl+'></th></tr></thead><tbody>';
  h+=rows.map(function(r){
    var col=r.st==="critical"?"var(--red)":r.st==="low"?"var(--amber)":"var(--green)";
    var stt=r.order?"⚪ под заказ":r.st==="critical"?"🔴 критично":r.st==="low"?"🟡 мало":"🟢 норма";
    var td='style="text-align:right;padding:5px 6px;font-family:monospace;white-space:nowrap"';
    return'<tr style="border-top:1px solid var(--border)'+(r.order?';opacity:.6':'')+'">'+
      '<td style="padding:5px 6px;max-width:320px" title="'+E(r.name+(r.sup?"\nПоставщики: "+r.sup:"")+(r.rows>1?"\nСтрок склада с этим названием: "+r.rows:""))+'">'+E(r.name)+(r.rows>1?' <span style="font-size:10px;color:var(--text3)">×'+r.rows+'</span>':'')+'</td>'+
      '<td style="padding:5px 6px;font-size:11px;color:var(--text3);white-space:nowrap">'+E(whName(r.wh))+(r.cat?' · '+E(r.cat):'')+'</td>'+
      '<td '+td+'>'+num(r.qty)+' '+E(r.unit)+'</td>'+
      '<td '+td+' title="'+(r.base?'Последний учёт '+fdate(r.base)+', прошло '+r.since+' дн.':'Движений по позиции нет')+'">'+(r.after?'+'+num(r.after):'—')+'</td>'+
      '<td '+td+'><b>'+num(r.est)+'</b></td>'+
      '<td '+td+'>'+(r.d?num(r.d,2):'—')+'</td>'+
      '<td '+td+'>'+(r.n||'—')+'</td>'+
      '<td '+td+'>'+fdate(r.lastBuy)+'</td>'+
      '<td style="padding:5px 6px;font-size:11px;white-space:nowrap;color:'+(r.src==="default"?"var(--text3)":"var(--text1)")+'">'+E(r.rl)+'</td>'+
      '<td '+td+'>'+(r.min?num(r.min):'—')+'</td>'+
      '<td '+td+'>'+(r.left==null?'—':r.left<1?'0 дн.':Math.floor(r.left)+' дн.')+'</td>'+
      '<td style="padding:5px 6px;white-space:nowrap;color:'+col+'">'+stt+'</td>'+
      '<td style="padding:5px 6px;white-space:nowrap">'+(canEdit()?'<button class="btn btn-ghost btn-sm" style="font-size:10px;padding:2px 6px" title="Своё правило для этого товара" onclick="krItemRule(\''+E(r.k)+'\')">⚙ правило</button>':'')+'</td></tr>'}).join("")||'<tr><td colspan="13" style="padding:18px;text-align:center;color:var(--text3)">Нет позиций по фильтру</td></tr>';
  h+='</tbody></table></div>';
  var c=cfg();
  h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;line-height:1.5">Расход в день = куплено по ЭСФ за '+c.period+' дн. ÷ '+c.period+' (отменённые и отозванные ЭСФ не считаются; ЭСФ и склад сравниваются по названию). '+
    'В расчёт попадают материалы, которые покупали не меньше '+c.minBuys+' раз за период, и товары со своим правилом. '+
    'Правило ищется так: товар → «Мин. запас» в карточке склада → категория → склад → по умолчанию. Критично — остаток меньше 60% минимума, мало — меньше минимума. '+
    (c.est?'Остаток расчётный: остаток ERP + приход по ЭСФ после последнего учёта − расход за прошедшие дни. Когда кладовщик начнёт проводить выдачи и приходы, отсчёт пойдёт от последнего движения позиции.':'Остаток берётся как в ERP.')+'</div>';
  return h;
}

function rulesHtml(){
  var ed=UI.edit,can=canEdit(),all=KR.rows||[];
  var cats={},whs={};(typeof warehouseData!=="undefined"?warehouseData:[]).forEach(function(w){if(w.warehouse_id==="wh_finished")return;if(w.category)cats[w.category]=(cats[w.category]||0)+1;if(w.warehouse_id)whs[w.warehouse_id]=1});
  var prev=compute(ed),cnt={critical:0,low:0};prev.forEach(function(r){if(cnt[r.st]!=null)cnt[r.st]++});
  var cur={critical:0,low:0};all.forEach(function(r){if(cur[r.st]!=null)cur[r.st]++});
  var dis=can?'':' disabled';
  var h='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Правило для товара главнее правила категории, категория главнее склада, склад главнее правила по умолчанию. «Мин. запас» в карточке склада считается правилом товара. Строк можно добавлять и удалять сколько нужно.</div>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:8px 12px;background:var(--bg3);border-radius:8px;margin-bottom:10px;font-size:12px">'+
    '<label>Расход считать за <input type="number" min="30" max="730" style="width:64px;font-size:12px;padding:3px 6px" value="'+ed.period+'"'+dis+' onchange="krSet(\'period\',this.value)"> дн.</label>'+
    '<label>Покупок не меньше <input type="number" min="1" max="20" style="width:54px;font-size:12px;padding:3px 6px" value="'+ed.minBuys+'"'+dis+' onchange="krSet(\'minBuys\',this.value)"></label>'+
    '<label style="cursor:pointer"><input type="checkbox"'+(ed.est?' checked':'')+dis+' onchange="krSet(\'est\',this.checked)"> расчётный остаток</label></div>';
  var order={item:0,cat:1,wh:2,default:3};
  var list=ed.rules.map(function(r,i){return{r:r,i:i}}).sort(function(a,b){return order[a.r.scope]-order[b.r.scope]||a.i-b.i});
  var sel='style="font-size:12px;width:auto;max-width:100%"';
  h+='<div style="overflow:auto;border:1px solid var(--border);border-radius:8px"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr style="background:var(--bg2)">'+
    '<th style="text-align:left;padding:6px">Для чего</th><th style="text-align:left;padding:6px">Что именно</th><th style="text-align:left;padding:6px">Правило</th><th style="text-align:left;padding:6px">Число</th><th style="text-align:left;padding:6px">Затронет</th><th></th></tr></thead><tbody>';
  h+=list.map(function(x){var r=x.r,i=x.i,isDef=r.scope==="default";
    var scope=isDef?'<b>По умолчанию</b>':'<select '+sel+dis+' onchange="krRule('+i+',\'scope\',this.value)">'+["item","cat","wh"].map(function(s){return'<option value="'+s+'"'+(r.scope===s?' selected':'')+'>'+SCOPES[s]+'</option>'}).join("")+'</select>';
    var what;
    if(isDef)what='<span style="color:var(--text3)">все остальные материалы</span>';
    else if(r.scope==="cat")what='<select '+sel+dis+' onchange="krRule('+i+',\'val\',this.value)"><option value="">— выберите —</option>'+Object.keys(cats).sort().map(function(c){return'<option value="'+E(c)+'"'+(r.val===c?' selected':'')+'>'+E(c)+' ('+cats[c]+')</option>'}).join("")+'</select>';
    else if(r.scope==="wh")what='<select '+sel+dis+' onchange="krRule('+i+',\'val\',this.value)"><option value="">— выберите —</option>'+Object.keys(whs).sort().map(function(w){return'<option value="'+E(w)+'"'+(r.val===w?' selected':'')+'>'+E(whName(w))+'</option>'}).join("")+'</select>';
    else what='<input type="text" list="kr-names" style="font-size:12px;width:320px;max-width:100%" placeholder="начните вводить название" value="'+E(r.name||r.val)+'"'+dis+' onchange="krRule('+i+',\'val\',this.value)">'+(r.val&&!prev.some(function(p){return p.k===K(r.val)})&&!(typeof warehouseData!=="undefined"&&warehouseData.some(function(w){return K(w.name)===K(r.val)}))?' <span style="color:var(--amber);font-size:11px">нет на складе</span>':'');
    var types=r.scope==="item"?["days","fixed","order"]:["days","order"];
    var type='<select '+sel+dis+' onchange="krRule('+i+',\'type\',this.value)">'+types.map(function(t){return'<option value="'+t+'"'+(r.type===t?' selected':'')+'>'+TYPES[t]+'</option>'}).join("")+'</select>';
    var n=r.type==="order"?'<span style="color:var(--text3)">—</span>':'<input type="number" min="0" step="any" style="width:80px;font-size:12px;padding:3px 6px" value="'+(r.n||"")+'"'+dis+' onchange="krRule('+i+',\'n\',this.value)">';
    var hit=prev.filter(function(p){return p.rule===r}).length;
    return'<tr style="border-top:1px solid var(--border)"><td style="padding:5px 6px">'+scope+'</td><td style="padding:5px 6px">'+what+'</td><td style="padding:5px 6px">'+type+'</td><td style="padding:5px 6px">'+n+'</td><td style="padding:5px 6px;color:var(--text3);white-space:nowrap">'+hit+' мат.</td>'+
      '<td style="padding:5px 6px">'+(isDef||!can?'':'<button class="btn btn-ghost btn-sm" style="font-size:11px;color:var(--red)" title="Удалить правило" onclick="krRuleDel('+i+')">🗑</button>')+'</td></tr>'}).join("");
  h+='</tbody></table></div><datalist id="kr-names">'+all.slice().sort(function(a,b){return a.name.localeCompare(b.name,"ru")}).map(function(r){return'<option value="'+E(r.name)+'">'}).join("")+'</datalist>';
  h+='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px;font-size:12px">'+
    (can?'<button class="btn btn-ghost btn-sm" onclick="krRuleAdd(\'item\')">+ Правило для товара</button><button class="btn btn-ghost btn-sm" onclick="krRuleAdd(\'cat\')">+ для категории</button><button class="btn btn-ghost btn-sm" onclick="krRuleAdd(\'wh\')">+ для склада</button>':'<span style="color:var(--text3)">Менять правила могут директор и бухгалтер.</span>')+
    '<span style="margin-left:auto;color:var(--text2)">С этими правилами: 🔴 '+cnt.critical+' · 🟡 '+cnt.low+(UI.dirty?' <span style="color:var(--text3)">(сейчас 🔴 '+cur.critical+' · 🟡 '+cur.low+')</span>':'')+'</span>'+
    (can?'<button class="btn btn-ghost btn-sm"'+(UI.dirty?'':' disabled')+' onclick="krRulesReset()">Отменить правки</button><button class="btn btn-primary btn-sm"'+(UI.dirty?'':' disabled')+' onclick="krRulesSave()">Сохранить правила</button>':'')+'</div>';
  var s=cfg();h+='<div style="font-size:11px;color:var(--text3);margin-top:6px">'+(s.by?'Последнее сохранение: '+E(s.by)+(s.at?', '+E(new Date(s.at).toLocaleString("ru-RU")):''):'Правила ещё не сохранялись, действует правило по умолчанию 14 дн.')+'</div>';
  return h;
}
function draw(){var b=document.getElementById("kr-body");if(!b)return;if(KR.busy||!KR.rows){b.innerHTML=tabs()+'<div style="padding:30px;text-align:center;color:var(--text3)">Считаю по закупкам ЭСФ…</div>';return}
  if(!UI.edit)UI.edit=clone(cfg());
  b.innerHTML=tabs()+(KR.err?'<div style="color:var(--amber);margin-bottom:8px">Не удалось загрузить: '+E(KR.err)+'</div>':'')+(UI.tab==="rules"?rulesHtml():calcHtml())}
function touch(){UI.dirty=true;draw()}
window.krOpen=function(k,tab){var m=modal();m.style.display="flex";UI.focus=k||"";UI.tab=tab||"calc";if(k)UI.f="all";draw();ensure(false).then(function(){if(!UI.dirty)UI.edit=clone(cfg());draw()})};
window.krClose=function(){if(UI.dirty&&!confirm("Правила не сохранены. Закрыть без сохранения?"))return;UI.dirty=false;UI.edit=null;var m=document.getElementById("kr-modal");if(m)m.style.display="none"};
window.krTab=function(t){UI.tab=t;draw()};
window.krUi=function(f,v,keep){UI[f]=v;draw();if(keep){var inp=document.getElementById("kr-q");if(inp){inp.focus();try{var L=inp.value.length;inp.setSelectionRange(L,L)}catch(e){}}}};
window.krReload=function(){KR.rows=null;draw();ensure(true).then(function(){if(!UI.dirty)UI.edit=clone(cfg());draw();dashRender()})};
window.krSet=function(f,v){UI.edit[f]=f==="est"?!!v:+v;UI.edit=norm(UI.edit);touch()};
window.krRule=function(i,f,v){var r=UI.edit.rules[i];if(!r)return;
  if(f==="scope"){r.scope=v;r.val="";r.name="";if(v!=="item"&&r.type==="fixed")r.type="days"}
  else if(f==="val"){if(r.scope==="item"){var hit=(KR.rows||[]).find(function(x){return x.k===K(v)})||(typeof warehouseData!=="undefined"?warehouseData:[]).find(function(w){return K(w.name)===K(v)});r.name=hit?hit.name:v;r.val=r.name}else r.val=v}
  else if(f==="type"){r.type=v;if(v==="days"&&!(r.n>0))r.n=14}
  else if(f==="n")r.n=Math.max(0,+v||0);
  touch()};
window.krRuleAdd=function(scope,val,name){UI.edit.rules.push({scope:scope,val:val||"",name:name||val||"",type:"days",n:14});UI.tab="rules";touch()};
window.krRuleDel=function(i){var r=UI.edit.rules[i];if(!r||r.scope==="default")return;UI.edit.rules.splice(i,1);touch()};
window.krItemRule=function(k){var r=(KR.rows||[]).find(function(x){return x.k===k});if(!r)return;if(!UI.edit)UI.edit=clone(cfg());
  var ex=UI.edit.rules.findIndex(function(x){return x.scope==="item"&&K(x.val)===k});UI.tab="rules";if(ex<0)krRuleAdd("item",r.name,r.name);else draw()};
window.krRulesReset=function(){UI.edit=clone(cfg());UI.dirty=false;draw()};
window.krRulesSave=async function(){
  if(!canEdit()){alert("Менять правила могут директор и бухгалтер.");return}
  var ed=norm(UI.edit),bad=ed.rules.filter(function(r){return r.scope!=="default"&&!r.val||r.type!=="order"&&!(r.n>0)});
  if(bad.length){alert("Заполните все строки: что именно и число ("+bad.length+" не заполнено).");return}
  var seen={},dup=ed.rules.filter(function(r){var k=r.scope+"|"+K(r.val);if(seen[k])return true;seen[k]=1;return false});
  if(dup.length){alert("Два правила для одного и того же: "+dup.map(function(r){return ruleWhere(r)+(r.scope==="item"?" «"+r.name+"»":"")}).join(", "));return}
  ed.by=window._currentUser||"";ed.at=(new Date).toISOString();
  try{await sbUpsert("app_settings",[{key:SET_KEY,value:{period:ed.period,minBuys:ed.minBuys,est:ed.est,rules:ed.rules,by:ed.by,at:ed.at},updated_at:ed.at}],"key")}
  catch(e){alert("Не удалось сохранить правила: "+(e&&e.message||e));return}
  KR.set=ed;UI.edit=clone(ed);UI.dirty=false;KR.rows=compute();draw();dashRender();
};

/* ---------- кнопка на Складе ---------- */
function addWhButton(){
  var pg=document.getElementById("page-warehouse");if(!pg||document.getElementById("kr-wh-btn"))return;
  var bar=pg.querySelector(".section-header > div[style*='display:flex']");if(!bar)return;
  var b=document.createElement("button");b.id="kr-wh-btn";b.className="btn btn-ghost btn-sm";b.textContent="🧮 Минимум по расходу";b.onclick=function(){krOpen()};
  bar.insertBefore(b,bar.firstChild);
}
window.krData=function(){return{rows:KR.rows,cfg:cfg(),err:KR.err,edit:UI.edit,compute:compute}};
function init(){var tries=0;(function t(){var ok=wrapDash();addWhButton();if(!ok&&tries++<40)setTimeout(t,250)})();
  if(document.getElementById("page-dashboard")&&document.getElementById("page-dashboard").classList.contains("active"))setTimeout(dashRender,300)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
