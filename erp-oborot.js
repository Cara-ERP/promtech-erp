/* Финансы → «🔄 Оборачиваемость» (31.12.2026).
   Данные — общий журнал проводок через rpc erp_j_turnover (только чтение; директор и главный бухгалтер).
   Остатки на конец месяца: запасы 13xx; 1210 по контрагентам: Дт-сальдо = дебиторка, Кт-сальдо = авансы полученные
   (розница — салоны, Kaspi, частные лица, без контрагента — одним котлом, потому что реализации идут на салон,
   а деньги на Kaspi/кассу); 3310: Кт-сальдо = долг поставщикам, Дт-сальдо = авансы выданные.
   Дни считаются по трём последним месяцам: остаток / (оборот за 3 мес. / дни 3 мес.).
   Запасы — к себестоимости (7010), дебиторка и авансы полученные — к выручке (6010), кредиторка и авансы выданные — к закупкам (Кт 3310).
   Незакрытый месяц (текущий или себестоимость меньше 40% средней) берёт себестоимость трёх прошлых закрытых месяцев.
   Ничего не пишет в базу. */
(function(){
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var cache=null, loading=null, sel=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function mln(n){if(n==null||isNaN(n))return"—";var a=Math.abs(n),s=n<0?"−":"";return s+(a/1e6).toFixed(1).replace(".",",")+" млн"}
  function tg(n){return n==null||isNaN(n)?"":Math.round(n).toLocaleString("ru-RU")}
  function dn(n){return n==null||!isFinite(n)?"—":String(Math.round(n))}
  function ymL(ym){var p=String(ym).split("-");return MN[+p[1]-1]+" "+p[0]}
  function curYM(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
  function addM(ym,k){var p=ym.split("-"),v=+p[0]*12+(+p[1]-1)+k;return Math.floor(v/12)+"-"+String(v%12+1).padStart(2,"0")}

  function load(force){
    if(cache&&!force)return Promise.resolve(cache);
    if(loading&&!force)return loading;
    var to=curYM()+"-01", from="2025-12-01";
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    loading=fetch(SUPABASE_URL+"/rest/v1/rpc/erp_j_turnover",{method:"POST",headers:Object.assign({},H,{"Content-Type":"application/json"}),body:JSON.stringify({p_from:from,p_to:to})})
      .then(function(r){return r.text().then(function(t){if(!r.ok){var m="";try{m=JSON.parse(t).message||""}catch(e){}throw new Error(m||("ошибка "+r.status))}return JSON.parse(t)})})
      .then(function(j){cache=calc(j);loading=null;return cache},function(e){loading=null;throw e});
    return loading;
  }

  function calc(j){
    var ms=(j&&j.months||[]).map(function(m){var o={};Object.keys(m).forEach(function(k){o[k]=k==="month"||k==="parts"?m[k]:+m[k]||0});return o});
    var cym=curYM();
    // незакрытые месяцы по себестоимости
    ms.forEach(function(m,i){
      var prev=ms.slice(Math.max(0,i-3),i).filter(function(x){return!x.open}),avg=prev.length?prev.reduce(function(s,x){return s+x.cogs},0)/prev.length:0;
      m.open=m.month>=cym||(avg>0&&m.cogs<avg*0.4);
    });
    ms.forEach(function(m,i){
      var w=ms.slice(Math.max(0,i-2),i+1),days=w.reduce(function(s,x){return s+x.days},0);
      var rev=w.reduce(function(s,x){return s+x.rev},0),pur=w.reduce(function(s,x){return s+x.pur},0);
      var cw=w.filter(function(x){return!x.open});
      if(cw.length<w.length){cw=ms.slice(0,i+1).filter(function(x){return!x.open}).slice(-3);m.cogsNote=cw.length?"себестоимость за "+cw.map(function(x){return MN[+x.month.slice(5)-1].slice(0,3)}).join("–"):"себестоимость не закрыта"}
      var cdays=cw.reduce(function(s,x){return s+x.days},0),cogs=cw.reduce(function(s,x){return s+x.cogs},0);
      m.wN=w.length; m.revD=days?rev/days:0; m.purD=days?pur/days:0; m.cogsD=cdays?cogs/cdays:0;
      m.dio=m.cogsD?m.zap/m.cogsD:null; m.dso=m.revD?m.deb/m.revD:null; m.dpo=m.purD?m.kred/m.purD:null;
      m.avpD=m.revD?m.av_pol/m.revD:null; m.avvD=m.purD?m.av_vyd/m.purD:null;
      m.cycle=(m.dio!=null&&m.dso!=null&&m.dpo!=null)?m.dio+m.dso-m.dpo:null;
      m.cycle2=(m.cycle!=null&&m.avpD!=null&&m.avvD!=null)?m.cycle+m.avvD-m.avpD:null;
      m.early=m.month<addM(String(j.start||"2025-12-01").slice(0,7),3); // окно захватывает месяцы без остатков на начало
    });
    return {months:ms,start:j.start,inventory:j.inventory&&j.inventory.date};
  }

  function card(t,v,sub,col){return'<div class="card" style="padding:12px 14px"><div style="font-size:11px;color:var(--text3);margin-bottom:4px">'+t+'</div><div style="font-size:20px;font-weight:700'+(col?";color:"+col:"")+'">'+v+'</div><div style="font-size:11px;color:var(--text3);margin-top:2px">'+sub+'</div></div>'}

  window.renderOborot=function(force){
    var box=document.getElementById("oborot-body"); if(!box)return;
    box.innerHTML='<div style="padding:24px;color:var(--text3)">Загрузка журнала…</div>';
    load(force).then(function(R){
      var ms=R.months.filter(function(m){return m.rev||m.zap||m.deb||m.kred||m.av_pol});
      if(!ms.length){box.innerHTML='<div style="padding:24px;color:var(--text3)">В журнале нет данных</div>';return}
      var last=ms[ms.length-1]; if(!sel||!ms.some(function(m){return m.month===sel}))sel=last.month;
      var L=last, P=ms.length>1?ms[ms.length-2]:null;
      function delta(a,b){if(a==null||b==null)return"";var d=Math.round(a-b);return d?(d>0?" (+"+d+" к прошлому)":" (−"+(-d)+" к прошлому)"):" (как в прошлом)"}
      var h='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:14px">'
        +card("Цикл денег, "+ymL(L.month),dn(L.cycle)+" дн.","запасы + покупатели − поставщики"+delta(L.cycle,P&&P.cycle),"var(--accent)")
        +card("Запасы",dn(L.dio)+" дн.",mln(L.zap)+delta(L.dio,P&&P.dio))
        +card("Покупатели должны",dn(L.dso)+" дн.",mln(L.deb)+", дилеры "+mln(L.deb_dealer))
        +card("Мы должны поставщикам",dn(L.dpo)+" дн.",mln(L.kred))
        +card("Авансы полученные",mln(L.av_pol),dn(L.avpD)+" дн. выручки","var(--green)")
        +card("Авансы выданные",mln(L.av_vyd),dn(L.avvD)+" дн. закупок","var(--amber)")
        +card("Цикл с авансами",dn(L.cycle2)+" дн.","цикл + авансы выданные − полученные")
        +'</div>';
      var th='style="text-align:right;font-size:11px;color:var(--text3);font-weight:600;padding:6px 8px;white-space:nowrap"',td='style="text-align:right;font-size:12px;padding:6px 8px;white-space:nowrap"',tdb='style="text-align:right;font-size:12px;padding:6px 8px;white-space:nowrap;font-weight:700"';
      h+='<div class="card" style="padding:0;overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr style="background:var(--bg3)">'
        +'<th style="text-align:left;font-size:11px;color:var(--text3);padding:6px 8px">Месяц</th>'
        +'<th '+th+'>Запасы</th><th '+th+'>дн.</th><th '+th+'>Покупатели должны</th><th '+th+'>дн.</th><th '+th+'>Должны поставщикам</th><th '+th+'>дн.</th>'
        +'<th '+th+'>Цикл, дн.</th><th '+th+'>Авансы получ.</th><th '+th+'>дн.</th><th '+th+'>Авансы выдан.</th><th '+th+'>дн.</th><th '+th+'>Цикл с авансами</th>'
        +'<th '+th+'>Выручка</th><th '+th+'>Себестоим.</th><th '+th+'>Закупки</th></tr></thead><tbody>';
      ms.forEach(function(m){
        var on=m.month===sel;
        h+='<tr onclick="oborotPick(\''+m.month+'\')" style="cursor:pointer;border-top:1px solid var(--border)'+(on?";background:rgba(99,102,241,.10)":"")+'" title="Нажмите — расшифровка на конец месяца">'
          +'<td style="font-size:12px;padding:6px 8px;white-space:nowrap">'+esc(ymL(m.month))+(m.early?' <span title="Окно 3 месяцев захватывает начало журнала без остатков на 01.12.2025 — дни занижены" style="color:var(--amber)">⚠</span>':"")+(m.open?' <span title="Месяц не закрыт: '+esc(m.cogsNote||"")+'" style="color:var(--text3)">○</span>':"")+'</td>'
          +'<td '+td+'>'+mln(m.zap)+'</td><td '+tdb+'>'+dn(m.dio)+'</td><td '+td+'>'+mln(m.deb)+'</td><td '+tdb+'>'+dn(m.dso)+'</td><td '+td+'>'+mln(m.kred)+'</td><td '+tdb+'>'+dn(m.dpo)+'</td>'
          +'<td style="text-align:right;font-size:12px;padding:6px 8px;white-space:nowrap;font-weight:700;color:var(--accent)">'+dn(m.cycle)+'</td>'
          +'<td '+td+'>'+mln(m.av_pol)+'</td><td '+td+'>'+dn(m.avpD)+'</td><td '+td+'>'+mln(m.av_vyd)+'</td><td '+td+'>'+dn(m.avvD)+'</td><td '+tdb+'>'+dn(m.cycle2)+'</td>'
          +'<td '+td+'>'+mln(m.rev)+'</td><td '+td+'>'+mln(m.cogs)+'</td><td '+td+'>'+mln(m.pur)+'</td></tr>';
      });
      h+='</tbody></table></div>';
      h+='<div id="oborot-detail" style="margin-top:14px"></div>';
      h+='<div style="font-size:12px;color:var(--text3);margin-top:12px;line-height:1.6">'
        +'<b>Как считается.</b> Остатки на последний день месяца по общему журналу. Дни = остаток / оборот за 3 последних месяца в день: запасы — к себестоимости, покупатели и авансы полученные — к выручке, поставщики и авансы выданные — к закупкам (Кт 3310). '
        +'Розница (салоны, Kaspi, частные лица, платежи без контрагента) считается одним котлом: реализации записаны на салон, а деньги приходят через Kaspi или кассу. Дилеры и компании — каждый отдельно.<br>'
        +'<b>Ограничения.</b> ⚠ — в журнале нет остатков на 01.12.2025 (запасы, долги покупателей и поставщикам), поэтому первые месяцы занижены. '
        +'Запасы до '+(R.inventory?esc(String(R.inventory).split("-").reverse().join(".")):"инвентаризации")+' восстановлены по ЭСФ и разнице инвентаризации, а не по фактическим списаниям. '
        +'○ — месяц не закрыт, себестоимость взята за прошлые месяцы. Авансы компаний без реализаций в ERP и задвоенные карточки поставщиков завышают авансы — смотрите расшифровку.</div>';
      box.innerHTML=h; window._oborotLast=R; drawDetail();
    },function(e){
      box.innerHTML='<div style="padding:24px;color:var(--red)">Не удалось загрузить журнал: '+esc(e.message||e)+'</div>';
    });
  };

  window.oborotPick=function(ym){sel=ym;var R=window._oborotLast;if(!R)return;
    var rows=document.querySelectorAll("#oborot-body tbody tr");Array.prototype.forEach.call(rows,function(tr){var on=(tr.getAttribute("onclick")||"").indexOf("'"+ym+"'")>0;tr.style.background=on?"rgba(99,102,241,.10)":""});drawDetail()};

  function drawDetail(){
    var R=window._oborotLast,el=document.getElementById("oborot-detail");if(!R||!el)return;
    var m=R.months.filter(function(x){return x.month===sel})[0];if(!m){el.innerHTML="";return}
    var P=m.parts||[];
    function list(title,rows,sign){
      rows=rows.slice().sort(function(a,b){return Math.abs(b[3])-Math.abs(a[3])});
      var tot=rows.reduce(function(s,r){return s+Math.abs(r[3])},0);
      return'<div class="card" style="padding:12px 14px"><div style="font-weight:600;margin-bottom:6px">'+title+' — '+mln(tot)+'</div>'
        +(rows.length?rows.slice(0,15).map(function(r){return'<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px;padding:2px 0;border-bottom:1px dashed var(--border)"><span>'+esc(r[2])+'</span><span style="white-space:nowrap">'+mln(Math.abs(r[3]))+'</span></div>'}).join("")+(rows.length>15?'<div style="font-size:11px;color:var(--text3);margin-top:4px">и ещё '+(rows.length-15)+' — в Excel</div>':""):'<div style="font-size:12px;color:var(--text3)">нет</div>')+'</div>';
    }
    el.innerHTML='<div style="font-weight:700;margin-bottom:8px">Расшифровка на конец месяца: '+esc(ymL(m.month))+'</div>'
      +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px">'
      +list("Покупатели должны",P.filter(function(r){return r[0]==="1210"&&r[3]>0}))
      +list("Авансы полученные",P.filter(function(r){return r[0]==="1210"&&r[3]<0}))
      +list("Должны поставщикам",P.filter(function(r){return r[0]==="3310"&&r[3]<0}))
      +list("Авансы выданные",P.filter(function(r){return r[0]==="3310"&&r[3]>0}))
      +'</div>';
  }

  window.exportOborotExcel=function(){
    var R=window._oborotLast;if(!R){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      var head=["Месяц","Запасы","Запасы, дн.","Покупатели должны","из них дилеры","Покупатели, дн.","Должны поставщикам","Поставщики, дн.","Цикл, дн.","Авансы полученные","розница","компании","Авансы получ., дн.","Авансы выданные","Авансы выдан., дн.","Цикл с авансами, дн.","Выручка","Себестоимость","Закупки","Примечание"];
      var aoa=[["Оборачиваемость и цикл денег (общий журнал)"],["Дни = остаток на конец месяца / оборот за 3 месяца в день"],[],head];
      R.months.forEach(function(m){aoa.push([ymL(m.month),Math.round(m.zap),m.dio==null?"":Math.round(m.dio),Math.round(m.deb),Math.round(m.deb_dealer),m.dso==null?"":Math.round(m.dso),Math.round(m.kred),m.dpo==null?"":Math.round(m.dpo),m.cycle==null?"":Math.round(m.cycle),Math.round(m.av_pol),Math.round(m.av_pol_retail),Math.round(m.av_pol_other),m.avpD==null?"":Math.round(m.avpD),Math.round(m.av_vyd),m.avvD==null?"":Math.round(m.avvD),m.cycle2==null?"":Math.round(m.cycle2),Math.round(m.rev),Math.round(m.cogs),Math.round(m.pur),[m.early?"нет остатков на 01.12.2025":"",m.open?(m.cogsNote||"месяц не закрыт"):""].filter(Boolean).join("; ")])});
      var det=[["Месяц","Что","Контрагент","Сумма"]];
      R.months.forEach(function(m){(m.parts||[]).forEach(function(r){var what=r[0]==="1210"?(r[3]>0?"Покупатель должен":"Аванс полученный"):(r[3]<0?"Должны поставщику":"Аванс выданный");det.push([ymL(m.month),what,r[2],Math.round(Math.abs(r[3]))])})});
      var wb=XLSX.utils.book_new(),ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=[{wch:16}].concat(head.slice(1).map(function(){return{wch:14}}));
      XLSX.utils.book_append_sheet(wb,ws,"По месяцам");
      var ws2=XLSX.utils.aoa_to_sheet(det);ws2["!cols"]=[{wch:16},{wch:20},{wch:44},{wch:14}];
      XLSX.utils.book_append_sheet(wb,ws2,"Расшифровка");
      XLSX.writeFile(wb,"Оборачиваемость.xlsx");
    },function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-oborot")}
  window.showFinanceOborot=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";
    renderOborot();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceOborot/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rob)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rob=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
