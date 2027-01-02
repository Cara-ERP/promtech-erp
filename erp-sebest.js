/* Финансы → «🧮 Себестоимость до заказа» (этап 1 + этап 2: расценки Дархана по моделям, 31.12.2026). Оценка себестоимости изделия до приёма заказа:
   материалы (по доле вида мебели 2025 года, по аналогу из каталога с поправкой на размер или списком из ЭСФ по последней цене),
   сдельная по этапам технологии Т1–Т7 (проценты от розницы −20%, фикс. расценки по операциям, шпон за м²),
   накладные цеха (% от сдельной) и офис со сбытом (% от цены). Показывает прибыль по каналам и минимальную цену.
   Нормативы по умолчанию: «Осн отчет 2025» (доли материалов и ЗП по видам) и общий журнал 12.2025–11.2026
   (накладные 8410 / ЗП производства 8110 ≈ 37%, административные / выручка ≈ 27%, коммерческие ≈ 6% только в рознице).
   Нормативы меняются на странице и хранятся только в этом браузере. Ничего не пишет в базу. */
(function(){
  var GR={korpus:{n:"Корпусная",mat:30.2,zp:37.4},krovat:{n:"Кровати",mat:33.2,zp:39.8},myag:{n:"Мягкая",mat:21.5,zp:29.1},stul:{n:"Стулья",mat:21.1,zp:27.7},stol:{n:"Столы",mat:21.0,zp:27.8}};
  var TECH_GR={T1:"stul",T2:"myag",T3:"korpus",T4:"krovat",T5:"myag",T6:"korpus",T7:null};
  var DEF={oh:37,adm:27,sell:6,pb:80,target:10};
  var CHS=[{k:"retail",n:"Розница (салон, офис)",d:0,sell:1},{k:"d35",n:"Дилер −35%",d:35},{k:"d38",n:"Дилер −38%",d:38}];
  var D=null,loading=null,S=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return n==null||!isFinite(n)?"—":Math.round(n).toLocaleString("ru-RU")}
  function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toFixed(1).replace(".",",")+"%"}
  function norm(x){return String(x||"").toLowerCase().replace(/ё/g,"е").replace(/[«»"]/g,"").replace(/\s+/g," ").trim()}
  function num(v){var t=String(v==null?"":v).replace(/[\s\u00a0\u202f]/g,"").replace(",",".");var x=parseFloat(t);return isNaN(x)?0:x}
  function fmtIn(v){return v?String(Math.round(v*100)/100).replace(".",","):""}

  function params(){var p={};try{p=JSON.parse(localStorage.getItem("sbc_params_v1")||"{}")||{}}catch(e){p={}}
    return{oh:p.oh!=null?+p.oh:DEF.oh,adm:p.adm!=null?+p.adm:DEF.adm,sell:p.sell!=null?+p.sell:DEF.sell,pb:p.pb!=null?+p.pb:DEF.pb,target:p.target!=null?+p.target:DEF.target}}
  function saveParams(p){try{localStorage.setItem("sbc_params_v1",JSON.stringify(p))}catch(e){}}

  // размеры из названия: L1600*W500*H900, Ш635xГ443xВ2110, (550*450*630), 2000-2800*1100, D1000
  function parseSize(s){s=String(s||"");var o={},m;
    var gl=function(re){var x=s.match(re);return x?+x[1]:0};var B="(?:^|[\\s(*xх×,;:/])";var R=function(c){return new RegExp(B+c+"\\s*(\\d{2,5})")};
    o.L=gl(R("L"))||gl(R("Ш"));o.W=gl(R("W"))||gl(R("Г"));o.H=gl(R("H"))||gl(R("В"));
    if(!o.L&&!o.W&&!o.H){
      if((m=s.match(/(\d{2,5})(?:-\d{2,5})?\s*[*xх×]\s*(\d{2,5})(?:-\d{2,5})?\s*[*xх×]\s*(\d{2,5})/))){o.L=+m[1];o.W=+m[2];o.H=+m[3]}
      else if((m=s.match(/(\d{3,5})(?:-\d{2,5})?\s*[*xх×]\s*(\d{2,5})/))){o.L=+m[1];o.W=+m[2]}
      else if((m=s.match(/(?:^|[^A-Za-z])D\s*-?\s*(\d{3,4})/))){o.L=+m[1];o.W=+m[1]}}
    return o}
  window.erpParseSize=parseSize;
  // поправка на размер: отношение площадей поверхностей (по общим размерам)
  function sizeCoef(a,b){var k=["L","W","H"].filter(function(x){return a[x]>0&&b[x]>0});if(!k.length)return 1;
    if(k.length===1)return b[k[0]]/a[k[0]];
    var f=function(o){if(k.length===2)return o[k[0]]*o[k[1]];return o.L*o.W+o.L*o.H+o.W*o.H};return f(b)/f(a)}
  window.erpSizeCoef=sizeCoef;

  function load(force){
    if(D&&!force)return Promise.resolve();if(loading&&!force)return loading;
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    function get(path){return fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:H}).then(function(r){if(!r.ok)throw new Error("ошибка "+r.status);return r.json()})}
    function pages(table,prm){if(typeof sbFetchPagesFast==="function")return sbFetchPagesFast(table,prm,1000,{offset:true});
      var acc=[];function step(off){return get(table+"?"+prm+"&limit=1000&offset="+off).then(function(a){acc=acc.concat(a);return a.length===1000?step(off+1000):acc})}return step(0)}
    var soft=function(p){return p.catch(function(){return[]})};
    loading=Promise.all([
      pages("products","select=id,name,category,price_retail,price_wholesale,active&active=eq.true&order=name.asc"),
      soft(pages("erp_product_tech","select=product_id,tech&order=product_id.asc")),
      soft(get("erp_category_tech?select=category,tech,activity")),
      soft(get("erp_tech_stages?select=tech,seq,name,site,pay_kind,pay_value,pay_text,erp_operation&order=tech.asc,seq.asc")),
      soft(pages("piece_rates","select=operation,item_name,rate&order=id.asc")),
      soft(pages("erp_model_rates","select=product_id,tech,stage_seq,amount&order=id.asc")),
      soft(pages("v_mat_esf_names","select=supplier_name,their_name,last_price,last_date,lines,skip&order=their_key.asc")),
      typeof window.erpNormsReady==="function"?window.erpNormsReady(force).catch(function(){return null}):Promise.resolve(null)
    ]).then(function(a){
      var pt={};(a[1]||[]).forEach(function(x){pt[x.product_id]=x.tech});
      var ct={};(a[2]||[]).forEach(function(x){ct[x.category]=x});
      var st={};(a[3]||[]).forEach(function(x){(st[x.tech]=st[x.tech]||[]).push(x)});
      var pr={},prNames={};(a[4]||[]).forEach(function(x){var k=norm(x.item_name);(pr[k]=pr[k]||{})[x.operation]=+x.rate||0;prNames[k]=x.item_name});
      var mr={};(a[5]||[]).forEach(function(x){var o=mr[x.product_id]=mr[x.product_id]||{tech:x.tech,s:{}};o.s[x.stage_seq]=+x.amount||0});
      var esf=(a[6]||[]).filter(function(x){return!x.skip&&+x.last_price>0});
      D={prod:(a[0]||[]).filter(function(p){return+p.price_retail>1}),pt:pt,ct:ct,st:st,pr:pr,prNames:prNames,esf:esf,mr:mr};loading=null;
    },function(e){loading=null;throw e});
    return loading}

  function newState(){return{prod:null,name:"",tech:"T3",grp:"korpus",qty:1,ana:{},nw:{},coef:1,coefHand:false,price:0,priceHand:false,
    matMode:"share",matShare:GR.korpus.mat,mats:[],extraPct:0,rateItem:"",scaleFixed:true,stages:[],own:0}}

  function grpOf(p,tech){var c=p&&D.ct[p.category];var a=c&&c.activity||"";
    if(/^Стол/.test(a))return"stol";if(/^Стул/.test(a))return"stul";if(/^Кроват/.test(a))return"krovat";if(/^Мягк/.test(a))return"myag";if(/^Корпус/.test(a))return"korpus";
    return TECH_GR[tech]||null}
  function techOf(p){return p&&(D.pt[p.id]||(D.ct[p.category]&&D.ct[p.category].tech))||"T3"}
  function token(s){var m=String(s||"").match(/[A-Z][A-Z0-9-]{2,}/g);return m?m.filter(function(t){return!/^(L|W|H|D)\d+$/.test(t)}):[]}
  function rateCands(name){var k=norm(name),toks=token(name),out=[];
    Object.keys(D.pr).forEach(function(r){var sc=0;if(r===k)sc=100;else toks.forEach(function(t){if(r.indexOf(t.toLowerCase())>=0)sc+=10});if(sc)out.push([sc,D.prNames[r]])});
    out.sort(function(a,b){return b[0]-a[0]||a[1].length-b[1].length});return out.slice(0,25).map(function(x){return x[1]})}

  function modelRates(){var m=S.prod&&D.mr&&D.mr[S.prod.id];return m&&m.tech===S.tech?m.s:null}
  function buildStages(){var used={},rt=S.rateItem?D.pr[norm(S.rateItem)]||{}:{},mr=modelRates();
    if(mr)(D.st[S.tech]||[]).forEach(function(x){if(mr[x.seq]!=null&&x.erp_operation)used[x.erp_operation]=1});
    S.stages=(D.st[S.tech]||[]).map(function(x){var o={name:x.name,kind:x.pay_kind,val:+x.pay_value||0,txt:x.pay_text||"",op:x.erp_operation||"",sum:0,m2:0,hand:false,dup:false};
      if((o.kind==="fixed"||o.kind==="unknown")&&mr&&mr[x.seq]!=null){o.base=mr[x.seq];o.src="Дархан"}
      else if(o.kind==="fixed"){if(o.op&&rt[o.op]!=null){if(used[o.op])o.dup=true;else{o.base=rt[o.op];used[o.op]=1}}}
      return o})}
  function normsOf(){return S.prod&&typeof window.erpNormsGet==="function"?window.erpNormsGet(S.prod.id):null}
  function setProduct(p){S.prod=p;S.name=p?p.name:S.name;S.tech=p?techOf(p):S.tech;S.grp=grpOf(p,S.tech)||null;
    S.ana=p?parseSize(p.name):{};if(!S.coefHand)S.coef=p?sizeCoef(S.ana,S.nw):1;
    S.matShare=S.grp?GR[S.grp].mat:0;S.matMode=p?"analog":"share";if(normsOf()){S.matMode="norms";S.extraPct=0}
    var c=p?rateCands(p.name):[];S.rateItem=c.length&&norm(c[0])===norm(p&&p.name)?c[0]:(c[0]||"");
    if(!S.priceHand)S.price=p?Math.round((+p.price_retail||0)*S.coef/100)*100:0;buildStages()}

  // расчёт: всё через розничную цену R
  function model(){var P=params(),pb=P.pb/100,oh=P.oh/100,adm=P.adm/100,sell=P.sell/100;
    var mFix=0,mPct=0,lines=S.mats.reduce(function(s,m){return s+num(m.price)*num(m.qty)},0);
    if(S.matMode==="analog"&&S.prod){mFix=(S.matShare/100)*(+S.prod.price_retail||0)*S.coef}
    else if(S.matMode==="lines"){mFix=lines;mPct=S.extraPct/100}
    else if(S.matMode==="norms"){var g=normsOf();mFix=g?g.total*S.coef:0;mPct=S.extraPct/100}
    else mPct=S.matShare/100;
    var lFix=0,lPct=0;
    S.stages.forEach(function(s){
      if(s.kind==="pct"){s.calc=null;lPct+=s.val/100}
      else if(s.kind==="per_m2"){s.calc=num(s.m2)*s.val;lFix+=s.calc}
      else if(s.kind==="fixed"||s.kind==="unknown"){var v=s.hand?num(s.sum):(s.base!=null&&!s.dup?s.base*(S.scaleFixed?S.coef:1):0);s.calc=v;lFix+=v}
      else s.calc=null});
    return{pb:pb,oh:oh,adm:adm,sell:sell,mFix:mFix,mPct:mPct,lFix:lFix,lPct:lPct,lines:lines,target:P.target/100}}
  function atPrice(M,R,c){var d=c.d,P=R*(1-d/100),mat=M.mFix+M.mPct*R,lab=M.lFix+M.lPct*M.pb*R,oh=lab*M.oh,adm=P*(M.adm+(c.sell?M.sell:0));
    return{P:P,mat:mat,lab:lab,oh:oh,adm:adm,varc:mat+lab,md:P-mat-lab,full:mat+lab+oh+adm,prof:P-mat-lab-oh-adm}}
  function minR(M,c,t){var d=c.d,k=1-d/100,den=k*(1-M.adm-(c.sell?M.sell:0)-t)-M.mPct-M.lPct*M.pb*(1+M.oh);return den>0?(M.mFix+M.lFix*(1+M.oh))/den:null}
  function minRvar(M,c){var d=c.d,den=(1-d/100)-M.mPct-M.lPct*M.pb;return den>0?(M.mFix+M.lFix)/den:null}
  window.erpCostModel=function(){return S&&D?model():null};

  function myDiv(){return document.getElementById("finance-sebest")}
  window.renderSebest=function(force){var body=document.getElementById("sebest-body");if(!body)return;
    if(!D||force){body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка каталога, технологий, расценок и цен из ЭСФ…</div>';
      load(force).then(function(){if(!S)S=newState();if(force&&S.prod){var id=S.prod.id;S.prod=D.prod.filter(function(p){return p.id===id})[0]||null}buildStages();window.renderSebest()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e.message)+'</div>'});return}
    if(!S)S=newState();var P=params();
    var lab=function(t){return'<div style="font-size:11px;color:var(--text3);margin:8px 0 3px">'+t+'</div>'};
    var inp=function(id,v,w,on,ph){return'<input class="form-input" id="'+id+'" value="'+esc(v)+'" style="width:'+(w||90)+'px" oninput="'+on+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'>'};
    var h='<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">';
    // левая колонка
    h+='<div style="flex:1 1 520px;min-width:340px">';
    h+='<div class="card" style="padding:12px 14px;margin-bottom:10px"><div style="font-weight:600">1. Что считаем</div>'
      +lab("Изделие из каталога или похожее (аналог) — начните вводить название")
      +'<div style="position:relative"><input class="form-input" id="sbc-q" style="width:100%" value="'+esc(S.prod?S.prod.name:"")+'" placeholder="например, REMI D800 или Витрина SKY" oninput="sbcFind(this.value)" autocomplete="off"><div id="sbc-found" style="position:absolute;z-index:30;left:0;right:0;top:100%;background:var(--bg2,#fff);border:1px solid var(--border);border-radius:6px;max-height:280px;overflow:auto;display:none"></div></div>';
    if(S.prod){var pp=S.prod;h+='<div style="font-size:12px;margin-top:6px;line-height:1.6">В прайсе: розница <b>'+tg(pp.price_retail)+'</b> ₸, опт '+tg(pp.price_wholesale)+' ₸ · '+esc(pp.category||"")+' · технология '+esc(techOf(pp))+(S.grp?' · вид «'+GR[S.grp].n+'»':'')+' <a href="#" onclick="sbcClear();return false" style="margin-left:6px">✕ без аналога</a></div>'}
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
      +'<div>'+lab("Технология (этапы и сдельная)")+'<select class="form-select" style="width:auto" onchange="sbcSet(\'tech\',this.value)">'+Object.keys(TECH_GR).map(function(t){var n={T1:"Т1 Стулья",T2:"Т2 Пуфики, банкетки",T3:"Т3 Столы, консоли, витрины",T4:"Т4 Кровати",T5:"Т5 Диваны, кресла",T6:"Т6 Корпус, кухни",T7:"Т7 Реставрация"}[t];return'<option value="'+t+'"'+(t===S.tech?" selected":"")+'>'+n+'</option>'}).join("")+'</select></div>'
      +'<div>'+lab("Вид мебели (доли 2025 года)")+'<select class="form-select" style="width:auto" onchange="sbcSet(\'grp\',this.value)"><option value="">—</option>'+Object.keys(GR).map(function(g){return'<option value="'+g+'"'+(g===S.grp?" selected":"")+'>'+GR[g].n+' (мат. '+pc(GR[g].mat)+')</option>'}).join("")+'</select></div>'
      +'<div>'+lab("Количество")+inp("sbc-qty",S.qty,60,"sbcSet('qty',this.value)")+'</div></div>';
    var dim=function(o,pre){return["L","W","H"].map(function(k){return inp("sbc-"+pre+k,o[k]||"",64,"sbcDim('"+pre+"','"+k+"',this.value)",{L:"Д",W:"Г",H:"В"}[k])}).join(" × ")};
    h+=lab("Размер нового изделия, мм (длина × глубина × высота)")+'<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+dim(S.nw,"n")
      +(S.prod?'<span style="font-size:12px;color:var(--text3);margin-left:8px">у аналога: '+(["L","W","H"].filter(function(k){return S.ana[k]}).map(function(k){return S.ana[k]}).join(" × ")||"размер не найден в названии")+'</span>':'')+'</div>';
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">'
      +'<div>'+lab("Поправка на размер (×)")+inp("sbc-coef",fmtIn(S.coef),70,"sbcSet('coef',this.value)")+(S.coefHand?' <a href="#" onclick="sbcSet(\'coefauto\');return false" style="font-size:11px">авто</a>':'')+'</div>'
      +'<div>'+lab("Розничная цена для проверки, ₸ за 1 шт.")+inp("sbc-price",S.price?tg(S.price):"",120,"sbcSet('price',this.value)","цена по прайсу")+(S.priceHand&&S.prod?' <a href="#" onclick="sbcSet(\'priceauto\');return false" style="font-size:11px">как у аналога</a>':'')+'</div>'
      +'<div>'+lab("Скидка в рознице, %")+inp("sbc-own",S.own||"",56,"sbcSet('own',this.value)")+'</div></div>'
      +'<div style="font-size:11px;color:var(--text3);margin-top:6px">Поправка считается по площади поверхностей нового размера к размеру аналога. Цена для проверки по умолчанию: розница аналога × поправка.</div></div>';
    // материалы
    h+='<div class="card" style="padding:12px 14px;margin-bottom:10px"><div style="font-weight:600">2. Материалы</div><div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;margin-top:6px">'
      +[["norms","по нормам модели"],["share","доля от розничной цены"],["analog","по аналогу × поправка"],["lines","списком из ЭСФ"]].map(function(o){return'<label style="cursor:pointer"><input type="radio" name="sbc-mm" value="'+o[0]+'"'+(S.matMode===o[0]?" checked":"")+((o[0]==="analog"||o[0]==="norms")&&!S.prod?" disabled":"")+(o[0]==="norms"&&S.prod&&!normsOf()?" disabled":"")+' onchange="sbcSet(\'mm\',this.value)"> '+o[1]+'</label>'}).join("")+'</div>';
    if(S.prod&&typeof window.erpNormsOpen==="function"){var ng=normsOf();h+='<div style="font-size:12px;margin-top:6px;color:var(--text3)">'+(ng?'Нормы модели: строк '+ng.lines.length+', '+tg(ng.total)+' ₸ на 1 изделие'+(ng.missing?', без цены '+ng.missing:'')+'. ':'У этой модели норм материалов пока нет. ')+'<a href="#" onclick="sbcNorms();return false">✏ '+(ng?'Нормы модели':'Завести нормы')+'</a></div>'}
    if(S.matMode==="norms"){var ng2=normsOf();h+='<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px"><tbody>'+(ng2?ng2.lines.map(function(l){return'<tr style="border-top:1px solid var(--border)"><td style="padding:4px">'+esc(l.name)+'<div style="font-size:11px;color:var(--text3)">'+esc(l.psrc)+'</div></td><td style="padding:4px;white-space:nowrap">'+fmtIn(l.qty)+' '+esc(l.unit||"")+' × '+(l.price!=null?tg(l.price):'—')+'</td><td style="padding:4px;text-align:right;font-family:monospace">'+(l.sum!=null?tg(l.sum):'—')+'</td></tr>'}).join(""):"")+'</tbody></table>'
        +(S.coef!==1?'<div style="font-size:12px;margin-top:4px">Нормы — на размер каталога, для нового размера × '+fmtIn(S.coef)+' = '+tg(ng2?ng2.total*S.coef:0)+' ₸</div>':'')
        +'<div style="display:flex;gap:8px;align-items:center;margin-top:6px;font-size:12.5px">Ещё на то, чего нет в нормах (клей, фурнитура, упаковка) '+inp("sbc-ep",fmtIn(S.extraPct),56,"sbcSet('ep',this.value)")+' % от розничной цены</div>'}
    else if(S.matMode!=="lines")h+='<div style="display:flex;gap:8px;align-items:center;margin-top:6px;font-size:12.5px">Доля материалов '+inp("sbc-ms",fmtIn(S.matShare),60,"sbcSet('ms',this.value)")+' % '+(S.matMode==="analog"&&S.prod?'от розницы аналога '+tg(S.prod.price_retail)+' × '+fmtIn(S.coef):'от розничной цены')+'</div>';
    else{h+='<div style="position:relative;margin-top:8px"><input class="form-input" id="sbc-mq" style="width:100%" placeholder="материал из ЭСФ: МДФ 18, шпон дуб, ткань…" oninput="sbcFindMat(this.value)" autocomplete="off"><div id="sbc-mfound" style="position:absolute;z-index:30;left:0;right:0;top:100%;background:var(--bg2,#fff);border:1px solid var(--border);border-radius:6px;max-height:280px;overflow:auto;display:none"></div></div>';
      h+='<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px"><tbody>'+(S.mats.length?S.mats.map(function(m,i){return'<tr style="border-top:1px solid var(--border)"><td style="padding:4px">'+esc(m.name)+(m.sup?'<div style="font-size:11px;color:var(--text3)">'+esc(m.sup)+(m.date?', '+esc(m.date.split("-").reverse().join(".")):"")+'</div>':'')+'</td><td style="padding:4px;white-space:nowrap">'+inp("sbc-mq"+i,fmtIn(num(m.qty)),60,"sbcMat("+i+",'qty',this.value)")+' × '+inp("sbc-mp"+i,tg(num(m.price)),90,"sbcMat("+i+",'price',this.value)")+'</td><td style="padding:4px;text-align:right;font-family:monospace" id="sbc-ms'+i+'">'+tg(num(m.qty)*num(m.price))+'</td><td><a href="#" onclick="sbcMat('+i+',\'del\');return false">✕</a></td></tr>'}).join(""):'<tr><td style="color:var(--text3);padding:4px">Добавьте материалы поиском выше. Количество — сколько уходит на 1 изделие (листы, м², м, шт.).</td></tr>')+'</tbody></table>'
        +'<div style="display:flex;gap:8px;align-items:center;margin-top:6px;font-size:12.5px">Ещё на мелочи (клей, фурнитура, упаковка) '+inp("sbc-ep",fmtIn(S.extraPct),56,"sbcSet('ep',this.value)")+' % от розничной цены</div>'}
    h+='</div>';
    // сдельная
    var cands=S.prod?rateCands(S.prod.name):[];
    h+='<div class="card" style="padding:12px 14px;margin-bottom:10px"><div style="font-weight:600">3. Сдельная по этапам '+esc(S.tech)+'</div>'
      +(modelRates()?'<div style="font-size:12px;margin-top:6px;color:var(--green,#2a7)">Фикс. суммы этапов — по расценкам Дархана (файл 02.12) для этой модели. Пустые этапы можно взять у другого изделия ниже.</div>':'')+'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:12.5px;margin-top:6px">Фикс. расценки взять у: <input class="form-input" list="sbc-rl" style="width:300px" value="'+esc(S.rateItem)+'" onchange="sbcSet(\'rate\',this.value)" placeholder="изделие с расценками"><datalist id="sbc-rl">'+(cands.length?cands:Object.keys(D.prNames).map(function(k){return D.prNames[k]})).map(function(n){return'<option value="'+esc(n)+'">'}).join("")+'</datalist>'
      +'<label style="cursor:pointer"><input type="checkbox"'+(S.scaleFixed?" checked":"")+' onchange="sbcSet(\'scale\',this.checked)"> × поправка на размер</label></div>'
      +'<table style="width:100%;border-collapse:collapse;font-size:12.5px;margin-top:6px"><tbody>';
    S.stages.forEach(function(s,i){var right="";
      if(s.kind==="pct")right='<span id="sbc-ss'+i+'" style="font-family:monospace"></span>';
      else if(s.kind==="per_m2")right=inp("sbc-m2"+i,fmtIn(num(s.m2)),56,"sbcStage("+i+",'m2',this.value)")+' м² × '+tg(s.val)+' = <span id="sbc-ss'+i+'" style="font-family:monospace"></span>';
      else if(s.kind==="fixed"||s.kind==="unknown")right=s.dup&&!s.hand?'<span style="color:var(--text3);font-size:11px">входит в «'+esc(s.op)+'» выше</span> '+inp("sbc-sv"+i,"",80,"sbcStage("+i+",'sum',this.value)","₸"):inp("sbc-sv"+i,s.hand?tg(num(s.sum)):"",90,"sbcStage("+i+",'sum',this.value)",s.base!=null?tg(s.base*(S.scaleFixed?S.coef:1)):"₸");
      else right='<span style="color:var(--text3);font-size:11px">'+(s.kind==="salary"?"оклад — в накладных цеха":s.kind==="none"?"без оплаты":"внутри процента")+'</span>';
      h+='<tr style="border-top:1px solid var(--border)"><td style="padding:4px">'+esc(s.name)+'<div style="font-size:11px;color:var(--text3)">'+esc(s.txt)+(s.op?' · '+esc(s.op):'')+(s.src&&s.base!=null&&!s.hand?' · по Дархану':'')+(s.kind==="fixed"&&s.base==null&&!s.dup&&!s.hand?' · <span style="color:var(--orange,#c80)">нет расценки</span>':'')+'</div></td><td style="padding:4px;text-align:right;white-space:nowrap">'+right+'</td></tr>'});
    h+='</tbody></table><div style="font-size:11px;color:var(--text3);margin-top:6px">Проценты считаются от розничной цены −'+(100-P.pb)+'%, как в сдельной. Пустая строка с серым числом берёт расценку изделия выше; можно вписать свою сумму.</div></div>';
    // нормативы
    h+='<div class="card" style="padding:12px 14px;margin-bottom:10px"><div style="font-weight:600">⚙ Нормативы</div><div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12.5px;margin-top:6px;align-items:center">'
      +'<span>Накладные цеха '+inp("sbc-poh",P.oh,50,"sbcPar('oh',this.value)")+' % от сдельной</span>'
      +'<span>Офис '+inp("sbc-padm",P.adm,50,"sbcPar('adm',this.value)")+' % от цены</span>'
      +'<span>Сбыт в рознице '+inp("sbc-psell",P.sell,50,"sbcPar('sell',this.value)")+' % от цены</span>'
      +'<span>База % сдельной '+inp("sbc-ppb",P.pb,50,"sbcPar('pb',this.value)")+' % розницы</span>'
      +'<span>Нужная прибыль '+inp("sbc-pt",P.target,50,"sbcPar('target',this.value)")+' %</span>'
      +'<a href="#" onclick="sbcPar(\'reset\');return false">по умолчанию</a></div>'
      +'<div style="font-size:11px;color:var(--text3);margin-top:6px;line-height:1.6">По умолчанию из общего журнала за 12.2025–11.2026: накладные цеха 93,4 млн к ЗП производства 254,1 млн (≈37%), административные расходы 210,8 млн к выручке 793,3 млн (≈27%), коммерческие 47,7 млн (≈6%; считаются только в рознице, у дилера своих салонов нет). Доли материалов по видам — из «Осн отчет 2025» (материалы к выручке с наценкой дилеров). Изменения хранятся только в этом браузере.</div></div>';
    h+='</div>';
    // правая колонка
    h+='<div style="flex:1 1 400px;min-width:320px;position:sticky;top:8px"><div id="sbc-result"></div></div></div>';
    body.innerHTML=h;window.sbcCalc()};

  window.sbcCalc=function(){var el=document.getElementById("sbc-result");if(!el||!S||!D)return;var M=model(),R=S.price,q=Math.max(1,num(S.qty)||1);
    S.stages.forEach(function(s,i){var e=document.getElementById("sbc-ss"+i);if(!e)return;if(s.kind==="pct")e.textContent=R?tg(s.val/100*M.pb*R)+" ₸":"от цены";else e.textContent=tg(s.calc)});
    S.mats.forEach(function(m,i){var e=document.getElementById("sbc-ms"+i);if(e)e.textContent=tg(num(m.qty)*num(m.price))});
    var chs=CHS.concat(S.own>0&&[35,38].indexOf(+S.own)<0?[{k:"own",n:"Розница −"+S.own+"%",d:+S.own,sell:1}]:[]);
    var h='<div class="card" style="padding:12px 14px"><div style="font-weight:600;margin-bottom:6px">Себестоимость и прибыль'+(q>1?' · на 1 шт. (заказ '+q+' шт.)':' · на 1 шт.')+'</div>';
    if(!R){h+='<div style="font-size:12.5px;color:var(--text3)">Впишите розничную цену для проверки или выберите аналог из каталога. Минимальная цена ниже считается и без неё.</div>'}
    else{var rows=chs.map(function(c){var x=atPrice(M,R,c);x.c=c;return x});
      var th=function(t,l){return'<th style="padding:5px 6px;text-align:'+(l?"left":"right")+';font-size:11px;color:var(--text3);border-bottom:2px solid var(--border)">'+t+'</th>'};
      var td=function(v,l,st){return'<td style="padding:5px 6px;text-align:'+(l?"left":"right")+';white-space:nowrap;font-family:'+(l?"inherit":"monospace")+';'+(st||"")+'">'+v+'</td>'};
      var line=function(t,f,st){return'<tr style="border-top:1px solid var(--border)">'+td(t,1,st)+rows.map(function(x){return td(f(x),0,st)}).join("")+'</tr>'};
      h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+th("",1)+rows.map(function(x){return th(esc(x.c.n))}).join("")+'</tr></thead><tbody>'
        +line("Цена",function(x){return tg(x.P)},"font-weight:600")
        +line("Материалы",function(x){return tg(x.mat)})
        +line("Сдельная",function(x){return tg(x.lab)})
        +line("Маржинальный доход",function(x){return'<span style="color:'+(x.md<0?"var(--red)":"inherit")+'">'+tg(x.md)+'</span><div style="font-size:10.5px;color:var(--text3)">'+pc(x.P?x.md/x.P*100:null)+'</div>'},"font-weight:600")
        +line("Накладные цеха",function(x){return tg(x.oh)})
        +line("Офис и сбыт",function(x){return tg(x.adm)})
        +line("Полная себестоимость",function(x){return tg(x.full)})
        +line("Прибыль",function(x){return'<span style="color:'+(x.prof<0?"var(--red)":"var(--green,#2a7)")+'">'+tg(x.prof)+'</span><div style="font-size:10.5px;color:var(--text3)">'+pc(x.P?x.prof/x.P*100:null)+'</div>'},"font-weight:700")
        +'</tbody></table></div>';
      if(q>1){var r0=rows[0];h+='<div style="font-size:12px;margin-top:6px">На весь заказ '+q+' шт. в рознице: цена '+tg(r0.P*q)+' ₸, полная себестоимость '+tg(r0.full*q)+' ₸, прибыль '+tg(r0.prof*q)+' ₸.</div>'}}
    h+='<div style="font-weight:600;margin:12px 0 4px">Минимальная розничная цена за 1 шт.</div><table style="width:100%;border-collapse:collapse;font-size:12.5px"><tbody>';
    var noFix=!(M.mFix+M.lFix);chs.forEach(function(c){var a=noFix?null:minR(M,c,M.target),b=noFix?null:minRvar(M,c);
      h+='<tr style="border-top:1px solid var(--border)"><td style="padding:5px 6px">'+esc(c.n)+'</td><td style="padding:5px 6px;text-align:right;font-family:monospace;font-weight:600">'+(noFix?"—":a?tg(Math.ceil(a/100)*100):"не выйти")+'</td><td style="padding:5px 6px;text-align:right;font-family:monospace;color:var(--text3)">'+(b?tg(Math.ceil(b/100)*100):"—")+'</td></tr>'});
    h+='</tbody></table>'+(noFix?'<div style="font-size:12px;color:var(--text3);margin-top:4px">Сейчас все расходы взяты долей от цены, поэтому минимальную цену не посчитать: прибыль в процентах одна при любой цене. Выберите аналог из каталога или впишите материалы списком.</div>':'')+'<div style="font-size:11px;color:var(--text3);margin-top:4px;line-height:1.6">Первая колонка — розничная цена, при которой в этом канале остаётся прибыль '+pc(M.target*100)+' после всех расходов. Вторая — ниже неё заказ не покрывает даже материалы и сдельную. Для дилера цена в таблице — розница до скидки.</div>';
    if(S.prod&&R){var cat=+S.prod.price_retail*S.coef,a0=noFix?null:minR(M,CHS[0],M.target);if(a0)h+='<div style="font-size:12.5px;margin-top:8px;padding:8px 10px;background:var(--bg3);border-radius:6px">По прайсу аналога с поправкой на размер — '+tg(cat)+' ₸. '+(cat>=a0?'Это выше минимальной розничной цены на '+pc((cat/a0-1)*100)+'.':'Это ниже минимальной розничной цены на '+pc((1-cat/a0)*100)+'.')+'</div>'}
    var warn=[];if(S.matMode==="share")warn.push("материалы взяты долей от цены — это средняя по виду мебели, а не расчёт по изделию");
    if(S.matMode==="analog")warn.push("материалы взяты по аналогу: доля 2025 года × его розница × поправка");
    if(S.matMode==="norms"){var gw=normsOf();if(gw&&gw.missing)warn.push(gw.missing+" строк норм без цены — они в расчёт не вошли");if(gw&&gw.lines.some(function(l){return l.src==="kto"}))warn.push("в нормах есть черновик КТО: в нём только фасады и боковины");}
    var miss=S.stages.filter(function(s){return s.kind==="fixed"&&s.base==null&&!s.dup&&!s.hand}).length;if(miss)warn.push(miss+" этапов с фикс. оплатой без расценки — впишите сумму или выберите изделие с расценками");
    if(S.stages.some(function(s){return s.kind==="per_m2"&&!num(s.m2)}))warn.push("шпон за м² не вписан");
    if(warn.length)h+='<div style="font-size:11.5px;color:var(--text3);margin-top:8px;line-height:1.6">Учтите: '+warn.join("; ")+'.</div>';
    h+='<div style="display:flex;gap:8px;margin-top:10px"><button class="btn btn-ghost btn-sm" onclick="sbcPrint()">🖨 Печать</button></div></div>';
    el.innerHTML=h};

  window.sbcFind=function(v){var box=document.getElementById("sbc-found");if(!box)return;var w=norm(v).split(" ").filter(Boolean);
    if(!w.length){box.style.display="none";return}
    var a=D.prod.filter(function(p){var n=norm(p.name);return w.every(function(x){return n.indexOf(x)>=0})}).slice(0,20);
    box.innerHTML=a.length?a.map(function(p){return'<div style="padding:6px 10px;cursor:pointer;border-top:1px solid var(--border);font-size:12.5px" onmousedown="sbcPick(\''+p.id+'\')">'+esc(p.name)+' <span style="color:var(--text3)">· '+tg(p.price_retail)+' ₸ · '+esc(p.category||"")+'</span></div>'}).join(""):'<div style="padding:6px 10px;color:var(--text3);font-size:12.5px">не найдено — можно считать без аналога</div>';
    box.style.display="block"};
  window.sbcPick=function(id){var p=D.prod.filter(function(x){return x.id===id})[0];if(!p)return;S.coefHand=false;S.priceHand=false;S.nw={};setProduct(p);window.renderSebest()};
  window.sbcClear=function(){S.prod=null;S.ana={};S.coefHand=false;S.coef=1;S.matMode="share";S.priceHand=true;S.rateItem="";buildStages();window.renderSebest()};
  window.sbcFindMat=function(v){var box=document.getElementById("sbc-mfound");if(!box)return;var w=norm(v).split(" ").filter(Boolean);
    if(!w.length){box.style.display="none";return}
    var a=D.esf.filter(function(m){var n=norm(m.their_name);return w.every(function(x){return n.indexOf(x)>=0})}).sort(function(x,y){return String(y.last_date).localeCompare(String(x.last_date))}).slice(0,20);
    window.__sbcM=a;
    box.innerHTML=a.length?a.map(function(m,i){return'<div style="padding:6px 10px;cursor:pointer;border-top:1px solid var(--border);font-size:12.5px" onmousedown="sbcAddMat('+i+')">'+esc(m.their_name)+' <span style="color:var(--text3)">· '+tg(m.last_price)+' ₸ · '+esc(m.supplier_name||"")+' · '+esc(String(m.last_date||"").split("-").reverse().join("."))+'</span></div>'}).join(""):'<div style="padding:6px 10px;color:var(--text3);font-size:12.5px">в ЭСФ не найдено — добавится строка с ценой вручную</div><div style="padding:6px 10px;cursor:pointer;border-top:1px solid var(--border);font-size:12.5px" onmousedown="sbcAddMat(-1)">➕ «'+esc(v)+'» без цены</div>';
    window.__sbcMq=v;box.style.display="block"};
  window.sbcAddMat=function(i){var m=i>=0?window.__sbcM[i]:null;S.mats.push(m?{name:m.their_name,sup:m.supplier_name,date:m.last_date,price:+m.last_price,qty:1}:{name:window.__sbcMq||"материал",price:0,qty:1});window.renderSebest()};
  window.sbcNorms=function(){if(!S.prod||typeof window.erpNormsOpen!=="function")return;var pid=S.prod.id;
    window.erpNormsOpen(pid,function(){window.erpNormsReady(true).then(function(){if(S.prod&&S.prod.id===pid){var g=normsOf();if(g&&S.matMode!=="lines"){if(S.matMode!=="norms")S.extraPct=0;S.matMode="norms"}else if(!g&&S.matMode==="norms")S.matMode="analog"}window.renderSebest()})})};
  window.sbcMat=function(i,k,v){var m=S.mats[i];if(!m)return;if(k==="del"){S.mats.splice(i,1);window.renderSebest();return}m[k]=num(v);window.sbcCalc()};
  window.sbcStage=function(i,k,v){var s=S.stages[i];if(!s)return;if(k==="m2")s.m2=num(v);else{s.sum=num(v);s.hand=String(v).trim()!==""}window.sbcCalc()};
  window.sbcDim=function(pre,k,v){S.nw[k]=num(v);if(!S.coefHand&&S.prod){S.coef=sizeCoef(S.ana,S.nw);var c=document.getElementById("sbc-coef");if(c)c.value=fmtIn(S.coef);
      if(!S.priceHand){S.price=Math.round((+S.prod.price_retail||0)*S.coef/100)*100;var e=document.getElementById("sbc-price");if(e)e.value=tg(S.price)}}
    S.stages.forEach(function(s,i){if(s.kind==="fixed"&&!s.hand&&s.base!=null){var e=document.getElementById("sbc-sv"+i);if(e)e.placeholder=tg(s.base*(S.scaleFixed?S.coef:1))}});window.sbcCalc()};
  window.sbcSet=function(k,v){
    if(k==="tech"){S.tech=v;if(!S.prod)S.grp=TECH_GR[v]||S.grp;buildStages();if(!S.prod&&S.grp)S.matShare=GR[S.grp].mat;window.renderSebest();return}
    if(k==="grp"){S.grp=v||null;S.matShare=S.grp?GR[S.grp].mat:S.matShare;window.renderSebest();return}
    if(k==="mm"){S.matMode=v;if(v==="lines"&&!S.mats.length)S.extraPct=0;window.renderSebest();return}
    if(k==="rate"){S.rateItem=v;buildStages();window.renderSebest();return}
    if(k==="scale"){S.scaleFixed=!!v;window.renderSebest();return}
    if(k==="coefauto"){S.coefHand=false;S.coef=S.prod?sizeCoef(S.ana,S.nw):1;if(!S.priceHand&&S.prod)S.price=Math.round(S.prod.price_retail*S.coef/100)*100;window.renderSebest();return}
    if(k==="priceauto"){S.priceHand=false;if(S.prod)S.price=Math.round(S.prod.price_retail*S.coef/100)*100;window.renderSebest();return}
    if(k==="coef"){S.coef=num(v)||1;S.coefHand=true;if(!S.priceHand&&S.prod){S.price=Math.round(S.prod.price_retail*S.coef/100)*100;var e=document.getElementById("sbc-price");if(e)e.value=tg(S.price)}}
    else if(k==="price"){S.price=num(v);S.priceHand=true}
    else if(k==="qty")S.qty=num(v)||1;
    else if(k==="own")S.own=num(v);
    else if(k==="ms")S.matShare=num(v);
    else if(k==="ep")S.extraPct=num(v);
    window.sbcCalc()};
  window.sbcPar=function(k,v){var p=params();if(k==="reset")p={oh:DEF.oh,adm:DEF.adm,sell:DEF.sell,pb:DEF.pb,target:DEF.target};else p[k]=num(v);saveParams(p);if(k==="reset"||k==="pb")window.renderSebest();else window.sbcCalc()};
  window.sbcPrint=function(){var el=document.getElementById("sbc-result");if(!el)return;var w=window.open("","_blank");if(!w)return;
    var M=model(),P=params(),t=(S.prod?"Аналог: "+S.prod.name+" (розница "+tg(S.prod.price_retail)+" ₸)":"Без аналога")+(S.nw.L||S.nw.W||S.nw.H?" · новый размер "+[S.nw.L,S.nw.W,S.nw.H].filter(Boolean).join("×")+" мм":"")+" · поправка ×"+fmtIn(S.coef)+" · технология "+S.tech;
    var gp=normsOf(),mats=S.matMode==="norms"&&gp?gp.lines.map(function(l){return esc(l.name)+": "+fmtIn(l.qty)+" "+esc(l.unit||"")+" × "+(l.price!=null?tg(l.price):"—")+" = "+(l.sum!=null?tg(l.sum):"—")}).join("<br>")+(S.coef!==1?"<br>× "+fmtIn(S.coef)+" на новый размер":"")+(S.extraPct?"<br>ещё "+fmtIn(S.extraPct)+"% от цены на мелочи":""):S.matMode==="lines"?S.mats.map(function(m){return esc(m.name)+": "+fmtIn(num(m.qty))+" × "+tg(m.price)+" = "+tg(num(m.qty)*num(m.price))}).join("<br>")+(S.extraPct?"<br>ещё "+fmtIn(S.extraPct)+"% от цены на мелочи":""):(S.matMode==="analog"?"по аналогу: "+fmtIn(S.matShare)+"% × "+tg(S.prod&&S.prod.price_retail)+" × "+fmtIn(S.coef)+" = "+tg(M.mFix):fmtIn(S.matShare)+"% от розничной цены");
    w.document.write('<html><head><meta charset="utf-8"><title>Себестоимость до заказа</title><style>body{font-family:Arial,sans-serif;font-size:12px;margin:20px}td,th{padding:4px 6px;border-bottom:1px solid #ddd}table{border-collapse:collapse}a,button{display:none}</style></head><body><h3>Себестоимость до заказа · '+new Date().toLocaleDateString("ru-RU")+'</h3><div>'+esc(t)+'</div><p><b>Материалы:</b> '+mats+'</p><p><b>Нормативы:</b> накладные цеха '+P.oh+'% от сдельной, офис '+P.adm+'% и сбыт в рознице '+P.sell+'% от цены, база сдельной '+P.pb+'% розницы, нужная прибыль '+P.target+'%.</p>'+el.innerHTML+'</body></html>');
    w.document.close();w.print()};

  window.showFinanceSebest=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";window.renderSebest()};
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceSebest/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}
    if(!(e.target&&e.target.closest&&e.target.closest("#sbc-found,#sbc-q,#sbc-mfound,#sbc-mq"))){["sbc-found","sbc-mfound"].forEach(function(id){var b=document.getElementById(id);if(b)b.style.display="none"})}},true);
  // ── Этап 4 (02.01.2027): блок «🧮 Себестоимость» для бланка / запроса на расчёт и просчёта КТО ──
  // window.erpSebestCalc(opt) → Promise({...}) — считает без вкладки; window.erpSebestBlock(el,opt) — рисует блок.
  // opt: {product_id (основа из каталога), name, qty, size:{L,W,H} мм, tech, project_id, price (цена за 1 шт для проверки)}.
  // Материалы: карта КТО по проекту (материалы+кромка+фурнитура из её итогов) → нормы основы × поправка на размер → доля по виду.
  // Работа: расценки Дархана по основе / этапы технологии, как во вкладке. Дилерам и салонам блок не показывается.
  function sbCanSee(){try{var l=String(window._currentUser||"").toLowerCase();var r=(typeof getCurrentRole==="function"&&getCurrentRole())||{};
    if(r.channel&&/^(dealer_|salon_)/.test(String(r.channel)))return false;if(["director","accountant","darhan","manager"].indexOf(l)>=0)return true;
    var p=r.pages||[];return Array.isArray(p)&&(p.indexOf("tekhprep")>=0||p.indexOf("finance")>=0)}catch(e){return false}}
  window.erpSebestCanSee=sbCanSee;
  function ktoCard(pid){if(!pid)return Promise.resolve(null);var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    return fetch(SUPABASE_URL+"/rest/v1/tp_cards?select=id,num,status,items,totals,updated_at&project_id=eq."+encodeURIComponent(pid)+"&status=neq.cancelled&order=updated_at.desc&limit=1",{headers:H})
      .then(function(r){return r.ok?r.json():[]}).then(function(a){return a&&a[0]||null}).catch(function(){return null})}
  var BLANK_TECH={vit:"T6",shk:"T6",sten:"T6",kom:"T6",kuh:"T6",dr:"T6",kon:"T3",stol:"T3",kro:"T4",soft:"T2"};
  function normOpt(o){o=Object.assign({},o||{});var z=o.size||{};o.size={L:+(z.L||z.w)||0,W:+(z.W||z.d)||0,H:+(z.H||z.h)||0};
    var b=o.blank;if(!o.tech&&b&&b.type){var t=BLANK_TECH[b.type]||null;if(b.type==="soft"){var k=b.fields&&b.fields.softkind&&String(b.fields.softkind.v||"");if(/стул/i.test(k))t="T1"}if(t)o.tech=t}
    if(!o.qty&&b&&b.qty)o.qty=+b.qty||1;return o}
  var SB_CACHE={};
  window.erpSebestCalc=function(opt){opt=normOpt(opt);var ck=JSON.stringify([opt.product_id,opt.name,opt.qty,opt.size,opt.tech,opt.project_id,opt.price]);var hit=SB_CACHE[ck];if(hit&&Date.now()-hit.t<60000)return hit.p;
    var pr=window.__erpSebestCalc0(opt);SB_CACHE[ck]={t:Date.now(),p:pr};pr.catch(function(){delete SB_CACHE[ck]});return pr};
  window.__erpSebestCalc0=function(opt){
    return Promise.all([load(),ktoCard(opt.project_id)]).then(function(a){var card=a[1],keep=S,res;
      try{S=newState();var p=opt.product_id?D.prod.filter(function(x){return x.id===opt.product_id})[0]:null;
        S.coefHand=false;S.priceHand=!!opt.price;S.price=+opt.price||0;S.nw={L:+(opt.size&&opt.size.L)||0,W:+(opt.size&&opt.size.W)||0,H:+(opt.size&&opt.size.H)||0};
        if(opt.tech)S.tech=opt.tech;
        if(p){setProduct(p);if(opt.tech&&opt.tech!==S.tech){S.tech=opt.tech;buildStages()}}else{S.name=opt.name||"";S.grp=TECH_GR[S.tech]||"korpus";S.matShare=S.grp?GR[S.grp].mat:0;buildStages()}
        var src="",units=0,cardMat=null;
        if(card&&card.totals&&+card.totals.cost>0){(card.items||[]).forEach(function(it){units+=+it.qty||1});units=units||1;
          cardMat=Math.max(0,(+card.totals.cost||0)-(+card.totals.wages||0));}
        if(cardMat!=null&&(card.items||[]).length<=1){S.matMode="lines";S.mats=[{name:"По карте КТО "+(card.num||""),price:cardMat/units,qty:1}];S.extraPct=0;src="карта КТО "+(card.num||"")}
        else if(S.matMode==="norms")src="нормы модели"+(S.coef!==1?" × "+fmtIn(S.coef):"");
        else if(S.matMode==="analog")src="доля материалов аналога × "+fmtIn(S.coef);
        else src="доля материалов по виду мебели";
        var cw=card&&(card.items||[]).length<=1&&+card.totals.wages>0?(+card.totals.wages)/(units||1):0,labSrc="расценки "+(p&&D.mr&&D.mr[p.id]?"Дархана по основе":"по этапам "+S.tech);
        if(cw&&(!p||!(D.mr&&D.mr[p.id]))){S.stages=[{name:"Работа по карте КТО",kind:"fixed",val:0,txt:"",op:"",sum:cw,m2:0,hand:true,dup:false}];labSrc="карта КТО "+(card.num||"")}
        var M=model(),R=S.price||(p?Math.round((+p.price_retail||0)*S.coef/100)*100:0);
        var rows=CHS.map(function(c){var x=R?atPrice(M,R,c):null,noFix=!(M.mFix+M.lFix);return{k:c.k,n:c.n,price:x?x.P:null,full:x?x.full:null,prof:x?x.prof:null,
          profPct:x&&x.P?x.prof/x.P*100:null,minRetail:noFix?null:minR(M,c,M.target)}});
        var lab=M.lFix+M.lPct*M.pb*(R||0),mat=M.mFix+M.mPct*(R||0);
        var warn=[];if(S.matMode==="share"||S.matMode==="analog")warn.push("нет карты КТО и норм модели — материалы взяты долей");
        if(card&&(card.items||[]).length>1)warn.push("в карте КТО "+card.items.length+" изделий — материалы карты не делятся по изделиям, взяты по основе");
        var miss=S.stages.filter(function(s){return s.kind==="fixed"&&s.base==null&&!s.dup&&!s.hand}).length;if(miss)warn.push(miss+" этапов без расценки");if(!R)warn.push("цены ещё нет — видна только минимальная розница");
        var gn=S.matMode==="norms"&&typeof window.erpNormsGet==="function"&&p?window.erpNormsGet(p.id):null;if(gn&&gn.missing)warn.push("в нормах "+gn.missing+" строк без цены");
        res={product:p?{id:p.id,name:p.name,price_retail:+p.price_retail||0}:null,tech:S.tech,coef:S.coef,price:R,qty:+opt.qty||1,matSrc:src,labSrc:labSrc,card:card?{id:card.id,num:card.num,status:card.status}:null,
          mat:mat,lab:lab,oh:lab*M.oh,rows:rows,target:M.target*100,warn:warn};
      }finally{S=keep}
      return res})};
  window.erpSebestBlock=function(el,opt){if(!el)return;if(!sbCanSee()){el.innerHTML="";el.style.display="none";return}
    var tok=(el.__sbTok||0)+1;el.__sbTok=tok;el.style.display="";if(!el.__sbHtml)el.innerHTML='<div style="font-size:12px;color:var(--text3)">🧮 Считаю себестоимость…</div>';else el.innerHTML=el.__sbHtml;
    window.erpSebestCalc(opt).then(function(r){if(el.__sbTok!==tok)return;var q=r.qty||1;
      var h='<div style="border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:12.5px"><div style="display:flex;gap:8px;align-items:center"><b>🧮 Себестоимость</b><span style="color:var(--text3);font-size:11.5px">'+esc(r.product?"основа "+r.product.name:"без основы из каталога")+' · '+esc(r.tech)+(r.coef!==1?' · размер ×'+fmtIn(r.coef):'')+'</span><span style="flex:1"></span>'
        +(typeof window.sbcOpenWith==="function"&&document.getElementById("finance-sebest")?'<a href="#" onclick="sbcOpenWith(window.__sbLastOpt);return false">Открыть в калькуляторе</a>':'')+'</div>';
      h+='<div style="margin-top:4px">На 1 шт: материалы '+tg(r.mat)+' ₸ <span style="color:var(--text3)">('+esc(r.matSrc)+')</span>, сдельная '+tg(r.lab)+' ₸ <span style="color:var(--text3)">('+esc(r.labSrc)+')</span>, накладные цеха '+tg(r.oh)+' ₸.</div>';
      h+='<table style="width:100%;border-collapse:collapse;margin-top:4px;font-size:12px"><thead><tr style="color:var(--text3);text-align:left"><th style="padding:2px 4px">Канал</th><th style="padding:2px 4px;text-align:right">Цена</th><th style="padding:2px 4px;text-align:right">Полная себест.</th><th style="padding:2px 4px;text-align:right">Прибыль</th><th style="padding:2px 4px;text-align:right">Мин. розница ('+fmtIn(r.target)+'%)</th></tr></thead><tbody>'
        +r.rows.map(function(x){return'<tr style="border-top:1px solid var(--border)"><td style="padding:2px 4px">'+esc(x.n)+'</td><td style="padding:2px 4px;text-align:right">'+tg(x.price)+'</td><td style="padding:2px 4px;text-align:right">'+tg(x.full)+'</td><td style="padding:2px 4px;text-align:right;color:'+(x.prof!=null&&x.prof<0?'var(--red)':'inherit')+'">'+(x.prof!=null?tg(x.prof)+' ('+pc(x.profPct)+')':'—')+'</td><td style="padding:2px 4px;text-align:right">'+tg(x.minRetail)+'</td></tr>'}).join("")+'</tbody></table>';
      if(q>1&&r.rows[0].full!=null)h+='<div style="font-size:11.5px;margin-top:2px">× '+q+' шт: полная себестоимость в рознице '+tg((r.rows[0].full||0)*q)+' ₸.</div>';
      if(r.warn.length)h+='<div style="font-size:11px;color:var(--text3);margin-top:4px">Учтите: '+esc(r.warn.join("; "))+'.</div>';
      h+='<div style="font-size:11px;color:var(--text3);margin-top:2px">Оценка до заказа. Цену утверждает директор.</div></div>';
      window.__sbLastOpt=normOpt(opt);el.__sbHtml=h;el.innerHTML=h},function(e){if(el.__sbTok!==tok)return;el.innerHTML='<div style="font-size:12px;color:var(--red)">Себестоимость не посчиталась: '+esc(e.message)+'</div>'})};
  // открыть вкладку калькулятора с заполненными данными
  window.sbcOpenWith=function(opt){opt=normOpt(opt);if(typeof showPage==="function")showPage("finance");
    setTimeout(function(){var t=[].filter.call(document.querySelectorAll("#finance-tabs .tab"),function(x){return/Себестоимость до заказа/.test(x.textContent)})[0];
      window.showFinanceSebest(t);load().then(function(){var p=opt.product_id?D.prod.filter(function(x){return x.id===opt.product_id})[0]:null;if(!S)S=newState();
        S.coefHand=false;S.priceHand=!!opt.price;S.price=+opt.price||0;S.nw={L:+(opt.size&&opt.size.L)||0,W:+(opt.size&&opt.size.W)||0,H:+(opt.size&&opt.size.H)||0};S.qty=+opt.qty||1;
        if(p)setProduct(p);else{S.prod=null;S.name=opt.name||"";if(opt.tech){S.tech=opt.tech;buildStages()}}
        if(opt.tech&&opt.tech!==S.tech){S.tech=opt.tech;buildStages()}window.renderSebest()})},300)};
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rsb)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rsb=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
