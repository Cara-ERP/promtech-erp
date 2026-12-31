/* Финансы → «⏱ По возрасту заказа» (31.12.2026).
   Строка — месяц реализации, колонки — из заказов какого месяца пришла реализация:
   этого месяца, 1, 2, 3 месяца назад, старше, без заказа в ERP; средний срок от даты заказа до реализации.
   Выручка — те же реализации, что и в P&L (doc_date = acc_date). Дата заказа — orders.acc_date.
   Сводка директора: блок «⏱ Из каких заказов реализация» за период Сводки (svdRender обёрнут).
   Ничего не пишет в базу. */
(function(){
  var MN=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
  var COLS=[{k:"b0",t:"Заказ этого месяца"},{k:"b1",t:"Заказ 1 мес. назад"},{k:"b2",t:"2 мес. назад"},{k:"b3",t:"3 мес. назад"},{k:"b4",t:"Старше 3 мес."},{k:"nz",t:"Без заказа в ERP"}];
  var WHY={nonum:"нет номера заказа",notfound:"заказа с таким номером нет в ERP",later:"заказ с этим номером в ERP оформлен позже реализации (1С повторяет номера)"};
  var ordP=null;
  function loadOrd(){
    if(window._rvzOrd)return Promise.resolve(window._rvzOrd);
    if(ordP)return ordP;
    ordP=sbFetchPagesFast("orders","select=num,acc_date,customer,channel,archived&order=id.asc",1e3,{offset:true}).then(function(rows){
      var m={};(rows||[]).forEach(function(o){if(o&&o.num)m[o.num]=o});window._rvzOrd=m;ordP=null;return m},function(e){ordP=null;throw e});
    return ordP;
  }
  function ymOf(d){return String(d||"").slice(0,7)}
  function ymLabel(ym){return MN[+ym.slice(5)-1]+" "+ym.slice(0,4)}
  function fmt(n){return typeof fmtCurrency==="function"?fmtCurrency(n):"₸"+Math.round(n||0).toLocaleString("ru-RU")}
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}

  function build(byNum){
    var from=financePeriod&&financePeriod.from?financePeriod.from.toISOString().slice(0,10):"";
    var to=financePeriod&&financePeriod.to?financePeriod.to.toISOString().slice(0,10):"";
    var months={},tot=null,lines=0;
    function blank(){var o={rev:0,dSum:0,dRev:0,cells:{}};COLS.forEach(function(c){o.cells[c.k]={sum:0,rows:[]}});return o}
    tot=blank();
    (realizationsData||[]).forEach(function(r){
      var d=String(r.doc_date||r.date||"").slice(0,10);
      if(from&&d&&d<from)return; if(to&&d&&d>to)return;
      if(!/^\d{4}-\d{2}-\d{2}$/.test(d))d="";
      var ym=d?ymOf(d):"—";
      var m=months[ym]||(months[ym]=blank());
      var sum=+r.revenue||0; lines++;
      var num=String(r.order_num||"").trim(), o=num?byNum[num]:null, od=o&&o.acc_date?String(o.acc_date).slice(0,10):"";
      var key,why=null,days=null;
      if(!num){key="nz";why="nonum"}
      else if(!o||!od){key="nz";why="notfound"}
      else if(!d){key="nz";why="notfound"}
      else if(od>d){key="nz";why="later"}
      else{
        var k=(+d.slice(0,4)*12+ +d.slice(5,7))-(+od.slice(0,4)*12+ +od.slice(5,7));
        key="b"+Math.min(k,4);
        days=Math.round((Date.parse(d+"T00:00:00Z")-Date.parse(od+"T00:00:00Z"))/864e5);
      }
      var row={r:r,o:o,od:od,d:d,sum:sum,why:why,days:days};
      [m,tot].forEach(function(x){x.rev+=sum;x.cells[key].sum+=sum;x.cells[key].rows.push(row);if(days!=null){x.dSum+=days*sum;x.dRev+=sum}});
    });
    var keys=Object.keys(months).sort();
    return{months:months,keys:keys,tot:tot,lines:lines,from:from,to:to};
  }

  function avgDays(x){return x.dRev>0?Math.round(x.dSum/x.dRev):null}

  window.renderVozrastZakaza=function(){
    var body=document.getElementById("vozrast-body"); if(!body)return;
    var needR=!(realizationsData||[]).length&&typeof loadRealizationsFromDB==="function";
    if(needR||!window._rvzOrd){
      if(window._rvzLoading)return; window._rvzLoading=true;
      body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка реализаций и заказов…</div>';
      Promise.all([needR?loadRealizationsFromDB():0,loadOrd()]).then(function(){window._rvzLoading=false;renderVozrastZakaza()},function(e){window._rvzLoading=false;body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e&&e.message)+'</div>'});
      return;
    }
    var R=build(window._rvzOrd); window._rvzLast=R;
    if(!R.keys.length){body.innerHTML='<div class="card" style="padding:20px;text-align:center;color:var(--text3)">Нет реализаций за период</div>';return}
    var td='padding:7px 10px;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums';
    function cell(x,ym,c){
      var v=x.cells[c.k].sum, p=x.rev?Math.round(v/x.rev*100):0;
      if(!v)return '<td style="'+td+';color:var(--text3)">—</td>';
      var col=c.k==="nz"?"var(--amber)":"var(--text)";
      return '<td style="'+td+';cursor:pointer" onclick="vozrastDrill(\''+ym+'\',\''+c.k+'\')" title="Показать заказы">'+
        '<div style="color:'+col+'">'+fmt(v)+'</div><div style="font-size:11px;color:var(--text3)">'+p+'%</div></td>';
    }
    function rowHtml(x,ym,label,bold){
      var a=avgDays(x);
      return '<tr'+(bold?' style="font-weight:700;border-top:2px solid var(--border)"':'')+'><td style="padding:7px 10px;white-space:nowrap">'+label+'</td>'+
        '<td style="'+td+';font-weight:600">'+fmt(x.rev)+'</td>'+COLS.map(function(c){return cell(x,ym,c)}).join("")+
        '<td style="'+td+'">'+(a==null?"—":a)+'</td></tr>';
    }
    var html='<div class="card" style="padding:0;overflow-x:auto;margin-bottom:12px"><table class="data-table" style="min-width:980px"><thead><tr>'+
      '<th>Месяц реализации</th><th style="text-align:right">Реализация</th>'+COLS.map(function(c){return '<th style="text-align:right">'+c.t+'</th>'}).join("")+
      '<th style="text-align:right" title="От даты заказа до даты реализации, взвешено по сумме">Средний срок, дн.</th></tr></thead><tbody>'+
      R.keys.map(function(ym){return rowHtml(R.months[ym],ym,ym==="—"?"Без даты":ymLabel(ym),false)}).join("")+
      (R.keys.length>1?rowHtml(R.tot,"*","Итого за период",true):"")+'</tbody></table></div>';
    var why={};R.tot.cells.nz.rows.forEach(function(x){why[x.why]=(why[x.why]||0)+x.sum});
    var wl=Object.keys(why).sort(function(a,b){return why[b]-why[a]}).map(function(k){return WHY[k]+" — "+fmt(why[k])});
    html+='<div style="font-size:12px;color:var(--text2);padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.7">'+
      'Реализация — те же документы, что и выручка в P&L за период ('+R.lines+' строк, '+fmt(R.tot.rev)+'). Колонка — на сколько календарных месяцев дата заказа раньше месяца реализации. Нажмите на сумму, чтобы увидеть заказы.'+
      (wl.length?'<br>Без заказа в ERP: '+esc(wl.join("; "))+'.':'')+'</div>';
    body.innerHTML=html;
  };

  window.vozrastDrill=function(ym,k){
    var R=window._rvzLast; if(!R)return;
    var x=ym==="*"?R.tot:R.months[ym]; if(!x)return;
    var rows=x.cells[k].rows, colT=(COLS.filter(function(c){return c.k===k})[0]||{}).t||"";
    var title=(ym==="*"?"Итого за период":ym==="—"?"Без даты":ymLabel(ym))+" — "+colT;
    var list,cols;
    if(k==="nz"){
      list=rows.map(function(z){return{doc:z.r.doc_num||"—",date:z.d?z.d.split("-").reverse().join("."):"—",num:z.r.order_num||"—",cust:z.r.customer||"—",why:WHY[z.why]||"",name:z.r.name||"",sum:z.sum}}).sort(function(a,b){return b.sum-a.sum});
      cols=[{key:"doc",label:"Реализация"},{key:"date",label:"Дата"},{key:"num",label:"№ заказа",mono:true},{key:"cust",label:"Покупатель"},{key:"name",label:"Позиция"},{key:"why",label:"Почему без заказа"},{key:"sum",label:"Сумма",num:true}];
    }else{
      var g={};
      rows.forEach(function(z){var n=z.r.order_num;var e=g[n]||(g[n]={num:n,od:z.od,cust:(z.o&&z.o.customer)||z.r.customer||"—",ch:(z.o&&z.o.channel)||"",sum:0,ds:0,last:""});e.sum+=z.sum;e.ds+=z.days*z.sum;if(z.d>e.last)e.last=z.d});
      list=Object.keys(g).map(function(n){var e=g[n];return{num:e.num,od:e.od.split("-").reverse().join("."),last:e.last.split("-").reverse().join("."),cust:e.cust,ch:e.ch,days:e.sum?String(Math.round(e.ds/e.sum)):"—",sum:e.sum,_onclick:"vozrastOpenOrder('"+String(e.num).replace(/'/g,"")+"')"}}).sort(function(a,b){return b.sum-a.sum});
      cols=[{key:"num",label:"№ заказа",mono:true},{key:"od",label:"Дата заказа"},{key:"last",label:"Реализация"},{key:"cust",label:"Покупатель"},{key:"ch",label:"Канал"},{key:"days",label:"Дней"},{key:"sum",label:"Сумма реализации",num:true}];
    }
    if(typeof openDrilldown==="function")openDrilldown(title,(k==="nz"?"Строк реализации: ":"Заказов: ")+list.length,list,cols);
  };
  window.vozrastOpenOrder=function(num){try{if(typeof closeModal==="function")closeModal("drilldownModal")}catch(e){}if(typeof openEditOrderModal==="function")openEditOrderModal(num)};

  window.exportVozrastExcel=function(){
    var R=window._rvzLast; if(!R){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      var head=["Месяц реализации","Реализация"].concat(COLS.map(function(c){return c.t}),COLS.map(function(c){return c.t+", %"}),["Средний срок, дн."]);
      function line(x,label){return[label,Math.round(x.rev)].concat(COLS.map(function(c){return Math.round(x.cells[c.k].sum)}),COLS.map(function(c){return x.rev?Math.round(x.cells[c.k].sum/x.rev*1000)/10:0}),[avgDays(x)==null?"":avgDays(x)])}
      var aoa=[["Реализация по возрасту заказа"],["Период: "+(R.from||"начало")+" — "+(R.to||"сегодня")],[],head];
      R.keys.forEach(function(ym){aoa.push(line(R.months[ym],ym==="—"?"Без даты":ymLabel(ym)))});
      aoa.push(line(R.tot,"Итого за период"));
      var det=[["Месяц реализации","Колонка","Реализация №","Дата реализации","№ заказа","Дата заказа","Дней","Покупатель","Позиция","Сумма","Почему без заказа"]];
      R.keys.forEach(function(ym){var x=R.months[ym];COLS.forEach(function(c){x.cells[c.k].rows.forEach(function(z){det.push([ym==="—"?"Без даты":ymLabel(ym),c.t,z.r.doc_num||"",z.d,z.r.order_num||"",z.od,z.days==null?"":z.days,z.r.customer||"",z.r.name||"",Math.round(z.sum),z.why?WHY[z.why]:""])})})});
      var wb=XLSX.utils.book_new();
      var ws=XLSX.utils.aoa_to_sheet(aoa);ws["!cols"]=[{wch:18}].concat(head.slice(1).map(function(){return{wch:14}}));
      XLSX.utils.book_append_sheet(wb,ws,"По месяцам");
      var ws2=XLSX.utils.aoa_to_sheet(det);ws2["!cols"]=[{wch:16},{wch:18},{wch:12},{wch:11},{wch:14},{wch:11},{wch:6},{wch:28},{wch:36},{wch:12},{wch:40}];
      XLSX.utils.book_append_sheet(wb,ws2,"Строки");
      XLSX.writeFile(wb,"Реализация_по_возрасту_заказа.xlsx");
    },function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-vozrast")}
  window.showFinanceVozrast=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv(); if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";
    renderVozrastZakaza();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceVozrast/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rvz)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rvz=true;window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);

  /* ---- Сводка директора ---- */
  var MNG=["января","февраля","марта","апреля","мая","июня","июля","августа","сентября","октября","ноября","декабря"];
  var SV_COL={b0:"var(--accent)",b1:"var(--green)",b2:"var(--cyan)",b3:"var(--purple)",b4:"var(--text3)",nz:"var(--amber)"};
  function svFmt(n){return typeof svdFmt==="function"?svdFmt(n):fmt(n)}
  function svBox(){
    var el=document.getElementById("svd-vozrast"); if(el)return el;
    var grid=document.getElementById("svd-grid"); if(!grid||!grid.parentNode)return null;
    el=document.createElement("div"); el.id="svd-vozrast"; el.style.cssText="margin-top:14px";
    grid.parentNode.insertBefore(el,grid.nextSibling); return el;
  }
  window.vozrastSvodka=function(){
    var box=svBox(); if(!box)return;
    var needR=!(realizationsData||[]).length&&typeof loadRealizationsFromDB==="function";
    if(needR||!window._rvzOrd){
      if(window._rvzSvLoading)return; window._rvzSvLoading=true;
      box.innerHTML='<div style="font-size:12px;color:var(--text3);padding:6px 2px">⏱ Из каких заказов реализация — загружаю…</div>';
      Promise.all([needR?loadRealizationsFromDB():0,loadOrd()]).then(function(){window._rvzSvLoading=false;vozrastSvodka()},function(){window._rvzSvLoading=false;box.innerHTML=""});
      return;
    }
    var R=build(window._rvzOrd), x=R.tot;
    var fp=financePeriod||{}, oneM=R.keys.length===1&&R.keys[0]!=="—";
    var per=typeof svdPeriodLabel==="function"?svdPeriodLabel():(oneM?ymLabel(R.keys[0]):"");
    if(!x.rev){box.innerHTML='<div style="font-size:12px;color:var(--text3);padding:6px 2px">⏱ Из каких заказов реализация: за '+esc(per)+' реализаций нет.</div>';return}
    var lab;
    if(oneM){var mo=+R.keys[0].slice(5,7)-1;lab={b0:"из заказов "+MNG[mo],b1:"из заказов "+MNG[(mo+11)%12],b2:"из заказов "+MNG[(mo+10)%12],b3:"из заказов "+MNG[(mo+9)%12],b4:"из более ранних",nz:"без заказа в ERP"}}
    else lab={b0:"заказ того же месяца",b1:"заказ 1 мес. назад",b2:"2 мес. назад",b3:"3 мес. назад",b4:"старше 3 мес.",nz:"без заказа в ERP"};
    var a=avgDays(x), ks=["b0","b1","b2","b3","b4","nz"];
    var bar=ks.map(function(k){var v=x.cells[k].sum;if(!v)return"";var w=v/x.rev*100;return '<div title="'+esc(lab[k]+": "+svFmt(v))+'" style="width:'+w.toFixed(2)+'%;background:'+SV_COL[k]+'"></div>'}).join("");
    var leg=ks.map(function(k){var v=x.cells[k].sum;if(!v)return"";return '<span style="display:inline-flex;align-items:center;gap:6px;margin:0 16px 6px 0;white-space:nowrap"><i style="width:10px;height:10px;border-radius:2px;background:'+SV_COL[k]+';display:inline-block"></i>'+esc(lab[k].charAt(0).toUpperCase()+lab[k].slice(1))+': <b>'+svFmt(v)+'</b> <span style="color:var(--text3)">('+Math.round(v/x.rev*100)+'%)</span></span>'}).join("");
    box.innerHTML='<div style="padding:12px 14px;border:1px solid var(--border);border-radius:10px">'+
      '<div style="display:flex;gap:12px;align-items:baseline;flex-wrap:wrap;margin-bottom:10px"><span style="font-weight:600">⏱ Из каких заказов реализация</span>'+
      '<span style="font-size:12px;color:var(--text2)">'+esc(per)+': '+svFmt(x.rev)+'</span>'+
      '<span style="margin-left:auto;font-size:13px">Средний срок от заказа до реализации: <b>'+(a==null?"—":a+" дн.")+'</b></span></div>'+
      '<div style="display:flex;height:14px;border-radius:7px;overflow:hidden;background:var(--bg3);margin-bottom:10px">'+bar+'</div>'+
      '<div style="font-size:12.5px;color:var(--text2);line-height:1.5">'+leg+'</div>'+
      '<div style="text-align:right;margin-top:2px"><button class="btn btn-ghost btn-sm" onclick="vozrastGoTab()">Подробнее по месяцам →</button></div></div>';
  };
  window.vozrastGoTab=function(){
    try{if(typeof showPage==="function")showPage("finance")}catch(e){}
    setTimeout(function(){var t=document.querySelector('#finance-tabs .tab[onclick*="showFinanceVozrast"]');if(t)showFinanceVozrast(t)},60);
  };
  function wrapSvd(){var f=window.svdRender;if(typeof f!=="function"||f.__rvz)return;var w=function(){var res=f.apply(this,arguments);try{vozrastSvodka()}catch(e){console.warn("⏱ Сводка: блок возраста заказа:",e&&e.message)}return res};w.__rvz=true;w._rtWrapped=f._rtWrapped;w._cpuWrapped=f._cpuWrapped;window.svdRender=w}
  wrapSvd();window.addEventListener("load",wrapSvd);
})();
