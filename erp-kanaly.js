/* Финансы → «🏬 Каналы» (31.12.2026). Рентабельность по каналам продаж: салоны, дилеры, офис.
   Выручка — реализации за выбранные месяцы (как P&L). Цена к прайсу — выручка / розничный прайс каталога по позициям,
   найденным в каталоге по названию (каталог — сегодняшние цены). Себестоимость производства — оценка: себестоимость
   общего журнала (счёт 7010: материалы, ЗП производства, цеховые) закрытых месяцев делится между каналами пропорционально
   изделиям в розничных ценах, то есть одно и то же изделие стоит в производстве одинаково в любом канале.
   Коммерческие расходы — из Денег (категория «Коммерческие»): аренда по салону из назначения, ЗП салонов и расходы салонов —
   между салонами по выручке, Kaspi — салоны и офис, дизайн — салоны и офис, реклама и прочее — все каналы по выручке.
   Долги и авансы — остатки 1210 общего журнала на конец периода (дилеры по контрагенту, розница одним котлом).
   Ничего не пишет в базу. */
(function(){
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var D=null, loading=null, fromYM=null, toYM=null, res=null, openKey=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return n==null||isNaN(n)?"—":Math.round(n).toLocaleString("ru-RU")}
  function mln(n){if(n==null||isNaN(n))return"—";return (n<0?"−":"")+(Math.round(Math.abs(n)/1e5)/10).toFixed(1).replace(".",",")+" млн"}
  function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toFixed(1).replace(".",",")+"%"}
  function ymL(ym){var p=String(ym).split("-");return MN[+p[1]-1]+" "+p[0]}
  function curYM(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
  function addM(ym,k){var p=ym.split("-"),v=+p[0]*12+(+p[1]-1)+k;return Math.floor(v/12)+"-"+String(v%12+1).padStart(2,"0")}
  function dim(ym){var p=ym.split("-");return new Date(+p[0],+p[1],0).getDate()}
  function isoOf(s){s=String(s||"");if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);var m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(!m)return null;var y=m[3].length===2?"20"+m[3]:m[3];return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}
  function norm(x){return String(x||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}

  function load(force){
    if(D&&!force)return Promise.resolve();
    if(loading&&!force)return loading;
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    function get(path){return fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:H}).then(function(r){if(!r.ok)throw new Error("ошибка "+r.status);return r.json()})}
    function pages(table,params){
      if(typeof sbFetchPagesFast==="function")return sbFetchPagesFast(table,params,1000,{offset:true});
      var acc=[];function step(off){return get(table+"?"+params+"&limit=1000&offset="+off).then(function(a){acc=acc.concat(a);return a.length===1000?step(off+1000):acc})}return step(0);
    }
    var jr=fetch(SUPABASE_URL+"/rest/v1/rpc/erp_j_turnover",{method:"POST",headers:Object.assign({},H,{"Content-Type":"application/json"}),body:JSON.stringify({p_from:"2025-12-01",p_to:curYM()+"-01"})})
      .then(function(r){return r.ok?r.json():r.text().then(function(t){var m="";try{m=JSON.parse(t).message||""}catch(e){}return{error:m||("ошибка "+r.status)}})},function(e){return{error:String(e.message||e)}});
    loading=Promise.all([
      pages("realizations","select=id,acc_date,doc_date,order_num,customer,counterparty_id,name,qty,revenue&acc_date=gte.2025-12-01&order=acc_date.asc,id.asc"),
      get("counterparties?select=id,name,kind,channel,merged_into&limit=5000"),
      pages("products","select=name,price_retail,price_wholesale,updated_at&price_retail=gt.0&order=name.asc"),
      pages("money_tx","select=id,acc_date,date,category,subcategory,amount,description,counterparty&flow=eq.expense&category=eq.commercial&acc_date=gte.2025-12-01&order=acc_date.asc"),
      jr
    ]).then(function(a){
      var seen={},r=(a[0]||[]).filter(function(x){if(seen[x.id])return false;seen[x.id]=1;return true});
      var cps={};(a[1]||[]).forEach(function(c){cps[c.id]=c});
      var pr={},pu={};(a[2]||[]).forEach(function(p){var k=norm(p.name);if(!k)return;var u=String(p.updated_at||"");if(!pr[k]||u>pu[k]){pr[k]=p;pu[k]=u}});
      D={r:r,cps:cps,pr:pr,com:(a[3]||[]).filter(function(x){return!x.deletion_mark}),j:a[4]};
      loading=null;res=null;
    },function(e){loading=null;throw e});
    return loading;
  }

  function months(){var ms={};(D&&D.r||[]).forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(d)ms[d.slice(0,7)]=1});var a=Object.keys(ms).sort();return a.length?a:[curYM()]}

  function chanOf(x){
    var c=x.counterparty_id!=null?D.cps[x.counterparty_id]:null;
    while(c&&c.merged_into&&D.cps[c.merged_into]&&D.cps[c.merged_into]!==c)c=D.cps[c.merged_into];
    var name=c?c.name:(String(x.customer||"").trim()||"Без покупателя");
    var kind=c&&(c.kind==="salon"||c.kind==="dealer"||c.kind==="office")?c.kind:"other";
    return{key:c?"cp"+c.id:"n"+norm(name),name:name,kind:kind,grp:kind==="salon"?"salon":kind==="dealer"?"dealer":"office"};
  }
  var SVC=/реставрац|упаковк|доставк|монтаж|подъем|ножк|полочк|ручк|услуг/;
  var GRP=[["salon","🏬 Салоны"],["dealer","🚚 Дилеры"],["office","🏢 Офис и прочие"]];

  function compute(){
    var ms=months();if(!fromYM)fromYM=ms[0];if(!toYM)toYM=ms[ms.length-1];
    var rows={},tot={rev:0},cym=curYM();
    D.r.forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(!d)return;var ym=d.slice(0,7);if(ym<fromYM||ym>toYM)return;
      var ch=chanOf(x),o=rows[ch.key]||(rows[ch.key]={key:ch.key,name:ch.name,kind:ch.kind,grp:ch.grp,rev:0,mrev:0,mrv:0,mwv:0,lines:0,un:0,unrev:[],ms:{},rev3:0,svc:0,free:0,freeN:0,freeRev:0,freeL:[]});
      var rev=+x.revenue||0,q=+x.qty||0,p=D.pr[norm(x.name)];
      o.rev+=rev;o.lines++;o.ms[ym]=(o.ms[ym]||0)+rev;tot.rev+=rev;if(ym>=addM(toYM,-2))o.rev3+=rev;
      var nn=norm(x.name);if(SVC.test(nn)){o.svc+=rev}else if(p&&q>0&&rev<0.1*(+p.price_retail)*q){o.free+=(+p.price_retail)*q;o.freeN++;o.freeRev+=rev;o.freeL.push(String(x.name||"").trim()+" ×"+q+" = "+tg(rev))}else if(p&&q>0&&rev>0){o.mrev+=rev;o.mrv+=(+p.price_retail)*q;o.mwv+=(+p.price_wholesale||0)*q}else{o.un++;o.unrev.push([ym,rev])}
    });
    var list=Object.keys(rows).map(function(k){return rows[k]});
    // уровень цен группы — запасной, если у канала мало совпадений
    var gl={};GRP.forEach(function(g){var a=list.filter(function(o){return o.grp===g[0]}),mr=0,mv=0;a.forEach(function(o){mr+=o.mrev;mv+=o.mrv});gl[g[0]]=mv?mr/mv:1});
    list.forEach(function(o){o.lvl=o.mrv>0&&o.mrev>=o.rev*0.2?o.mrev/o.mrv:gl[o.grp];o.wlvl=o.mwv>0?o.mrev/o.mwv:null;o.req=o.mrv+o.free+o.svc+Math.max(0,o.rev-o.mrev-o.svc-o.freeRev)/(o.lvl||1);o.disc=o.req-o.rev;o.cover=o.rev?(o.mrev+o.svc)/o.rev*100:0});
    // себестоимость: закрытые месяцы журнала
    var J=D.j&&D.j.months?D.j.months:null,k=null,kNote="",cogsP=null;
    if(J){
      var jm=J.map(function(m){return{month:m.month,cogs:+m.cogs||0,rev:+m.rev||0}});
      jm.forEach(function(m,i){var prev=jm.slice(Math.max(0,i-3),i).filter(function(x){return!x.open}),avg=prev.length?prev.reduce(function(s,x){return s+x.cogs},0)/prev.length:0;m.open=m.month>=cym||(avg>0&&m.cogs<avg*0.4)});
      // розничный эквивалент по месяцам (все каналы)
      var reqM={};list.forEach(function(o){Object.keys(o.ms).forEach(function(ym){reqM[ym]=(reqM[ym]||0)+o.ms[ym]*(o.req/(o.rev||1))})});
      var inP=jm.filter(function(m){return!m.open&&m.month>=fromYM&&m.month<=toYM}),use=inP,note="";
      if(!use.length){use=jm.filter(function(m){return!m.open});note="в периоде нет закрытых месяцев — взято соотношение всех закрытых месяцев"}
      var c=0,rq=0;
      if(use===inP){use.forEach(function(m){c+=m.cogs;rq+=reqM[m.month]||0})}
      else{ // все закрытые месяцы: нужен розничный эквивалент вне периода — по журналу выручки и среднему уровню цен
        var lvAll=tot.rev?list.reduce(function(s,o){return s+o.req},0)/tot.rev:1;use.forEach(function(m){c+=m.cogs;rq+=m.rev*lvAll})}
      if(rq>0){k=c/rq;cogsP=c;kNote=(note?note+". ":"")+"Себестоимость закрытых месяцев "+use.map(function(m){return MN[+m.month.slice(5)-1].slice(0,3)+" "+m.month.slice(2,4)}).join(", ")+": "+mln(c)+" = "+pc(k*100)+" от цены изделий по рознице"}
      var openIn=jm.filter(function(m){return m.open&&m.month>=fromYM&&m.month<=toYM}).map(function(m){return ymL(m.month)});
      if(openIn.length)kNote+=". Не закрыт: "+openIn.join(", ")+" — для него взято то же соотношение";
    }
    list.forEach(function(o){o.cost=k!=null?k*o.req:null;o.m1=o.cost!=null?o.rev-o.cost:null});
    // коммерческие расходы
    var com={},comTot=0,comBy={};list.forEach(function(o){com[o.key]=0});
    function spread(sum,filter,label){var a=list.filter(filter),s=a.reduce(function(t,o){return t+o.rev},0);if(!a.length||!s){a=list;s=tot.rev}if(!s)return;a.forEach(function(o){var v=sum*o.rev/s;com[o.key]+=v;(o.cb=o.cb||{})[label]=(o.cb[label]||0)+v})}
    var isSalon=function(o){return o.grp==="salon"},isRetail=function(o){return o.grp==="salon"||o.kind==="office"};
    var LBL={com_rent:"Аренда",salary_salon:"ЗП салонов",com_salary_fixed:"ЗП салонов",com_salary_pct:"ЗП салонов",rashody_salonov:"Расходы салонов",com_coffee:"Расходы салонов",com_bank_pct:"Kaspi, % банка",com_design:"Дизайнеры",com_ads:"Реклама"};
    D.com.forEach(function(t){var d=isoOf(t.acc_date||t.date);if(!d)return;var ym=d.slice(0,7);if(ym<fromYM||ym>toYM)return;var a=+t.amount||0;if(!a)return;comTot+=a;
      var sc=t.subcategory||"",lab=LBL[sc]||"Прочие коммерческие",txt=norm((t.description||"")+" "+(t.counterparty||""));comBy[lab]=(comBy[lab]||0)+a;
      if(/rent|salary_salon|com_salary|rashody_salonov|coffee/.test(sc)){
        var sal=/армад/.test(txt)?"армад":/назарб/.test(txt)?"назарб":null;
        if(sc==="com_rent"&&sal)spread(a,function(o){return o.grp==="salon"&&norm(o.name).indexOf(sal)>=0},lab);else spread(a,isSalon,lab)}
      else if(sc==="com_bank_pct"||sc==="com_design")spread(a,isRetail,lab);
      else spread(a,function(){return true},lab)});
    list.forEach(function(o){o.com=com[o.key]||0;o.m2=o.m1!=null?o.m1-o.com:null});
    // долги и авансы на конец периода
    var bal=null,balNote="";
    if(J){var last=J.filter(function(m){return m.month<=toYM}).slice(-1)[0];
      if(last){bal={retail:0,other:0,otherN:[],month:last.month};(last.parts||[]).forEach(function(p){if(p[0]!=="1210")return;if(p[1]==="retail"){bal.retail+=+p[3];return}var o=list.find(function(x){return norm(x.name)===norm(p[2])});if(o)o.bal=(o.bal||0)+(+p[3]);else if(p[1]!=="dealer"){bal.other+=+p[3];if(Math.abs(+p[3])>=1e6)bal.otherN.push(p[2])}})}}
    else balNote=D.j&&D.j.error?D.j.error:"";
    var d3=0;for(var i=0;i<3;i++)d3+=dim(addM(toYM,-i));
    list.forEach(function(o){o.balDays=o.bal!=null&&o.rev3?o.bal/(o.rev3/d3):null});
    // группы
    var groups=GRP.map(function(g){var a=list.filter(function(o){return o.grp===g[0]}).sort(function(x,y){return y.rev-x.rev});var s={key:"g_"+g[0],name:g[1],rows:a,rev:0,req:0,mrev:0,mrv:0,mwv:0,cost:0,com:0,rev3:0,bal:null};
      a.forEach(function(o){s.rev+=o.rev;s.req+=o.req;s.mrev+=o.mrev;s.mrv+=o.mrv;s.mwv+=o.mwv;s.cost+=o.cost||0;s.com+=o.com;s.rev3+=o.rev3;if(o.bal!=null)s.bal=(s.bal||0)+o.bal});
      s.lvl=s.mrv?s.mrev/s.mrv:null;s.wlvl=s.mwv?s.mrev/s.mwv:null;s.free=a.reduce(function(t,o){return t+o.free},0);s.freeN=a.reduce(function(t,o){return t+o.freeN},0);s.disc=s.req-s.rev;s.cover=s.rev?(s.mrev+a.reduce(function(t,o){return t+o.svc},0))/s.rev*100:0;s.m1=k!=null?s.rev-s.cost:null;s.m2=s.m1!=null?s.m1-s.com:null;
      if(g[0]==="salon"&&bal){s.retailBal=bal.retail}if(g[0]==="office"&&bal){s.otherBal=bal.other;s.otherN=bal.otherN}
      return s}).filter(function(g){return g.rows.length});
    var T={rev:tot.rev,cost:list.reduce(function(s,o){return s+(o.cost||0)},0),com:comTot};T.m1=k!=null?T.rev-T.cost:null;T.m2=T.m1!=null?T.m1-T.com:null;
    return{groups:groups,list:list,k:k,kNote:kNote,T:T,comBy:comBy,bal:bal,balNote:balNote,d3:d3,cogsP:cogsP};
  }

  window.renderKanaly=function(force){
    var body=document.getElementById("kanaly-body");if(!body)return;
    if(!D||force){body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка реализаций, каталога и расходов…</div>';
      load(force).then(function(){res=null;window.renderKanaly()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e.message)+'</div>'});return}
    if(!res)res=compute();
    var R=res,ms=months();
    var opt=function(sel){return ms.map(function(m){return'<option value="'+m+'"'+(m===sel?" selected":"")+'>'+ymL(m)+'</option>'}).join("")};
    var h='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">'
      +'<span style="font-size:12px;color:var(--text3)">с</span><select class="form-select" style="width:auto" onchange="knSet(\'from\',this.value)">'+opt(fromYM)+'</select>'
      +'<span style="font-size:12px;color:var(--text3)">по</span><select class="form-select" style="width:auto" onchange="knSet(\'to\',this.value)">'+opt(toYM)+'</select>'
      +'<button class="btn btn-ghost btn-sm" onclick="knSet(\'all\')">Весь период</button><button class="btn btn-ghost btn-sm" onclick="knSet(\'q3\')">Последние 3 мес.</button></div>';
    var card=function(g){var c=g.m2!=null&&g.rev?g.m2/g.rev*100:null;return'<div class="card" style="padding:12px 14px;min-width:200px;flex:1"><div style="font-size:12px;font-weight:600">'+g.name+'</div>'
      +'<div style="font-size:20px;font-weight:700">'+mln(g.rev)+' <span style="font-size:12px;color:var(--text3);font-weight:400">'+pc(R.T.rev?g.rev/R.T.rev*100:0)+' выручки</span></div>'
      +'<div style="font-size:11.5px;color:var(--text2);line-height:1.6">Цена к рознице: <b>'+pc(g.lvl!=null?g.lvl*100:null)+'</b><br>Маржа после производства: <b>'+pc(g.m1!=null&&g.rev?g.m1/g.rev*100:null)+'</b><br>После коммерческих: <b style="color:'+(c==null?"inherit":c>=0?"var(--green)":"var(--red)")+'">'+pc(c)+'</b> ('+mln(g.m2)+')</div></div>'};
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'+R.groups.map(card).join("")+'</div>';
    var fr=R.list.filter(function(o){return o.freeN}).sort(function(a,b){return b.free-a.free});if(fr.length)h+='<div style="font-size:12px;color:var(--text2);margin-bottom:10px;padding:8px 12px;background:var(--bg3);border-radius:6px">⚠ Отгружено почти даром (по 0–1 ₸ или меньше 10% прайса, без упаковки и реставрации): '+fr.reduce(function(t,o){return t+o.freeN},0)+' строк на '+mln(fr.reduce(function(t,o){return t+o.free},0))+' по прайсу — '+fr.map(function(o){return esc(o.name)+' '+mln(o.free)}).join(', ')+'. Себестоимость этих изделий входит в канал. Нажмите на строку канала — список.</div>';
    var th=function(t,l,tt){return'<th title="'+esc(tt||"")+'" style="padding:7px 8px;text-align:'+(l?"left":"right")+';font-size:11px;color:var(--text3);border-bottom:2px solid var(--border);white-space:nowrap">'+t+'</th>'};
    var td=function(v,l,st){return'<td style="padding:6px 8px;text-align:'+(l?"left":"right")+';white-space:nowrap;'+(st||"")+'">'+v+'</td>'};
    var balTxt=function(b){return b==null?"—":b>=0?'<span style="color:var(--amber)">должен '+mln(b)+'</span>':'<span style="color:var(--green)">аванс '+mln(-b)+'</span>'};
    var line=function(o,isG){var p1=o.m1!=null&&o.rev?o.m1/o.rev*100:null,p2=o.m2!=null&&o.rev?o.m2/o.rev*100:null,st=isG?"font-weight:700;background:var(--bg2)":"";
      return'<tr style="border-top:1px solid var(--border);cursor:'+(isG?"default":"pointer")+'" '+(isG?"":'onclick="knOpen(\''+esc(o.key)+'\')"')+'>'+td(isG?o.name:'<span style="padding-left:14px">'+esc(o.name)+'</span>',1,st)
        +td(tg(o.rev),0,st+";font-family:monospace")+td(pc(R.T.rev?o.rev/R.T.rev*100:0),0,st)
        +td(pc(o.lvl!=null?o.lvl*100:null),0,st)+td(o.wlvl!=null&&o.grp!=="salon"&&!(isG&&o.key==="g_salon")?pc(o.wlvl*100):"—",0,st+";color:var(--text3)")+td(tg(o.disc),0,st+";font-family:monospace;color:var(--text3)")
        +td(tg(o.cost),0,st+";font-family:monospace")+td(pc(p1),0,st)+td(tg(o.com),0,st+";font-family:monospace")
        +td(tg(o.m2),0,st+";font-family:monospace;color:"+(o.m2==null?"inherit":o.m2>=0?"var(--green)":"var(--red)"))+td(pc(p2),0,st)
        +td(isG?(o.key==="g_salon"&&o.retailBal!=null?balTxt(o.retailBal)+'<div style="font-size:10px;color:var(--text3)">розница вместе с офисом</div>':o.key==="g_office"&&o.otherBal?balTxt(o.otherBal)+'<div style="font-size:10px;color:var(--text3)" title="'+esc((o.otherN||[]).join(", "))+'">компании, '+(o.otherN||[]).length+' крупных</div>':balTxt(o.bal)):balTxt(o.bal),0,st)
        +td(o.balDays!=null?Math.round(Math.abs(o.balDays))+" дн.":"—",0,st+";color:var(--text3)")+td(pc(o.cover),0,st+";color:var(--text3)")+'</tr>'};
    h+='<div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'
      +th("Канал",1)+th("Выручка")+th("Доля")+th("Цена к рознице",0,"Выручка / розничный прайс каталога по найденным позициям")+th("к опту",0,"Выручка / оптовый прайс каталога")+th("Скидка к рознице, ₸",0,"Сколько не добрали до розничного прайса")
      +th("Себестоимость (оценка)")+th("Маржа после пр-ва")+th("Коммерческие")+th("Маржа после коммерч.")+th("%")+th("Долг / аванс на конец")+th("Дней выручки",0,"Долг или аванс в днях выручки последних 3 месяцев")+th("Найдено в каталоге",0,"Доля выручки, для которой нашлась цена в каталоге")+'</tr></thead><tbody>';
    R.groups.forEach(function(g){h+=line(g,true);g.rows.forEach(function(o){h+=line(o,false);
      if(openKey===o.key){var cb=o.cb||{},ks=Object.keys(cb).sort(function(a,b){return cb[b]-cb[a]});var mk=Object.keys(o.ms).sort();
        h+='<tr><td colspan="14" style="padding:8px 14px 12px 28px;background:var(--bg3);font-size:12px;line-height:1.7">'
          +'<b>По месяцам:</b> '+mk.map(function(m){return MN[+m.slice(5)-1].slice(0,3)+" "+m.slice(2,4)+" — "+mln(o.ms[m])}).join("; ")
          +'<br><b>Коммерческие:</b> '+(ks.length?ks.map(function(k2){return esc(k2)+" "+tg(cb[k2])}).join("; "):"нет")
          +'<br><b>Без цены в каталоге:</b> '+o.un+' строк, '+mln(o.rev-o.mrev-o.svc-o.freeRev)+' — для них взят тот же уровень цен канала. Услуги (реставрация, упаковка, доставка): '+mln(o.svc)+'.'+(o.freeN?'<br><b style="color:var(--red)">Отгружено почти даром (меньше 10% прайса):</b> '+o.freeN+' строк, по прайсу '+mln(o.free)+' — '+esc(o.freeL.slice(0,8).join("; "))+(o.freeL.length>8?" и ещё "+(o.freeL.length-8):""):'')+'</td></tr>'}})});
    var p1=R.T.m1!=null&&R.T.rev?R.T.m1/R.T.rev*100:null,p2=R.T.m2!=null&&R.T.rev?R.T.m2/R.T.rev*100:null;
    h+='<tr style="border-top:2px solid var(--border);font-weight:700">'+td("Итого",1)+td(tg(R.T.rev),0,"font-family:monospace")+td("100%")+td("")+td("")+td("")+td(tg(R.T.cost),0,"font-family:monospace")+td(pc(p1))+td(tg(R.T.com),0,"font-family:monospace")+td(tg(R.T.m2),0,"font-family:monospace")+td(pc(p2))+td("")+td("")+td("")+'</tr>';
    h+='</tbody></table></div>';
    var cb=Object.keys(R.comBy).sort(function(a,b){return R.comBy[b]-R.comBy[a]});
    h+='<div style="font-size:11.5px;color:var(--text3);margin-top:10px;padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.7">'
      +'<b>Как считается.</b> Цена к рознице — выручка канала к розничному прайсу каталога по тем же изделиям (каталог в сегодняшних ценах, поэтому старые продажи могут выглядеть дешевле). '
      +'Себестоимость — оценка: '+(R.k!=null?esc(R.kNote):"нет данных общего журнала"+(R.balNote?" ("+esc(R.balNote)+")":""))+'. Одно изделие в любом канале стоит в производстве одинаково, поэтому канал с низкой ценой получает меньшую маржу. Материалы по техкартам не заполнены, поэтому точнее пока нельзя. '
      +'Коммерческие расходы за период '+mln(R.T.com)+(cb.length?" ("+cb.map(function(k2){return esc(k2)+" "+mln(R.comBy[k2])}).join(", ")+")":"")+': аренда по салону из назначения платежа, ЗП и расходы салонов — между салонами по выручке, Kaspi и дизайнеры — салоны и офис, реклама и прочее — все каналы. У дилеров своих расходов в ERP нет. '
      +'Общие и административные расходы, налоги и стройка сюда не входят — это маржа канала, а не чистая прибыль. '
      +(R.bal?'Долг и аванс — остатки общего журнала на конец '+ymL(R.bal.month)+'; розница (салоны, Kaspi, частные лица) в журнале одним котлом, поэтому авансы салонов показаны в строке «Салоны»; авансы компаний без реализаций ('+esc((R.bal.otherN||[]).slice(0,4).join(", "))+') — в строке «Офис и прочие». ':'')
      +'Касса Назарбаевой после сентября в ERP не ведётся, дилеры платят общими суммами — долги дилеров точнее, чем привязка оплат к заказам.</div>';
    body.innerHTML=h;
  };
  window.knSet=function(k,v){var ms=months();
    if(k==="from"){fromYM=v;if(toYM<fromYM)toYM=fromYM}else if(k==="to"){toYM=v;if(fromYM>toYM)fromYM=toYM}
    else if(k==="all"){fromYM=ms[0];toYM=ms[ms.length-1]}else if(k==="q3"){toYM=ms[ms.length-1];fromYM=addM(toYM,-2);if(fromYM<ms[0])fromYM=ms[0]}
    res=null;openKey=null;window.renderKanaly()};
  window.knOpen=function(key){openKey=openKey===key?null:key;window.renderKanaly()};

  window.exportKanalyExcel=function(){
    if(!D){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      if(!res)res=compute();var R=res;
      var a=[["Рентабельность по каналам, "+ymL(fromYM)+" – "+ymL(toYM)],[],["Канал","Группа","Выручка","Доля %","Цена к рознице %","Цена к опту %","Скидка к рознице","Себестоимость (оценка)","Маржа после пр-ва","Маржа после пр-ва %","Коммерческие","Маржа после коммерч.","Маржа %","Долг (+) / аванс (−) на конец","Дней выручки","Найдено в каталоге %","Почти даром, строк","Почти даром, по прайсу"]];
      var r1=function(n){return n==null?"":Math.round(n)},p=function(n){return n==null||!isFinite(n)?"":+n.toFixed(1)};
      R.groups.forEach(function(g){[g].concat(g.rows).forEach(function(o){var isG=o===g;
        a.push([isG?g.name.replace(/^\S+\s/,"")+" — итого":o.name,g.name.replace(/^\S+\s/,""),r1(o.rev),p(R.T.rev?o.rev/R.T.rev*100:0),p(o.lvl!=null?o.lvl*100:null),p(o.wlvl!=null?o.wlvl*100:null),r1(o.disc),r1(o.cost),r1(o.m1),p(o.m1!=null&&o.rev?o.m1/o.rev*100:null),r1(o.com),r1(o.m2),p(o.m2!=null&&o.rev?o.m2/o.rev*100:null),r1(isG&&o.key==="g_salon"?o.retailBal:isG&&o.key==="g_office"?o.otherBal:o.bal),o.balDays!=null?Math.round(o.balDays):"",p(o.cover),o.freeN||"",r1(o.free)])})});
      a.push(["Итого","",r1(R.T.rev),100,"","","",r1(R.T.cost),r1(R.T.m1),"",r1(R.T.com),r1(R.T.m2)]);
      a.push([]);a.push(["Себестоимость: "+(R.k!=null?R.kNote:"нет данных журнала")]);
      var ws=XLSX.utils.aoa_to_sheet(a);ws["!cols"]=[{wch:28},{wch:14}].concat(Array(14).fill({wch:13}));
      var wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,ws,"Каналы");XLSX.writeFile(wb,"Каналы_"+fromYM+"_"+toYM+".xlsx");
    },function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-kanaly")}
  window.showFinanceKanaly=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";window.renderKanaly();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceKanaly/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rkn)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rkn=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
