/* P&L по МСФО (IFRS) 18 — блок под управленческим P&L (вкладка Финансы → P&L).
   Только чтение: данные те же, что у управленческого отчёта (buildPL, ведомость ЗП, Деньги),
   классификация по категориям МСФО 18. В базе ничего не пишет. */
(function(){
"use strict";
const IF_HINTS=[
 {k:"pay",re:/заработн|зарплатн|оплата труда|(^|[^а-яё])зп([^а-яё]|$)|аванс для|кнп 332/,t:"похоже на выплату зарплаты: она уже есть в начислениях ведомости, расходом второй раз не будет"},
 {k:"wtax",re:/пенсион|\bопв\b|кнп 010|кнп 911|социальн\S* (налог|отчислен)|медицин/,t:"налоги и взносы с зарплаты: удержанные с работников — не расход, налоги работодателя — вознаграждения работникам"},
 {k:"int",re:/снятие|собственных средств|на свой сч|своего текущего|иностранной валют|конвертац|кнп 34[12]/,t:"внутреннее перемещение денег: не расход"},
 {k:"ret",re:/возврат/,t:"возврат покупателю: уменьшает выручку, если продажа была проведена"}
];
const IF_TAX={tax_opv:"удержано с работников: не расход",tax_vosms:"удержано с работников: не расход",tax_so:"налог работодателя: вознаграждения работникам",tax_sn:"налог работодателя: вознаграждения работникам",tax_osms:"отчисления работодателя: вознаграждения работникам",tax_other:"пошлины: в стоимость запасов (себестоимость)",tax_nds:"НДС ведётся в 1С"};
function ifPeriod(){const f=financePeriod&&financePeriod.from?financePeriod.from.toISOString().slice(0,10):"";const t=financePeriod&&financePeriod.to?financePeriod.to.toISOString().slice(0,10):"";return{from:f,to:t}}
function ifCatName(code){const c=(typeof _expenseCats!=="undefined"&&_expenseCats||[]).find(x=>x.code===code);return c?c.name:(code||"без статьи")}
function ifGroupOf(name){try{if(typeof accWsOf==="function"){const g=accWsOf(name);if(g==="_aup")return"adm";if(g==="_salon")return"sell";return"prod"}}catch(e){}return"prod"}
let _ifStaffAsked=false;
function ifEnsureStaff(){if(_ifStaffAsked)return;const emps=typeof employeesData!=="undefined"&&employeesData?employeesData:[];if(emps.length||typeof loadStaffFromDB!=="function")return;_ifStaffAsked=true;Promise.resolve(loadStaffFromDB()).then(()=>{try{if(typeof _accWsIdx!=="undefined")_accWsIdx=null}catch(e){}plIfrsRender()}).catch(()=>{})}
function plIfrsData(){
 const pl=buildPL();const P=ifPeriod();
 const pay={prod:0,sell:0,adm:0,zaim:0,extra:0,src:"none"};
 const acc=(typeof _payrollData!=="undefined"&&_payrollData&&_payrollData.accruals)||[];
 acc.forEach(a=>{const d=a.date||"";if(P.from&&d&&d<P.from)return;if(P.to&&d&&d>P.to)return;const det=a.details&&a.details.accruals||[];const has=det.length>0;const g=(...k)=>det.filter(x=>k.some(kk=>x.type&&x.type.includes(kk))).reduce((s,x)=>s+(+x.amount||0),0);const all=has?det.reduce((s,x)=>s+(+x.amount||0),0):(+a.amount||0);const sd=has?g("Сдельная"):0,zm=g("Займ");const base=(g("Оклад")||(has?0:+a.amount||0))+g("Премия")+g("Отпускные")+g("Больничный");pay[ifGroupOf(a.emp_name)]+=all-sd-zm;pay.extra+=all-sd-zm-base;pay.zaim+=zm});
 if(pay.prod+pay.sell+pay.adm+pay.zaim>0)pay.src="ledger";else if(pl.aupSalary>0){pay.adm=pl.aupSalary;pay.src=pl.aupSource}
 const txs=plFilteredTx("expense");
 let bankFee=0,custRet=0;const named={},hinted={},rest=[],constr={},taxes={},dividends={s:0};
 txs.forEach(t=>{const amt=+t.amount||0;if(!amt)return;
  if(t.category==="bank_fee"){bankFee+=amt;return}
  if(t.category==="dividend"){dividends.s+=amt;return}
  if(t.category==="cust_return"){custRet+=amt;return}
  if(t.category==="construction"){const n=t.subcategory?ifCatName(t.subcategory):"без подстатьи";constr[n]=(constr[n]||0)+amt;return}
  if(t.category==="tax"){if(plIsKpnCode(t.subcategory)||plIsKpnCode(t.category))return;const k=t.subcategory||"";const n=k?ifCatName(k):"без подстатьи";if(!taxes[n])taxes[n]={s:0,h:IF_TAX[k]||"рекомендуем уточнить, что это за налог"};taxes[n].s+=amt;return}
  if(t.category==="other_out"){if(t.subcategory){if(plIsInterestCode(t.subcategory))return;const n=ifCatName(t.subcategory);named[n]=(named[n]||0)+amt;return}
   const txt=((t.desc||"")+" "+(t.counterparty||"")).toLowerCase();const h=IF_HINTS.find(x=>x.re.test(txt));
   if(h){if(!hinted[h.k])hinted[h.k]={s:0,n:0,t:h.t};hinted[h.k].s+=amt;hinted[h.k].n++}else rest.push(t);return}
 });
 const sum=o=>Object.values(o).reduce((s,v)=>s+(typeof v==="number"?v:v.s),0);
 const namedSum=sum(named),restSum=rest.reduce((s,t)=>s+(+t.amount||0),0),constrSum=sum(constr),hintSum=sum(hinted),taxSum=sum(taxes);
 const cogsParts=[["Материалы",pl.materialCost],["Сдельная оплата труда",pl.wageCost],["Налоги на сдельщиков (СО+СН)",pl.prodTaxes],["Оклады, бригадирские, премии, отпускные производственного персонала",pay.prod],["Производственные расходы (ОПР)",pl.oprCost],["Статьи «Производственные» вне списков ОПР и материалов",pl.prodUnclassified]];
 const cogs=cogsParts.reduce((s,x)=>s+x[1],0);
 const sellParts=[["Коммерческие расходы",pl.commercialCost],["Оплата труда салонов",pay.sell],["Комиссии банка за операции по картам (предложено сюда)",bankFee]];
 const sell=sellParts.reduce((s,x)=>s+x[1],0);
 const admParts=[["Оклады, премии, отпускные АУП и офиса",pay.adm],["Аренда, коммунальные, хозяйственные",pl.otherFixed]];
 const adm=admParts.reduce((s,x)=>s+x[1],0);
 const otherOp=namedSum+restSum;
 const gross=pl.revenue-cogs;
 const op=gross-sell-adm-otherOp;
 const inv=0;const pbf=op+inv;const fin=pl.loanInterest;const pbt=pbf-fin;
 const taxCfg=window._plTax||(typeof PL_TAX_DEFAULT!=="undefined"?PL_TAX_DEFAULT:{});
 let tax=0,taxSrc="none";
 if(taxCfg.regime==="oyr"){const r=taxCfg.rate!=null?taxCfg.rate:20;tax=pbt>0?Math.round(pbt*r/100):0;taxSrc="oyr"}
 else if(taxCfg.regime==="revenue"){if(taxCfg.rate>0){tax=Math.round(pl.revenue*taxCfg.rate/100);taxSrc="revenue"}else taxSrc="norate"}
 else if(taxCfg.regime==="fact"){tax=pl.kpnPaid;taxSrc="fact"}
 const profit=pbt-tax;
 return{pl,pay,bankFee,custRet,named,namedSum,rest,restSum,hinted,hintSum,constr,constrSum,taxes,taxSum,dividends:dividends.s,cogsParts,cogs,sellParts,sell,admParts,adm,otherOp,gross,op,inv,pbf,fin,pbt,tax,taxSrc,profit};
}
function ifEsc(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")}
function plIfrsHtml(d){
 const fmt=fmtCurrency,R=d.pl.revenue;const pct=v=>R>0?(v/R*100).toFixed(1).replace(".",",")+"%":"—";
 const S="padding:5px 8px;border-bottom:1px solid var(--border)";
 const row=(label,val,ref,o)=>{o=o||{};const v=o.neg?-val:val;const col=o.plain?"var(--text2)":v>=0?"var(--green)":"var(--red)";return`<tr${o.top?' style="border-top:2px solid var(--border)"':""}><td style="${S};${o.bold?"font-weight:700;":""}${o.sub?"padding-left:26px;font-size:12px;color:var(--text3);":""}">${ifEsc(label)}</td><td style="${S};text-align:right;white-space:nowrap;${o.bold?"font-weight:700;":""}${o.sub?"font-size:12px;color:var(--text3)":"color:"+col}">${v<0?"-":""}${fmt(Math.abs(v))}</td><td style="${S};text-align:right;font-size:12px;color:var(--text3)">${o.sub?"":pct(Math.abs(v))}</td><td style="${S};font-size:11px;color:var(--text3)">${ifEsc(ref||"")}</td></tr>`};
 const head=t=>`<tr><td colspan="4" style="padding:10px 8px 4px;font-size:12px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:.03em">${ifEsc(t)}</td></tr>`;
 let h=`<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Те же данные, что в управленческом отчёте выше, разложены по категориям МСФО 18 (п. 47). Себестоимость, коммерческие и административные — по функциям (п. 81–82), состав каждой строки показан ниже неё (п. 82(b)). В базе ничего не меняется.</div>`;
 h+=`<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr><th style="${S};text-align:left">Статья</th><th style="${S};text-align:right">Сумма (₸)</th><th style="${S};text-align:right">% выручки</th><th style="${S};text-align:left">МСФО 18</th></tr></thead><tbody>`;
 h+=head("Операционная категория");
 h+=row("Выручка",R,"п. 75(a)(i)",{bold:true});
 h+=row("Себестоимость продаж",d.cogs,"п. 82(a)",{neg:true});
 d.cogsParts.forEach(x=>{if(x[1])h+=row(x[0],x[1],"",{sub:true})});
 h+=row("Валовая прибыль",d.gross,"п. 118(a), не MPM",{bold:true,top:true});
 h+=row("Коммерческие расходы",d.sell,"п. 81",{neg:true});
 d.sellParts.forEach(x=>{if(x[1])h+=row(x[0],x[1],"",{sub:true})});
 h+=row("Административные расходы",d.adm,"п. 81",{neg:true});
 d.admParts.forEach(x=>{if(x[1])h+=row(x[0],x[1],"",{sub:true})});
 h+=row("Прочие операционные расходы",d.otherOp,"п. B25–B26",{neg:true});
 Object.entries(d.named).sort((a,b)=>b[1]-a[1]).forEach(([n,v])=>{h+=row(n,v,"",{sub:true})});
 if(d.restSum)h+=row("«Прочие» без подстатьи, не похожие на перемещения ("+d.rest.length+" оп.)",d.restSum,"",{sub:true});
 h+=row("Операционная прибыль",d.op,"п. 69(a), 70",{bold:true,top:true});
 h+=head("Инвестиционная категория");
 h+=row("Доходы от денег и вложений (проценты по депозитам, курсовые по деньгам)",d.inv,"п. 53–54, B65",{plain:true});
 h+=row("Прибыль до финансирования и налога на прибыль",d.pbf,"п. 69(b), 71",{bold:true,top:true});
 h+=head("Финансовая категория");
 h+=row("Проценты по кредитам и займам",d.fin,"п. 59–60",{neg:true});
 h+=row("Прибыль до налога на прибыль",d.pbt,"п. 118(e)",{bold:true,top:true});
 h+=head("Налог на прибыль");
 h+=row("Налог на прибыль",d.tax,"п. 67",{neg:true});
 h+=row("Прибыль (убыток) за период",d.profit,"п. 69(c), 72",{bold:true,top:true});
 h+=`</tbody></table>`;
 if(d.taxSrc==="none"||d.taxSrc==="norate")h+=`<div style="font-size:12px;color:var(--amber);margin-top:6px">Налог не вычтен: выберите режим налога под управленческим отчётом.</div>`;
 const diff=d.op-d.pl.ebit;
 h+=`<div style="font-size:12px;color:var(--text2);margin-top:10px">Операционная прибыль отличается от управленческого EBIT на ${diff<0?"-":""}${fmtCurrency(Math.abs(diff))}: займы сотрудникам не расход (+${fmtCurrency(d.pay.zaim)}), добавлены бригадирские и прочие начисления из ведомости (−${fmtCurrency(d.pay.extra)}), добавлены статьи «Производственные» вне списков (−${fmtCurrency(d.pl.prodUnclassified)}), комиссии банка (−${fmtCurrency(d.bankFee)}) и прочие операционные расходы (−${fmtCurrency(d.otherOp)}). Маржинальная прибыль и EBIT выше — управленческие показатели. Если показывать их банку или инвесторам, по п. 117–123 нужна сверка с итогами МСФО.</div>`;
 const q=[];
 if(d.hintSum)Object.values(d.hinted).forEach(x=>q.push(["«Прочие» без подстатьи: "+x.t+" ("+x.n+" оп.)",x.s]));
 if(d.constrSum)q.push(["Строительство: если это капвложения — основные средства (МСФО 16), если для учредителя — распределение в капитале, если ремонт — операционный расход",d.constrSum]);
 if(d.pay.zaim)q.push(["Займы сотрудникам через ведомость: это дебиторская задолженность, а не расход (в управленческом EBIT сейчас вычтены)",d.pay.zaim]);
 Object.entries(d.taxes).forEach(([n,x])=>q.push(["Налоги и сборы, «"+n+"»: "+x.h,x.s]));
 if(d.custRet)q.push(["Возвраты покупателям по разделу Деньги: проверьте, что реализация по ним сторнирована, иначе выручка завышена",d.custRet]);
 if(d.pl.advUndetermined)q.push(["Авансовые отчёты без статьи и без ЭСФ: не учтены нигде",d.pl.advUndetermined]);
 h+=`<div style="margin-top:14px;font-weight:600;font-size:13px">Не вошло в итоги, нужно ваше решение</div>`;
 h+=q.length?`<table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:4px"><tbody>${q.map(x=>`<tr><td style="${S}">${ifEsc(x[0])}</td><td style="${S};text-align:right;white-space:nowrap">${fmtCurrency(x[1])}</td></tr>`).join("")}</tbody></table>`:`<div style="font-size:12px;color:var(--text3)">Таких сумм за период нет.</div>`;
 h+=`<div style="font-size:12px;color:var(--text3);margin-top:6px">Не P&L: дивиденды ${fmtCurrency(d.dividends)} (распределение в капитале), «Прочие поступления» (в ERP у них нет признака дохода, поэтому прочие доходы не показаны).</div>`;
 const eb=d.pl.wageCost+d.pl.prodTaxes+d.pay.prod;
 h+=`<div style="margin-top:14px;font-weight:600;font-size:13px">Раскрытие по п. 83 (в одном примечании)</div><table style="width:100%;border-collapse:collapse;font-size:12px;margin-top:4px"><tbody>`+
  `<tr><td style="${S}">Вознаграждения работникам, всего</td><td style="${S};text-align:right">${fmtCurrency(eb+d.pay.sell+d.pay.adm)}</td></tr>`+
  `<tr><td style="${S};padding-left:26px">в себестоимости продаж</td><td style="${S};text-align:right">${fmtCurrency(eb)}</td></tr>`+
  `<tr><td style="${S};padding-left:26px">в коммерческих расходах</td><td style="${S};text-align:right">${fmtCurrency(d.pay.sell)}</td></tr>`+
  `<tr><td style="${S};padding-left:26px">в административных расходах</td><td style="${S};text-align:right">${fmtCurrency(d.pay.adm)}</td></tr>`+
  `<tr><td style="${S}">Амортизация, обесценение, списание запасов до чистой цены продажи</td><td style="${S};text-align:right;color:var(--text3)">нет в ERP, берутся из 1С</td></tr></tbody></table>`;
 if(d.pay.src!=="ledger")h+=`<div style="font-size:12px;color:var(--amber);margin-top:6px">В ведомости нет начислений за период, поэтому оклады целиком показаны в административных расходах.</div>`;
 h+=`<div style="font-size:12px;color:var(--text3);margin-top:6px">Налоги работодателя на оклады (СО, СН, ОСМС) в ERP не начисляются, поэтому в строках оплаты труда их нет. Аренда по МСФО 16 делится на амортизацию права пользования (операционная) и процент по аренде (финансовая, п. B54(c)); в ERP аренда учтена платежами.</div>`;
 return h;
}
function plIfrsRender(){
 const st=document.getElementById("pl-statement");if(!st)return;const card=st.closest(".card");if(!card)return;
 let box=document.getElementById("pl-ifrs-card");
 if(!box){box=document.createElement("div");box.className="card";box.id="pl-ifrs-card";box.style.gridColumn="1/3";box.innerHTML='<div class="card-header"><span class="card-title">Отчёт о прибыли или убытке по МСФО (IFRS) 18</span><span style="font-size:12px;color:var(--text3)">черновик · за выбранный период</span></div><div id="pl-ifrs"></div>';card.parentNode.insertBefore(box,card.nextSibling)}
 const el=document.getElementById("pl-ifrs");
 ifEnsureStaff();
 try{el.innerHTML=plIfrsHtml(plIfrsData())}catch(e){el.innerHTML='<div style="color:var(--red);font-size:12px">Не удалось посчитать: '+ifEsc(e.message)+"</div>";console.warn("P&L МСФО 18",e)}
}
window.plIfrsRender=plIfrsRender;window.plIfrsData=plIfrsData;
if(typeof renderPL==="function"){const _o=renderPL;renderPL=function(){const r=_o.apply(this,arguments);try{plIfrsRender()}catch(e){console.warn(e)}return r}}
})();
