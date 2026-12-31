/* Финансы → «🔤 ABC» (31.12.2026).
   Выручка — из реализаций (как P&L), за выбранные месяцы. Группы: A — первые позиции, дающие 80% выручки, B — до 95%, C — остальные.
   Разрезы: модели (наименования сведены к модели: «Стул Medallion Neo с тонкой рамкой» → «Стул Medallion Neo»), виды (как в P&L по видам),
   покупатели (контрагент реализации) и наименования как в 1С. Ничего не пишет в базу. */
(function(){
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var raw=null, cps=null, loading=null, view="model", openKey=null, q="", fromYM=null, toYM=null, chan="all", res=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return Math.round(n||0).toLocaleString("ru-RU")}
  function mln(n){return (Math.round((n||0)/1e5)/10).toFixed(1).replace(".",",")+" млн"}
  function pc(n){return (Math.round(n*10)/10).toFixed(1).replace(".",",")+"%"}
  function ymL(ym){var p=String(ym).split("-");return MN[+p[1]-1]+" "+p[0]}
  function ymS(ym){var p=String(ym).split("-");return MN[+p[1]-1].slice(0,3)+" "+p[0].slice(2)}
  function curYM(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
  function addM(ym,k){var p=ym.split("-"),v=+p[0]*12+(+p[1]-1)+k;return Math.floor(v/12)+"-"+String(v%12+1).padStart(2,"0")}
  function isoOf(r){var s=String(r.acc_date||r.doc_date||"");if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);var m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(!m)return null;var y=m[3].length===2?"20"+m[3]:m[3];return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}
  function norm(x){return String(x||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}

  // ---- модель из наименования ----
  var TR={"медальон":"medallion","нео":"neo","лаваль":"laval","верона":"verona","ромео":"romeo","грация":"grazia","вашингтон":"washington","либра":"libra","плей":"play","сталлион":"stallion","стэллион":"stallion","честер":"chester","велвет":"velvet","денвер":"denver","колетт":"colette","мелоди":"melody"};
  var TYPES=[["реставрац","Реставрация"],["доставк","Доставка"],["упаковк","Упаковка"],["монтаж","Монтаж"],["кухонн","Кухня"],["кухн","Кухня"],["гардероб","Гардеробная"],["гар-бн","Гардеробная"],["стул","Стул"],["табурет","Стул"],["кресл","Кресло"],["диван","Диван"],["пуф","Пуф"],["банкетк","Банкетка"],["кроват","Кровать"],["стол","Стол"],["витрин","Витрина"],["комод","Комод"],["тумб","Тумба"],["шкаф","Шкаф"],["прихож","Прихожая"],["стеллаж","Стеллаж"],["зеркал","Зеркало"],["консол","Консоль"],["гостин","Гостиная"],["спальн","Спальня"],["панел","Панель"],["остров","Остров"]];
  var LAT={"a":"а","c":"с","e":"е","o":"о","p":"р","x":"х","y":"у"};
  function abcModel(name){
    var n=norm(name).replace(/[«»"']/g,"").replace(/\s*=\s*/g,"-");
    if(!n)return"Без названия";
    var nc=n.replace(/[aceopxy]/g,function(c){return LAT[c]});
    var type=null,rest=n;
    for(var i=0;i<TYPES.length;i++){var re=new RegExp("(^|[^а-яa-z])("+TYPES[i][0]+")[а-я-]*");var m=nc.match(re);if(m){type=TYPES[i][1];rest=n.slice(m.index+m[0].length).trim();break}}
    if(!type)type="Прочее";
    if(["Реставрация","Доставка","Упаковка","Монтаж"].indexOf(type)>=0)return type;
    if(type==="Кухня"||/по (дизайну|фото|эскизу|размерам)|индивидуальн/.test(n))return type+" — по дизайну/фото";
    rest=(" "+rest+" ").replace(/\sc\s/g," с ").replace(/\b([a-z]{1,3})[ -]?(\d{1,2})\b/g,"$1$2").trim();
    var tok=rest.replace(/[(),.*×+\/:;!]/g," ").split(" ").filter(Boolean).map(function(x){if(TR[x])return TR[x];if(/^[а-я]+-[а-я]+$/.test(x)){var p=x.split("-");if(TR[p[0]])return p.map(function(y){return TR[y]||y}).join(" ")}return x});
    tok=tok.join(" ").split(" ");
    if(/^(kn|vn|sn)\d+$/.test(tok[0]||""))tok.unshift("neo");
    var out=[];
    for(var j=0;j<tok.length&&out.length<2;j++){var x=tok[j];
      if(/^(с|со|без|по|на|из|для|и|в|к|модель|new|нов[а-я]*|стандарт|нестандарт|карагач[а-я]*|бук[а-я]*|дуб[а-я]*|шпон[а-я]*|мдф|лдсп|массив[а-я]*|ш\d.*|г\d.*|в\d.*|l\d.*|w\d.*|h\d.*|d-?\d.*|ø.*|\d+[xх*-].*|\d+-х.*)$/.test(x))break;
      if(/^\d{3,5}$/.test(x)&&out.length)break;
      if(out.length&&/^[a-z]/.test(out[0])&&!/^[a-z0-9-]+$/.test(x))break;
      out.push(x)}
    var m2=out.join(" ").replace(/-+$/,"").trim();
    if(!m2)return type+" (без модели)";
    return type+" "+m2.replace(/(^|\s)([a-zа-я])/g,function(a,b,c){return b+c.toUpperCase()});
  }
  window.abcModel=abcModel;

  // ---- вид, как в P&L по видам ----
  var byNum=null;
  function buildByNum(){byNum={};try{(typeof ordersData!=="undefined"&&ordersData||[]).concat(window._ordersArchive||[]).forEach(function(o){if(o&&o.num&&!byNum[o.num])byNum[o.num]=o})}catch(e){}}
  var ACTN={chair:"🪑 Стулья",table:"🪞 Столы",sofa:"🛋 Мягкая мебель",bed:"🛏 Кровати",cabinet:"🗄 Корпусная мебель"};
  var TYPE2ACT={"Стул":"chair","Кресло":"sofa","Диван":"sofa","Пуф":"sofa","Банкетка":"sofa","Кровать":"bed","Стол":"table","Витрина":"cabinet","Комод":"cabinet","Тумба":"cabinet","Шкаф":"cabinet","Прихожая":"cabinet","Стеллаж":"cabinet","Зеркало":"cabinet","Консоль":"cabinet","Кухня":"cabinet"};
  function vidOf(r,model){
    var o=byNum&&byNum[r.order_num],rn=norm(r.name),it=null,k=null;
    if(o&&o.items){for(var i=0;i<o.items.length;i++){if(norm(o.items[i].name)===rn){it=o.items[i];break}}}
    try{
      if(it&&typeof plActKeyOf==="function")k=plActKeyOf(it);
      if(!k&&!it&&typeof plCategoryForProductName==="function"){var pcat=plCategoryForProductName(r.name);if(pcat&&pcat!=="Без категории"&&typeof plActKeyOf==="function")k=plActKeyOf({category:pcat,name:r.name})}
      if(!k&&!it&&typeof plActKeyOf==="function")k=plActKeyOf({name:r.name});
    }catch(e){}
    if(!k&&!it){var t=model.split(" ")[0];k=TYPE2ACT[t]||null}
    if(k&&ACTN[k])return ACTN[k];
    var t2=model.split(" ")[0];
    if(t2==="Реставрация")return"🔧 Реставрация";
    if(["Доставка","Упаковка","Монтаж"].indexOf(t2)>=0)return"🚚 Услуги (доставка, упаковка, монтаж)";
    return"📦 Прочее (панели, гардеробные, острова…)";
  }

  // ---- покупатель ----
  var CPK={salon:"Салон",dealer:"Дилер",office:"Офис"};
  function buyerOf(r){
    var c=cps&&r.counterparty_id!=null?cps[r.counterparty_id]:null;
    while(c&&c.merged_into&&cps[c.merged_into]&&cps[c.merged_into]!==c)c=cps[c.merged_into];
    if(c)return{key:"cp"+c.id,name:c.name,kind:c.kind==="salon"?"salon":c.kind==="dealer"?"dealer":c.kind==="office"?"office":"other"};
    var n=String(r.customer||"").trim()||"Без покупателя";return{key:"n"+norm(n),name:n,kind:"other"};
  }

  function load(force){
    if(raw&&!force)return Promise.resolve();
    if(loading&&!force)return loading;
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    function get(path){return fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:H}).then(function(r){if(!r.ok)throw new Error("ошибка "+r.status);return r.json()})}
    function pages(table,params){
      if(typeof sbFetchPagesFast==="function")return sbFetchPagesFast(table,params,1000,{offset:true});
      var acc=[];function step(off){return get(table+"?"+params+"&limit=1000&offset="+off).then(function(a){acc=acc.concat(a);return a.length===1000?step(off+1000):acc})}return step(0);
    }
    var pOrd=Promise.resolve();
    try{if(!(typeof ordersData!=="undefined"&&ordersData.length)&&typeof loadOrdersFromDB==="function")pOrd=Promise.resolve(loadOrdersFromDB()).catch(function(){})}catch(e){}
    loading=Promise.all([
      pages("realizations","select=id,acc_date,doc_date,order_num,customer,counterparty_id,name,qty,revenue&acc_date=gte.2025-12-01&order=acc_date.asc,id.asc"),
      get("counterparties?select=id,name,kind,channel,merged_into&limit=5000"),
      pOrd
    ]).then(function(a){
      var seen={};raw=(a[0]||[]).filter(function(r){if(seen[r.id])return false;seen[r.id]=1;return true});
      cps={};(a[1]||[]).forEach(function(c){cps[c.id]=c});
      loading=null;res=null;
    },function(e){loading=null;throw e});
    return loading;
  }

  function months(){var ms={};(raw||[]).forEach(function(r){var d=isoOf(r);if(d)ms[d.slice(0,7)]=1});var a=Object.keys(ms).sort();if(!a.length)a=[curYM()];return a}

  function group(list,keyFn){
    var g={},tot=0;
    list.forEach(function(r){var k=keyFn(r);if(!k)return;var x=g[k.key]||(g[k.key]={key:k.key,name:k.name,kind:k.kind||"",vid:k.vid||"",rev:0,qty:0,lines:0,ms:{},last:"",buyers:{},models:{},names:{}});
      x.rev+=r._rev;x.qty+=r._qty;x.lines++;x.ms[r._ym]=1;if(r._d>x.last)x.last=r._d;x.buyers[r._b.name]=(x.buyers[r._b.name]||0)+r._rev;x.models[r._m]=(x.models[r._m]||0)+r._rev;x.names[r.name]=(x.names[r.name]||0)+r._rev;tot+=r._rev});
    var a=Object.keys(g).map(function(k){return g[k]}).sort(function(x,y){return y.rev-x.rev});
    var cum=0;a.forEach(function(x,i){x.rank=i+1;x.share=tot?x.rev/tot*100:0;var before=cum;cum+=x.rev;x.cum=tot?cum/tot*100:0;x.grp=tot?(before/tot<0.8?"A":before/tot<0.95?"B":"C"):"C";x.nm=Object.keys(x.ms).length;x.nb=Object.keys(x.buyers).length;x.nmod=Object.keys(x.models).length});
    return{rows:a,tot:tot};
  }

  function compute(){
    buildByNum();
    var ms=months();if(!fromYM||ms.indexOf(fromYM)<0&&fromYM<ms[0])fromYM=ms[0];if(!toYM)toYM=ms[ms.length-1];
    var list=[];
    (raw||[]).forEach(function(r){var d=isoOf(r);if(!d)return;var ym=d.slice(0,7);if(ym<fromYM||ym>toYM)return;
      var b=buyerOf(r);if(chan!=="all"&&b.kind!==chan)return;
      var m=abcModel(r.name);var o={name:String(r.name||"").trim(),order_num:r.order_num,_d:d,_ym:ym,_rev:+r.revenue||0,_qty:+r.qty||0,_b:b,_m:m};
      o._v=vidOf(r,m);list.push(o)});
    var R={list:list,
      model:group(list,function(r){return{key:r._m,name:r._m,vid:r._v}}),
      vid:group(list,function(r){return{key:r._v,name:r._v}}),
      buyer:group(list,function(r){return{key:r._b.key,name:r._b.name,kind:r._b.kind}}),
      name:group(list,function(r){var n=norm(r.name);return{key:n,name:r.name,vid:r._v}})};
    // доля A-моделей у покупателя
    var amod={};R.model.rows.forEach(function(x){if(x.grp==="A")amod[x.key]=1});
    R.buyer.rows.forEach(function(x){var a=0;Object.keys(x.models).forEach(function(m){if(amod[m])a+=x.models[m]});x.ashare=x.rev?a/x.rev*100:0});
    // последние 3 месяца периода
    R.last3=addM(toYM,-2);
    return R;
  }

  function stats(G){var s={A:{n:0,r:0},B:{n:0,r:0},C:{n:0,r:0}};G.rows.forEach(function(x){s[x.grp].n++;s[x.grp].r+=x.rev});return s}

  var VIEWS=[["model","Модели"],["vid","Виды"],["buyer","Покупатели"],["name","Наименования 1С"]];
  var KIND={salon:"салон",dealer:"дилер",office:"офис",other:"прочие"};

  window.renderAbc=function(force){
    var body=document.getElementById("abc-body");if(!body)return;
    if(!raw||force){body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка реализаций…</div>';
      load(force).then(function(){res=null;window.renderAbc()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить реализации: '+esc(e.message)+'</div>'});return}
    if(!res)res=compute();
    var R=res,G=R[view],S=stats(G),ms=months();
    var opt=function(sel){return ms.map(function(m){return'<option value="'+m+'"'+(m===sel?" selected":"")+'>'+ymL(m)+'</option>'}).join("")};
    var h='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px">'
      +'<span style="font-size:12px;color:var(--text3)">с</span><select class="form-select" style="width:auto" onchange="abcSet(\'from\',this.value)">'+opt(fromYM)+'</select>'
      +'<span style="font-size:12px;color:var(--text3)">по</span><select class="form-select" style="width:auto" onchange="abcSet(\'to\',this.value)">'+opt(toYM)+'</select>'
      +'<button class="btn btn-ghost btn-sm" onclick="abcSet(\'all\')">Весь период</button>'
      +'<button class="btn btn-ghost btn-sm" onclick="abcSet(\'q3\')">Последние 3 мес.</button>'
      +'<select class="form-select" style="width:auto" onchange="abcSet(\'chan\',this.value)">'+[["all","Все покупатели"],["salon","Только салоны"],["dealer","Только дилеры"],["office","Только офис"]].map(function(c){return'<option value="'+c[0]+'"'+(c[0]===chan?" selected":"")+'>'+c[1]+'</option>'}).join("")+'</select>'
      +'</div>';
    h+='<div style="display:flex;gap:6px;margin-bottom:12px;flex-wrap:wrap">'+VIEWS.map(function(v){return'<button class="btn btn-sm '+(v[0]===view?"btn-primary":"btn-ghost")+'" onclick="abcSet(\'view\',\''+v[0]+'\')">'+v[1]+' <span style="opacity:.7">'+R[v[0]].rows.length+'</span></button>'}).join("")+'</div>';
    var card=function(t,v,sub,col){return'<div class="card" style="padding:12px 14px;min-width:160px;flex:1"><div style="font-size:11px;color:var(--text3)">'+t+'</div><div style="font-size:20px;font-weight:700;color:'+(col||"inherit")+'">'+v+'</div><div style="font-size:11px;color:var(--text3)">'+sub+'</div></div>'};
    var nT=G.rows.length||1, what=view==="buyer"?"покупателей":view==="vid"?"видов":view==="name"?"наименований":"моделей";
    var once=G.rows.filter(function(x){return x.lines===1}),onceR=once.reduce(function(s,x){return s+x.rev},0);
    var drop=G.rows.filter(function(x){return x.grp!=="C"&&x.last<R.last3});
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
      +card("Выручка за период",mln(G.tot),tg(R.list.length)+" строк реализаций")
      +card("A — 80% выручки",S.A.n+" "+what,pc(S.A.n/nT*100)+" от числа, "+mln(S.A.r),"var(--green)")
      +card("B — следующие 15%",S.B.n+" "+what,pc(S.B.n/nT*100)+" от числа, "+mln(S.B.r),"var(--amber)")
      +card("C — последние 5%",S.C.n+" "+what,pc(S.C.n/nT*100)+" от числа, "+mln(S.C.r),"var(--red)");
    if(view!=="vid"&&view!=="buyer")h+=card("Продано один раз",once.length+" "+what,mln(onceR)+" выручки");
    h+='</div>';
    if(drop.length&&view!=="vid")h+='<div style="font-size:12px;color:var(--text2);margin-bottom:10px;padding:8px 12px;background:var(--bg3);border-radius:6px">⚠ Из групп A и B не продавались в последние 3 месяца периода ('+ymS(R.last3)+' – '+ymS(toYM)+'): '+drop.slice(0,8).map(function(x){return esc(x.name)+' ('+mln(x.rev)+', посл. '+x.last.split("-").reverse().join(".")+')'}).join("; ")+(drop.length>8?" и ещё "+(drop.length-8):"")+'.</div>';
    if(view==="buyer")h+='<div style="font-size:11.5px;color:var(--text3);margin-bottom:10px;padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.6">Покупатель — как в реализации 1С: салоны и дилеры одной строкой. Конечные покупатели салонов в заказах почти не записаны (поле «Конечный клиент» заполнено примерно в 1% заказов), поэтому розницу по людям разложить нельзя.</div>';
    if(view==="model")h+='<div style="font-size:11.5px;color:var(--text3);margin-bottom:10px;padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.6">Модель — наименование без размеров и уточнений («Стул Medallion Neo с тонкой рамкой» → «Стул Medallion Neo»). Изделия «по дизайну / по фото» и кухни сведены в одну строку на вид. Нажмите на строку — из каких наименований и у каких покупателей.</div>';
    h+='<div style="display:flex;gap:8px;margin-bottom:8px"><input class="form-input" style="max-width:280px" placeholder="Поиск…" value="'+esc(q)+'" oninput="abcSet(\'q\',this.value)"></div>';
    var rows=G.rows.filter(function(x){return!q||norm(x.name).indexOf(norm(q))>=0});
    var th=function(t,l){return'<th style="padding:7px 8px;text-align:'+(l?"left":"right")+';font-size:11px;color:var(--text3);border-bottom:2px solid var(--border);white-space:nowrap">'+t+'</th>'};
    var td=function(v,l,st){return'<td style="padding:6px 8px;text-align:'+(l?"left":"right")+';'+(st||"")+'">'+v+'</td>'};
    var gc={A:"var(--green)",B:"var(--amber)",C:"var(--red)"};
    h+='<div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+th("№")+th(view==="buyer"?"Покупатель":view==="vid"?"Вид":view==="name"?"Наименование":"Модель",1)
      +(view==="model"||view==="name"?th("Вид",1):"")+(view==="buyer"?th("Тип",1):"")+th("Выручка")+th("Доля")+th("Накопл.")+th("Группа")
      +(view==="buyer"?th("Моделей")+th("Доля A-моделей"):th("Шт")+th("Ср. цена")+th("Покупателей"))+th("Месяцев с продажами")+th("Последняя")+'</tr></thead><tbody>';
    var MAX=400;
    rows.slice(0,MAX).forEach(function(x){
      h+='<tr style="cursor:pointer;border-top:1px solid var(--border)" onclick="abcOpen(\''+esc(String(x.key).replace(/\\/g,"\\\\").replace(/'/g,"\\'"))+'\')">'+td(x.rank)+td(esc(x.name),1,"font-weight:"+(x.grp==="A"?600:400))
        +(view==="model"||view==="name"?td(esc(x.vid),1,"color:var(--text3);font-size:11.5px"):"")+(view==="buyer"?td(KIND[x.kind]||"",1,"color:var(--text3)"):"")
        +td(tg(x.rev),0,"font-family:monospace")+td(pc(x.share))+td(pc(x.cum),0,"color:var(--text3)")+td('<b style="color:'+gc[x.grp]+'">'+x.grp+'</b>')
        +(view==="buyer"?td(x.nmod)+td(pc(x.ashare)):td(tg(x.qty))+td(x.qty?tg(x.rev/x.qty):"—",0,"font-family:monospace;color:var(--text3)")+td(x.nb))
        +td(x.nm)+td(x.last.split("-").reverse().join("."),0,"color:var(--text3)")+'</tr>';
      if(openKey===x.key){
        var part=function(o,title){var a=Object.keys(o).map(function(k){return[k,o[k]]}).sort(function(p,q2){return q2[1]-p[1]});return'<div style="flex:1;min-width:260px"><div style="font-size:11px;color:var(--text3);margin-bottom:4px">'+title+'</div>'+a.slice(0,15).map(function(p){return'<div style="display:flex;gap:8px;font-size:12px"><span style="flex:1">'+esc(p[0])+'</span><span style="font-family:monospace">'+tg(p[1])+'</span><span style="color:var(--text3);width:46px;text-align:right">'+pc(x.rev?p[1]/x.rev*100:0)+'</span></div>'}).join("")+(a.length>15?'<div style="font-size:11px;color:var(--text3)">и ещё '+(a.length-15)+'</div>':"")+'</div>'};
        var mo=Object.keys(x.ms).sort().map(ymS).join(", ");
        h+='<tr><td></td><td colspan="12" style="padding:8px 8px 12px;background:var(--bg3)"><div style="display:flex;gap:18px;flex-wrap:wrap">'
          +(view==="buyer"?part(x.models,"Модели"):view==="vid"?part(x.models,"Модели")+part(x.buyers,"Покупатели"):view==="model"?part(x.names,"Наименования в 1С")+part(x.buyers,"Покупатели"):part(x.buyers,"Покупатели"))
          +'</div><div style="font-size:11px;color:var(--text3);margin-top:6px">Месяцы с продажами: '+mo+'</div></td></tr>';
      }
    });
    if(rows.length>MAX)h+='<tr><td colspan="13" style="padding:8px;color:var(--text3);font-size:12px">Показаны первые '+MAX+' из '+rows.length+'. Все строки — в Excel.</td></tr>';
    h+='</tbody></table></div>';
    body.innerHTML=h;
  };
  window.abcSet=function(k,v){
    var ms=months();
    if(k==="from"){fromYM=v;if(toYM<fromYM)toYM=fromYM}
    else if(k==="to"){toYM=v;if(fromYM>toYM)fromYM=toYM}
    else if(k==="all"){fromYM=ms[0];toYM=ms[ms.length-1]}
    else if(k==="q3"){toYM=ms[ms.length-1];fromYM=addM(toYM,-2);if(fromYM<ms[0])fromYM=ms[0]}
    else if(k==="chan")chan=v;
    else if(k==="view"){view=v;openKey=null}
    else if(k==="q"){q=v;window.renderAbc();var i=document.querySelector("#abc-body input.form-input");if(i){i.focus();i.setSelectionRange(v.length,v.length)}return}
    if(k!=="view")res=null;openKey=null;window.renderAbc();
  };
  window.abcOpen=function(key){openKey=openKey===key?null:key;window.renderAbc()};

  window.exportAbcExcel=function(){
    var go=function(){
      if(!res)res=compute();
      var wb=XLSX.utils.book_new(),per=ymL(fromYM)+" – "+ymL(toYM)+(chan!=="all"?" ("+({salon:"салоны",dealer:"дилеры",office:"офис"})[chan]+")":"");
      VIEWS.forEach(function(v){var G=res[v[0]];var a=[["ABC: "+v[1]+", выручка по реализациям, "+per],[]];
        a.push(v[0]==="buyer"?["№","Покупатель","Тип","Выручка","Доля %","Накопл. %","Группа","Моделей","Доля A-моделей %","Месяцев с продажами","Последняя продажа"]
          :["№",v[0]==="vid"?"Вид":v[0]==="name"?"Наименование":"Модель","Вид","Выручка","Доля %","Накопл. %","Группа","Шт","Ср. цена","Покупателей","Месяцев с продажами","Последняя продажа"]);
        G.rows.forEach(function(x){var last=x.last.split("-").reverse().join(".");
          a.push(v[0]==="buyer"?[x.rank,x.name,KIND[x.kind]||"",Math.round(x.rev),+x.share.toFixed(2),+x.cum.toFixed(2),x.grp,x.nmod,+x.ashare.toFixed(1),x.nm,last]
            :[x.rank,x.name,v[0]==="vid"?"":x.vid,Math.round(x.rev),+x.share.toFixed(2),+x.cum.toFixed(2),x.grp,x.qty,x.qty?Math.round(x.rev/x.qty):"",x.nb,x.nm,last])});
        a.push([]);a.push(["Итого","","",Math.round(G.tot)]);
        var ws=XLSX.utils.aoa_to_sheet(a);ws["!cols"]=[{wch:5},{wch:45},{wch:22},{wch:14},{wch:8},{wch:9},{wch:7},{wch:8},{wch:12},{wch:12},{wch:12},{wch:12}];
        XLSX.utils.book_append_sheet(wb,ws,v[1].slice(0,30))});
      XLSX.writeFile(wb,"ABC_"+fromYM+"_"+toYM+".xlsx");
    };
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(go,function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-abc")}
  window.showFinanceAbc=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";
    window.renderAbc();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceAbc/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rabc)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rabc=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
