/* Финансы → «💸 Скидки и брак» (31.12.2026). Сколько выручки теряется на скидках, распродаже, бесплатных отгрузках,
   гарантийных реставрациях и возвратах.
   Скидки по видам — из цепочки «Цена по прайсу» в позициях заказов (пишется только в позициях, заведённых в ERP с декабря 2026),
   по месяцу заказа: прайс канала с наценками → скидки «Акция», «Распродажа», «Другое»; если цену исправили вручную —
   «Цена изменена вручную». Почти даром — реализации дешевле 10% розничного прайса каталога (без услуг). Гарантия —
   реализации реставраций по 0–1 ₸, оценены по средней цене платной реставрации. Возвраты — «Возврат покупателю» в Деньгах.
   Брак — журнал «Брак и возвраты» Рабочего листа. Ничего не пишет в базу. */
(function(){
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var D=null, loading=null, fromYM=null, toYM=null, res=null, open=null;
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return n==null||isNaN(n)?"—":Math.round(n).toLocaleString("ru-RU")}
  function mln(n){if(n==null||isNaN(n))return"—";return (n<0?"−":"")+(Math.round(Math.abs(n)/1e4)/100).toFixed(2).replace(".",",")+" млн"}
  function pc(n){return n==null||!isFinite(n)?"—":(Math.round(n*10)/10).toFixed(1).replace(".",",")+"%"}
  function ymL(ym){var p=String(ym).split("-");return MN[+p[1]-1]+" "+p[0]}
  function ymS(ym){var p=String(ym).split("-");return MN[+p[1]-1].slice(0,3)+" "+p[0].slice(2)}
  function curYM(){var d=new Date;return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")}
  function isoOf(s){s=String(s||"");if(/^\d{4}-\d\d-\d\d/.test(s))return s.slice(0,10);var m=s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})/);if(!m)return null;var y=m[3].length===2?"20"+m[3]:m[3];return y+"-"+m[2].padStart(2,"0")+"-"+m[1].padStart(2,"0")}
  function norm(x){return String(x||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
  function num(s){var t=String(s||"").replace(/[\s\u00a0\u202f]/g,"").replace(",",".");var v=parseFloat(t);return isNaN(v)?null:v}
  var CH={salon_armada:"Салон Армада",salon_nazarbayeva:"Салон Назарбаева",office:"Офис"};
  function chName(c){c=String(c||"");if(CH[c])return CH[c];if(/^dealer_/.test(c))return"Дилер "+({astana:"Астана",aktau:"Актау",shymkent:"Шымкент",atyrau:"Атырау",aktobe:"Актобе"}[c.slice(7)]||c.slice(7));return c||"—"}
  function chGrp(c){c=String(c||"");return/^salon/.test(c)?"Салоны":/^dealer/.test(c)?"Дилеры":"Офис и прочие"}

  // разбор цепочки «Цена по прайсу»
  function parseChain(s,qty,price){
    s=String(s||"").replace(/Итого по заказу.*$/,"");var parts=s.split("→");if(!parts.length)return null;
    var base=num((parts[0].match(/[\d][\d\s\u00a0\u202f]*/)||[])[0]);if(!base)return null;
    var cur=base,mk=0,disc={};qty=+qty||1;
    for(var i=1;i<parts.length;i++){var p=parts[i];if(/\(база\)/.test(p))continue;
      var m=p.match(/([+−\-])\s*(₸\s*)?([\d][\d\s\u00a0\u202f.,]*)\s*(%)?\s*(на всю позицию\s*)?(посл\.\s*)?(наценка|скидка)\s*(?:\(([^)]*)\))?/);if(!m)continue;
      var v=num(m[3]);if(v==null)continue;var d=m[4]?cur*v/100:(m[5]?v/qty:v);
      if(m[7]==="наценка"){cur+=d;mk+=d}else{cur-=d;var t=(m[8]||"Другое").trim();t=/^акци/i.test(t)?"Акция":/^распрод/i.test(t)?"Распродажа":"Другое";disc[t]=(disc[t]||0)+d}}
    var list=(base+mk)*qty,fact=(+price||0)*qty,tot=Math.max(0,list-fact),sum=0;if(tot<=Math.max(5,list*0.001))tot=0;Object.keys(disc).forEach(function(k){sum+=disc[k]});
    var out={};if(tot>0){if(sum>0)Object.keys(disc).forEach(function(k){out[k]=tot*disc[k]/sum});else out["Цена изменена вручную"]=tot}
    return{list:list,fact:fact,disc:out,tot:tot};
  }
  window.erpParsePriceChain=parseChain;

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
      pages("realizations","select=id,acc_date,doc_date,order_num,customer,counterparty_id,name,qty,revenue&acc_date=gte.2025-12-01&order=acc_date.asc,id.asc"),
      pages("orders","select=num,channel,acc_date,deletion_mark,archived&acc_date=gte.2025-12-01&order=acc_date.asc"),
      pages("order_items","select=id,order_num,name,qty,price,attributes&created_at=gte.2026-09-01&order=id.asc").then(function(a){return(a||[]).filter(function(x){return x.attributes&&x.attributes["Цена по прайсу"]})}),
      pages("products","select=name,price_retail,updated_at&price_retail=gt.0&order=name.asc"),
      soft(pages("money_tx","select=id,acc_date,date,amount,description,counterparty,order_num&flow=eq.expense&category=eq.cust_return&acc_date=gte.2025-12-01&order=acc_date.asc")),
      soft(get("erp_defects?select=*&order=fact_date.asc&limit=1000")),
      soft(get("counterparties?select=id,name,kind,merged_into&limit=5000"))
    ]).then(function(a){
      var seen={};var pr={},pu={};(a[3]||[]).forEach(function(p){var k=norm(p.name);if(!k)return;var u=String(p.updated_at||"");if(!pr[k]||u>pu[k]){pr[k]=p;pu[k]=u}});
      var ord={};(a[1]||[]).forEach(function(o){if(o.deletion_mark||o.archived)return;var d=isoOf(o.acc_date);if(!d)return;if(!ord[o.num]||d>ord[o.num].d)ord[o.num]={d:d,ch:o.channel}});
      var cps={};(a[6]||[]).forEach(function(c){cps[c.id]=c});
      D={r:(a[0]||[]).filter(function(x){if(seen[x.id])return false;seen[x.id]=1;return true}),ord:ord,it:a[2]||[],pr:pr,ret:(a[4]||[]).filter(function(x){return!x.deletion_mark}),def:a[5],cps:cps};
      loading=null;res=null;
    },function(e){loading=null;throw e});
    return loading;
  }

  var SVC=/упаковк|доставк|монтаж|подъем|ножк|полочк|ручк|услуг/,REST=/реставр|рестовр|гарант/;
  function months(){var ms={};D.r.forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(d)ms[d.slice(0,7)]=1});var a=Object.keys(ms).sort();return a.length?a:[curYM()]}
  function custOf(x){var c=x.counterparty_id!=null?D.cps[x.counterparty_id]:null;while(c&&c.merged_into&&D.cps[c.merged_into]&&D.cps[c.merged_into]!==c)c=D.cps[c.merged_into];return c?c.name:(String(x.customer||"").trim()||"—")}

  function compute(){
    var ms=months();if(!fromYM)fromYM=ms[0];if(!toYM)toYM=ms[ms.length-1];
    var inP=function(ym){return ym>=fromYM&&ym<=toYM};
    var byM={},add=function(ym,k,v){var o=byM[ym]||(byM[ym]={});o[k]=(o[k]||0)+v};
    // 1. скидки по цепочке
    var TY=["Акция","Распродажа","Другое","Цена изменена вручную"],disc={tot:0,list:0,lines:0,byT:{},byCh:{},rows:[]},chainMs={};
    D.it.forEach(function(it){var o=D.ord[it.order_num];if(!o)return;var ym=o.d.slice(0,7);chainMs[ym]=1;if(!inP(ym))return;
      var c=parseChain((it.attributes||{})["Цена по прайсу"],it.qty,it.price);if(!c)return;disc.list+=c.list;disc.lines++;
      var ch=chName(o.ch),g=disc.byCh[ch]||(disc.byCh[ch]={name:ch,grp:chGrp(o.ch),list:0,tot:0,byT:{}});g.list+=c.list;
      Object.keys(c.disc).forEach(function(t){var v=c.disc[t];disc.tot+=v;disc.byT[t]=(disc.byT[t]||0)+v;g.tot+=v;g.byT[t]=(g.byT[t]||0)+v;add(ym,"d_"+t,v)});
      if(c.tot>0)disc.rows.push({ym:ym,ch:ch,order:it.order_num,name:it.name,qty:it.qty,list:c.list,fact:c.fact,disc:c.disc})});
    var chainFrom=Object.keys(chainMs).sort()[0]||null;
    // 2. почти даром, гарантия, платные реставрации
    var free={tot:0,n:0,rows:[]},war={n:0,q:0,rows:[]},paidR={rev:0,q:0};
    D.r.forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(!d)return;var ym=d.slice(0,7),n=norm(x.name),rev=+x.revenue||0,q=+x.qty||0;
      if(REST.test(n)){if(rev<=1){if(inP(ym)){war.n++;war.q+=q||1;war.rows.push({ym:ym,d:d,name:x.name,q:q,cust:custOf(x)})}}else{paidR.rev+=rev;paidR.q+=q||1}return}
      if(SVC.test(n)||!inP(ym))return;var p=D.pr[n];if(!p||q<=0)return;var rv=(+p.price_retail)*q;
      if(rev<0.1*rv){free.tot+=rv-rev;free.n++;free.rows.push({ym:ym,d:d,name:x.name,q:q,rev:rev,rv:rv,cust:custOf(x)});add(ym,"free",rv-rev)}});
    var avgR=paidR.q?paidR.rev/paidR.q:0;war.est=war.q*avgR;war.avg=avgR;war.rows.forEach(function(r){add(r.ym,"war",(r.q||1)*avgR)});
    // 3. возвраты
    var ret={tot:0,rows:[]};(D.ret||[]).forEach(function(t){var d=isoOf(t.acc_date||t.date);if(!d)return;var ym=d.slice(0,7);if(!inP(ym))return;var a=+t.amount||0;ret.tot+=a;ret.rows.push({d:d,a:a,txt:String(t.counterparty||"").trim()+(t.description?" · "+t.description:"")});add(ym,"ret",a)});ret.rows.sort(function(x,y){return x.d<y.d?-1:1});
    // 4. брак
    var def={n:0,tot:0,rows:[],on:D.def!=null};(D.def||[]).forEach(function(x){var d=isoOf(x.fact_date||x.created_at);if(!d||!inP(d.slice(0,7)))return;def.n++;var a=+x.decision_amount||0;def.tot+=a;def.rows.push(x);add(d.slice(0,7),"def",a)});
    // выручка периода
    var rev=0;D.r.forEach(function(x){var d=isoOf(x.acc_date||x.doc_date);if(d&&inP(d.slice(0,7)))rev+=+x.revenue||0});
    disc.rows.sort(function(a,b){return(b.list-b.fact)-(a.list-a.fact)});free.rows.sort(function(a,b){return(b.rv-b.rev)-(a.rv-a.rev)});
    return{TY:TY,disc:disc,chainFrom:chainFrom,free:free,war:war,ret:ret,def:def,rev:rev,byM:byM,ms:ms.filter(inP)};
  }

  window.renderSkidki=function(force){
    var body=document.getElementById("skidki-body");if(!body)return;
    if(!D||force){body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загрузка заказов, реализаций и возвратов…</div>';
      load(force).then(function(){res=null;window.renderSkidki()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e.message)+'</div>'});return}
    if(!res)res=compute();
    var R=res,ms=months(),h="";
    var opt=function(sel){return ms.map(function(m){return'<option value="'+m+'"'+(m===sel?" selected":"")+'>'+ymL(m)+'</option>'}).join("")};
    h+='<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px"><span style="font-size:12px;color:var(--text3)">с</span><select class="form-select" style="width:auto" onchange="skSet(\'from\',this.value)">'+opt(fromYM)+'</select><span style="font-size:12px;color:var(--text3)">по</span><select class="form-select" style="width:auto" onchange="skSet(\'to\',this.value)">'+opt(toYM)+'</select><button class="btn btn-ghost btn-sm" onclick="skSet(\'all\')">Весь период</button><button class="btn btn-ghost btn-sm" onclick="skSet(\'q3\')">Последние 3 мес.</button></div>';
    var total=R.disc.tot+R.free.tot+R.war.est+R.ret.tot+R.def.tot;
    var card=function(t,v,sub,col,key){return'<div class="card" style="padding:12px 14px;min-width:160px;flex:1;cursor:pointer" onclick="skOpen(\''+key+'\')"><div style="font-size:11px;color:var(--text3)">'+t+'</div><div style="font-size:19px;font-weight:700;color:'+(col||"inherit")+'">'+v+'</div><div style="font-size:11px;color:var(--text3)">'+sub+'</div></div>'};
    h+='<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'
      +card("Всего потерь за период",mln(total),pc(R.rev?total/R.rev*100:null)+" выручки "+mln(R.rev),"var(--red)","all")
      +card("Скидки по заказам",mln(R.disc.tot),R.disc.lines+" позиций с цепочкой цен"+(R.chainFrom?", с "+ymS(R.chainFrom):""),"","disc")
      +card("Отгружено почти даром",mln(R.free.tot),R.free.n+" строк, по прайсу","","free")
      +card("Гарантийные реставрации",mln(R.war.est),R.war.n+" строк, "+tg(R.war.q)+" изд. бесплатно","","war")
      +card("Возвраты денег",mln(R.ret.tot),R.ret.rows.length+" платежей","","ret")
      +card("Брак (журнал)",R.def.on?mln(R.def.tot):"—",R.def.on?R.def.n+" записей":"нет доступа","","def")+'</div>';
    var th=function(t,l){return'<th style="padding:7px 8px;text-align:'+(l?"left":"right")+';font-size:11px;color:var(--text3);border-bottom:2px solid var(--border);white-space:nowrap">'+t+'</th>'};
    var td=function(v,l,st){return'<td style="padding:6px 8px;text-align:'+(l?"left":"right")+';white-space:nowrap;'+(st||"")+'">'+v+'</td>'};
    // по месяцам
    var cols=[["d_Акция","Акция"],["d_Распродажа","Распродажа"],["d_Другое","Другие скидки"],["d_Цена изменена вручную","Цена вручную"],["free","Почти даром"],["war","Гарантия"],["ret","Возвраты"],["def","Брак"]];
    cols=cols.filter(function(c){return R.ms.some(function(m){return R.byM[m]&&R.byM[m][c[0]]})});
    h+='<div style="font-weight:600;margin:6px 0">По месяцам</div><div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+th("Месяц",1)+cols.map(function(c){return th(c[1])}).join("")+th("Всего")+'</tr></thead><tbody>';
    R.ms.forEach(function(m){var o=R.byM[m]||{},s=0;h+='<tr style="border-top:1px solid var(--border)">'+td(ymL(m),1)+cols.map(function(c){var v=o[c[0]]||0;s+=v;return td(v?tg(v):"—",0,"font-family:monospace;color:"+(v?"inherit":"var(--text3)"))}).join("")+td(tg(s),0,"font-family:monospace;font-weight:600")+'</tr>'});
    h+='</tbody></table></div>';
    // скидки по каналам
    var chs=Object.keys(R.disc.byCh).map(function(k){return R.disc.byCh[k]}).sort(function(a,b){return b.tot-a.tot});
    if(chs.length){var ty=R.TY.filter(function(t){return R.disc.byT[t]});
      h+='<div style="font-weight:600;margin:16px 0 6px">Скидки по заказам: каналы и виды скидок</div><div class="card" style="padding:0;overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr>'+th("Канал",1)+th("Прайс канала с наценками")+ty.map(function(t){return th(t)}).join("")+th("Всего скидок")+th("% от прайса")+'</tr></thead><tbody>';
      chs.forEach(function(g){h+='<tr style="border-top:1px solid var(--border)">'+td(esc(g.name),1)+td(tg(g.list),0,"font-family:monospace;color:var(--text3)")+ty.map(function(t){return td(g.byT[t]?tg(g.byT[t]):"—",0,"font-family:monospace")}).join("")+td(tg(g.tot),0,"font-family:monospace;font-weight:600")+td(pc(g.list?g.tot/g.list*100:null))+'</tr>'});
      h+='<tr style="border-top:2px solid var(--border);font-weight:700">'+td("Итого",1)+td(tg(R.disc.list),0,"font-family:monospace")+ty.map(function(t){return td(tg(R.disc.byT[t]),0,"font-family:monospace")}).join("")+td(tg(R.disc.tot),0,"font-family:monospace")+td(pc(R.disc.list?R.disc.tot/R.disc.list*100:null))+'</tr></tbody></table></div>'}
    // раскрытие
    var list=function(title,rows,fn,max){max=max||60;return'<div style="font-weight:600;margin:16px 0 6px">'+title+'</div><div class="card" style="padding:8px 12px;font-size:12px;line-height:1.7;max-height:420px;overflow:auto">'+(rows.length?rows.slice(0,max).map(fn).join("")+(rows.length>max?'<div style="color:var(--text3)">и ещё '+(rows.length-max)+' — в Excel</div>':""):'<span style="color:var(--text3)">нет за выбранный период</span>')+'</div>'};
    var dt=function(d){return d.split("-").reverse().join(".")};
    if(open==="disc"||open==="all")h+=list("Самые большие скидки по позициям заказов",R.disc.rows,function(r){return'<div style="display:flex;gap:10px"><span style="width:60px;color:var(--text3)">'+ymS(r.ym)+'</span><span style="width:130px">'+esc(r.ch)+'</span><span style="width:110px;color:var(--text3)">'+esc(r.order)+'</span><span style="flex:1">'+esc(r.name)+' ×'+r.qty+'</span><span style="width:110px;text-align:right">'+tg(r.list-r.fact)+'</span><span style="width:170px;color:var(--text3)">'+esc(Object.keys(r.disc).join(", "))+'</span></div>'});
    if(open==="free"||open==="all")h+=list("Отгружено почти даром (меньше 10% прайса)",R.free.rows,function(r){return'<div style="display:flex;gap:10px"><span style="width:80px;color:var(--text3)">'+dt(r.d)+'</span><span style="width:150px">'+esc(r.cust)+'</span><span style="flex:1">'+esc(r.name)+' ×'+r.q+'</span><span style="width:90px;text-align:right">за '+tg(r.rev)+'</span><span style="width:120px;text-align:right">прайс '+tg(r.rv)+'</span></div>'});
    if(open==="war"||open==="all")h+=list("Реставрации бесплатно (оценка по средней платной реставрации "+tg(R.war.avg)+" ₸ за изделие)",R.war.rows,function(r){return'<div style="display:flex;gap:10px"><span style="width:80px;color:var(--text3)">'+dt(r.d)+'</span><span style="width:150px">'+esc(r.cust)+'</span><span style="flex:1">'+esc(r.name)+' ×'+(r.q||1)+'</span></div>'});
    if(open==="ret"||open==="all")h+=list("Возвраты денег покупателям",R.ret.rows,function(r){return'<div style="display:flex;gap:10px"><span style="width:80px;color:var(--text3)">'+dt(r.d)+'</span><span style="width:110px;text-align:right">'+tg(r.a)+'</span><span style="flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">'+esc(r.txt)+'</span></div>'});
    if(open==="def"||open==="all")h+=list("Брак и возвраты (журнал Рабочего листа)",R.def.rows,function(r){return'<div style="display:flex;gap:10px"><span style="width:80px;color:var(--text3)">'+esc(r.fact_date||"")+'</span><span style="width:110px">'+esc(r.order_num||"")+'</span><span style="flex:1">'+esc(r.item_name||"")+' — '+esc(r.what||"")+'</span><span style="width:120px">'+esc(r.decision||"")+'</span><span style="width:100px;text-align:right">'+tg(r.decision_amount)+'</span></div>'});
    if(!open)h+='<div style="font-size:12px;color:var(--text3);margin-top:8px">Нажмите на карточку вверху — откроется список строк.</div>';
    h+='<div style="font-size:11.5px;color:var(--text3);margin-top:10px;padding:8px 12px;background:var(--bg3);border-radius:6px;line-height:1.7"><b>Откуда цифры.</b> '
      +'Скидки по видам берутся из цепочки «Цена по прайсу» в позициях заказов: она пишется только в заказах, созданных в ERP'+(R.chainFrom?" (первая — "+ymL(R.chainFrom)+")":"")+'. Заказы из 1С вида скидки не хранят, поэтому за ранние месяцы скидки по видам не видны. Для дилеров прайс в цепочке — уже дилерский, поэтому здесь только скидки сверх него (акции и прочие). Месяц — по дате заказа. '
      +'Если цену в позиции поставили вручную без скидки в цепочке — разница идёт в «Цена изменена вручную». '
      +'Почти даром — реализации дешевле 10% розничного прайса каталога (каталог в сегодняшних ценах), кроме упаковки, доставки и реставраций. '
      +'Гарантия — реставрации, отгруженные по 0–1 ₸, оценены по средней цене платной реставрации за изделие. '
      +'Возвраты — деньги, возвращённые покупателям (категория «Возврат покупателю» в Деньгах), в том числе за отменённые заказы. '
      +'Брак — журнал «Брак и возвраты» Рабочего листа, ведётся с конца декабря 2026'+(R.def.on&&!R.def.n?"; записей пока нет":"")+'. Отметка «Распродажа» у изделий пока не ведётся, поэтому распродажа видна только по скидкам с видом «Распродажа».</div>';
    body.innerHTML=h;
  };
  window.skSet=function(k,v){var ms=months();
    if(k==="from"){fromYM=v;if(toYM<fromYM)toYM=fromYM}else if(k==="to"){toYM=v;if(fromYM>toYM)fromYM=toYM}
    else if(k==="all"){fromYM=ms[0];toYM=ms[ms.length-1]}else if(k==="q3"){toYM=ms[ms.length-1];var p=toYM.split("-"),x=+p[0]*12+(+p[1]-1)-2;fromYM=Math.floor(x/12)+"-"+String(x%12+1).padStart(2,"0");if(fromYM<ms[0])fromYM=ms[0]}
    res=null;window.renderSkidki()};
  window.skOpen=function(k){open=open===k?null:k;window.renderSkidki()};

  window.exportSkidkiExcel=function(){
    if(!D){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      if(!res)res=compute();var R=res,wb=XLSX.utils.book_new(),per=ymL(fromYM)+" – "+ymL(toYM);
      var cols=[["d_Акция","Акция"],["d_Распродажа","Распродажа"],["d_Другое","Другие скидки"],["d_Цена изменена вручную","Цена вручную"],["free","Почти даром"],["war","Гарантия (оценка)"],["ret","Возвраты"],["def","Брак"]];
      var a=[["Потери на скидках и браке, "+per],[],["Месяц"].concat(cols.map(function(c){return c[1]}),["Всего"])];
      R.ms.forEach(function(m){var o=R.byM[m]||{},s=0;a.push([ymL(m)].concat(cols.map(function(c){var v=Math.round(o[c[0]]||0);s+=v;return v}),[s]))});
      var w=XLSX.utils.aoa_to_sheet(a);w["!cols"]=[{wch:16}].concat(Array(9).fill({wch:14}));XLSX.utils.book_append_sheet(wb,w,"По месяцам");
      var b=[["Скидки по позициям заказов"],[],["Месяц","Канал","Заказ","Позиция","Кол-во","Прайс с наценками","Цена факт","Скидка","Виды"]];
      R.disc.rows.forEach(function(r){b.push([ymL(r.ym),r.ch,r.order,r.name,r.qty,Math.round(r.list),Math.round(r.fact),Math.round(r.list-r.fact),Object.keys(r.disc).map(function(k){return k+" "+Math.round(r.disc[k])}).join("; ")])});
      var w2=XLSX.utils.aoa_to_sheet(b);w2["!cols"]=[{wch:14},{wch:18},{wch:14},{wch:44},{wch:8},{wch:14},{wch:14},{wch:12},{wch:40}];XLSX.utils.book_append_sheet(wb,w2,"Скидки");
      var c=[["Почти даром и гарантия"],[],["Дата","Покупатель","Наименование","Кол-во","Выручка","Прайс","Вид"]];
      R.free.rows.forEach(function(r){c.push([r.d,r.cust,r.name,r.q,Math.round(r.rev),Math.round(r.rv),"почти даром"])});
      R.war.rows.forEach(function(r){c.push([r.d,r.cust,r.name,r.q,0,Math.round((r.q||1)*R.war.avg),"реставрация бесплатно (оценка)"])});
      var w3=XLSX.utils.aoa_to_sheet(c);w3["!cols"]=[{wch:12},{wch:22},{wch:48},{wch:8},{wch:12},{wch:12},{wch:28}];XLSX.utils.book_append_sheet(wb,w3,"Даром и гарантия");
      var d=[["Возвраты денег покупателям"],[],["Дата","Сумма","Кому / назначение"]];R.ret.rows.forEach(function(r){d.push([r.d,Math.round(r.a),r.txt])});
      var w4=XLSX.utils.aoa_to_sheet(d);w4["!cols"]=[{wch:12},{wch:14},{wch:90}];XLSX.utils.book_append_sheet(wb,w4,"Возвраты");
      XLSX.writeFile(wb,"Скидки_и_брак_"+fromYM+"_"+toYM+".xlsx");
    },function(){alert("Не удалось загрузить Excel")});
  };

  function myDiv(){return document.getElementById("finance-skidki")}
  window.showFinanceSkidki=function(el){
    document.querySelectorAll("#finance-tabs .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    var me=myDiv();if(!me)return;
    Array.prototype.forEach.call(me.parentNode.children,function(c){if(c.id&&/^finance-/.test(c.id)&&c.id!=="finance-tabs"&&c!==me)c.style.display="none"});
    me.style.display="block";window.renderSkidki();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#finance-tabs .tab");if(t&&!/showFinanceSkidki/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
  function wrapTab(){var f=window.showFinanceTab;if(typeof f!=="function"||f.__rsk)return;var w=function(){var me=myDiv();if(me)me.style.display="none";return f.apply(this,arguments)};w.__rsk=true;Object.keys(f).forEach(function(k){w[k]=f[k]});window.showFinanceTab=w}
  wrapTab();window.addEventListener("load",wrapTab);
})();
