/* «🧰 Основные средства и инструмент» — этап 1 (02.01.2027).
   Карточки станков, оборудования и инструмента (фото, инв. номер, участок, ответственный, состояние),
   выдача / возврат / невозврат инструмента сотруднику актом на печать, экран «У кого что», журнал актов,
   постановка на учёт из покупок (строки входящих ЭСФ, расходы «станки и оборудование» / «инструмент»).
   Порог его решением 02.01.2027: дороже 300 000 ₸ за единицу — основное средство, дешевле — инструмент.
   Данные только через rpc erp_as_* (таблицы erp_assets, erp_asset_moves закрыты RLS).
   Ведут: director, accountant, darhan и логины с галочкой «Основные средства» (pages ? 'assets').
   Этап 2: прямолинейная амортизация (с месяца после ввода), остаточная стоимость и износ, ведомость за месяц,
   инструмент на сотрудниках с учётом износа, калькулятор удержания за невозврат (→ «Займы и удержания»), журнал ремонтов. */
(function(){
var OS_LIMIT=300000;
var WHO=["director","accountant","darhan"];
var GROUPS=[["Станки и оборудование","🏭",120],["Окрасочное и покрасочное","🎨",84],["Электроинструмент","🔌",36],["Пневмоинструмент","💨",36],["Ручной инструмент","🔨",24],["Измерительный инструмент","📏",36],["Оснастка и приспособления","🧲",36],["Компьютеры и оргтехника","💻",36],["Мебель и инвентарь","🪑",60],["Транспорт","🚚",84],["Прочее","📦",36]];
var ST={work:["работает","var(--green)"],repair:["в ремонте","var(--amber)"],idle:["простаивает","var(--text3)"],off:["списан","var(--red)"]};
var KIND={issue:"Выдача",return:"Возврат",lost:"Невозврат"};
var BK="project-files";
var S={tab:"over",data:null,busy:null,err:"",at:0,q:"",fKind:"",fGrp:"",fSite:"",fSt:"",showOff:false,hq:"",hOpen:{},
       act:{kind:"issue",staff:"",at:"",note:"",lines:[],q:""},cand:null,candErr:"",jq:"",edit:null,photosBusy:false,
       cv:"ved",cm:"",cSite:"",cEmp:"",cSel:{},cMonthly:""};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function me(){return String(window._currentUser||"").toLowerCase()}
function U(){try{return typeof _USERS!=="undefined"?_USERS[me()]:null}catch(e){return null}}
function can(){var l=me();if(!l||l==="__pin__")return false;if(WHO.indexOf(l)>=0)return true;var u=U();var p=u&&u.pages;if(typeof p==="string"){try{p=JSON.parse(p)}catch(e){p=[]}}return Array.isArray(p)&&p.indexOf("assets")>=0}
function tg(n){return n==null||n===""||isNaN(+n)?"":Math.round(+n).toLocaleString("ru-RU")}
function money(n){return tg(n)+" ₸"}
function mln(n){n=+n||0;return Math.abs(n)>=1e6?(n/1e6).toLocaleString("ru-RU",{minimumFractionDigits:1,maximumFractionDigits:1})+" млн ₸":money(n)}
function qf(n){n=+n||0;return n.toLocaleString("ru-RU",{maximumFractionDigits:3})}
function dt(s){s=String(s||"");var m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+"."+m[2]+"."+m[1]:""}
function today(){var d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function grpIcon(g){for(var i=0;i<GROUPS.length;i++)if(GROUPS[i][0]===g)return GROUPS[i][1];return"📦"}
function grpLife(g){for(var i=0;i<GROUPS.length;i++)if(GROUPS[i][0]===g)return GROUPS[i][2];return 36}
/* ---------- износ: прямолинейно, с месяца после ввода (или покупки), до конца срока или месяца списания ---------- */
function ymOf(s){var m=String(s||"").match(/^(\d{4})-(\d{2})/);return m?+m[1]*12+(+m[2]-1):null}
function ymStr(n){return Math.floor(n/12)+"-"+String(n%12+1).padStart(2,"0")}
function ymRu(n){var M=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];return M[n%12]+" "+Math.floor(n/12)}
function curYm(){var d=new Date();return d.getFullYear()*12+d.getMonth()}
/* am(a, ym): на конец месяца ym; null, если нет цены, срока или даты */
function am(a,ym){if(a.cost==null||!a.life_months)return null;var base=ymOf(a.start_date||a.purchase_date);if(base==null)return null;
  var q=+a.qty||1,cost=(+a.cost)*q,salv=Math.min(cost,(+a.salvage||0)*q),L=+a.life_months,mon=(cost-salv)/L,first=base+1;
  var offYm=a.status==="off"&&a.off_date?ymOf(a.off_date):null;var lastCalc=offYm!=null?Math.min(ym,offYm):ym;
  var n=Math.max(0,Math.min(L,lastCalc-first+1));var nPrev=Math.max(0,Math.min(L,Math.min(ym-1,offYm!=null?offYm:ym)-first+1));
  var acc=Math.min(cost-salv,mon*n),accPrev=Math.min(cost-salv,mon*nPrev);
  return{cost:cost,salv:salv,mon:mon,months:n,life:L,first:first,endYm:first+L-1,acc:acc,month:acc-accPrev,accPrev:accPrev,resid:cost-acc,pct:cost?acc/cost*100:0,done:n>=L,off:offYm!=null&&offYm<=ym}}
function residUnit(a,ym){var r=am(a,ym==null?curYm():ym);if(!r)return a.cost!=null?+a.cost:null;return r.resid/(+a.qty||1)}
function wearPct(a){var r=am(a,curYm());return r?r.pct:null}

function rpc(fn,body){var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
  return fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},H,{"Content-Type":"application/json"}),body:JSON.stringify(body||{})})
   .then(function(r){return r.text().then(function(t){var j=null;try{j=t?JSON.parse(t):null}catch(e){}if(!r.ok){var m=(j&&j.message)||("ошибка "+r.status);if(r.status===404)m="Раздел ещё не включён в базе.";throw new Error(m)}return j})})}
function purl(p){return SUPABASE_URL+"/storage/v1/object/public/"+BK+"/"+String(p).split("/").map(encodeURIComponent).join("/")}

/* ---------- данные ---------- */
function load(force){
  if(S.busy&&!force)return S.busy;
  if(!force&&S.data&&Date.now()-S.at<3*60*1000)return Promise.resolve();
  S.err="";
  S.busy=rpc("erp_as_data",{}).then(function(d){S.data=prep(d||{});S.at=Date.now();S.busy=null},function(e){S.err=e.message;S.busy=null});
  return S.busy}
function prep(d){
  d.assets=d.assets||[];d.moves=d.moves||[];d.sites=d.sites||[];d.staff=d.staff||[];d.repairs=d.repairs||[];
  var byId={};d.assets.forEach(function(a){a.hold={};a.out=0;a.wait=0;a.reps=[];a.repCost=0;byId[a.id]=a});
  d.repairs.forEach(function(r){var a=byId[r.asset_id];if(a){a.reps.push(r);a.repCost+=+r.cost||0}});
  d.byId=byId;d.siteById={};d.sites.forEach(function(s){d.siteById[s.id]=s});
  d.staffById={};d.staffByName={};d.staff.forEach(function(s){d.staffById[s.id]=s;d.staffByName[s.name]=s});
  var people={};
  d.moves.slice().reverse().forEach(function(m){if(m.cancelled_at)return;var a=byId[m.asset_id];if(!a)return;var k=m.emp_name;var sg=m.kind==="issue"?1:-1;
    a.hold[k]=(a.hold[k]||0)+sg*(+m.qty);a.out+=sg*(+m.qty);
    var p=people[k]||(people[k]={name:k,staff_id:m.staff_id,items:{},since:m.at});
    var it=p.items[a.id]||(p.items[a.id]={a:a,qty:0,since:m.at,acts:[],wait:0});
    it.qty+=sg*(+m.qty);if(m.kind==="issue"){it.acts.push(m.act_no);if(!m.ack_at)it.wait+=+m.qty}else{if(it.wait>0)it.wait=Math.max(0,it.wait-(+m.qty))}});
  d.people=Object.keys(people).map(function(k){var p=people[k];p.list=Object.keys(p.items).map(function(i){return p.items[i]}).filter(function(i){return i.qty>0.0001});
    p.qty=p.list.reduce(function(s,i){return s+i.qty},0);p.sum=p.list.reduce(function(s,i){return s+i.qty*(+i.a.cost||0)},0);p.wait=p.list.reduce(function(s,i){return s+i.wait},0);
    p.noCost=p.list.filter(function(i){return i.a.cost==null}).length;var st=d.staffByName[p.name];p.pos=st&&st.pos||"";p.fired=st?(st.active===false||!!st.fired):false;return p})
   .filter(function(p){return p.list.length}).sort(function(a,b){return b.sum-a.sum||a.name.localeCompare(b.name,"ru")});
  var acts={};d.moves.forEach(function(m){var x=acts[m.act_no]||(acts[m.act_no]={no:m.act_no,kind:m.kind,at:m.at,emp:m.emp_name,staff_id:m.staff_id,by:m.by_name,created:m.created_at,lines:[],cancelled:!!m.cancelled_at,cnote:m.cancel_note,ack:true});x.lines.push(m);if(m.kind==="issue"&&!m.ack_at&&!m.cancelled_at)x.ack=false});
  d.acts=Object.keys(acts).map(function(k){return acts[k]}).sort(function(a,b){return String(b.created).localeCompare(String(a.created))});
  return d}

/* ---------- общие кусочки ---------- */
function css(){if(document.getElementById("os-css"))return;var st=document.createElement("style");st.id="os-css";st.textContent=
 ".os-wrap{max-width:1280px}.os-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:4px 0 14px}.os-tab{padding:7px 14px;border-radius:999px;border:1px solid var(--border);background:var(--bg2);cursor:pointer;font-size:13px;color:var(--text2)}"
+".os-tab.on{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}.os-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:14px}"
+".os-kpi{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;cursor:default}.os-kpi.cl{cursor:pointer}.os-kpi.cl:hover{border-color:var(--accent)}.os-kpi .v{font-size:22px;font-weight:700;margin:2px 0}.os-kpi .l{font-size:12px;color:var(--text3)}.os-kpi .s{font-size:12px;color:var(--text2)}"
+".os-panel{background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin-bottom:12px}.os-panel h4{margin:0 0 8px;font-size:14px}"
+".os-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px}.os-card{background:var(--bg2);border:1px solid var(--border);border-radius:12px;overflow:hidden;cursor:pointer;display:flex;flex-direction:column;transition:border-color .15s,box-shadow .15s}"
+".os-card:hover{border-color:var(--accent);box-shadow:0 2px 10px rgba(0,0,0,.08)}.os-ph{height:120px;background:var(--bg);display:flex;align-items:center;justify-content:center;font-size:44px;position:relative}.os-ph img{width:100%;height:100%;object-fit:cover}"
+".os-badge{position:absolute;top:8px;left:8px;font-size:11px;padding:2px 8px;border-radius:999px;background:var(--bg2);border:1px solid var(--border);font-weight:600}.os-inv{position:absolute;top:8px;right:8px;font-size:11px;padding:2px 8px;border-radius:6px;background:rgba(0,0,0,.55);color:#fff;font-family:monospace}"
+".os-cb{padding:9px 11px;display:grid;gap:3px;font-size:12px}.os-cb .n{font-weight:600;font-size:13px;color:var(--text)}.os-cb .m{color:var(--text3)}.os-chip{display:inline-block;padding:2px 8px;border-radius:999px;border:1px solid var(--border);font-size:11px;margin:1px 2px 1px 0}"
+".os-bar{height:8px;border-radius:4px;background:var(--bg);overflow:hidden}.os-bar>i{display:block;height:100%;background:var(--accent)}.os-f{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}"
+".os-f input,.os-f select,.os-in{font-size:13px;padding:7px 9px;border-radius:8px;border:1px solid var(--border);background:var(--bg2);color:var(--text)}.os-t{width:100%;border-collapse:collapse;font-size:13px}.os-t th{text-align:left;color:var(--text3);font-weight:500;font-size:12px;padding:6px 8px;border-bottom:1px solid var(--border)}"
+".os-t td{padding:7px 8px;border-bottom:1px solid var(--border);vertical-align:top}.os-t tr.cl{cursor:pointer}.os-t tr.cl:hover td{background:var(--bg)}.r{text-align:right}.os-warn{color:var(--amber)}.os-red{color:var(--red)}.os-mut{color:var(--text3)}"
+".os-mode{display:inline-flex;border:1px solid var(--border);border-radius:10px;overflow:hidden}.os-mode button{border:0;background:var(--bg2);padding:8px 14px;cursor:pointer;font-size:13px;color:var(--text2)}.os-mode button.on{background:var(--accent);color:#fff;font-weight:600}"
+".os-pick{max-height:300px;overflow:auto;border:1px solid var(--border);border-radius:10px}.os-pick div.it{display:flex;gap:10px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--border);cursor:pointer;font-size:13px}.os-pick div.it:hover{background:var(--bg)}"
+".os-step{display:inline-flex;align-items:center;gap:4px}.os-step button{width:26px;height:26px;border-radius:6px;border:1px solid var(--border);background:var(--bg);cursor:pointer}.os-step input{width:58px;text-align:center}"
+".os-mod{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10040;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 8px}.os-box{background:var(--bg2);border:1px solid var(--border);border-radius:14px;width:980px;max-width:100%;padding:16px 18px}"
+".os-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.os-form label{display:grid;gap:3px;font-size:12px;color:var(--text2)}.os-form .w2{grid-column:span 2}@media(max-width:720px){.os-form{grid-template-columns:1fr}.os-form .w2{grid-column:span 1}}"
+".os-thumbs{display:flex;gap:6px;flex-wrap:wrap}.os-thumbs .th{position:relative}.os-thumbs img{width:76px;height:76px;object-fit:cover;border-radius:8px;border:1px solid var(--border)}.os-thumbs .x{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;border:0;background:var(--red);color:#fff;cursor:pointer;font-size:11px}"
+".os-hint{font-size:12px;color:var(--text3)}.os-ok{color:var(--green)}";
 document.head.appendChild(st)}
function siteName(id){var s=S.data&&S.data.siteById[id];return s?((s.icon?s.icon+" ":"")+s.name):""}
function stBadge(s){var x=ST[s]||ST.work;return'<span class="os-badge" style="color:'+x[1]+'">'+E(x[0])+"</span>"}
function kindLbl(k){return k==="os"?"Основное средство":"Инструмент"}

/* ---------- отрисовка ---------- */
function render(){var b=document.getElementById("os-body");if(!b)return;css();
  if(!can()){b.innerHTML='<div class="os-panel">Раздел ведут директор, гл. бухгалтер, Дархан или логин с галочкой «Основные средства» в Персонал → Пользователи.</div>';return}
  var h='<div class="os-wrap"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px"><div style="font-size:18px;font-weight:700">🧰 Основные средства и инструмент</div>'
   +'<div class="os-hint">Порог: дороже '+tg(OS_LIMIT)+' ₸ за единицу — основное средство, дешевле — инструмент</div>'
   +'<div style="margin-left:auto;display:flex;gap:6px"><button class="btn btn-ghost btn-sm" onclick="osReload()">⟳ Обновить</button><button class="btn btn-primary btn-sm" onclick="osEdit(0)">+ Добавить</button></div></div>';
  var T=[["over","📊 Обзор"],["list","🗂 Объекты"],["who","👷 У кого что"],["act","📝 Выдать / вернуть"],["calc","🧮 Расчёты"],["log","📒 Акты"],["buy","🧾 Из покупок"]];
  h+='<div class="os-tabs">'+T.map(function(t){return'<div class="os-tab'+(S.tab===t[0]?" on":"")+'" onclick="osTab(\''+t[0]+'\')">'+t[1]+"</div>"}).join("")+"</div>";
  if(S.err)h+='<div class="os-panel os-red">'+E(S.err)+"</div>";
  else if(!S.data)h+='<div class="os-panel os-mut">Загружаю…</div>';
  else h+=({over:hOver,list:hList,who:hWho,act:hAct,calc:hCalc,log:hLog,buy:hBuy}[S.tab]||hOver)();
  b.innerHTML=h+"</div>";
  if(S.tab==="act")actAfter()}

function totals(){var d=S.data,live=d.assets.filter(function(a){return a.status!=="off"});
  var os=live.filter(function(a){return a.kind==="os"}),tl=live.filter(function(a){return a.kind==="tool"});
  var sum=function(arr){return arr.reduce(function(s,a){return s+(+a.cost||0)*(+a.qty||0)},0)};
  var onP=d.people.reduce(function(s,p){return s+p.sum},0),onQ=d.people.reduce(function(s,p){return s+p.qty},0),wait=d.people.reduce(function(s,p){return s+p.wait},0);
  return{live:live,os:os,tl:tl,osSum:sum(os),tlSum:sum(tl),tlQty:tl.reduce(function(s,a){return s+(+a.qty||0)},0),osNoCost:os.filter(function(a){return a.cost==null}).length,
    tlNoCost:tl.filter(function(a){return a.cost==null}).length,onP:onP,onQ:onQ,wait:wait,people:d.people.length,fired:d.people.filter(function(p){return p.fired}).length,
    rep:live.filter(function(a){return a.status==="repair"}).length,idle:live.filter(function(a){return a.status==="idle"}).length}}
function hOver(){var d=S.data,t=totals();
  var k=function(v,l,s,onc){return'<div class="os-kpi'+(onc?" cl":"")+'"'+(onc?' onclick="'+onc+'"':"")+'><div class="l">'+l+'</div><div class="v">'+v+'</div><div class="s">'+(s||"")+"</div></div>"};
  var h='<div class="os-kpis">'
   +k(t.os.length,"🏭 Основные средства",(t.osSum?mln(t.osSum):"стоимость не внесена")+(t.osNoCost?' · <span class="os-warn">без цены: '+t.osNoCost+"</span>":""),"osGo('list','os')")
   +(function(){var cy=curYm(),res=0,mon=0,n=0;t.os.forEach(function(a){var r=am(a,cy);if(r){n++;res+=r.resid;mon+=r.done?0:r.mon}});return k(n?mln(res):"—","📉 Остаточная стоимость ОС",n?"износ "+mln(mon)+" в месяц · посчитано по "+n+" из "+t.os.length:"нужны цена, срок и дата ввода","osTab('calc')")})()
   +k(qf(t.tlQty)+" шт.","🔧 Инструмент",t.tl.length+" позиций · "+(t.tlSum?mln(t.tlSum):"стоимость не внесена"),"osGo('list','tool')")
   +k(t.people,"👷 Инструмент на людях",qf(t.onQ)+" шт. на "+mln(t.onP)+(t.fired?' · <span class="os-red">у уволенных: '+t.fired+"</span>":""),"osTab('who')")
   +k(qf(t.wait)+" шт.","✍ Ждут подтверждения",t.wait?"работник подтверждает получение в Личном кабинете":"все выдачи подтверждены","osTab('who')")
   +k(t.rep+" / "+t.idle,"🛠 В ремонте / простаивает",t.rep||t.idle?"откройте карточку, чтобы поменять":"все работают","osGo('list','','repair')")+"</div>";
  // по участкам
  var rows={};t.live.forEach(function(a){var s=a.site_id||"";var r=rows[s]||(rows[s]={id:s,os:0,tl:0,sum:0,held:0});if(a.kind==="os")r.os++;else r.tl+=+a.qty||0;r.sum+=(+a.cost||0)*(+a.qty||0);r.held+=a.out});
  var list=Object.keys(rows).map(function(k){return rows[k]}).sort(function(a,b){return b.sum-a.sum||b.os-a.os});var mx=Math.max.apply(null,list.map(function(r){return r.sum}).concat([1]));
  h+='<div class="os-panel"><h4>По участкам</h4><table class="os-t"><tr><th>Участок</th><th class="r">ОС, шт.</th><th class="r">Инструмент, шт.</th><th class="r">На руках</th><th style="width:30%">Стоимость</th></tr>'
   +list.map(function(r){return'<tr class="cl" onclick="osGo(\'list\',\'\',\'\',\''+E(r.id||"-")+'\')"><td>'+(r.id?E(siteName(r.id)||r.id):'<span class="os-mut">без участка</span>')+'</td><td class="r">'+r.os+'</td><td class="r">'+qf(r.tl)+'</td><td class="r">'+qf(r.held)+'</td><td><div style="display:flex;gap:8px;align-items:center"><div class="os-bar" style="flex:1"><i style="width:'+Math.round(r.sum/mx*100)+'%"></i></div><span style="min-width:90px;text-align:right">'+(r.sum?mln(r.sum):'<span class="os-mut">—</span>')+"</span></div></td></tr>"}).join("")+"</table></div>";
  // что заполнить
  var need=t.live.filter(function(a){return a.cost==null||!a.purchase_date&&!a.start_date});
  if(need.length)h+='<div class="os-panel"><h4>Что дописать в карточках <span class="os-mut" style="font-weight:400">'+need.length+' шт.</span></h4><div class="os-hint" style="margin-bottom:6px">Без цены и даты не посчитать износ и стоимость инструмента на сотрудниках (этап 2). Цены и даты удобнее всего взять из 1С (ведомость ОС) или из ЭСФ покупки во вкладке «Из покупок».</div>'
   +need.slice(0,12).map(function(a){return'<span class="os-chip" style="cursor:pointer" onclick="osEdit('+a.id+')">'+E(a.inv_no)+" "+E(a.name)+"</span>"}).join("")+(need.length>12?' <span class="os-mut">и ещё '+(need.length-12)+"</span>":"")+"</div>";
  var fired=d.people.filter(function(p){return p.fired});
  if(fired.length)h+='<div class="os-panel"><h4 class="os-red">Инструмент у уволенных</h4>'+fired.map(function(p){return'<div style="padding:4px 0">'+E(p.name)+" — "+qf(p.qty)+" шт., "+money(p.sum)+' <button class="btn btn-ghost btn-sm" onclick="osActFor(\''+E(p.staff_id||"")+'\',\'return\')">Оформить возврат</button> <button class="btn btn-ghost btn-sm" onclick="osActFor(\''+E(p.staff_id||"")+'\',\'lost\')">Невозврат</button></div>'}).join("")+"</div>";
  var last=d.acts.slice(0,6);
  h+='<div class="os-panel"><h4>Последние акты</h4>'+(last.length?'<table class="os-t">'+last.map(actRow).join("")+"</table>":'<div class="os-mut">Актов пока нет. Выдайте инструмент во вкладке «Выдать / вернуть».</div>')+"</div>";
  return h}

function listRows(){var d=S.data,q=S.q.trim().toLowerCase();
  return d.assets.filter(function(a){if(!S.showOff&&a.status==="off"&&S.fSt!=="off")return false;if(S.fKind&&a.kind!==S.fKind)return false;if(S.fGrp&&a.grp!==S.fGrp)return false;
    if(S.fSite){if(S.fSite==="-"?a.site_id:a.site_id!==S.fSite)return false}if(S.fSt&&a.status!==S.fSt)return false;
    if(q){var hay=[a.inv_no,a.name,a.model,a.serial,a.location,a.resp_name,a.supplier,a.note].concat(Object.keys(a.hold||{})).join(" ").toLowerCase();if(hay.indexOf(q)<0)return false}return true})}
function hList(){var d=S.data,rows=listRows();var grps={};d.assets.forEach(function(a){grps[a.grp]=1});
  var h='<div class="os-f"><input id="os-q" type="search" placeholder="🔍 Название, инв. №, модель, у кого" value="'+E(S.q)+'" oninput="osQ(this.value)" style="flex:1;min-width:220px">'
   +'<select onchange="osF(\'fKind\',this.value)"><option value="">ОС и инструмент</option><option value="os"'+(S.fKind==="os"?" selected":"")+'>Основные средства</option><option value="tool"'+(S.fKind==="tool"?" selected":"")+'>Инструмент</option></select>'
   +'<select onchange="osF(\'fGrp\',this.value)"><option value="">Все группы</option>'+Object.keys(grps).sort().map(function(g){return'<option'+(S.fGrp===g?" selected":"")+">"+E(g)+"</option>"}).join("")+"</select>"
   +'<select onchange="osF(\'fSite\',this.value)"><option value="">Все участки</option><option value="-"'+(S.fSite==="-"?" selected":"")+'>Без участка</option>'+d.sites.map(function(s){return'<option value="'+E(s.id)+'"'+(S.fSite===s.id?" selected":"")+">"+E((s.icon?s.icon+" ":"")+s.name)+"</option>"}).join("")+"</select>"
   +'<select onchange="osF(\'fSt\',this.value)"><option value="">Любое состояние</option>'+Object.keys(ST).map(function(k){return'<option value="'+k+'"'+(S.fSt===k?" selected":"")+">"+ST[k][0]+"</option>"}).join("")+"</select>"
   +'<label style="font-size:12px;display:flex;gap:4px;align-items:center"><input type="checkbox" '+(S.showOff?"checked":"")+' onchange="osF(\'showOff\',this.checked)"> списанные</label></div>';
  var sum=rows.reduce(function(s,a){return s+(+a.cost||0)*(+a.qty||0)},0);
  h+='<div class="os-hint" style="margin-bottom:8px">'+rows.length+" карточек"+(sum?", на "+mln(sum):"")+"</div>";
  if(!rows.length)return h+'<div class="os-panel os-mut">Ничего не найдено.</div>';
  h+='<div class="os-grid">'+rows.map(function(a){var ph=(a.photos||[])[0];var hold=Object.keys(a.hold).filter(function(k){return a.hold[k]>0.0001});
    return'<div class="os-card" onclick="osEdit('+a.id+')"><div class="os-ph">'+(ph?'<img loading="lazy" src="'+E(purl(ph))+'" alt="">':grpIcon(a.grp))+stBadge(a.status)+'<span class="os-inv">'+E(a.inv_no)+'</span></div><div class="os-cb"><div class="n">'+E(a.name)+"</div>"
     +(a.model||a.serial?'<div class="m">'+E([a.model,a.serial?"№ "+a.serial:""].filter(Boolean).join(" · "))+"</div>":"")
     +'<div class="m">'+E(a.site_id?siteName(a.site_id):(a.location||"участок не указан"))+"</div>"
     +"<div>"+(a.cost!=null?"<b>"+money(a.cost)+"</b>"+(a.kind==="tool"&&+a.qty!==1?" × "+qf(a.qty)+" "+E(a.unit):""):'<span class="os-warn">цена не внесена</span>')+(function(){var w=wearPct(a);return w==null?"":' <span class="os-chip" style="color:'+(w>=90?"var(--red)":w>=60?"var(--amber)":"var(--text2)")+'">износ '+Math.round(w)+"%</span>"})()+"</div>"
     +(a.kind==="tool"?'<div class="m">на руках '+qf(a.out)+" из "+qf(a.qty)+(hold.length?": "+E(hold.slice(0,3).map(function(k){return k.split(" ").slice(0,2).join(" ")}).join(", "))+(hold.length>3?" …":""):"")+"</div>":(a.resp_name?'<div class="m">отвечает: '+E(a.resp_name)+"</div>":hold.length?'<div class="m">у '+E(hold[0])+"</div>":""))
     +"</div></div>"}).join("")+"</div>";
  return h}

function hWho(){var d=S.data,q=S.hq.trim().toLowerCase();var ps=d.people.filter(function(p){return!q||(p.name+" "+p.pos+" "+p.list.map(function(i){return i.a.name+" "+i.a.inv_no}).join(" ")).toLowerCase().indexOf(q)>=0});
  var h='<div class="os-f"><input type="search" id="os-hq" placeholder="🔍 Сотрудник или инструмент" value="'+E(S.hq)+'" oninput="osHq(this.value)" style="flex:1;min-width:220px"><button class="btn btn-primary btn-sm" onclick="osTab(\'act\')">📝 Выдать инструмент</button></div>';
  if(!d.people.length)return h+'<div class="os-panel os-mut">Пока ни на ком ничего не числится.</div>';
  h+='<div class="os-panel"><table class="os-t"><tr><th>Сотрудник</th><th class="r">Позиций</th><th class="r">Штук</th><th class="r">Стоимость</th><th>Подтверждение</th><th></th></tr>';
  ps.forEach(function(p){var key=p.name;var op=!!S.hOpen[key];
    h+='<tr class="cl" onclick="osHo(\''+E(key).replace(/'/g,"\\'")+'\')"><td><b>'+E(p.name)+"</b>"+(p.fired?' <span class="os-chip os-red">уволен</span>':"")+'<div class="os-mut" style="font-size:12px">'+E(p.pos)+'</div></td><td class="r">'+p.list.length+'</td><td class="r">'+qf(p.qty)+'</td><td class="r">'+money(p.sum)+(p.noCost?'<div class="os-warn" style="font-size:11px">без цены: '+p.noCost+"</div>":"")+"</td><td>"+(p.wait?'<span class="os-warn">ждёт: '+qf(p.wait)+" шт.</span>":'<span class="os-ok">✓ подтвердил</span>')+'</td><td class="r">'+(op?"▲":"▼")+"</td></tr>";
    if(op)h+='<tr><td colspan="6" style="background:var(--bg)"><table class="os-t"><tr><th>Инв. №</th><th>Наименование</th><th class="r">Кол-во</th><th class="r">Цена</th><th class="r">Сумма</th><th>С</th><th>Акт</th></tr>'
      +p.list.map(function(i){return'<tr><td style="font-family:monospace">'+E(i.a.inv_no)+'</td><td><a href="#" onclick="osEdit('+i.a.id+');return false">'+E(i.a.name)+"</a>"+(i.wait?' <span class="os-warn" style="font-size:11px">не подтвердил</span>':"")+'</td><td class="r">'+qf(i.qty)+" "+E(i.a.unit)+'</td><td class="r">'+(i.a.cost!=null?money(i.a.cost):"—")+'</td><td class="r">'+(i.a.cost!=null?money(i.a.cost*i.qty):"—")+"</td><td>"+dt(i.since)+'</td><td style="font-size:12px">'+E(i.acts.slice(-2).join(", "))+"</td></tr>"}).join("")
      +'</table><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px"><button class="btn btn-ghost btn-sm" onclick="osActFor(\''+E(p.staff_id||"")+'\',\'issue\')">➕ Выдать ещё</button><button class="btn btn-ghost btn-sm" onclick="osActFor(\''+E(p.staff_id||"")+'\',\'return\')">↩ Возврат</button><button class="btn btn-ghost btn-sm" onclick="osActFor(\''+E(p.staff_id||"")+'\',\'lost\')">⚠ Невозврат</button><button class="btn btn-ghost btn-sm" onclick="osPrintEmp(\''+E(p.name).replace(/'/g,"\\'")+'\')">🖨 Справка: что числится</button></div></td></tr>'});
  return h+"</table></div>"}

/* ---------- выдача / возврат ---------- */
function actStaff(){var d=S.data;return d.staff.filter(function(s){return s.active!==false&&!s.fired||S.data.people.some(function(p){return p.name===s.name})})}
function actAvail(){var d=S.data,A=S.act,st=d.staffById[A.staff];var q=A.q.trim().toLowerCase();
  var rows=[];if(A.kind==="issue"){d.assets.forEach(function(a){if(a.status==="off")return;var free=(+a.qty)-a.out;if(free<=0.0001)return;rows.push({a:a,max:free})})}
  else if(st){d.assets.forEach(function(a){var h=a.hold[st.name]||0;if(h>0.0001)rows.push({a:a,max:h})})}
  return rows.filter(function(r){return!q||[r.a.inv_no,r.a.name,r.a.model,r.a.grp].join(" ").toLowerCase().indexOf(q)>=0}).sort(function(x,y){return x.a.kind===y.a.kind?x.a.name.localeCompare(y.a.name,"ru"):x.a.kind==="tool"?-1:1})}
function hAct(){var d=S.data,A=S.act;if(!A.at)A.at=today();var st=d.staffById[A.staff];
  var h='<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px" class="os-actg">'
   +'<div class="os-panel"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px"><div class="os-mode">'+["issue","return","lost"].map(function(k){return'<button class="'+(A.kind===k?"on":"")+'" onclick="osAk(\''+k+'\')">'+({issue:"➕ Выдача",return:"↩ Возврат",lost:"⚠ Невозврат / утеря"}[k])+"</button>"}).join("")+"</div></div>"
   +'<div class="os-form" style="margin-bottom:10px"><label class="w2">Сотрудник<input class="os-in" id="os-a-emp" list="os-a-emps" placeholder="Начните вводить фамилию" value="'+E(st?st.name:"")+'" onchange="osAe(this.value)"><datalist id="os-a-emps">'+actStaff().map(function(s){return'<option value="'+E(s.name)+'">'+E(s.pos||"")+"</option>"}).join("")+"</datalist></label>"
   +'<label>Дата акта<input class="os-in" type="date" value="'+E(A.at)+'" onchange="osAset(\'at\',this.value)"></label><label>Примечание<input class="os-in" value="'+E(A.note)+'" placeholder="'+(A.kind==="lost"?"что случилось":"необязательно")+'" onchange="osAset(\'note\',this.value)"></label></div>';
  if(A.kind!=="issue"&&!st)h+='<div class="os-hint">Выберите сотрудника — покажу, что на нём числится.</div>';
  else{var av=actAvail();h+='<input class="os-in" style="width:100%;margin-bottom:6px" type="search" id="os-a-q" placeholder="🔍 Найти '+(A.kind==="issue"?"свободный инструмент или станок":"что числится на сотруднике")+'" value="'+E(A.q)+'" oninput="osAq(this.value)">'
    +'<div class="os-pick">'+(av.length?av.slice(0,200).map(function(r){var inL=A.lines.some(function(l){return l.id===r.a.id});return'<div class="it" onclick="osAadd('+r.a.id+')" style="'+(inL?"opacity:.45":"")+'"><span style="font-size:20px">'+grpIcon(r.a.grp)+'</span><div style="flex:1"><div><b>'+E(r.a.name)+'</b> <span class="os-mut" style="font-family:monospace;font-size:11px">'+E(r.a.inv_no)+'</span></div><div class="os-mut" style="font-size:12px">'+(A.kind==="issue"?"свободно ":"на руках ")+qf(r.max)+" "+E(r.a.unit)+(r.a.cost!=null?" · "+money(r.a.cost):"")+(r.a.site_id?" · "+E(siteName(r.a.site_id)):"")+"</div></div><span>"+(inL?"✓":"＋")+"</span></div>"}).join(""):'<div class="it os-mut" style="cursor:default">'+(A.kind==="issue"?"Свободного нет. Добавьте карточку кнопкой «+ Добавить».":"На сотруднике ничего не числится.")+"</div>")+"</div>"}
  h+="</div>";
  // корзина
  var tot=0,tq=0;A.lines.forEach(function(l){var a=d.byId[l.id];if(a){tot+=(+a.cost||0)*l.qty;tq+=l.qty}});
  h+='<div class="os-panel"><h4>'+({issue:"Акт выдачи",return:"Акт возврата",lost:"Акт невозврата"}[A.kind])+(st?" — "+E(st.name):"")+"</h4>";
  if(!A.lines.length)h+='<div class="os-mut" style="padding:18px 0;text-align:center">Нажмите на строку слева, чтобы добавить в акт.</div>';
  else h+='<table class="os-t"><tr><th>Наименование</th><th>Кол-во</th><th class="r">Сумма</th><th></th></tr>'+A.lines.map(function(l,i){var a=d.byId[l.id];return"<tr><td>"+E(a.name)+'<div class="os-mut" style="font-size:11px;font-family:monospace">'+E(a.inv_no)+"</div></td><td>"+(l.max>1||a.kind==="tool"?'<span class="os-step"><button onclick="osAq2('+i+',-1)">−</button><input class="os-in" value="'+qf(l.qty)+'" onchange="osAq3('+i+',this.value)"><button onclick="osAq2('+i+',1)">+</button></span> <span class="os-mut" style="font-size:11px">из '+qf(l.max)+"</span>":"1")+'</td><td class="r">'+(a.cost!=null?money(a.cost*l.qty):"—")+'</td><td><button class="btn btn-ghost btn-sm" onclick="osAdel('+i+')">✕</button></td></tr>'}).join("")
   +'<tr><td><b>Итого</b></td><td><b>'+qf(tq)+'</b></td><td class="r"><b>'+money(tot)+"</b></td><td></td></tr></table>";
  if(A.kind==="lost")h+='<div class="os-hint os-warn" style="margin-top:8px">Невозврат уменьшает количество (станок списывается). Удержание из зарплаты — отдельно, в «Займах и удержаниях»; калькулятор будет на этапе 2.</div>';
  h+='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap"><button class="btn btn-ghost" onclick="osAclear()">Очистить</button><button class="btn btn-primary" id="os-a-save" onclick="osAsave()" '+(A.lines.length&&st?"":"disabled")+">💾 Записать и распечатать акт</button></div>";
  if(A.kind==="issue")h+='<div class="os-hint" style="margin-top:8px">Работник увидит инструмент в своём Личном кабинете (вход по PIN) и нажмёт «Получил».</div>';
  return h+"</div></div>"}
function actAfter(){var g=document.querySelector(".os-actg");if(g&&window.innerWidth<860)g.style.gridTemplateColumns="1fr"}

/* ---------- расчёты (этап 2) ---------- */
function hCalc(){var v=S.cv;var h='<div class="os-mode" style="margin-bottom:12px">'+[["ved","📉 Амортизация за месяц"],["year","📅 По месяцам года"],["emp","👷 Инструмент на сотрудниках"],["ded","💳 Удержание при увольнении"]].map(function(x){return'<button class="'+(v===x[0]?"on":"")+'" onclick="osCv(\''+x[0]+'\')">'+x[1]+"</button>"}).join("")+"</div>";
  return h+({ved:cVed,year:cYear,emp:cEmp,ded:cDed}[v]||cVed)()}
function cMonthSel(){var cy=curYm(),sel=S.cm?ymOf(S.cm+"-01"):cy;var o="";for(var m=cy+12;m>=cy-36;m--)o+='<option value="'+ymStr(m)+'"'+(m===sel?" selected":"")+">"+ymRu(m)+"</option>";return{html:'<select onchange="osCm(this.value)">'+o+"</select>",ym:sel}}
function vedRows(ym){return S.data.assets.filter(function(a){return a.kind==="os"&&(!S.cSite||(S.cSite==="-"?!a.site_id:a.site_id===S.cSite))}).map(function(a){return{a:a,r:am(a,ym)}})}
function cVed(){var ms=cMonthSel(),ym=ms.ym,rows=vedRows(ym);var ok=rows.filter(function(x){return x.r&&!(x.r.off&&x.r.months===0)}),bad=rows.filter(function(x){return!x.r});
  var T={cost:0,accPrev:0,month:0,acc:0,resid:0};ok.forEach(function(x){T.cost+=x.r.cost;T.accPrev+=x.r.accPrev;T.month+=x.r.month;T.acc+=x.r.acc;T.resid+=x.r.resid});
  var h='<div class="os-f">'+ms.html+'<select onchange="osF(\'cSite\',this.value)"><option value="">Все участки</option><option value="-"'+(S.cSite==="-"?" selected":"")+'>Без участка</option>'+S.data.sites.map(function(s){return'<option value="'+E(s.id)+'"'+(S.cSite===s.id?" selected":"")+">"+E((s.icon?s.icon+" ":"")+s.name)+"</option>"}).join("")+'</select><button class="btn btn-ghost btn-sm" onclick="osVedCsv()">⬇ CSV для Excel</button><button class="btn btn-ghost btn-sm" onclick="osVedPrint()">🖨 Ведомость</button></div>';
  h+='<div class="os-kpis"><div class="os-kpi"><div class="l">Первоначальная стоимость</div><div class="v">'+mln(T.cost)+'</div></div><div class="os-kpi"><div class="l">Амортизация за '+E(ymRu(ym))+'</div><div class="v">'+mln(T.month)+'</div><div class="s">прямолинейно, с месяца после ввода</div></div><div class="os-kpi"><div class="l">Накоплено на конец месяца</div><div class="v">'+mln(T.acc)+'</div></div><div class="os-kpi"><div class="l">Остаточная стоимость</div><div class="v">'+mln(T.resid)+'</div><div class="s">'+(T.cost?"износ "+Math.round(T.acc/T.cost*100)+"%":"")+"</div></div></div>";
  h+='<div class="os-panel">'+(ok.length?'<table class="os-t"><tr><th>Инв. №</th><th>Наименование</th><th class="r">Стоимость</th><th>Ввод</th><th class="r">Срок, мес.</th><th class="r">В месяц</th><th class="r">На начало</th><th class="r">За месяц</th><th class="r">На конец</th><th class="r">Остаточная</th><th style="width:90px">Износ</th></tr>'
   +ok.map(function(x){var a=x.a,r=x.r;return'<tr class="cl" onclick="osEdit('+a.id+')"><td style="font-family:monospace;font-size:12px">'+E(a.inv_no)+"</td><td>"+E(a.name)+(r.off?' <span class="os-chip os-red">списан</span>':r.done?' <span class="os-chip">самортизирован</span>':"")+'</td><td class="r">'+tg(r.cost)+"</td><td>"+dt(a.start_date||a.purchase_date)+'</td><td class="r">'+r.life+'</td><td class="r">'+tg(r.mon)+'</td><td class="r">'+tg(r.accPrev)+'</td><td class="r"><b>'+tg(r.month)+'</b></td><td class="r">'+tg(r.acc)+'</td><td class="r">'+tg(r.resid)+'</td><td><div class="os-bar"><i style="width:'+Math.min(100,Math.round(r.pct))+'%;background:'+(r.pct>=90?"var(--red)":r.pct>=60?"var(--amber)":"var(--accent)")+'"></i></div><div class="os-mut" style="font-size:11px">'+Math.round(r.pct)+"%</div></td></tr>"}).join("")
   +'<tr><td></td><td><b>Итого</b></td><td class="r"><b>'+tg(T.cost)+'</b></td><td></td><td></td><td></td><td class="r"><b>'+tg(T.accPrev)+'</b></td><td class="r"><b>'+tg(T.month)+'</b></td><td class="r"><b>'+tg(T.acc)+'</b></td><td class="r"><b>'+tg(T.resid)+"</b></td><td></td></tr></table>":'<div class="os-mut">Посчитать пока нечего: у основных средств нет цены, срока или даты ввода.</div>')+"</div>";
  if(bad.length)h+='<div class="os-panel"><h4 class="os-warn">Не посчитаны: '+bad.length+' шт.</h4><div class="os-hint" style="margin-bottom:6px">Нужны цена, срок службы и дата ввода (или покупки). Возьмите их из 1С или из ЭСФ покупки.</div>'+bad.map(function(x){var a=x.a,miss=[a.cost==null?"цена":"",!a.life_months?"срок":"",!(a.start_date||a.purchase_date)?"дата":""].filter(Boolean).join(", ");return'<span class="os-chip" style="cursor:pointer" onclick="osEdit('+a.id+')">'+E(a.inv_no)+" "+E(a.name)+' <span class="os-mut">— нет: '+E(miss)+"</span></span>"}).join("")+"</div>";
  h+='<div class="os-hint">Это управленческий расчёт ERP. Налоговая амортизация остаётся в 1С. Инструмент дешевле '+tg(OS_LIMIT)+' ₸ списывается в расход сразу и в ведомость не входит.</div>';
  return h}
function cYear(){var cy=curYm(),y=S.cm?ymOf(S.cm+"-01"):cy;var y0=Math.floor(y/12)*12;var os=S.data.assets.filter(function(a){return a.kind==="os"});var months=[],mx=1;
  for(var m=y0;m<y0+12;m++){var s=0,res=0;os.forEach(function(a){var r=am(a,m);if(r){s+=r.month;res+=r.resid}});months.push({m:m,s:s,res:res});mx=Math.max(mx,s)}
  var sel='<select onchange="osCm(this.value)">'+[y0/12-2,y0/12-1,y0/12,y0/12+1].map(function(yy){return'<option value="'+yy+'-01"'+(yy*12===y0?" selected":"")+">"+yy+" год</option>"}).join("")+"</select>";
  var tot=months.reduce(function(s,x){return s+x.s},0);
  return'<div class="os-f">'+sel+'<span class="os-hint">Амортизация ОС по месяцам: сколько ляжет в расходы. За год '+mln(tot)+".</span></div>"
   +'<div class="os-panel"><div style="display:flex;align-items:flex-end;gap:6px;height:170px;padding-top:10px">'+months.map(function(x){var hgt=Math.round(x.s/mx*130);return'<div style="flex:1;text-align:center;font-size:11px"><div class="os-mut" style="margin-bottom:2px">'+(x.s?(x.s>=1e6?(x.s/1e6).toFixed(1)+"м":Math.round(x.s/1e3)+"т"):"")+'</div><div title="'+E(ymRu(x.m)+": "+money(x.s))+'" style="height:'+hgt+'px;background:'+(x.m===cy?"var(--amber)":"var(--accent)")+';border-radius:4px 4px 0 0"></div><div style="margin-top:4px">'+"янвфевмарапрмайиюниюлавгсеноктноядек".substr((x.m%12)*3,3)+"</div></div>"}).join("")+"</div>"
   +'<table class="os-t" style="margin-top:10px"><tr><th>Месяц</th><th class="r">Амортизация</th><th class="r">Остаточная на конец</th></tr>'+months.map(function(x){return"<tr><td>"+E(ymRu(x.m))+'</td><td class="r">'+money(x.s)+'</td><td class="r">'+money(x.res)+"</td></tr>"}).join("")+"</table></div>"}
function cEmp(){var ps=S.data.people,cy=curYm();if(!ps.length)return'<div class="os-panel os-mut">Пока ни на ком ничего не числится.</div>';
  var rows=ps.map(function(p){var full=0,res=0,noc=0;p.list.forEach(function(i){if(i.a.cost==null){noc++;return}full+=i.a.cost*i.qty;var u=residUnit(i.a,cy);res+=(u==null?i.a.cost:u)*i.qty});return{p:p,full:full,res:res,noc:noc}});
  var F=rows.reduce(function(s,r){return s+r.full},0),R=rows.reduce(function(s,r){return s+r.res},0);
  return'<div class="os-kpis"><div class="os-kpi"><div class="l">На сотрудниках по цене покупки</div><div class="v">'+mln(F)+'</div></div><div class="os-kpi"><div class="l">С учётом износа</div><div class="v">'+mln(R)+'</div><div class="s">сколько можно требовать при невозврате</div></div><div class="os-kpi"><div class="l">Сотрудников</div><div class="v">'+rows.length+"</div></div></div>"
   +'<div class="os-panel"><table class="os-t"><tr><th>Сотрудник</th><th class="r">Штук</th><th class="r">По цене покупки</th><th class="r">С учётом износа</th><th></th></tr>'+rows.map(function(r){return"<tr><td><b>"+E(r.p.name)+"</b>"+(r.p.fired?' <span class="os-chip os-red">уволен</span>':"")+'<div class="os-mut" style="font-size:12px">'+E(r.p.pos)+'</div></td><td class="r">'+qf(r.p.qty)+'</td><td class="r">'+money(r.full)+(r.noc?'<div class="os-warn" style="font-size:11px">без цены: '+r.noc+"</div>":"")+'</td><td class="r"><b>'+money(r.res)+'</b></td><td class="r"><button class="btn btn-ghost btn-sm" onclick="osCe(\''+E(r.p.name).replace(/'/g,"\\'")+'\')">💳 Удержание</button></td></tr>'}).join("")+"</table></div>"
   +'<div class="os-hint">Износ инструмента считается так же прямолинейно по сроку службы из карточки, от даты ввода или покупки.</div>'}
function cDed(){var d=S.data,cy=curYm();var names=d.people.map(function(p){return p.name});var lostNames={};d.acts.forEach(function(x){if(x.kind==="lost"&&!x.cancelled)lostNames[x.emp]=1});Object.keys(lostNames).forEach(function(n){if(names.indexOf(n)<0)names.push(n)});
  var h='<div class="os-panel"><div class="os-form"><label class="w2">Сотрудник<select class="os-in" onchange="osCe(this.value)"><option value="">— выберите —</option>'+names.sort(function(a,b){return a.localeCompare(b,"ru")}).map(function(n){return"<option"+(S.cEmp===n?" selected":"")+">"+E(n)+"</option>"}).join("")+"</select></label></div></div>";
  if(!S.cEmp)return h+'<div class="os-hint">Выберите сотрудника: покажу, что на нём числится и что записано как невозврат, с ценой за вычетом износа.</div>';
  var p=d.people.filter(function(x){return x.name===S.cEmp})[0];var lines=[];
  (p?p.list:[]).forEach(function(i){lines.push({key:"h"+i.a.id,a:i.a,qty:i.qty,src:"на руках с "+dt(i.since),unit:residUnit(i.a,cy)})});
  d.acts.forEach(function(x){if(x.kind!=="lost"||x.cancelled||x.emp!==S.cEmp)return;x.lines.forEach(function(m){var a=d.byId[m.asset_id];if(a)lines.push({key:"l"+m.id,a:a,qty:+m.qty,src:"невозврат "+x.no+" от "+dt(x.at),unit:residUnit(a,ymOf(x.at)),act:x.no})})});
  if(!lines.length)return h+'<div class="os-panel os-mut">На сотруднике ничего не числится и невозвратов нет.</div>';
  var sum=0,what=[];lines.forEach(function(l){if(S.cSel[l.key]===undefined)S.cSel[l.key]=l.key[0]==="l";if(S.cSel[l.key]&&l.unit!=null){sum+=l.unit*l.qty;what.push(l.a.name+(l.qty!==1?" ×"+qf(l.qty):"")+(l.act?" ("+l.act+")":""))}});
  h+='<div class="os-panel"><table class="os-t"><tr><th></th><th>Наименование</th><th>Основание</th><th class="r">Кол-во</th><th class="r">Цена покупки</th><th class="r">Износ</th><th class="r">К возмещению</th></tr>'+lines.map(function(l){var w=wearPct(l.a);return'<tr><td><input type="checkbox" '+(S.cSel[l.key]?"checked":"")+' onchange="osCs(\''+l.key+'\',this.checked)"></td><td>'+E(l.a.name)+' <span class="os-mut" style="font-family:monospace;font-size:11px">'+E(l.a.inv_no)+'</span></td><td style="font-size:12px">'+E(l.src)+'</td><td class="r">'+qf(l.qty)+'</td><td class="r">'+(l.a.cost!=null?money(l.a.cost*l.qty):'<span class="os-warn">нет цены</span>')+'</td><td class="r">'+(w==null?"—":Math.round(w)+"%")+'</td><td class="r"><b>'+(l.unit!=null?money(l.unit*l.qty):"—")+"</b></td></tr>"}).join("")+'<tr><td></td><td colspan="5"><b>Итого к возмещению</b></td><td class="r"><b>'+money(sum)+"</b></td></tr></table>";
  var mo=S.cMonthly===""?Math.round(sum):+S.cMonthly;var n=mo>0?Math.ceil(sum/mo):0;
  h+='<div class="os-form" style="margin-top:10px"><label>Удерживать в месяц, ₸<input class="os-in" type="number" min="0" value="'+(S.cMonthly===""?Math.round(sum):E(S.cMonthly))+'" onchange="osCmo(this.value)"></label><div class="os-hint" style="align-self:end">'+(sum&&mo>0?"Получится "+n+" мес.":"")+"</div></div>"
   +'<div class="os-hint os-warn" style="margin-top:8px">Возмещение берётся по цене за вычетом износа. По Трудовому кодексу РК общий размер удержаний из зарплаты ограничен, а полная материальная ответственность — только при договоре с работником. Перед удержанием рекомендую проверить договор и сумму месячной зарплаты.</div>';
  var canLn=["director","accountant"].indexOf(me())>=0;
  h+='<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px;flex-wrap:wrap"><button class="btn btn-ghost" onclick="osDedPrint()">🖨 Расчёт на печать</button>'+(canLn?'<button class="btn btn-primary" '+(sum>0?"":"disabled")+' onclick="osDedLoan()">💳 Оформить в «Займах и удержаниях»</button>':'<span class="os-hint">Удержание оформляют директор или гл. бухгалтер.</span>')+"</div></div>";
  S._ded={sum:sum,what:what,mo:mo};return h}
window.osCv=function(v){S.cv=v;render()};
window.osCm=function(v){S.cm=String(v||"").slice(0,7);render()};
window.osCe=function(n){S.cEmp=n;S.cSel={};S.cMonthly="";S.tab="calc";S.cv="ded";render()};
window.osCs=function(k,v){S.cSel[k]=!!v;S.cMonthly="";render()};
window.osCmo=function(v){S.cMonthly=v===""?"":Math.max(0,+v||0);render()};
function vedData(){var ms=S.cm?ymOf(S.cm+"-01"):curYm();return{ym:ms,rows:vedRows(ms).filter(function(x){return x.r&&!(x.r.off&&x.r.months===0)})}}
window.osVedCsv=function(){var v=vedData();var L=[["Инв. №","Наименование","Участок","Стоимость","Дата ввода","Срок, мес.","В месяц","На начало","За месяц","На конец","Остаточная","Износ %"]];
  v.rows.forEach(function(x){var a=x.a,r=x.r;L.push([a.inv_no,a.name,siteName(a.site_id),Math.round(r.cost),dt(a.start_date||a.purchase_date),r.life,Math.round(r.mon),Math.round(r.accPrev),Math.round(r.month),Math.round(r.acc),Math.round(r.resid),Math.round(r.pct)])});
  var csv="\ufeff"+L.map(function(r){return r.map(function(c){c=String(c==null?"":c);return/[;"\n]/.test(c)?'"'+c.replace(/"/g,'""')+'"':c}).join(";")}).join("\r\n");
  try{var b=new Blob([csv],{type:"text/csv;charset=utf-8"}),u=URL.createObjectURL(b),el=document.createElement("a");el.href=u;el.download="amortizaciya-"+ymStr(v.ym)+".csv";document.body.appendChild(el);el.click();setTimeout(function(){URL.revokeObjectURL(u);el.remove()},500)}catch(e){alert("Не удалось сохранить файл: "+e.message)}};
window.osVedPrint=function(){var v=vedData(),T={c:0,p:0,m:0,a:0,r:0};var rows=v.rows.map(function(x,i){var a=x.a,r=x.r;T.c+=r.cost;T.p+=r.accPrev;T.m+=r.month;T.a+=r.acc;T.r+=r.resid;return"<tr><td>"+(i+1)+"</td><td>"+E(a.inv_no)+"</td><td>"+E(a.name)+'</td><td class="r">'+tg(r.cost)+"</td><td>"+dt(a.start_date||a.purchase_date)+'</td><td class="r">'+r.life+'</td><td class="r">'+tg(r.accPrev)+'</td><td class="r">'+tg(r.month)+'</td><td class="r">'+tg(r.acc)+'</td><td class="r">'+tg(r.resid)+"</td></tr>"}).join("");
  printWin("Амортизация "+ymStr(v.ym),'<div>ТОО «Компания Кара»</div><h2>Ведомость амортизации основных средств</h2><div class="c">за '+E(ymRu(v.ym))+' · прямолинейный метод, управленческий учёт</div><table><tr><th>№</th><th>Инв. №</th><th>Наименование</th><th>Стоимость</th><th>Ввод</th><th>Срок, мес.</th><th>На начало</th><th>За месяц</th><th>На конец</th><th>Остаточная</th></tr>'+rows+'<tr><td colspan="3"><b>Итого</b></td><td class="r"><b>'+tg(T.c)+'</b></td><td></td><td></td><td class="r"><b>'+tg(T.p)+'</b></td><td class="r"><b>'+tg(T.m)+'</b></td><td class="r"><b>'+tg(T.a)+'</b></td><td class="r"><b>'+tg(T.r)+'</b></td></tr></table><div class="sg"><div>Главный бухгалтер / подпись</div><div>Директор / подпись</div></div>')};
window.osDedPrint=function(){var x=S._ded;if(!x)return;var st=S.data.staffByName[S.cEmp];printWin("Расчёт возмещения",'<div>ТОО «Компания Кара»</div><h2>Расчёт стоимости невозвращённого инструмента</h2><div class="c">на '+dt(today())+"</div><p>Сотрудник: <b>"+E(S.cEmp)+"</b>"+(st&&st.pos?", "+E(st.pos):"")+"</p><ol>"+x.what.map(function(w){return"<li>"+E(w)+"</li>"}).join("")+"</ol><p>Сумма к возмещению с учётом износа: <b>"+money(x.sum)+"</b>. Удерживать по "+money(x.mo)+" в месяц.</p><p>Износ рассчитан прямолинейно по сроку службы из карточки.</p><div class=\"sg\"><div>Главный бухгалтер / подпись</div><div>Ознакомлен: "+E(S.cEmp)+" / подпись</div></div>")};
window.osDedLoan=async function(){var x=S._ded;if(!x||!(x.sum>0))return;if(typeof openLoanForm!=="function"){alert("Раздел «Займы и удержания» не найден на странице.");return}
  try{await openLoanForm(null,"loan")}catch(e){alert("Не открылось: "+e.message);return}
  var t=Date.now();while(Date.now()-t<8000&&!document.getElementById("lnf-emp"))await new Promise(function(r){setTimeout(r,150)});
  var g=function(i){return document.getElementById(i)};if(!g("lnf-emp")){alert("Окно удержания не открылось.");return}
  g("lnf-emp").value=S.cEmp;try{g("lnf-type").value="Удержания"}catch(e){}g("lnf-what").value=("Невозврат инструмента: "+x.what.join(", ")).slice(0,300);g("lnf-amount").value=Math.round(x.sum);g("lnf-monthly").value=Math.round(x.mo);
  g("lnf-comment").value="Расчёт из раздела «Основные средства» от "+dt(today())+", с учётом износа";try{if(typeof lnFormCalc==="function")lnFormCalc("m")}catch(e){}
  if(typeof showToast==="function")try{showToast("Проверьте и сохраните удержание")}catch(e){}};

/* ---------- ремонты ---------- */
window.osRepAdd=async function(){var e=S.edit;if(!e||!e.id)return;var g=function(i){var el=document.getElementById(i);return el?el.value:""};var err=document.getElementById("os-r-err");
  if(!g("os-r-what").trim()){err.textContent="Напишите, что сделали.";return}
  try{await rpc("erp_as_repair_save",{p:{asset_id:e.id,at:g("os-r-at")||today(),what:g("os-r-what"),cost:g("os-r-cost")||0,idle_days:g("os-r-idle")||0,who:g("os-r-who")}});var id=e.id;await load(true);render();osEdit(id);S.edit.repOpen=false;drawEdit()}catch(x){err.textContent="Не записано: "+x.message}};
window.osRepDel=async function(rid){if(!confirm("Удалить запись о ремонте?"))return;var id=S.edit&&S.edit.id;try{await rpc("erp_as_repair_del",{p_id:rid});await load(true);render();if(id)osEdit(id)}catch(x){alert("Не удалено: "+x.message)}};
window.osRepForm=function(){S.edit.repOpen=!S.edit.repOpen;drawEdit()};

/* ---------- журнал актов ---------- */
function actRow(x){var sum=x.lines.reduce(function(s,m){var a=S.data.byId[m.asset_id];return s+(a&&a.cost?a.cost*m.qty:0)},0);var col=x.kind==="issue"?"var(--accent)":x.kind==="return"?"var(--green)":"var(--red)";
  return'<tr'+(x.cancelled?' style="opacity:.5"':"")+'><td style="white-space:nowrap"><b style="color:'+col+'">'+E(x.no)+"</b><div class=\"os-mut\" style=\"font-size:11px\">"+KIND[x.kind]+"</div></td><td>"+dt(x.at)+"</td><td>"+E(x.emp)+'</td><td style="font-size:12px">'+E(x.lines.map(function(m){var a=S.data.byId[m.asset_id];return(a?a.name:"?")+(+m.qty!==1?" ×"+qf(m.qty):"")}).join(", "))+'</td><td class="r">'+(sum?money(sum):"")+'</td><td style="font-size:12px">'+(x.cancelled?'<span class="os-red">отменён</span>'+(x.cnote?": "+E(x.cnote):""):x.kind==="issue"?(x.ack?'<span class="os-ok">✓ получил</span>':'<span class="os-warn">ждёт</span>'):"")+'</td><td class="r" style="white-space:nowrap"><button class="btn btn-ghost btn-sm" onclick="osPrintAct(\''+E(x.no)+'\')">🖨</button>'+(!x.cancelled&&x.kind!=="lost"?' <button class="btn btn-ghost btn-sm" title="Отменить ошибочный акт" onclick="osCancel(\''+E(x.no)+'\')">✕</button>':"")+"</td></tr>"}
function hLog(){var q=S.jq.trim().toLowerCase();var rows=S.data.acts.filter(function(x){return!q||(x.no+" "+x.emp+" "+x.lines.map(function(m){var a=S.data.byId[m.asset_id];return a?a.name+" "+a.inv_no:""}).join(" ")).toLowerCase().indexOf(q)>=0});
  return'<div class="os-f"><input type="search" id="os-jq" placeholder="🔍 Номер акта, сотрудник, инструмент" value="'+E(S.jq)+'" oninput="osJq(this.value)" style="flex:1;min-width:220px"></div><div class="os-panel">'+(rows.length?'<table class="os-t"><tr><th>Акт</th><th>Дата</th><th>Сотрудник</th><th>Что</th><th class="r">Сумма</th><th>Статус</th><th></th></tr>'+rows.map(actRow).join("")+"</table>":'<div class="os-mut">Актов нет.</div>')+"</div>"}

/* ---------- из покупок ---------- */
function hBuy(){if(!S.cand&&!S.candErr){rpc("erp_as_candidates",{}).then(function(c){S.cand=c||{esf:[],money:[]};render()},function(e){S.candErr=e.message;render()});return'<div class="os-panel os-mut">Ищу покупки инструмента и станков…</div>'}
  if(S.candErr)return'<div class="os-panel os-red">'+E(S.candErr)+"</div>";
  var c=S.cand,h='<div class="os-panel"><h4>Строки входящих ЭСФ <span class="os-mut" style="font-weight:400">'+c.esf.length+' шт.</span></h4><div class="os-hint" style="margin-bottom:6px">Похожие на инструмент и оборудование, от 5 000 ₸, ещё не поставлены на учёт. Цена без НДС. Расходники (пилки, диски, площадки) сюда не попадают.</div>';
  h+=c.esf.length?'<table class="os-t"><tr><th>Дата</th><th>Поставщик</th><th>Наименование</th><th class="r">Кол-во</th><th class="r">Цена</th><th></th></tr>'+c.esf.map(function(x,i){var rest=(+x.qty||1)-(+x.done||0);return"<tr><td>"+dt(x.date)+'</td><td style="font-size:12px">'+E(x.supplier||"")+"</td><td>"+E(x.name)+(x.done>0?'<div class="os-mut" style="font-size:11px">уже на учёте '+qf(x.done)+"</div>":"")+'</td><td class="r">'+qf(rest)+'</td><td class="r">'+money(x.unit_price)+(+x.unit_price>=OS_LIMIT?'<div class="os-chip">ОС</div>':"")+'</td><td class="r"><button class="btn btn-primary btn-sm" onclick="osFromEsf('+i+')">Поставить на учёт</button></td></tr>'}).join("")+"</table>":'<div class="os-mut">Всё подходящее уже на учёте.</div>';
  h+='</div><div class="os-panel"><h4>Расходы «Станки и оборудование» и «Инструмент» <span class="os-mut" style="font-weight:400">'+c.money.length+' шт.</span></h4><div class="os-hint" style="margin-bottom:6px">Оплаты без ЭСФ. Название и количество впишите сами.</div>';
  h+=c.money.length?'<table class="os-t"><tr><th>Дата</th><th>Текст</th><th class="r">Сумма</th><th></th></tr>'+c.money.map(function(x,i){return"<tr><td>"+dt(x.date)+'</td><td style="font-size:12px">'+E(x.text||"")+(x.cp?" · "+E(x.cp):"")+'<div class="os-mut" style="font-size:11px">'+(x.sub==="prod_tools"?"Инструмент":"Станки и оборудование")+'</div></td><td class="r">'+money(x.amount)+'</td><td class="r"><button class="btn btn-ghost btn-sm" onclick="osFromTx('+i+')">Поставить на учёт</button></td></tr>'}).join("")+"</table>":'<div class="os-mut">Нет.</div>';
  return h+"</div>"}
function guessGrp(n){n=String(n||"").toLowerCase();if(/пневмо|компрессор/.test(n))return"Пневмоинструмент";if(/станок|станк|пресс|камера|центр/.test(n))return"Станки и оборудование";if(/краскопульт|краскораспыл|пистолет/.test(n))return"Окрасочное и покрасочное";
  if(/рулетк|дальномер|уровень/.test(n))return"Измерительный инструмент";if(/дрел|шуруповерт|шуруповёрт|перфоратор|лобзик|болгарк|ушм|шлиф|фрезер|пила|рубанок/.test(n))return"Электроинструмент";if(/ноутбук|компьютер|принтер|мфу|монитор/.test(n))return"Компьютеры и оргтехника";return"Прочее"}
window.osFromEsf=function(i){var x=S.cand.esf[i];if(!x)return;var rest=Math.max(1,(+x.qty||1)-(+x.done||0));var os=+x.unit_price>=OS_LIMIT;var g=guessGrp(x.name);
  osEdit(0,{kind:os?"os":"tool",grp:g,name:x.name,qty:os?1:rest,cost:x.unit_price,purchase_date:x.date,start_date:x.date,supplier:x.supplier,esf_item_id:x.id,life_months:grpLife(g),_copies:os?rest:1,_src:"ЭСФ "+(x.num||"")+" от "+dt(x.date)})};
window.osFromTx=function(i){var x=S.cand.money[i];if(!x)return;var os=+x.amount>=OS_LIMIT;var g=x.sub==="prod_tools"?guessGrp(x.text):"Станки и оборудование";
  osEdit(0,{kind:os?"os":"tool",grp:g,name:"",qty:1,cost:x.amount,purchase_date:x.date,start_date:x.date,supplier:x.cp||"",money_tx_id:x.id,note:x.text||"",life_months:grpLife(g),_src:"оплата "+dt(x.date)+" на "+money(x.amount)})};

/* ---------- карточка ---------- */
function box(html){var m=document.getElementById("os-modal");if(!m){m=document.createElement("div");m.id="os-modal";m.className="os-mod";document.body.appendChild(m);m.addEventListener("mousedown",function(e){if(e.target===m)osClose()})}m.style.display="flex";m.innerHTML='<div class="os-box">'+html+"</div>"}
window.osClose=function(){var m=document.getElementById("os-modal");if(m){m.style.display="none";m.innerHTML=""}S.edit=null};
window.osEdit=function(id,pre){if(!S.data){alert("Данные ещё загружаются.");return}var a=id?S.data.byId[id]:null;if(id&&!a)return;
  var f=a?JSON.parse(JSON.stringify(a)):Object.assign({kind:"tool",grp:"Электроинструмент",name:"",qty:1,unit:"шт",status:"work",photos:[],life_months:36},pre||{});
  S.edit={f:f,id:id||0,copies:(pre&&pre._copies)||1,src:pre&&pre._src||""};drawEdit()};
function inp(k,lbl,type,extra){var f=S.edit.f;return'<label'+(extra&&extra.w2?' class="w2"':"")+">"+lbl+'<input class="os-in" '+(type?'type="'+type+'"':"")+' data-k="'+k+'" value="'+E(f[k]==null?"":f[k])+'"'+(extra&&extra.ph?' placeholder="'+E(extra.ph)+'"':"")+(extra&&extra.dis?" disabled":"")+' onchange="osEf(this)"></label>'}
function drawEdit(){var e=S.edit,f=e.f,d=S.data,off=f.status==="off";var a=e.id?d.byId[e.id]:null;
  var h='<div style="display:flex;align-items:center;gap:10px;margin-bottom:10px"><div style="font-size:16px;font-weight:700">'+(e.id?grpIcon(f.grp)+" "+E(f.inv_no)+" · "+E(f.name):"Новая карточка")+'</div>'+(e.src?'<span class="os-chip">из '+E(e.src)+"</span>":"")+'<button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="osClose()">✕</button></div>';
  if(off)h+='<div class="os-panel os-red">Списан '+dt(f.off_date)+(f.off_reason?": "+E(f.off_reason):"")+". Карточка только для просмотра.</div>";
  h+='<div style="display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:14px" id="os-eg"><div>';
  h+='<div class="os-mode" style="margin-bottom:10px">'+["os","tool"].map(function(k){return'<button class="'+(f.kind===k?"on":"")+'" '+(off?"disabled":"")+' onclick="osEk(\''+k+'\')">'+(k==="os"?"🏭 Основное средство":"🔧 Инструмент")+"</button>"}).join("")+"</div>";
  var warn="";if(f.cost!=null&&f.cost!==""){if(f.kind==="tool"&&+f.cost>=OS_LIMIT)warn="Цена от "+tg(OS_LIMIT)+" ₸ — по порогу это основное средство.";if(f.kind==="os"&&+f.cost<OS_LIMIT)warn="Цена ниже "+tg(OS_LIMIT)+" ₸ — по порогу это инструмент.";}
  if(warn)h+='<div class="os-hint os-warn" style="margin:-4px 0 8px">'+warn+"</div>";
  h+='<fieldset style="border:0;padding:0;margin:0" '+(off?"disabled":"")+'><div class="os-form">'+inp("name","Наименование *","",{w2:1,ph:"например: Шуруповёрт Makita DDF485"})
   +'<label>Группа<select class="os-in" data-k="grp" onchange="osEf(this)">'+GROUPS.map(function(g){return"<option"+(f.grp===g[0]?" selected":"")+">"+E(g[0])+"</option>"}).join("")+(GROUPS.some(function(g){return g[0]===f.grp})?"":"<option selected>"+E(f.grp)+"</option>")+"</select></label>"
   +'<label>Состояние<select class="os-in" data-k="status" onchange="osEf(this)">'+["work","repair","idle"].map(function(k){return'<option value="'+k+'"'+(f.status===k?" selected":"")+">"+ST[k][0]+"</option>"}).join("")+(off?'<option selected value="off">списан</option>':"")+"</select></label>"
   +inp("model","Модель / марка")+inp("serial","Заводской (серийный) №");
  if(f.kind==="tool")h+=inp("qty","Количество","number")+inp("unit","Единица");
  else if(!e.id&&e.copies>1)h+='<label class="w2">Сколько карточек создать<input class="os-in" type="number" min="1" max="50" value="'+e.copies+'" onchange="osEc(this.value)"><span class="os-hint">У каждого станка своя карточка и свой инвентарный номер.</span></label>';
  h+=inp("cost","Цена за единицу, ₸ без НДС","number",{ph:"из ЭСФ или 1С"})+inp("life_months","Срок службы, мес.","number",{ph:"для износа на этапе 2"})
   +inp("purchase_date","Дата покупки","date")+inp("start_date","Ввод в работу","date")+inp("supplier","Поставщик","",{w2:1})
   +'<label>Участок<select class="os-in" data-k="site_id" onchange="osEf(this)"><option value="">—</option>'+d.sites.map(function(s){return'<option value="'+E(s.id)+'"'+(f.site_id===s.id?" selected":"")+">"+E((s.icon?s.icon+" ":"")+s.name)+"</option>"}).join("")+"</select></label>"
   +inp("location","Где стоит / хранится","",{ph:"цех, стеллаж, кладовая"})
   +(f.kind==="os"?'<label class="w2">Материально ответственный<input class="os-in" list="os-e-staff" data-k="resp_name" value="'+E(f.resp_name||"")+'" placeholder="кто отвечает за станок" onchange="osEf(this)"><datalist id="os-e-staff">'+d.staff.filter(function(s){return s.active!==false}).map(function(s){return'<option value="'+E(s.name)+'">'+E(s.pos||"")+"</option>"}).join("")+"</datalist></label>":"")
   +'<label class="w2">Примечание<textarea class="os-in" data-k="note" rows="2" onchange="osEf(this)">'+E(f.note||"")+"</textarea></label></div></fieldset>";
  h+='</div><div><div class="os-panel"><h4>Фото</h4><div class="os-thumbs">'+(f.photos||[]).map(function(p,i){return'<div class="th"><a href="'+E(purl(p))+'" target="_blank" rel="noopener"><img src="'+E(purl(p))+'" alt=""></a>'+(off?"":'<button class="x" onclick="osPdel('+i+')">✕</button>')+"</div>"}).join("")
   +((f.photos||[]).length<6&&!off?'<label style="width:76px;height:76px;border:1px dashed var(--border);border-radius:8px;display:flex;align-items:center;justify-content:center;cursor:pointer;font-size:24px" title="Добавить фото">'+(S.photosBusy?"…":"📷")+'<input type="file" accept="image/*" capture="environment" multiple style="display:none" onchange="osPadd(this)"></label>':"")+"</div></div>";
  if(a){var hold=Object.keys(a.hold).filter(function(k){return a.hold[k]>0.0001});
    h+='<div class="os-panel"><h4>Где сейчас</h4>'+(hold.length?hold.map(function(k){return"<div>👷 "+E(k)+" — "+qf(a.hold[k])+" "+E(a.unit)+"</div>"}).join(""):'<div class="os-mut">'+(a.kind==="tool"?"Все "+qf(a.qty)+" "+E(a.unit)+" свободны":"Ни на ком не числится")+"</div>")
     +(a.kind==="tool"?'<div class="os-hint" style="margin-top:4px">свободно '+qf(+a.qty-a.out)+" из "+qf(a.qty)+"</div>":"")+"</div>";
    var rr=am(a,curYm());
    h+='<div class="os-panel"><h4>Износ на сегодня</h4>'+(rr?'<div class="os-bar" style="height:10px;margin-bottom:6px"><i style="width:'+Math.min(100,Math.round(rr.pct))+'%;background:'+(rr.pct>=90?"var(--red)":rr.pct>=60?"var(--amber)":"var(--accent)")+'"></i></div><div style="font-size:13px">Износ <b>'+Math.round(rr.pct)+'%</b> · остаточная <b>'+money(rr.resid)+'</b></div><div class="os-mut" style="font-size:12px">'+(a.kind==="os"?"амортизация "+money(rr.mon)+" в месяц, ":"")+"прошло "+rr.months+" из "+rr.life+" мес."+(rr.done?", срок вышел":", до "+E(ymRu(rr.endYm)))+"</div>":'<div class="os-mut" style="font-size:12px">Чтобы посчитать, нужны цена, срок службы и дата ввода или покупки.</div>')+"</div>";
    h+='<div class="os-panel"><h4 style="display:flex;align-items:center">Ремонты'+(a.reps.length?' <span class="os-mut" style="font-weight:400;margin-left:6px">'+a.reps.length+" · "+money(a.repCost)+"</span>":"")+(off?"":'<button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="osRepForm()">＋ Ремонт</button>')+"</h4>"
     +(S.edit.repOpen?'<div class="os-form" style="margin-bottom:8px"><label>Дата<input class="os-in" type="date" id="os-r-at" value="'+today()+'"></label><label>Сумма, ₸<input class="os-in" type="number" min="0" id="os-r-cost"></label><label class="w2">Что сделали<input class="os-in" id="os-r-what" placeholder="замена подшипника, заточка ножей"></label><label>Дней простоя<input class="os-in" type="number" min="0" id="os-r-idle"></label><label>Кто ремонтировал<input class="os-in" id="os-r-who" placeholder="мастер или фирма"></label><div class="w2" style="display:flex;gap:6px;justify-content:flex-end"><span id="os-r-err" class="os-red" style="font-size:12px;margin-right:auto"></span><button class="btn btn-primary btn-sm" onclick="osRepAdd()">Записать ремонт</button></div></div>':"")
     +(a.reps.length?a.reps.slice(0,20).map(function(r){return'<div style="font-size:12px;padding:3px 0;display:flex;gap:6px"><span>'+dt(r.at)+" · "+E(r.what)+(+r.cost?" · <b>"+money(r.cost)+"</b>":"")+(+r.idle_days?" · простой "+qf(r.idle_days)+" дн.":"")+(r.who?" · "+E(r.who):"")+'</span><a href="#" style="margin-left:auto;color:var(--text3)" title="Удалить" onclick="osRepDel('+r.id+');return false">✕</a></div>'}).join(""):'<div class="os-mut" style="font-size:12px">Ремонтов не записано.</div>')+"</div>";
    var mv=d.moves.filter(function(m){return m.asset_id===a.id});
    h+='<div class="os-panel"><h4>История</h4>'+(mv.length?mv.slice(0,30).map(function(m){return'<div style="font-size:12px;padding:3px 0;'+(m.cancelled_at?"opacity:.5;text-decoration:line-through":"")+'">'+dt(m.at)+" · <b>"+KIND[m.kind]+"</b> "+E(m.act_no)+" · "+E(m.emp_name)+" · "+qf(m.qty)+"</div>"}).join(""):'<div class="os-mut" style="font-size:12px">Выдач ещё не было.</div>')
     +'<div class="os-mut" style="font-size:11px;margin-top:6px">Создал '+E(a.created_by||"")+" "+dt(a.created_at)+(a.updated_by?", изменил "+E(a.updated_by)+" "+dt(a.updated_at):"")+"</div></div>"}
  h+="</div></div>";
  h+='<div id="os-e-err" class="os-red" style="font-size:13px;margin-top:6px"></div><div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:10px">';
  if(a&&!off)h+='<button class="btn btn-ghost" style="margin-right:auto;color:var(--red)" onclick="osOff()">Списать</button>'+(a.kind==="tool"||!Object.keys(a.hold).some(function(k){return a.hold[k]>0})?'<button class="btn btn-ghost" onclick="osClose();osActWith('+a.id+')">➕ Выдать</button>':"");
  h+='<button class="btn btn-ghost" onclick="osClose()">Закрыть</button>'+(off?"":'<button class="btn btn-primary" id="os-e-save" onclick="osEsave()">💾 Сохранить</button>')+"</div>";
  box(h);var g=document.getElementById("os-eg");if(g&&window.innerWidth<860)g.style.gridTemplateColumns="1fr"}
window.osEf=function(el){var k=el.getAttribute("data-k"),v=el.value;var f=S.edit.f;
  if(["qty","cost","life_months"].indexOf(k)>=0)v=v===""?null:+v;f[k]=v;
  if(k==="grp"&&!S.edit.id)f.life_months=grpLife(v);
  if(k==="cost"||k==="grp")drawEdit()};
window.osEk=function(k){var f=S.edit.f;f.kind=k;if(k==="os"){f.qty=1;f.unit="шт"}drawEdit()};
window.osEc=function(v){S.edit.copies=Math.max(1,Math.min(50,parseInt(v,10)||1))};
function shrink(f){return new Promise(function(ok){try{if(!/^image\//.test(f.type||"")||!window.createImageBitmap){ok(f);return}createImageBitmap(f).then(function(b){var k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext("2d").drawImage(b,0,0,c.width,c.height);c.toBlob(function(x){ok(x&&x.size<f.size?x:f)},"image/jpeg",0.82)}).catch(function(){ok(f)})}catch(e){ok(f)}})}
async function upload(f){var b=await shrink(f),ext=b.type==="image/jpeg"?"jpg":String((f.name||"").split(".").pop()||"jpg").replace(/[^a-z0-9]/gi,"").slice(0,5)||"jpg";
  var path="assets/"+(me()||"x").replace(/[^a-z0-9_]/g,"_")+"/"+Date.now()+"_"+Math.random().toString(36).slice(2,7)+"."+ext;
  var r=await fetch(SUPABASE_URL+"/storage/v1/object/"+BK+"/"+path,{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,"Content-Type":b.type||"image/jpeg","x-upsert":"false"},body:b});
  if(!r.ok){var t=await r.text().catch(function(){return""});throw new Error("фото не загрузилось: "+r.status+" "+t.slice(0,120))}return path}
window.osPadd=async function(el){var fs=[].slice.call(el.files||[]);if(!fs.length)return;var f=S.edit.f;f.photos=f.photos||[];S.photosBusy=true;drawEdit();
  try{for(var i=0;i<fs.length&&f.photos.length<6;i++)f.photos.push(await upload(fs[i]))}catch(e){alert(e.message)}S.photosBusy=false;if(S.edit)drawEdit()};
window.osPdel=function(i){S.edit.f.photos.splice(i,1);drawEdit()};
window.osEsave=async function(){var e=S.edit,f=e.f,err=document.getElementById("os-e-err"),b=document.getElementById("os-e-save");
  if(!String(f.name||"").trim()){err.textContent="Впишите наименование.";return}
  if(f.kind==="tool"&&!(+f.qty>0)){err.textContent="Количество больше нуля.";return}
  var st=f.resp_name?S.data.staffByName[f.resp_name]:null;
  var p={id:e.id||null,kind:f.kind,grp:f.grp,name:f.name,model:f.model,serial:f.serial,qty:f.kind==="os"?1:f.qty,unit:f.unit,cost:f.cost,purchase_date:f.purchase_date,start_date:f.start_date,life_months:f.life_months,
    salvage:f.salvage||0,supplier:f.supplier,esf_item_id:f.esf_item_id||null,money_tx_id:f.money_tx_id||null,site_id:f.site_id||null,location:f.location,resp_staff_id:st?st.id:null,resp_name:f.resp_name||null,status:f.status||"work",photos:f.photos||[],note:f.note};
  if(b)b.disabled=true;err.textContent="";
  try{var n=(!e.id&&f.kind==="os")?e.copies:1,last=null;for(var i=0;i<n;i++){last=await rpc("erp_as_save",{p:Object.assign({},p,{esf_item_id:p.esf_item_id&&f.kind==="os"?p.esf_item_id:p.esf_item_id})})}
    S.cand=null;S.candErr="";osClose();await load(true);render();if(typeof showToast==="function")try{showToast(n>1?"Создано карточек: "+n:"Сохранено: "+(last&&last.inv_no||""))}catch(x){}}
  catch(x){err.textContent="Не сохранено: "+x.message;if(b)b.disabled=false}};
window.osOff=async function(){var a=S.data.byId[S.edit.id];if(!a)return;if(a.out>0){alert("Сначала оформите возврат или невозврат: на руках "+qf(a.out)+" "+a.unit+".");return}
  var r=prompt("Списать «"+a.name+"» ("+a.inv_no+")?\nНапишите причину (сломан, продан, утерян):","");if(r===null)return;if(!r.trim()){alert("Нужна причина.");return}
  try{await rpc("erp_as_off",{p_id:a.id,p_date:today(),p_reason:r.trim()});osClose();await load(true);render()}catch(x){alert("Не списано: "+x.message)}};

/* ---------- обработчики ---------- */
window.osTab=function(t){S.tab=t;render();window.scrollTo&&window.scrollTo(0,0)};
window.osGo=function(t,kind,st,site){S.tab=t;S.fKind=kind||"";S.fSt=st||"";S.fSite=site||"";S.fGrp="";S.q="";render()};
window.osReload=function(){S.data=null;S.cand=null;S.candErr="";render();load(true).then(render)};
function keepFocus(id,v){var e=document.getElementById(id);if(e){e.focus();try{e.setSelectionRange(v.length,v.length)}catch(x){}}}
window.osQ=function(v){S.q=v;render();keepFocus("os-q",v)};
window.osHq=function(v){S.hq=v;render();keepFocus("os-hq",v)};
window.osJq=function(v){S.jq=v;render();keepFocus("os-jq",v)};
window.osF=function(k,v){S[k]=v;render()};
window.osHo=function(k){S.hOpen[k]=!S.hOpen[k];render()};
window.osAk=function(k){if(S.act.kind!==k){S.act.kind=k;S.act.lines=[];S.act.q=""}render()};
window.osAe=function(v){var st=S.data.staffByName[String(v||"").trim()];var old=S.act.staff;S.act.staff=st?st.id:"";if(S.act.kind!=="issue"&&old!==S.act.staff)S.act.lines=[];render();if(!st&&v)alert("Сотрудник «"+v+"» не найден в справочнике сотрудников.")};
window.osAset=function(k,v){S.act[k]=v};
window.osAq=function(v){S.act.q=v;render();keepFocus("os-a-q",v)};
window.osAadd=function(id){var A=S.act;if(A.lines.some(function(l){return l.id===id}))return;var r=actAvail().filter(function(x){return x.a.id===id})[0];if(!r)return;A.lines.push({id:id,qty:A.kind==="issue"&&r.a.kind==="tool"?Math.min(1,r.max):r.max,max:r.max});render()};
window.osAq2=function(i,d){var l=S.act.lines[i];if(!l)return;l.qty=Math.max(1,Math.min(l.max,l.qty+d));render()};
window.osAq3=function(i,v){var l=S.act.lines[i];if(!l)return;var n=parseFloat(String(v).replace(",","."));if(!(n>0))n=1;l.qty=Math.min(l.max,n);render()};
window.osAdel=function(i){S.act.lines.splice(i,1);render()};
window.osAclear=function(){S.act.lines=[];S.act.note="";render()};
window.osActFor=function(staffId,kind){S.tab="act";S.act={kind:kind||"issue",staff:staffId||"",at:today(),note:"",lines:[],q:""};render()};
window.osActWith=function(id){S.tab="act";S.act={kind:"issue",staff:"",at:today(),note:"",lines:[],q:""};render();osAadd(id)};
window.osAsave=async function(){var A=S.act,b=document.getElementById("os-a-save");if(!A.staff||!A.lines.length)return;var st=S.data.staffById[A.staff];
  if(A.kind==="lost"&&!String(A.note||"").trim()){alert("Для невозврата напишите в примечании, что случилось.");return}
  if(A.kind==="lost"&&!confirm("Записать невозврат у "+st.name+"?\nКоличество на учёте уменьшится, станки спишутся."))return;
  if(b)b.disabled=true;
  try{var r=await rpc("erp_as_act",{p:{kind:A.kind,staff_id:A.staff,at:A.at||today(),note:A.note||"",lines:A.lines.map(function(l){return{asset_id:l.id,qty:l.qty}})}});
    S.act={kind:A.kind,staff:"",at:today(),note:"",lines:[],q:""};await load(true);S.tab="log";render();osPrintAct(r.act_no)}
  catch(x){alert("Акт не записан: "+x.message);if(b)b.disabled=false}};
window.osCancel=async function(no){var r=prompt("Отменить акт "+no+"? Это для ошибочных актов.\nНапишите причину:","");if(r===null)return;if(!r.trim()){alert("Нужна причина.");return}
  try{await rpc("erp_as_cancel",{p_act:no,p_note:r.trim()});await load(true);render()}catch(x){alert("Не отменён: "+x.message)}};

/* ---------- печать ---------- */
function printWin(title,body){var w=window.open("","_blank");if(!w){alert("Браузер не дал открыть окно печати: разрешите всплывающие окна для сайта ERP.");return}
  w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>'+E(title)+'</title><style>body{font-family:Arial,sans-serif;font-size:13px;color:#000;margin:24px 32px}h2{font-size:16px;text-align:center;margin:12px 0 4px}.c{text-align:center}table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #000;padding:4px 6px;vertical-align:top}th{background:#eee}.r{text-align:right}.sg{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:28px}.sg div{border-top:1px solid #000;padding-top:4px;font-size:11px}@media print{button{display:none}}</style></head><body>'+body+'<div style="margin-top:20px"><button onclick="print()">🖨 Печать</button></div></body></html>');w.document.close();try{w.focus()}catch(e){}}
window.osPrintAct=function(no){var x=S.data.acts.filter(function(a){return a.no===no})[0];if(!x)return;var st=S.data.staffByName[x.emp];var tot=0;
  var t={issue:"АКТ № "+x.no+" выдачи инструмента и оборудования в пользование",return:"АКТ № "+x.no+" возврата инструмента и оборудования",lost:"АКТ № "+x.no+" о невозврате (утрате) инструмента"}[x.kind];
  var rows=x.lines.map(function(m,i){var a=S.data.byId[m.asset_id]||{};var s=(+a.cost||0)*m.qty;tot+=s;return"<tr><td>"+(i+1)+"</td><td>"+E(a.inv_no)+"</td><td>"+E(a.name)+(a.model||a.serial?"<br><small>"+E([a.model,a.serial?"зав. № "+a.serial:""].filter(Boolean).join(", "))+"</small>":"")+'</td><td class="r">'+qf(m.qty)+" "+E(a.unit||"шт")+'</td><td class="r">'+(a.cost!=null?tg(a.cost):"")+'</td><td class="r">'+(a.cost!=null?tg(s):"")+"</td></tr>"}).join("");
  var txt={issue:"Работник получил перечисленный инструмент в исправном состоянии, обязуется использовать его по назначению, бережно хранить и вернуть по требованию работодателя или при увольнении. Возмещение ущерба при утрате или порче по вине работника — в порядке, установленном трудовым законодательством Республики Казахстан.",
    return:"Работник сдал, а работодатель принял перечисленный инструмент. Состояние при приёме: ______________________________.",
    lost:"Перечисленный инструмент работником не возвращён. Обстоятельства: "+E(x.lines[0]&&x.lines[0].note||"")+". Решение о возмещении: ______________________________."}[x.kind];
  printWin(x.no,'<div>ТОО «Компания Кара»</div><h2>'+E(t)+'</h2><div class="c">от '+dt(x.at)+"</div><p>Сотрудник: <b>"+E(x.emp)+"</b>"+(st&&st.pos?", "+E(st.pos):"")+"</p>"
   +'<table><tr><th>№</th><th>Инв. №</th><th>Наименование</th><th>Кол-во</th><th>Цена, ₸</th><th>Сумма, ₸</th></tr>'+rows+'<tr><td colspan="5"><b>Итого</b></td><td class="r"><b>'+(tot?tg(tot):"")+"</b></td></tr></table><p>"+txt+"</p>"
   +'<div class="sg"><div>'+(x.kind==="return"?"Сдал":"Выдал")+": "+(x.kind==="return"?E(x.emp):E(x.by||""))+" / подпись</div><div>"+(x.kind==="return"?"Принял":"Получил")+": "+(x.kind==="return"?E(x.by||""):E(x.emp))+" / подпись</div></div>"
   +(x.cancelled?'<p style="color:#c00"><b>Акт отменён</b>'+(x.cnote?": "+E(x.cnote):"")+"</p>":""))};
window.osPrintEmp=function(name){var p=S.data.people.filter(function(x){return x.name===name})[0];if(!p)return;var st=S.data.staffByName[name];
  printWin("Инструмент на сотруднике",'<div>ТОО «Компания Кара»</div><h2>Справка: инструмент и оборудование, числящиеся на сотруднике</h2><div class="c">на '+dt(today())+"</div><p>Сотрудник: <b>"+E(name)+"</b>"+(st&&st.pos?", "+E(st.pos):"")+"</p>"
   +'<table><tr><th>№</th><th>Инв. №</th><th>Наименование</th><th>Кол-во</th><th>Цена, ₸</th><th>Сумма, ₸</th><th>Выдан</th><th>Акты</th></tr>'+p.list.map(function(i,k){return"<tr><td>"+(k+1)+"</td><td>"+E(i.a.inv_no)+"</td><td>"+E(i.a.name)+'</td><td class="r">'+qf(i.qty)+'</td><td class="r">'+(i.a.cost!=null?tg(i.a.cost):"")+'</td><td class="r">'+(i.a.cost!=null?tg(i.a.cost*i.qty):"")+"</td><td>"+dt(i.since)+"</td><td>"+E(i.acts.join(", "))+"</td></tr>"}).join("")
   +'<tr><td colspan="5"><b>Итого</b></td><td class="r"><b>'+tg(p.sum)+'</b></td><td colspan="2"></td></tr></table><div class="sg"><div>Составил / подпись</div><div>Ознакомлен: '+E(name)+" / подпись</div></div>")};

/* ---------- меню ---------- */
var ICON='<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/></svg>';
function mount(){
  if(!document.getElementById("page-os")){var sv=document.getElementById("page-svodka")||document.querySelector(".page");if(!sv)return;var p=document.createElement("div");p.className="page";p.id="page-os";p.innerHTML='<div id="os-body"></div>';sv.parentNode.insertBefore(p,sv.nextSibling)}
  var wa=document.querySelector('#sidebar .nav-item[onclick*="showPage(\'workshops_admin\'"]');
  if(wa&&!document.getElementById("nav-os")){var m=document.createElement("div");m.className="nav-item";m.id="nav-os";m.innerHTML=ICON+"<span>Основные средства</span>";m.onclick=function(){osOpen(m)};wa.parentNode.insertBefore(m,wa.nextSibling)}
  var dir=document.getElementById("nav-dir");if(dir&&!dir.querySelector("[data-os]")){var after=dir.querySelector("[data-pb]")||dir.querySelector("[data-kpi]")||dir.querySelector('[data-dir="svodka"]');var n=document.createElement("div");n.className="nav-item";n.setAttribute("data-os","1");n.title="Основные средства";n.innerHTML=ICON+"<span>Основные средства</span>";n.onclick=function(){osOpen(n)};if(after&&after.nextSibling)dir.insertBefore(n,after.nextSibling);else dir.appendChild(n)}
  try{if(typeof ALL_PAGES!=="undefined"&&Array.isArray(ALL_PAGES)&&!ALL_PAGES.some(function(p){return p.id==="assets"}))ALL_PAGES.push({id:"assets",label:"Основные средства (вести учёт)"})}catch(e){}
  vis()}
function vis(){var on=can();var m=document.getElementById("nav-os");if(m)m.style.display=on&&!(me()==="director"&&document.getElementById("nav-dir")&&document.getElementById("nav-dir").style.display!=="none")?"":"none";
  var n=document.querySelector("#nav-dir [data-os]");if(n)n.style.display=on?"":"none"}
window.osOpen=function(el){if(typeof showPage!=="function")return;showPage("os",el||null);try{if(el)el.classList.add("active");var t=document.getElementById("topbar-title");if(t)t.textContent="Основные средства"}catch(e){}render();if(can())load(false).then(render)};
function init(){css();mount();if(typeof erpAfterLogin==="function")erpAfterLogin(function(){S.data=null;S.cand=null;vis()});setInterval(function(){if(!document.getElementById("nav-os"))mount();vis()},3000)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window._os=S;
})();
