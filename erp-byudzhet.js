/* Финансы → «🎯 Бюджет» (02.01.2027, задача «Бюджет 2027 с план-фактом»).
   Бюджет по месяцам и статьям хранится в базе (таблица erp_budget, одна строка на год),
   читают и меняют только директор и главный бухгалтер (rpc erp_budget_get / erp_budget_save).
   Факт — из общего журнала проводок (rpc erp_j_budget_fact): выручка 6010 по каналу заказа,
   ЗП производства = 8110 по начислениям, материалы и производственные расходы = 8110 не ЗП + 8410,
   ЗП офиса и салонов = 7020/7030 по начислениям, сбыт 7020, админ. 7030, прочие 7xxx, стройка 7271.
   Бюджет — одно место для плана: «План месяца» на Сводке берёт его, если директор не задал месяц вручную,
   «Показатели» берут из него точку безубыточности и цели по ЗП и материалам, если цели не записаны отдельно.
   «Точка безубыточности» (02.01.2027): план постоянных по статьям берётся из бюджета (months[ym].fixed), вручную — только статьи, которых нет в бюджете. */
(function(){
  var WHO=["director","accountant"];
  var MN=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  var MS=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
  var REV=[["rev_salon_armada","Армада"],["rev_salon_nazarbayeva","Назарбаева"],["rev_dealer_astana","Дилер Астана"],["rev_dealer_aktau","Дилер Актау"],
    ["rev_dealer_shymkent","Дилер Шымкент"],["rev_dealer_atyrau","Дилер Атырау"],["rev_dealer_aktobe","Дилер Актобе"],["rev_other","Офис, без заказа и прочие"]];
  var COST=[["zp_prod","ЗП производства","var"],["mat","Материалы и производственные расходы","var"],["sell","Расходы по реализации (без ЗП)","var"],
    ["zp_adm","ЗП офиса и салонов","fix"],["adm","Административные расходы (без ЗП)","fix"],["other_exp","Прочие расходы","fix"],["build","Строительство","fix"]];
  var ALL=REV.map(function(r){return r[0]}).concat(["other_inc"],COST.map(function(c){return c[0]}));
  var LBL={other_inc:"Прочие доходы"};REV.concat(COST).forEach(function(r){LBL[r[0]]=r[1]});
  var KIND={};COST.forEach(function(c){KIND[c[0]]=c[2]});
  /* постоянные затраты по статьям расходов — план для вкладки «Точка безубыточности» (входят в строки бюджета выше) */
  var FIXED_DEF=[["salary_office_fixed","ЗП офис (оклад)"],["com_salary_fixed","ЗП салонов (оклад)"],["salary_prod_fixed","ЗП производство (оклад)"],["com_rent","Аренда салона"],
    ["gen_electricity","Электроэнергия"],["gen_gas","АлматыГаз"],["gen_internet","Интернет и связь"],["gen_cleaning","Уборка"],["gen_trash","Вывоз мусора"]];
  function fixedList(){var out=FIXED_DEF.map(function(x){return[x[0],x[1]]}),seen={};out.forEach(function(x){seen[x[0]]=1});
    try{(typeof _expenseCats!=="undefined"&&_expenseCats||[]).forEach(function(c){if(!c||!c.is_fixed||c.active===false)return;if(seen[c.code]){out.forEach(function(x){if(x[0]===c.code)x[1]=c.name||x[1]})}else{out.push([c.code,c.name||c.code]);seen[c.code]=1}})}catch(e){}
    return out}
  function fixedName(code){var n=code;fixedList().forEach(function(x){if(x[0]===code)n=x[1]});return n}
  var B={year:null,rec:null,fact:{},prev:{},err:"",busy:false,view:"month",ym:"",noDb:false};
  window._erpBudget=window._erpBudget||{};

  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function me(){return String(window._currentUser||"").toLowerCase()}
  function can(){return WHO.indexOf(me())>=0}
  function mln(n,d){n=+n||0;return(n/1e6).toLocaleString("ru-RU",{minimumFractionDigits:d==null?1:d,maximumFractionDigits:d==null?1:d})}
  function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toLocaleString("ru-RU")+"%"}
  function ymOf(y,i){return y+"-"+String(i+1).padStart(2,"0")}
  function today(){var d=new Date;return{ym:d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0"),day:d.getDate()}}
  function daysIn(ym){return new Date(+ym.slice(0,4),+ym.slice(5,7),0).getDate()}
  function state(ym){var t=today();if(ym<t.ym)return"done";if(ym>t.ym)return"future";return"cur"}

  async function rpc(fn,args){
    var res=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders),body:JSON.stringify(args||{})});
    var t=await res.text();
    if(!res.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}var er=new Error(m||("Ошибка "+res.status));er.status=res.status;throw er}
    try{return JSON.parse(t)}catch(e){return null}
  }

  /* ---------- сводные цифры ---------- */
  function planM(rec,ym){return rec&&rec.data&&rec.data.months&&rec.data.months[ym]||{}}
  function sumRev(o){var s=0;REV.forEach(function(r){s+=+o[r[0]]||0});return s}
  function sumCost(o){var s=0;COST.forEach(function(c){s+=+o[c[0]]||0});return s}
  function profit(o){return sumRev(o)+(+o.other_inc||0)-sumCost(o)}
  function addTo(a,o){ALL.forEach(function(k){a[k]=(a[k]||0)+(+o[k]||0)});return a}
  function zpAll(o){return(+o.zp_prod||0)+(+o.zp_adm||0)}
  function targets(rec){var t=rec&&rec.data&&rec.data.targets||{};return{zp_pct:+t.zp_pct||44,mat_pct:+t.mat_pct||30,profit:+t.profit||0}}
  function beYear(rec){if(!rec)return null;var a={};for(var i=0;i<12;i++)addTo(a,planM(rec,ymOf(rec.year,i)));var rev=sumRev(a);if(!rev)return null;
    var varc=0,fix=0;COST.forEach(function(c){if(c[2]==="var")varc+=a[c[0]]||0;else fix+=a[c[0]]||0});var mg=1-varc/rev;return mg>0?{year:fix/mg,month:fix/mg/12,margin:mg}:null}

  /* для «План месяца» и «Показателей» */
  window.erpBudgetMonth=function(ym){var rec=window._erpBudget[String(ym).slice(0,4)];if(!rec)return null;var p=planM(rec,ym);var rev=sumRev(p);if(!rev)return null;
    return{revenue:Math.round(rev),profit:Math.round(profit(p)+(+p.build||0)),by:"Бюджет "+rec.year,at:rec.updated_at,fromBudget:true}};
  window.erpBudgetKpi=function(){var rec=window._erpBudget[String(new Date().getFullYear())];if(!rec)return null;var t=targets(rec),be=beYear(rec);return{zp_pct:t.zp_pct,mat_pct:t.mat_pct,be_month:be?Math.round(be.month):null,year:rec.year}};
  window.erpBudgetFixed=function(ym){var rec=window._erpBudget[String(ym).slice(0,4)];if(!rec)return null;var f=planM(rec,ym).fixed;if(!f||typeof f!=="object")return null;
    var out={},n=0;Object.keys(f).forEach(function(k){if(+f[k]>0){out[k]=+f[k];n++}});return n?out:null};
  window.erpBudgetEnsure=function(y){y=String(y);if(window._erpBudget[y]!==undefined||!can())return Promise.resolve(window._erpBudget[y]||null);return loadYear(y,false).catch(function(){window._erpBudget[y]=null;return null})};
  function hookMp(){var f=window.mpGet;if(typeof f!=="function"||f.__bud)return;var w=function(ym){var p=f.apply(this,arguments);if(p)return p;try{return window.erpBudgetMonth(ym)}catch(e){return null}};w.__bud=true;window.mpGet=w}

  async function loadYear(y,force){
    if(!force&&window._erpBudget[y]!==undefined)return window._erpBudget[y];
    var r=await rpc("erp_budget_get",{p_year:+y});
    window._erpBudget[y]=r&&r.data?r:null;
    return window._erpBudget[y];
  }
  async function loadFact(y){
    var rows=await rpc("erp_j_budget_fact",{p_from:(y-1)+"-01-01",p_to:y+"-12-31"})||[];
    var F={},P={};rows.forEach(function(r){var yy=+r.m.slice(0,4);var tgt=yy===y?F:P;var k=yy===y?r.m:(y+r.m.slice(4));(tgt[k]=tgt[k]||{})[r.line]=(+r.amount||0)+((tgt[k]||{})[r.line]||0)});
    return{F:F,P:P};
  }
  async function load(force){
    if(B.busy)return;B.busy=true;B.err="";B.noDb=false;render();
    try{
      B.rec=await loadYear(B.year,force);
      var f=await loadFact(B.year);B.fact=f.F;B.prev=f.P;
    }catch(e){if(e.status===404){B.noDb=true}else B.err=e.message||String(e)}
    B.busy=false;render();
  }

  /* ---------- светофор ---------- */
  function lightRev(plan,fact){if(!(plan>0))return"n";var p=fact/plan;return p>=1?"g":p>=.9?"a":"r"}
  function lightCost(k,plan,fact,pRev,fRev){if(!(plan>0)&&!fact)return"n";
    if(KIND[k]==="var"&&pRev>0&&fRev>0){var d=fact/fRev*100-plan/pRev*100;return d<=0?"g":d<=2?"a":"r"}
    if(!(plan>0))return fact>0?"r":"n";var q=fact/plan;return q<=1?"g":q<=1.1?"a":"r"}
  function lightProfit(plan,fact){if(plan<=0)return fact>=plan?"g":"r";return fact>=plan?"g":fact>=plan*.8?"a":"r"}
  function lightZp(pct,t){if(pct==null)return"n";return pct<=t?"g":pct<=t+2?"a":"r"}
  function dot(l,title){return'<span class="bud-dot bud-'+l+'"'+(title?' title="'+esc(title)+'"':"")+"></span>"}

  function css(){if(document.getElementById("bud-css"))return;var s=document.createElement("style");s.id="bud-css";s.textContent=
    ".bud-dot{display:inline-block;width:10px;height:10px;border-radius:50%;background:var(--border);vertical-align:middle}"+
    ".bud-g{background:var(--green)}.bud-a{background:var(--amber)}.bud-r{background:var(--red)}.bud-n{background:var(--border)}"+
    ".bud-t{width:100%;border-collapse:collapse;font-size:13px}.bud-t th,.bud-t td{padding:5px 8px;border-bottom:1px solid var(--border);text-align:right;white-space:nowrap}"+
    ".bud-t th{color:var(--text3);font-weight:500;font-size:12px}.bud-t td:first-child,.bud-t th:first-child{text-align:left;white-space:normal}"+
    ".bud-t tr.bud-sum td{font-weight:700;background:var(--bg)}.bud-t tr.bud-sub td:first-child{padding-left:22px;color:var(--text2)}"+
    ".bud-t tr.bud-kpi td{color:var(--text2);font-size:12px}.bud-neg{color:var(--red)}.bud-pos{color:var(--green)}"+
    ".bud-tiles{display:flex;gap:12px;flex-wrap:wrap;margin-bottom:14px}.bud-tile{flex:1 1 200px;border:1px solid var(--border);border-radius:10px;padding:10px 12px;background:var(--bg2)}"+
    ".bud-tile h4{margin:0 0 4px;font-size:12px;color:var(--text3);font-weight:500}.bud-tile .v{font-size:20px;font-weight:700}.bud-tile .s{font-size:12px;color:var(--text2);margin-top:2px}"+
    ".bud-note{font-size:12px;color:var(--text3);margin:8px 0}.bud-warn{font-size:12px;color:var(--amber);margin:6px 0}"+
    ".bud-ed input{width:74px;text-align:right;font-size:12px;padding:2px 4px}.bud-ed td,.bud-ed th{padding:3px 4px}";
    document.head.appendChild(s)}

  /* ---------- отрисовка ---------- */
  function myDiv(){return document.getElementById("finance-budget")}
  function periodList(){var y=B.year,t=today(),out=[];for(var i=0;i<12;i++){var k=ymOf(y,i);out.push(k)}return out}
  function lastDone(){var out=null;periodList().forEach(function(k){if(state(k)==="done")out=k});return out}

  function aggregate(keys){var P={},F={},L={};keys.forEach(function(k){addTo(P,planM(B.rec,k));addTo(F,B.fact[k]||{});addTo(L,B.prev[k]||{})});return{P:P,F:F,L:L}}

  function rowHtml(cls,label,p,f,l,light,opt){opt=opt||{};var dev=f-p;var good=opt.cost?dev<=0:dev>=0;
    var pct=p?Math.round(f/p*100)+"%":"—";
    return'<tr class="'+cls+'"><td>'+label+"</td><td>"+mln(p)+"</td><td>"+(opt.nofact?"—":mln(f))+"</td><td class=\""+(opt.nofact||!Math.round(dev/1e5)?"":good?"bud-pos":"bud-neg")+"\">"+(opt.nofact?"—":(dev>0?"+":"")+mln(dev))+"</td><td>"+(opt.nofact?"—":pct)+"</td><td>"+(opt.nofact?dot("n"):dot(light))+"</td><td style=\"color:var(--text3)\">"+(l==null?"—":mln(l))+"</td></tr>"}

  function tableFor(keys,opt){opt=opt||{};var A=aggregate(keys),P=A.P,F=A.F,L=A.L;var nf=!!opt.nofact;var grey=!!opt.cur;
    var pRev=sumRev(P),fRev=sumRev(F),lRev=sumRev(L);var t=targets(B.rec);
    var h='<table class="bud-t"><tr><th>Статья, млн ₸</th><th>План</th><th>Факт</th><th>Отклонение</th><th>Выполнение</th><th></th><th>Факт '+(B.year-1)+"</th></tr>";
    var lr=grey?"n":lightRev(pRev,fRev);
    h+=rowHtml("bud-sum","Реализация",pRev,fRev,lRev,lr,{nofact:nf});
    REV.forEach(function(r){h+=rowHtml("bud-sub",r[1],P[r[0]]||0,F[r[0]]||0,L[r[0]]||0,grey?"n":lightRev(P[r[0]]||0,F[r[0]]||0),{nofact:nf})});
    h+=rowHtml("","Прочие доходы",P.other_inc||0,F.other_inc||0,L.other_inc||0,"n",{nofact:nf});
    COST.forEach(function(c){h+=rowHtml("",c[1],P[c[0]]||0,F[c[0]]||0,L[c[0]]||0,grey?"n":lightCost(c[0],P[c[0]]||0,F[c[0]]||0,pRev,fRev),{cost:true,nofact:nf})});
    var pp=profit(P),fp=profit(F),lp=profit(L);
    h+=rowHtml("bud-sum","Прибыль",pp,fp,lp,grey?"n":lightProfit(pp,fp),{nofact:nf});
    var zpP=pRev?zpAll(P)/pRev*100:null,zpF=fRev?zpAll(F)/fRev*100:null,zpL=lRev?zpAll(L)/lRev*100:null;
    var mtP=pRev?(P.mat||0)/pRev*100:null,mtF=fRev?(F.mat||0)/fRev*100:null,mtL=lRev?(L.mat||0)/lRev*100:null;
    h+='<tr class="bud-kpi"><td>ЗП всего, % реализации (цель не выше '+pc(t.zp_pct)+")</td><td>"+pc(zpP)+"</td><td>"+(nf?"—":pc(zpF))+"</td><td></td><td></td><td>"+(nf||grey?dot("n"):dot(lightZp(zpF,t.zp_pct)))+"</td><td style=\"color:var(--text3)\">"+pc(zpL)+"</td></tr>";
    h+='<tr class="bud-kpi"><td>Материалы и произв. расходы, % реализации</td><td>'+pc(mtP)+"</td><td>"+(nf?"—":pc(mtF))+"</td><td></td><td></td><td>"+(nf||grey||mtP==null||mtF==null?dot("n"):dot(mtF<=mtP?"g":mtF<=mtP+2?"a":"r"))+"</td><td style=\"color:var(--text3)\">"+pc(mtL)+"</td></tr>";
    h+='<tr class="bud-kpi"><td>Прибыль, % реализации</td><td>'+pc(pRev?pp/pRev*100:null)+"</td><td>"+(nf?"—":pc(fRev?fp/fRev*100:null))+"</td><td></td><td></td><td></td><td style=\"color:var(--text3)\">"+pc(lRev?lp/lRev*100:null)+"</td></tr>";
    return h+"</table>"}

  function matrix(){var t=targets(B.rec);var h='<table class="bud-t"><tr><th>Месяц</th><th>Реализация план</th><th>факт</th><th></th><th>Прибыль план</th><th>факт</th><th></th><th>ЗП % факт</th><th></th><th>Материалы % план / факт</th><th></th></tr>';
    var cp=0,cf=0,cpp=0,cfp=0;
    periodList().forEach(function(k,i){var st=state(k),P=planM(B.rec,k),F=B.fact[k]||{};var pr=sumRev(P),fr=sumRev(F),pp=profit(P),fp=profit(F);var nf=st==="future";var g=st!=="done";
      if(!nf){cp+=pr;cf+=fr;cpp+=pp;cfp+=fp}
      var zp=fr?zpAll(F)/fr*100:null,mp=pr?(P.mat||0)/pr*100:null,mf=fr?(F.mat||0)/fr*100:null;
      h+="<tr><td>"+MN[i]+(st==="cur"?' <span style="color:var(--text3);font-size:11px">идёт</span>':"")+"</td><td>"+mln(pr)+"</td><td>"+(nf?"—":mln(fr))+"</td><td>"+dot(nf||g?"n":lightRev(pr,fr))+"</td><td>"+mln(pp)+"</td><td"+(fp<0&&!nf?' class="bud-neg"':"")+">"+(nf?"—":mln(fp))+"</td><td>"+dot(nf||g?"n":lightProfit(pp,fp))+"</td><td>"+(nf?"—":pc(zp))+"</td><td>"+dot(nf||g?"n":lightZp(zp,t.zp_pct))+"</td><td>"+pc(mp)+" / "+(nf?"—":pc(mf))+"</td><td>"+dot(nf||g||mp==null||mf==null?"n":mf<=mp?"g":mf<=mp+2?"a":"r")+"</td></tr>"});
    var a={};periodList().forEach(function(k){addTo(a,planM(B.rec,k))});
    h+='<tr class="bud-sum"><td>Год</td><td>'+mln(sumRev(a))+"</td><td>"+mln(cf)+"</td><td></td><td>"+mln(profit(a))+"</td><td>"+mln(cfp)+"</td><td></td><td></td><td></td><td></td><td></td></tr>";
    return h+"</table><div class=\"bud-note\">Факт за год — по сегодняшний день. Светофор ставится только закрытым месяцам.</div>"}

  function tiles(){var ld=lastDone();var keys=ld?periodList().filter(function(k){return k<=ld}):[];var A=aggregate(keys);var t=targets(B.rec);
    var a={};periodList().forEach(function(k){addTo(a,planM(B.rec,k))});var be=beYear(B.rec);
    var pR=sumRev(A.P),fR=sumRev(A.F),pP=profit(A.P),fP=profit(A.F);var zp=fR?zpAll(A.F)/fR*100:null;
    var per=ld?"январь–"+MN[+ld.slice(5)-1].toLowerCase():"закрытых месяцев ещё нет";
    function tile(l,title,v,s){return'<div class="bud-tile"><h4>'+dot(l)+" "+title+'</h4><div class="v">'+v+'</div><div class="s">'+s+"</div></div>"}
    return'<div class="bud-tiles">'+
      tile(ld?lightRev(pR,fR):"n","Реализация, "+per,ld?mln(fR)+" млн":"—","план "+mln(pR)+" млн, на год "+mln(sumRev(a))+" млн")+
      tile(ld?lightProfit(pP,fP):"n","Прибыль, "+per,ld?mln(fP)+" млн":"—","план "+mln(pP)+" млн, на год "+mln(profit(a))+" млн (цель от "+mln(t.profit,0)+")")+
      tile(ld?lightZp(zp,t.zp_pct):"n","ЗП к реализации",ld?pc(zp):"—","цель не выше "+pc(t.zp_pct))+
      tile("n","Точка безубыточности по бюджету",be?mln(be.month)+" млн в месяц":"—",be?"маржа после ЗП производства, материалов и сбыта "+pc(be.margin*100):"")+
      "</div>"}

  function fixedCard(){var rows=fixedList().map(function(x){var t=0;periodList().forEach(function(k){t+=+((planM(B.rec,k).fixed||{})[x[0]]||0)});return[x[1],t]}).filter(function(r){return r[1]>0});
    if(!rows.length)return'<div class="bud-note">Постоянные затраты по статьям для «Точки безубыточности» в бюджете не заданы: их можно вписать в «✏️ Изменить план».</div>';
    var tot=rows.reduce(function(a,r){return a+r[1]},0);
    return'<div class="card" style="padding:12px;margin-top:12px"><div style="font-weight:600;margin-bottom:6px">Постоянные затраты по статьям — план для «Точки безубыточности»</div><table class="bud-t"><tr><th>Статья</th><th>В месяц</th><th>За год</th></tr>'+
      rows.map(function(r){return"<tr><td>"+esc(r[0])+"</td><td>"+mln(r[1]/12,2)+"</td><td>"+mln(r[1])+"</td></tr>"}).join("")+'<tr class="bud-sum"><td>Итого</td><td>'+mln(tot/12,2)+"</td><td>"+mln(tot)+"</td></tr></table>"+
      '<div class="bud-note">Эти статьи уже входят в строки бюджета выше (оклады — в ЗП, аренда и коммунальные — в административные и сбыт). Вкладка «Точка безубыточности» берёт план отсюда.</div></div>'}
  function render(){var d=myDiv();if(!d)return;css();var body=document.getElementById("bud-body");if(!body)return;
    if(!can()){body.innerHTML='<div class="bud-note">Бюджет видят директор и главный бухгалтер.</div>';return}
    if(B.busy&&!B.rec){body.innerHTML='<div class="bud-note">Загружаю бюджет и факт из журнала…</div>';return}
    if(B.noDb){body.innerHTML='<div class="bud-warn">Бюджет в базе ещё не подключён: нет функций erp_budget_get и erp_j_budget_fact.</div>';return}
    if(B.err){body.innerHTML='<div class="bud-warn">Не загрузилось: '+esc(B.err)+"</div>";return}
    var edBtn=document.getElementById("bud-edit-btn");if(edBtn)edBtn.style.display=can()?"":"none";
    if(!B.rec){body.innerHTML='<div class="bud-note">Бюджета на '+B.year+" год нет.</div>"+(can()?'<button class="btn btn-primary btn-sm" onclick="budEdit(true)">Составить бюджет '+B.year+"</button>":"");return}
    var t=today(),h=tiles();
    var ms=document.getElementById("bud-month");
    if(B.view==="month"){var k=B.ym||((ms&&ms.value)||"");var st=state(k);
      h+='<div class="card" style="padding:12px"><div style="font-weight:600;margin-bottom:6px">'+MN[+k.slice(5)-1]+" "+k.slice(0,4)+(st==="cur"?": месяц идёт, прошло "+t.day+" из "+daysIn(k)+" дней":st==="future"?": ещё не начался":"")+"</div>";
      if(st==="cur"){var P=planM(B.rec,k),F=B.fact[k]||{};var pr=sumRev(P),fr=sumRev(F);var need=pr*t.day/daysIn(k);
        h+='<div class="bud-note">По темпу к сегодняшнему дню нужно '+mln(need)+" млн реализации, есть "+mln(fr)+" млн ("+(need?Math.round(fr/need*100):0)+"%).</div>"}
      if(st!=="future"&&!(B.fact[k]||{}).zp_prod)h+='<div class="bud-warn">ЗП производства за этот месяц в журнале ещё не начислена, поэтому прибыль по факту пока завышена.</div>';
      h+=tableFor([k],{nofact:st==="future",cur:st==="cur"})+"</div>"}
    else if(B.view==="ytd"){var ld=lastDone();
      if(!ld)h+='<div class="bud-note">Закрытых месяцев '+B.year+" года ещё нет.</div>";
      else h+='<div class="card" style="padding:12px"><div style="font-weight:600;margin-bottom:6px">С начала года по '+MN[+ld.slice(5)-1].toLowerCase()+"</div>"+tableFor(periodList().filter(function(k){return k<=ld}))+"</div>"}
    else if(B.view==="year"){h+='<div class="card" style="padding:12px"><div style="font-weight:600;margin-bottom:6px">План на '+B.year+" год по статьям</div>"+tableFor(periodList(),{nofact:false,cur:true})+'<div class="bud-note">Факт — по сегодняшний день, поэтому светофор здесь не ставится.</div></div>'+fixedCard()}
    else{h+='<div class="card" style="padding:12px">'+matrix()+"</div>"}
    var dd=B.rec.data||{};
    h+='<div class="bud-note">'+(dd.method?esc(dd.method)+". ":"")+(dd.source?esc(dd.source)+". ":"")+"Изменён "+esc(new Date(B.rec.updated_at).toLocaleString("ru-RU"))+(B.rec.updated_by?" ("+esc(B.rec.updated_by)+")":"")+".</div>"+
      '<div class="bud-note">Светофор: реализация и прибыль — зелёный от 100% плана, жёлтый 90–100% (прибыль 80–100%), красный ниже. ЗП производства, материалы и сбыт сравниваются долей в реализации: жёлтый до +2 п.п. к плану. Оклады, админ., прочие и стройка — суммой: жёлтый до +10%. Материалы в журнале пока списываются не полностью (склад списывает на заказ только с 28.12.2026), поэтому факт по ним может быть ниже реального.</div>';
    body.innerHTML=h}

  function fillMonths(){var s=document.getElementById("bud-month");if(!s)return;var t=today();var cur=s.value;s.innerHTML=periodList().map(function(k,i){return'<option value="'+k+'">'+MN[i]+" "+B.year+"</option>"}).join("");
    var def=cur&&cur.slice(0,4)===String(B.year)?cur:(t.ym.slice(0,4)===String(B.year)?t.ym:ymOf(B.year,0));s.value=def;B.ym=def}
  function fillYears(){var s=document.getElementById("bud-year");if(!s||s.options.length)return;var cy=new Date().getFullYear();var ys=[cy+1,cy,cy-1].filter(function(y){return y>=2026});
    s.innerHTML=ys.map(function(y){return'<option value="'+y+'">'+y+" год</option>"}).join("");s.value=String(cy>=2027?cy:2027)}

  window.budSetView=function(v){B.view=v;var ms=document.getElementById("bud-month");if(ms)ms.style.display=v==="month"?"":"none";render()};
  window.budSetMonth=function(v){B.ym=v;render()};
  window.budSetYear=function(v){B.year=+v;fillMonths();load(false)};
  window.budReload=function(){load(true)};

  window.showFinanceBudget=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var d=myDiv();if(!d)return;
    Array.prototype.forEach.call(d.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==d)c.style.display="none"});
    d.style.display="block";fillYears();var ys=document.getElementById("bud-year");B.year=+(ys&&ys.value||2027);fillMonths();
    load(false)};

  /* ---------- редактор ---------- */
  var ED=null;
  function box(){var b=document.getElementById("bud-ed-modal");if(!b){b=document.createElement("div");b.id="bud-ed-modal";document.body.appendChild(b)}
    b.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10040;display:flex;align-items:center;justify-content:center";return b}
  function edClose(){var b=document.getElementById("bud-ed-modal");if(b)b.style.display="none";ED=null}
  window.budEdit=function(fresh){if(!can())return;css();
    var src=B.rec&&B.rec.data&&!fresh?JSON.parse(JSON.stringify(B.rec.data)):{months:{},targets:{zp_pct:44,mat_pct:30,profit:0},method:"",source:""};
    for(var i=0;i<12;i++){var k=ymOf(B.year,i);src.months[k]=src.months[k]||{}}
    ED=src;edDraw()};
  function edTot(){var tot={},mrev=[],mpro=[];for(var i=0;i<12;i++){var o=ED.months[ymOf(B.year,i)];addTo(tot,o);mrev.push(sumRev(o));mpro.push(profit(o))}return{tot:tot,mrev:mrev,mpro:mpro}}
  function edDraw(){var b=box(),T=edTot();
    var h='<div style="background:var(--bg2);border:1px solid var(--border);border-radius:12px;padding:14px 16px;width:1200px;max-width:98vw;max-height:92vh;overflow:auto">'+
      '<div style="display:flex;gap:8px;align-items:center"><b>✏️ Бюджет '+B.year+' года, млн ₸</b><button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="budEdClose()">✕</button></div>'+
      '<div class="bud-note">Впишите суммы по месяцам или задайте сумму за год и нажмите «Разложить». Сохраняется сразу для директора и главного бухгалтера.</div>'+
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;font-size:12px;margin:6px 0 10px">Цели: ЗП не выше <input id="bud-tg-zp" type="number" step="0.5" value="'+(ED.targets.zp_pct||44)+'" style="width:60px">% · материалы не выше <input id="bud-tg-mat" type="number" step="0.5" value="'+(ED.targets.mat_pct||30)+'" style="width:60px">% · прибыль за год от <input id="bud-tg-pr" type="number" step="1" value="'+Math.round((ED.targets.profit||0)/1e6)+'" style="width:70px"> млн'+
      ' · раскладка по месяцам: <select id="bud-how"><option value="smooth">сглаженно (половина по сезонности прошлого года)</option><option value="season">как в прошлом году</option><option value="even">ровно</option></select></div>'+
      '<table class="bud-t bud-ed"><tr><th>Статья</th><th>За год</th><th></th>'+MS.map(function(m){return"<th>"+m+"</th>"}).join("")+"</tr>";
    ALL.forEach(function(k){var sub=k.indexOf("rev_")===0;
      h+='<tr class="'+(sub?"bud-sub":"")+'"><td>'+esc(LBL[k])+'</td><td><input id="bud-y-'+k+'" type="number" step="0.1" value="'+mln(T.tot[k]||0,1).replace(/\s/g,"").replace(",",".")+'"></td><td><button class="btn btn-ghost btn-sm" title="Разложить годовую сумму по месяцам" onclick="budSpread(\''+k+'\')">↦</button></td>';
      for(var i=0;i<12;i++){var v=(ED.months[ymOf(B.year,i)][k]||0)/1e6;h+='<td><input type="number" step="0.01" value="'+(Math.round(v*100)/100)+'" onchange="budCell(\''+k+"',"+i+',this.value)"></td>'}
      h+="</tr>"});
    h+='<tr><td colspan="15" style="padding-top:10px;font-weight:600">Постоянные затраты по статьям — план для «Точки безубыточности» (они уже входят в строки выше)</td></tr>';
    fixedList().forEach(function(x){var k=x[0],tot=0;for(var j=0;j<12;j++)tot+=+((ED.months[ymOf(B.year,j)].fixed||{})[k]||0);
      h+='<tr class="bud-sub"><td>'+esc(x[1])+'</td><td><input id="bud-fy-'+k+'" type="number" step="0.1" value="'+(Math.round(tot/1e5)/10)+'"></td><td><button class="btn btn-ghost btn-sm" title="Разложить ровно по месяцам" onclick="budSpreadFixed(\''+k+'\')">↦</button></td>';
      for(var i=0;i<12;i++){var v=((ED.months[ymOf(B.year,i)].fixed||{})[k]||0)/1e6;h+='<td><input type="number" step="0.01" value="'+(Math.round(v*1000)/1000)+'" onchange="budCellFixed(\''+k+"',"+i+',this.value)"></td>'}
      h+="</tr>"});
    h+='<tr class="bud-sum"><td>Реализация</td><td>'+mln(sumRev(T.tot))+"</td><td></td>"+T.mrev.map(function(v){return"<td>"+mln(v)+"</td>"}).join("")+"</tr>";
    h+='<tr class="bud-sum"><td>Прибыль</td><td>'+mln(profit(T.tot))+"</td><td></td>"+T.mpro.map(function(v){return"<td"+(v<0?' class="bud-neg"':"")+">"+mln(v)+"</td>"}).join("")+"</tr>";
    var r=sumRev(T.tot);h+='<tr class="bud-kpi"><td>ЗП всего, %</td><td>'+pc(r?zpAll(T.tot)/r*100:null)+'</td><td colspan="13"></td></tr>';
    h+='</table><div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" onclick="budSpreadAll()">↦ Разложить все годовые суммы</button><div style="flex:1"></div><button class="btn btn-ghost btn-sm" onclick="budEdClose()">Отмена</button><button class="btn btn-primary btn-sm" onclick="budSave()">💾 Сохранить бюджет</button></div></div>';
    b.innerHTML=h;b.style.display="flex";var hw=document.getElementById("bud-how");if(hw&&ED._how)hw.value=ED._how}
  window.budEdClose=edClose;
  window.budCell=function(k,i,v){if(!ED)return;ED.months[ymOf(B.year,i)][k]=Math.round((+String(v).replace(",",".")||0)*1e6);edKeep();edDraw()};
  function edKeep(){var hw=document.getElementById("bud-how");if(hw)ED._how=hw.value;var z=document.getElementById("bud-tg-zp"),m=document.getElementById("bud-tg-mat"),p=document.getElementById("bud-tg-pr");
    if(z)ED.targets.zp_pct=+z.value||44;if(m)ED.targets.mat_pct=+m.value||30;if(p)ED.targets.profit=Math.round((+p.value||0)*1e6)}
  function shape(how,k){var even=[];for(var i=0;i<12;i++)even.push(1/12);
    if(how==="even"||k==="zp_adm"||k==="adm"||k==="other_exp"||k==="build")return even;
    var prev=[],s=0;for(var j=0;j<12;j++){var v=sumRev(B.prev[ymOf(B.year,j)]||{});prev.push(v);s+=v}
    if(!(s>0))return even;var sea=prev.map(function(v){return v/s});
    if(how==="season")return sea;return sea.map(function(v){return .5*v+.5/12})}
  function spread(k){var inp=document.getElementById("bud-y-"+k);if(!inp)return;var tot=Math.round((+String(inp.value).replace(",",".")||0)*1e6);var how=(document.getElementById("bud-how")||{}).value||"smooth";
    var sh=shape(how,k),acc=0;for(var i=0;i<12;i++){var v=i<11?Math.round(tot*sh[i]/1000)*1000:tot-acc;acc+=v;ED.months[ymOf(B.year,i)][k]=v}}
  window.budSpread=function(k){if(!ED)return;edKeep();spread(k);edDraw()};
  window.budCellFixed=function(k,i,v){if(!ED)return;var m=ED.months[ymOf(B.year,i)];m.fixed=m.fixed||{};m.fixed[k]=Math.round((+String(v).replace(",",".")||0)*1e6);edKeep();edDraw()};
  window.budSpreadFixed=function(k){if(!ED)return;edKeep();var inp=document.getElementById("bud-fy-"+k);var tot=Math.round((+String(inp&&inp.value||0).replace(",",".")||0)*1e6),acc=0;
    for(var i=0;i<12;i++){var m=ED.months[ymOf(B.year,i)];m.fixed=m.fixed||{};var v=i<11?Math.round(tot/12/1000)*1000:tot-acc;acc+=v;m.fixed[k]=v}edDraw()};
  window.budSpreadAll=function(){if(!ED)return;edKeep();ALL.forEach(spread);ED.method=({smooth:"Сглаженно: половина по сезонности реализации прошлого года, половина ровно",season:"Как в прошлом году",even:"Ровно по месяцам"})[ED._how]+"; оклады и постоянные расходы ровно";edDraw()};
  window.budSave=async function(){if(!ED)return;edKeep();var T=edTot();
    if(!confirm("Сохранить бюджет "+B.year+" года?\n\nРеализация "+mln(sumRev(T.tot))+" млн, прибыль "+mln(profit(T.tot))+" млн.\nПлан увидят директор и главный бухгалтер; «План месяца» и «Показатели» возьмут его."))return;
    var data=JSON.parse(JSON.stringify(ED));delete data._how;
    try{var r=await rpc("erp_budget_save",{p_year:B.year,p_data:data});window._erpBudget[B.year]=r;B.rec=r;edClose();render()}catch(e){alert("Бюджет не сохранён: "+e.message)}};

  /* ---------- Excel ---------- */
  window.exportBudgetExcel=function(){if(!B.rec){alert("Сначала откройте бюджет");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      var ks=periodList(),r=function(n){return Math.round(+n||0)};
      var a=[["Бюджет "+B.year+" года, ₸"],[],["Статья"].concat(ks.map(function(k,i){return MN[i]}),["Год"])];
      function row(lbl,f){var s=0,v=ks.map(function(k){var x=f(planM(B.rec,k));s+=x;return r(x)});a.push([lbl].concat(v,[r(s)]))}
      row("Реализация",sumRev);REV.forEach(function(x){row("  "+x[1],function(o){return+o[x[0]]||0})});row("Прочие доходы",function(o){return+o.other_inc||0});
      COST.forEach(function(x){row(x[1],function(o){return+o[x[0]]||0})});row("Прибыль",profit);
      var b=[["План-факт "+B.year+", ₸ (факт — общий журнал, по "+new Date().toLocaleDateString("ru-RU")+")"],[],["Месяц","Статья","План","Факт","Отклонение"]];
      ks.forEach(function(k,i){if(state(k)==="future")return;var P=planM(B.rec,k),F=B.fact[k]||{};
        [["Реализация",sumRev(P),sumRev(F)]].concat(REV.map(function(x){return["  "+x[1],P[x[0]]||0,F[x[0]]||0]}),[["Прочие доходы",P.other_inc||0,F.other_inc||0]],COST.map(function(x){return[x[1],P[x[0]]||0,F[x[0]]||0]}),[["Прибыль",profit(P),profit(F)]])
        .forEach(function(z){b.push([MN[i],z[0],r(z[1]),r(z[2]),r(z[2]-z[1])])})});
      var wb=XLSX.utils.book_new(),w1=XLSX.utils.aoa_to_sheet(a),w2=XLSX.utils.aoa_to_sheet(b);
      w1["!cols"]=[{wch:40}].concat(ks.map(function(){return{wch:13}}),[{wch:14}]);w2["!cols"]=[{wch:12},{wch:40},{wch:14},{wch:14},{wch:14}];
      XLSX.utils.book_append_sheet(wb,w1,"Бюджет");XLSX.utils.book_append_sheet(wb,w2,"План-факт");XLSX.writeFile(wb,"Бюджет "+B.year+".xlsx")
    },function(){alert("Не удалось загрузить Excel")})};

  /* ---------- «Точка безубыточности»: план постоянных из бюджета ---------- */
  function bepPeriod(){try{return typeof fcCurrentPeriod!=="undefined"&&fcCurrentPeriod||""}catch(e){return""}}
  function bepBud(){var per=bepPeriod();return per?window.erpBudgetFixed(per):null}
  function bepRows(){var f=bepBud();if(!f)return[];var per=bepPeriod();return Object.keys(f).map(function(k){return{name:fixedName(k),category:k,plan:f[k],approved:true,fromBudget:true,period:per}})}
  function hookBep(){
    if(typeof loadFixedCostsPeriod==="function"&&!loadFixedCostsPeriod.__bud){var lo=loadFixedCostsPeriod;
      var wl=async function(){var r=await lo.apply(this,arguments);try{var per=bepPeriod();await window.erpBudgetEnsure(per.slice(0,4));var f=bepBud();
        if(f&&typeof fcPlanData!=="undefined"){fcPlanData=fcPlanData.filter(function(x){return!(x.category in f)});renderFCPlanTable();renderBEPKpi()}else if(f===null){try{renderBEPKpi()}catch(e){}}}catch(e){console.warn("budget bep",e&&e.message)}return r};
      wl.__bud=true;loadFixedCostsPeriod=wl}
    if(typeof getApprovedFixedCosts==="function"&&!getApprovedFixedCosts.__bud){var ga=getApprovedFixedCosts;
      var wg=function(){var f=bepBud()||{};var own=ga.apply(this,arguments).filter(function(x){return!(x.category in f)});return bepRows().concat(own)};wg.__bud=true;getApprovedFixedCosts=wg}
    if(typeof renderFCPlanTable==="function"&&!renderFCPlanTable.__bud){var rt=renderFCPlanTable;
      var wr=function(){var res=rt.apply(this,arguments);try{bepDraw()}catch(e){console.warn("budget bep draw",e&&e.message)}return res};wr.__bud=true;renderFCPlanTable=wr}
    if(typeof renderBEPKpi==="function"&&!renderBEPKpi.__bud){var rk=renderBEPKpi;
      var wk=function(){var res=rk.apply(this,arguments);try{bepKpi()}catch(e){}return res};wk.__bud=true;renderBEPKpi=wk}
  }
  function bepDraw(){var tb=document.getElementById("fc-plan-tbody"),tf=document.getElementById("fc-plan-tfoot");if(!tb)return;var rows=bepRows(),f=bepBud()||{},per=bepPeriod();
    var fmt=function(n){return n>0?"₸"+Math.round(n).toLocaleString("ru-RU"):"—"};
    /* ручные строки со статьёй из бюджета: предупреждение, в план не идут */
    if(typeof fcPlanData!=="undefined")fcPlanData.forEach(function(x,i){var tr=tb.rows[i];if(!tr)return;var sel=tr.querySelector("select");if(sel)Array.prototype.forEach.call(sel.options,function(o){if(o.value in f&&o.value!==x.category)o.disabled=true});
      if(x.category in f&&tr.cells[0]&&!tr.querySelector(".bud-dup"))tr.cells[0].insertAdjacentHTML("beforeend",'<div class="bud-dup" style="font-size:11px;color:var(--red)">эта статья есть в бюджете, план берётся оттуда — выберите другую статью</div>')});
    if(!rows.length){var hh=document.getElementById("fc-period-hint");if(hh&&can()&&!hh.querySelector(".bud-hint")&&per)hh.insertAdjacentHTML("beforeend",'<span class="bud-hint"> · в бюджете на этот месяц постоянные по статьям не заданы, план вводится здесь</span>');return}
    if(tb.rows.length===1&&tb.rows[0].cells.length===1)tb.innerHTML="";
    var tp=0,tfa=0,html="";
    rows.forEach(function(r){var fact=0,note="";try{fact=getFCFact(r.category,per)||0}catch(e){}
      if(typeof bzSalaryFact==="function"&&typeof BZ_MAP!=="undefined"&&BZ_MAP[r.category]){var z=bzSalaryFact(r.category,per);if(!z.ready)note='<div style="font-size:10px;color:var(--text3)">загрузка начислений…</div>';else if(!z.monthHas)note='<div style="font-size:10px;color:var(--text3)">нет начислений</div>';else note='<div style="font-size:10px;color:var(--text3)">из начислений</div>'}
      var diff=fact-r.plan;tp+=r.plan;tfa+=fact;var dc=diff>0?"var(--red)":diff<0?"var(--green)":"var(--text3)";
      html+='<tr class="bud-bep-row" style="background:var(--bg)"><td style="font-size:13px">'+esc(r.name)+' <span style="font-size:10px;color:var(--accent);border:1px solid var(--accent);border-radius:8px;padding:0 5px" title="План этой статьи задаётся в Финансы → 🎯 Бюджет">из бюджета</span></td>'+
        '<td style="font-size:12px;color:var(--text2)">'+esc(r.name)+'</td><td style="text-align:right;font-family:monospace">'+fmt(r.plan)+'</td><td style="text-align:center;color:var(--text3)">—</td>'+
        '<td style="text-align:right;font-family:monospace;color:var(--text2)">'+fmt(fact)+note+'</td><td style="text-align:right;font-family:monospace;color:'+dc+';font-weight:600">'+(Math.round(diff)===0?"—":(diff>0?"+":"−")+fmt(Math.abs(diff)))+'</td>'+
        '<td style="text-align:center"><input type="checkbox" checked disabled title="Статья из бюджета всегда идёт в расчёт" style="width:16px;height:16px"></td><td></td></tr>'});
    tb.insertAdjacentHTML("beforeend",html);
    var own=(typeof fcPlanData!=="undefined"?fcPlanData:[]).filter(function(x){return!(x.category in f)}),op=0,of=0;own.forEach(function(x){op+=+x.plan||0;try{of+=getFCFact(x.category,per)||0}catch(e){}});
    var P=tp+op,F=tfa+of;
    if(tf)tf.innerHTML='<tr style="background:var(--bg3);font-weight:700"><td colspan="2" style="padding:8px 12px">Итого:</td><td style="text-align:right;font-family:monospace;color:var(--red)">₸'+Math.round(P).toLocaleString("ru-RU")+'</td><td></td><td style="text-align:right;font-family:monospace;color:var(--text2)">₸'+Math.round(F).toLocaleString("ru-RU")+'</td><td style="text-align:right;font-family:monospace;color:'+(F>P?"var(--red)":"var(--green)")+'">'+(Math.round(F-P)===0?"₸0":(F>P?"+":"−")+"₸"+Math.round(Math.abs(F-P)).toLocaleString("ru-RU"))+'</td><td colspan="2"></td></tr>';
    var h=document.getElementById("fc-period-hint");if(h&&!h.querySelector(".bud-hint"))h.insertAdjacentHTML("beforeend",'<span class="bud-hint"> · план статей с меткой «из бюджета» меняется в Финансы → 🎯 Бюджет; здесь вручную — только статьи, которых нет в бюджете</span>')}
  function bepKpi(){var el=document.getElementById("bep-kpi");if(!el||el.querySelector(".bud-bep-kpi"))return;var per=bepPeriod()||today().ym;var rec=window._erpBudget[per.slice(0,4)];if(!rec)return;var be=beYear(rec);if(!be)return;
    var P=planM(rec,per),fix=0;COST.forEach(function(c){if(c[2]==="fix")fix+=+P[c[0]]||0});
    el.insertAdjacentHTML("beforeend",'<div class="bep-kpi-card bud-bep-kpi" title="Как в «Показателях»: постоянные строки бюджета (ЗП офиса и салонов, административные, прочие, стройка) делятся на маржу бюджета после ЗП производства, материалов и сбыта"><div class="bep-kpi-label">Точка безубыточности по бюджету '+rec.year+'</div><div class="bep-kpi-value" style="color:var(--accent)">'+(typeof fmtCurrency==="function"?fmtCurrency(Math.round(be.month)):mln(be.month)+" млн")+'</div><div style="font-size:11px;color:var(--text3)">в месяц, маржа '+pc(be.margin*100)+', постоянные '+mln(fix)+' млн</div></div>')}

  /* ---------- подключение ---------- */
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceBudget/.test(t.getAttribute("onclick")||"")){var d=myDiv();if(d)d.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rbud)return;var w=function(){var d=myDiv();if(d)d.style.display="none";return f.apply(this,arguments)};w.__rbud=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  function vis(){var t=document.getElementById("fin-tab-budget");if(t)t.style.display=can()?"":"none"}
  function boot(){hookMp();hookBep();vis();if(!can())return;var y=String(new Date().getFullYear());loadYear(y,true).catch(function(){})}
  wrapTab();window.addEventListener("load",function(){wrapTab();hookMp();hookBep()});
  if(typeof erpAfterLogin==="function")erpAfterLogin(function(){window._erpBudget={};boot()});
  setInterval(vis,3000);hookMp();hookBep();
})();
