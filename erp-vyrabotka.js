/* Финансы → «👷 Выработка» (31.12.2026). Выработка на человека и загрузка участков по месяцам.
   Выручка — реализации месяца (как P&L). Люди и деньги — начисления ЗП (salary_accruals, вид «salary»): кто получил начисление
   за месяц, тот работал; сдельная — строки начисления «Сдельная…», оклад — «Оклад», остальное — прочее.
   Производство — сотрудник с типом «производство» в карточке, или в бригаде, или со сдельной. Участок — по бригаде из
   начисления («Бригада «…»»), иначе по составу бригад сейчас; бригада относится к участку по начальнику участка.
   Ничего не пишет в базу. */
(function(){
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var D=null, loading=null, selM=null, openSite=null, res=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return n==null||isNaN(n)?"—":Math.round(n).toLocaleString("ru-RU")}
  function mln(n){if(n==null||isNaN(n))return"—";return (n<0?"−":"")+(Math.round(Math.abs(n)/1e5)/10).toFixed(1).replace(".",",")+" млн"}
  function th_(n){if(n==null||isNaN(n))return"—";return Math.round(n/1000).toLocaleString("ru-RU")+" тыс."}
  function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toFixed(1).replace(".",",")+"%"}
  function ymL(ym){var p=String(ym).split("-");return MN[+p[1]-1]+" "+p[0]}
  function ymS(ym){var p=String(ym).split("-");return MN[+p[1]-1].slice(0,3)+" "+p[0].slice(2)}
  function curYM(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
  function isoOf(s){s=String(s||"");if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);var m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(!m)return null;var y=m[3].length===2?"20"+m[3]:m[3];return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}
  var KZ={"ә":"а","ғ":"г","қ":"к","ң":"н","ө":"о","ұ":"у","ү":"у","һ":"х","і":"и","ё":"е"};
  function norm(x){return String(x||"").toLowerCase().replace(/[әғқңөұүһіё]/g,function(c){return KZ[c]}).replace(/\s+/g," ").trim()}
  var LT={"а":"a","б":"b","в":"v","г":"g","д":"d","е":"e","ж":"zh","з":"z","и":"i","й":"y","к":"k","л":"l","м":"m","н":"n","о":"o","п":"p","р":"r","с":"s","т":"t","у":"u","ф":"f","х":"kh","ц":"ts","ч":"ch","ш":"sh","щ":"sch","ы":"y","э":"e","ю":"yu","я":"ya","ь":"","ъ":""};
  function lat(x){return norm(x).split("").map(function(c){return LT[c]!=null?LT[c]:c}).join("")}
  function key2(n){return norm(n).split(" ").slice(0,2).join(" ")}

  function load(force){
    if(D&&!force)return Promise.resolve();
    if(loading&&!force)return loading;
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    function get(path){return fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:H}).then(function(r){if(!r.ok)throw new Error("ошибка "+r.status);return r.json()})}
    function pages(table,params){
      if(typeof sbFetchPagesFast==="function")return sbFetchPagesFast(table,params,1000,{offset:true});
      var acc=[];function step(off){return get(table+"?"+params+"&limit=1000&offset="+off).then(function(a){acc=acc.concat(a);return a.length===1000?step(off+1000):acc})}return step(0);
    }
    var soft=function(p){return p.catch(function(){return null})};
    loading=Promise.all([
      pages("realizations","select=id,acc_date,doc_date,revenue&acc_date=gte.2025-12-01&order=acc_date.asc,id.asc"),
      soft(pages("salary_accruals","select=id,emp_name,date,amount,type,comment,details&type=eq.salary&date=gte.2025-12-01&order=date.asc,id.asc")),
      soft(get("staff?select=id,name,type,active,pos&limit=1000")),
      soft(get("brigades?select=id,name,login,members,solo,active&limit=1000")),
      soft(get("erp_sites?select=code,name,shop,chief,sort&order=sort.asc"))
    ]).then(function(a){
      var seen={};D={r:(a[0]||[]).filter(function(x){if(seen[x.id])return false;seen[x.id]=1;return true}),a:a[1],s:a[2]||[],b:a[3]||[],e:(a[4]||[]).filter(function(x){return/^U\d/.test(x.code)})};
      loading=null;res=null;
    },function(e){loading=null;throw e});
    return loading;
  }

  function compute(){
    var cym=curYM();
    // бригада → участок
    var site={};D.e.forEach(function(e){site[e.code]=e});
    var brSite={};D.b.forEach(function(b){var ppl=[].concat(b.members||[],b.solo||[]).map(norm),hit=null;
      D.e.forEach(function(e){var sur=norm(e.chief||"").split(" ")[0];if(!sur)return;if(!hit&&b.login&&lat(sur)===String(b.login).toLowerCase())hit=e.code});
      if(!hit)D.e.forEach(function(e){var sur=norm(e.chief||"").split(" ")[0];if(!hit&&sur&&ppl.some(function(p){return p.split(" ")[0]===sur}))hit=e.code});
      brSite[b.id]=hit});
    var byBrName={};D.b.forEach(function(b){byBrName[norm(b.name)]=b});
    var empSites={};D.b.slice().sort(function(x,y){return x.id-y.id}).forEach(function(b){var sc=brSite[b.id];if(!sc)return;[].concat(b.members||[],b.solo||[]).forEach(function(n){var k=key2(n);(empSites[k]=empSites[k]||[]);if(empSites[k].indexOf(sc)<0)empSites[k].push(sc)})});
    var chiefSite={};D.e.forEach(function(e){if(e.chief)chiefSite[norm(e.chief).split(" ")[0]]=e.code});
    var staff={};D.s.forEach(function(s){staff[key2(s.name)]=s});
    // выручка по месяцам
    var rev={};D.r.forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(!d)return;var ym=d.slice(0,7);rev[ym]=(rev[ym]||0)+(+x.revenue||0)});
    var M={},emp={};
    (D.a||[]).forEach(function(x){var ym=String(x.date||"").slice(0,7);if(!ym)return;var amt=+x.amount||0;if(!amt)return;
      var acc=x.details&&Array.isArray(x.details.accruals)?x.details.accruals:null,pz=0,ok=0,ot=0;
      if(acc&&acc.length){acc.forEach(function(a){var v=+a.amount||0,t=String(a.type||"");if(/^сдельн/i.test(t))pz+=v;else if(/^оклад/i.test(t))ok+=v;else ot+=v})}
      else if(/^(сдельн|бригада)/i.test(String(x.comment||"")))pz=amt;else if(/оклад/i.test(String(x.comment||"")))ok=amt;else ot=amt;
      var k=key2(x.emp_name),st=staff[k];
      var m=String(x.comment||"").match(/Бригада «([^»]+)»/),sc=null;
      if(m&&byBrName[norm(m[1])])sc=brSite[byBrName[norm(m[1])].id]||null;
      if(!sc&&empSites[k]){var cs=chiefSite[k.split(" ")[0]];sc=empSites[k].indexOf(cs)>=0?cs:empSites[k][0]}
      var prod=(st&&st.type==="prod")||!!empSites[k]||pz>0;
      var o=M[ym]||(M[ym]={ym:ym,rev:rev[ym]||0,emps:{},prodEmps:{},fot:0,fotProd:0,pz:0,ok:0,ot:0,sites:{}});
      o.emps[k]=1;o.fot+=amt;
      if(prod){o.prodEmps[k]=1;o.fotProd+=amt;o.pz+=pz;o.ok+=ok;o.ot+=ot;
        var c=sc||"none",s=o.sites[c]||(o.sites[c]={code:c,emps:{},pz:0,ok:0,ot:0,fot:0,list:{}});
        s.emps[k]=1;s.pz+=pz;s.ok+=ok;s.ot+=ot;s.fot+=amt;var l=s.list[k]||(s.list[k]={name:x.emp_name,pz:0,ok:0,ot:0});l.pz+=pz;l.ok+=ok;l.ot+=ot}
      emp[k]=1});
    var months=Object.keys(M).sort();
    Object.keys(rev).forEach(function(ym){if(!M[ym]&&ym>=(months[0]||"2025-12"))M[ym]={ym:ym,rev:rev[ym],emps:{},prodEmps:{},fot:0,fotProd:0,pz:0,ok:0,ot:0,sites:{},noPay:true}});
    months=Object.keys(M).sort();
    var list=months.map(function(ym){var o=M[ym];o.nE=Object.keys(o.emps).length;o.nP=Object.keys(o.prodEmps).length;
      o.noPay=o.noPay||o.nP<10||(ym>=cym&&o.nP<10);o.revP=o.nP?o.rev/o.nP:null;o.revE=o.nE?o.rev/o.nE:null;o.pzP=o.nP?o.pz/o.nP:null;o.fotPct=o.rev?o.fotProd/o.rev*100:null;
      Object.keys(o.sites).forEach(function(c){var s=o.sites[c];s.n=Object.keys(s.emps).length;s.pzP=s.n?s.pz/s.n:null;s.share=o.pz?s.pz/o.pz*100:0});return o});
    var closed=list.filter(function(o){return!o.noPay});
    if(!selM||!M[selM]||M[selM].noPay)selM=closed.length?closed[closed.length-1].ym:(months[months.length-1]||cym);
    var codes=D.e.map(function(e){return e.code}).concat(["none"]);
    var siteName=function(c){if(c==="none")return"Без участка";var e=site[c];return e?(e.name+" — "+String(e.shop||"").replace(/^№\d+\s*/,"").replace(/[()]/g,"")+(e.chief?", "+e.chief.split(" ")[0]:"")):c};
    return{list:list,closed:closed,M:M,codes:codes,siteName:siteName};
  }

  window.renderVyrabotka=function(force){
    var body=document.getElementById("vyrabotka-body");if(!body)return;
    if(!D||force){body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка начислений ЗП и реализаций…</div>';
      load(force).then(function(){res=null;window.renderVyrabotka()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e.message)+'</div>'});return}
    if(!D.a||!D.a.length){body.innerHTML='<div style="padding:16px;color:var(--text2)">Начисления зарплаты не загрузились. Их видят директор, кадры и бухгалтерия.</div>';return}
    if(!res)res=compute();
    var R=res,C=R.closed,h="";
    var last3=C.slice(-3),avg=function(f){var a=last3.map(f).filter(function(v){return v!=null});return a.length?a.reduce(function(s,v){return s+v},0)/a.length:null};
    var card=function(t,v,sub){return'<div class="card" style="padding:12px 14px;min-width:170px;flex:1"><div style="font-size:11px;color:var(--text3)">'+t+'</div><div style="font-size:20px;font-weight:700">'+v+'</div><div style="font-size:11px;color:var(--text3)">'+sub+'</div></div>'};
    var per=last3.length?ymS(last3[0].ym)+" – "+ymS(last3[last3.length-1].ym):"";
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
      +card("Выручка на 1 работника производства",th_(avg(function(o){return o.revP})),"в месяц, среднее за "+per)
      +card("Сдельная на 1 работника",th_(avg(function(o){return o.pzP})),"в месяц, среднее за "+per)
      +card("Работников производства",tg(avg(function(o){return o.nP})),"в среднем за "+per+", всего с АУП "+tg(avg(function(o){return o.nE})))
      +card("ЗП производства к выручке",pc(avg(function(o){return o.fotPct})),"среднее за "+per)+'</div>';
    // по месяцам
    var th=function(t,l,tt){return'<th title="'+esc(tt||"")+'" style="padding:7px 8px;text-align:'+(l?"left":"right")+';font-size:11px;color:var(--text3);border-bottom:2px solid var(--border);white-space:nowrap">'+t+'</th>'};
    var td=function(v,l,st){return'<td style="padding:6px 8px;text-align:'+(l?"left":"right")+';white-space:nowrap;'+(st||"")+'">'+v+'</td>'};
    h+='<div style="font-weight:600;margin:6px 0 6px">По месяцам</div><div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
      +th("Месяц",1)+th("Выручка")+th("Работников пр-ва",0,"Получили начисление за месяц")+th("Всего сотрудников")+th("ЗП производства")+th("из неё сдельная")+th("Оклады пр-ва")+th("Выручка на 1 раб. пр-ва")+th("Выручка на 1 сотрудника")+th("Сдельная на 1 раб.")+th("ЗП пр-ва к выручке")+'</tr></thead><tbody>';
    R.list.forEach(function(o){var st=o.ym===selM?"background:var(--bg2);font-weight:600":"";
      h+='<tr style="border-top:1px solid var(--border);cursor:'+(o.noPay?"default":"pointer")+'" '+(o.noPay?"":'onclick="vyPick(\''+o.ym+'\')"')+'>'+td(ymL(o.ym),1,st)+td(mln(o.rev),0,st)
        +(o.noPay?'<td colspan="9" style="padding:6px 8px;color:var(--text3);font-size:12px">ЗП за месяц ещё не начислена</td>':
          td(o.nP,0,st)+td(o.nE,0,st+";color:var(--text3)")+td(mln(o.fotProd),0,st)+td(mln(o.pz),0,st)+td(mln(o.ok),0,st+";color:var(--text3)")+td(th_(o.revP),0,st+";font-weight:600")+td(th_(o.revE),0,st+";color:var(--text3)")+td(th_(o.pzP),0,st)
          +td(pc(o.fotPct),0,st+";color:"+(o.fotPct>44?"var(--red)":"inherit")))+'</tr>'});
    h+='</tbody></table></div>';
    // участки: матрица сдельной по месяцам
    var codes=R.codes.filter(function(c){return C.some(function(o){return o.sites[c]})});
    h+='<div style="font-weight:600;margin:16px 0 6px">Загрузка участков: сдельная по месяцам (доля от всей сдельной)</div><div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>'+th("Участок",1)+C.map(function(o){return th(ymS(o.ym))}).join("")+th("Всего")+'</tr></thead><tbody>';
    codes.forEach(function(c){var tot=0;h+='<tr style="border-top:1px solid var(--border)">'+td(esc(R.siteName(c)),1)
      +C.map(function(o){var s=o.sites[c];if(!s)return td("—",0,"color:var(--text3)");tot+=s.pz;var a=Math.min(1,s.share/40);return td(th_(s.pz)+'<div style="font-size:10px;color:var(--text3)">'+pc(s.share)+'</div>',0,"background:rgba(37,99,235,"+(0.06+a*0.3).toFixed(2)+")")}).join("")+td(mln(tot),0,"font-weight:600")+'</tr>'});
    h+='</tbody></table></div>';
    // выбранный месяц по участкам
    var o=R.M[selM];
    if(o&&!o.noPay){
      h+='<div style="font-weight:600;margin:16px 0 6px">Участки за '+ymL(selM)+' <span style="font-weight:400;font-size:12px;color:var(--text3)">(нажмите на месяц в таблице выше, чтобы сменить; на участок — список людей)</span></div><div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
        +th("Участок",1)+th("Людей")+th("Сдельная")+th("Оклады")+th("Прочее")+th("Всего начислено")+th("Сдельная на 1 чел.")+th("Доля сдельной")+th("Выручка на 1 чел.",0,"Выручка месяца, разделённая по доле сдельной участка, на одного человека участка")+'</tr></thead><tbody>';
      codes.forEach(function(c){var s=o.sites[c];if(!s)return;var revSite=o.pz?o.rev*s.pz/o.pz:null;
        h+='<tr style="border-top:1px solid var(--border);cursor:pointer" onclick="vyOpen(\''+c+'\')">'+td(esc(R.siteName(c)),1)+td(s.n)+td(tg(s.pz),0,"font-family:monospace")+td(tg(s.ok),0,"font-family:monospace;color:var(--text3)")+td(tg(s.ot),0,"font-family:monospace;color:var(--text3)")+td(tg(s.fot),0,"font-family:monospace")+td(th_(s.pzP),0,"font-weight:600")+td(pc(s.share))+td(s.n&&revSite!=null?th_(revSite/s.n):"—",0,"color:var(--text3)")+'</tr>';
        if(openSite===c){var L=Object.keys(s.list).map(function(k){return s.list[k]}).sort(function(a,b){return(b.pz+b.ok+b.ot)-(a.pz+a.ok+a.ot)});
          h+='<tr><td colspan="9" style="padding:8px 14px 12px 24px;background:var(--bg3);font-size:12px">'+L.map(function(p){return'<div style="display:flex;gap:10px"><span style="flex:1">'+esc(p.name)+'</span><span style="width:120px;text-align:right">сдельная '+tg(p.pz)+'</span><span style="width:110px;text-align:right;color:var(--text3)">оклад '+tg(p.ok)+'</span><span style="width:110px;text-align:right;color:var(--text3)">прочее '+tg(p.ot)+'</span></div>'}).join("")+'</td></tr>'}});
      h+='</tbody></table></div>';
    }
    h+='<div style="font-size:11.5px;color:var(--text3);margin-top:10px;padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.7">'
      +'<b>Как считается.</b> Выручка — реализации месяца, как в P&amp;L; отгрузка не всегда совпадает с месяцем, когда изделие сделали, поэтому выработку лучше смотреть по нескольким месяцам. '
      +'Работник — тот, кому за месяц начислена ЗП. Производство — по типу в карточке сотрудника, по бригадам и по сдельной; АУП и офис в «Всего сотрудников». '
      +'Сдельная — строки начисления «Сдельная» (в том числе пул бригады), оклады — «Оклад», прочее — бригадирские, доплаты и т. п. '
      +'Участок — по бригаде из начисления, иначе по нынешнему составу бригад; бригада относится к участку по начальнику участка. Состав бригад до декабря мог быть другим, поэтому раскладка ранних месяцев приблизительная. '
      +'Загрузка участка — его доля в сдельной: сдельная платится за сделанные операции по расценкам, поэтому это лучшая мера объёма работы, которая есть в ERP. Часы и смены в ERP не ведутся.</div>';
    body.innerHTML=h;
  };
  window.vyPick=function(ym){selM=ym;openSite=null;window.renderVyrabotka()};
  window.vyOpen=function(c){openSite=openSite===c?null:c;window.renderVyrabotka()};

  window.exportVyrabotkaExcel=function(){
    if(!D||!D.a){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      if(!res)res=compute();var R=res,wb=XLSX.utils.book_new();
      var a=[["Выработка по месяцам"],[],["Месяц","Выручка","Работников пр-ва","Всего сотрудников","ЗП производства","Сдельная","Оклады пр-ва","Прочее пр-ва","Выручка на 1 раб. пр-ва","Выручка на 1 сотрудника","Сдельная на 1 раб.","ЗП пр-ва к выручке %"]];
      R.list.forEach(function(o){a.push(o.noPay?[ymL(o.ym),Math.round(o.rev),"ЗП не начислена"]:[ymL(o.ym),Math.round(o.rev),o.nP,o.nE,Math.round(o.fotProd),Math.round(o.pz),Math.round(o.ok),Math.round(o.ot),Math.round(o.revP||0),Math.round(o.revE||0),Math.round(o.pzP||0),o.fotPct!=null?+o.fotPct.toFixed(1):""])});
      var ws=XLSX.utils.aoa_to_sheet(a);ws["!cols"]=[{wch:16}].concat(Array(11).fill({wch:14}));XLSX.utils.book_append_sheet(wb,ws,"По месяцам");
      var b=[["Участки по месяцам"],[],["Месяц","Участок","Людей","Сдельная","Оклады","Прочее","Всего","Сдельная на 1 чел.","Доля сдельной %"]];
      R.closed.forEach(function(o){R.codes.forEach(function(c){var s=o.sites[c];if(!s)return;b.push([ymL(o.ym),R.siteName(c),s.n,Math.round(s.pz),Math.round(s.ok),Math.round(s.ot),Math.round(s.fot),Math.round(s.pzP||0),+s.share.toFixed(1)])})});
      var ws2=XLSX.utils.aoa_to_sheet(b);ws2["!cols"]=[{wch:16},{wch:40}].concat(Array(7).fill({wch:13}));XLSX.utils.book_append_sheet(wb,ws2,"Участки");
      var c2=[["Люди по участкам"],[],["Месяц","Участок","Сотрудник","Сдельная","Оклад","Прочее"]];
      R.closed.forEach(function(o){R.codes.forEach(function(c){var s=o.sites[c];if(!s)return;Object.keys(s.list).forEach(function(k){var p=s.list[k];c2.push([ymL(o.ym),R.siteName(c),p.name,Math.round(p.pz),Math.round(p.ok),Math.round(p.ot)])})})});
      var ws3=XLSX.utils.aoa_to_sheet(c2);ws3["!cols"]=[{wch:16},{wch:40},{wch:34},{wch:12},{wch:12},{wch:12}];XLSX.utils.book_append_sheet(wb,ws3,"Люди");
      XLSX.writeFile(wb,"Выработка.xlsx");
    },function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-vyrabotka")}
  window.showFinanceVyrabotka=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";window.renderVyrabotka();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceVyrabotka/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rvy)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rvy=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
