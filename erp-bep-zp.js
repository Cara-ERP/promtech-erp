/* Точка безубыточности → «Постоянные затраты — план и факт»: факт ЗП (оклад) из «Начисления ЗП» (02.01.2027).
   Раньше факт брался только из денег с точной статьёй «ЗП … (оклад)», а выплаты идут общей суммой «Оплата труда»,
   поэтому в ноябре там почти ничего не было.
   Правило: в постоянные идёт всё начисленное за месяц, кроме сдельной (Оклад, Бригадирская доплата, Премия,
   Отпускные, Больничный, Займ нач., Прочие начисления); строка без разбивки считается окладом (как в P&L).
   Делится по типу в карточке сотрудника, как в общем журнале (erp_j_post_zp):
   prod → «ЗП производство (оклад)», office → «ЗП салонов (оклад)», остальные (aup, пусто, нет карточки) → «ЗП офис (оклад)».
   Деньги по этим статьям не добавляются, чтобы выплата начисленной ЗП не задвоила факт. */
var BZ_MAP={salary_prod_fixed:"prod",salary_office_fixed:"office",com_salary_fixed:"salon"};
var BZ_NAMES={prod:"производство",office:"офис и АУП",salon:"салоны"};
var _bzStaff=null,_bzStaffP=null,_bzPayP=null;
function bzKey(n){return String(n||"").trim().toLowerCase().replace(/\s+/g," ")}
function bzGroup(name){const t=_bzStaff?_bzStaff[bzKey(name)]:"";if(t==="prod")return"prod";if(t==="office")return"salon";return"office"}
function bzEnsure(){const need=[];
  if(!_bzStaff&&!_bzStaffP&&typeof sbFetch==="function"){_bzStaffP=Promise.resolve(sbFetch("staff","select=name,type,active&order=name")).then(r=>{const m={};(r||[]).forEach(s=>{const k=bzKey(s.name);if(!(k in m)||s.active!==false)m[k]=s.type||""});_bzStaff=m}).catch(()=>{_bzStaff={}});need.push(_bzStaffP)}
  if(typeof _payrollData!=="undefined"&&!_payrollData&&!_bzPayP&&typeof initSalaryLedgerPage==="function"){_bzPayP=Promise.resolve(initSalaryLedgerPage()).catch(()=>{});need.push(_bzPayP)}
  if(need.length)Promise.all(need).then(()=>{try{if(document.getElementById("fc-plan-tbody")&&typeof renderFCPlanTable==="function")renderFCPlanTable()}catch(e){}})}
function bzDet(a){let d=a&&a.details;if(typeof d==="string"){try{d=JSON.parse(d||"{}")}catch(e){d={}}}return d&&typeof d==="object"?d:{}}
/* Сумма без сдельной по одной строке начисления: {fixed, oklad} */
function bzRowFixed(a){const acc=Array.isArray(bzDet(a).accruals)?bzDet(a).accruals:[];if(!acc.length){const v=+a.amount||0;return{fixed:v,oklad:v}}let fixed=0,oklad=0;acc.forEach(x=>{const t=String(x&&x.type||"");if(t.includes("Сдельная"))return;const v=+x.amount||0;fixed+=v;if(t.includes("Оклад"))oklad+=v});return{fixed:fixed,oklad:oklad}}
function bzSalaryFact(code,period){const grp=BZ_MAP[code];const r={sum:0,oklad:0,other:0,people:0,monthHas:false,ready:false};
  if(typeof _payrollData==="undefined"||!_payrollData||!_bzStaff){bzEnsure();return r}
  r.ready=true;const ppl={};
  (_payrollData.accruals||[]).forEach(a=>{if(!String(a.date||"").startsWith(period))return;if(a.type&&a.type!=="salary")return;const f=bzRowFixed(a);if(!f.fixed)return;r.monthHas=true;if(bzGroup(a.emp_name)!==grp)return;r.sum+=f.fixed;r.oklad+=f.oklad;r.other+=f.fixed-f.oklad;ppl[bzKey(a.emp_name)]=1});
  r.people=Object.keys(ppl).length;return r}
(function(){if(typeof getFCFact!=="function")return;const _o=getFCFact;
  getFCFact=function(category,period){if(BZ_MAP[category])return bzSalaryFact(category,period).sum;return _o.apply(this,arguments)}})();
(function(){if(typeof renderFCPlanTable!=="function")return;const _o=renderFCPlanTable;
  renderFCPlanTable=function(){const res=_o.apply(this,arguments);try{bzMarkTable()}catch(e){console.warn("bzMarkTable",e.message)}return res}})();
function bzMarkTable(){const tb=document.getElementById("fc-plan-tbody");if(!tb||typeof fcPlanData==="undefined")return;
  const fmt=n=>"₸"+Math.round(n).toLocaleString("ru-RU");const per=typeof fcCurrentPeriod!=="undefined"?fcCurrentPeriod:"";
  fcPlanData.forEach((row,i)=>{if(!BZ_MAP[row.category])return;const tr=tb.rows[i];const td=tr&&tr.cells[4];if(!td)return;const f=bzSalaryFact(row.category,per);
    if(!f.ready){td.innerHTML='<span style="color:var(--text3);font-size:11px">загрузка начислений…</span>';td.title="";return}
    if(!f.monthHas){td.innerHTML='<span style="color:var(--text3);font-size:11px" title="За этот месяц в «Начисления ЗП» ещё нет начислений (кроме сдельной)">нет начислений</span>';return}
    td.title="Из «Начисления ЗП» за месяц, "+BZ_NAMES[BZ_MAP[row.category]]+" (по типу в карточке сотрудника): оклад "+fmt(f.oklad)+(f.other?", доплаты (бригадирские, премии, прочие) "+fmt(f.other):"")+", "+f.people+" чел. Сдельная сюда не входит.";
    td.insertAdjacentHTML("beforeend",'<div style="font-size:10px;color:var(--text3);font-family:inherit">из начислений'+(f.other?" · доплаты "+fmt(f.other):"")+"</div>")});
  const h=document.getElementById("fc-period-hint");if(h&&h.textContent.indexOf("из «Начисления ЗП»")<0)h.insertAdjacentHTML("beforeend",'<span class="bz-hint"> · ЗП (оклад) — из «Начисления ЗП»: всё начисленное, кроме сдельной, по типу в карточке сотрудника</span>')}
