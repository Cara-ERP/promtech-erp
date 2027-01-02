/* md-sklad (02.01.2027): «🔔 Мои дела на сегодня» — раздел для кладовщиков.
   Кладовщик материалов (галочка «Кладовщик» = страница mreq_store, сейчас Шолпан): что должно прийти, что выдать,
   материалы ниже минимума, ЭСФ на товар без прихода, инвентаризация ждёт проведения.
   Кладовщик склада ПФ (таблица erp_store_keepers, сейчас Демесинов): что готово к сдаче на склад ПФ, что лежит,
   ПФ ниже минимума, пересчёт ждёт проведения.
   Руководителям (директор, гл. бухгалтер, Дархан — у них сводка) раздел не показывается.
   Только чтение, в базу ничего не пишет. Колокольчик и окно — из index.html / erp-proizvodstvo.js, здесь обёртки. */
(function(){
if(typeof mdWho!=="function"||typeof mdCompute!=="function"||typeof mdLoad!=="function"){console.warn("md-sklad: нет «Моих дел»");return}
var K={user:null,pf:false,pfP:null,pfU:null,mat:null,pfd:null};
function me(){return String(window._currentUser||"").toLowerCase()}
function role(){return window._currentRole||{}}
function outside(){var r=role();return!!(r.channel||r.isManager)}
function pages(){return role().pages||[]}
function E(t){return typeof mdEsc==="function"?mdEsc(t):String(t==null?"":t).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function F(n){return(+n||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function dm(s){if(!s)return"";var p=String(s).slice(0,10).split("-");return p.length===3?p[2]+"."+p[1]:String(s)}
function today(){return typeof mdTodayIso==="function"?mdTodayIso():(new Date).toISOString().slice(0,10)}
function days(a,b){try{return Math.round((new Date(b+"T00:00:00Z")-new Date(a+"T00:00:00Z"))/864e5)}catch(e){return null}}

/* кто кладовщик склада ПФ — спрашиваем базу один раз на вход */
function pfCheck(){
  var u=me();if(!u||K.user===u)return Promise.resolve();
  if(K.pfP&&K.pfU===u)return K.pfP;
  K.pfU=u;
  K.pfP=fetch(SUPABASE_URL+"/rest/v1/rpc/erp_pf_store",{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify({p_login:u})})
    .then(function(r){return r.ok?r.json():false}).catch(function(){return false})
    .then(function(v){K.pfP=null;if(me()!==u)return;K.user=u;K.pf=v===true;K.mat=null;K.pfd=null;
      try{if(K.pf&&MD.at&&MD.user===u&&typeof mdRefresh==="function")mdRefresh(false);else mdBell()}catch(e){}});
  return K.pfP;
}
/* у руководителей сводка по производству, раздел кладовщика им не нужен */
var BOSS=["director","accountant","darhan"];

var oWho=mdWho;
window.mdWho=function(){
  var w=oWho.apply(this,arguments);if(!w||outside())return w;
  if(K.user!==me())pfCheck();
  var chief=w.boss||BOSS.indexOf(me())>=0;
  w.sklad=!chief&&pages().indexOf("mreq_store")>=0;
  w.pfKeeper=!chief&&K.user===me()&&K.pf;
  w.storeOnly=(w.sklad||w.pfKeeper)&&!w.kto&&!w.prod;
  if(w.sklad||w.pfKeeper)w.any=true;
  return w;
};

async function all(table,q){if(typeof sbFetchPagesFast==="function")return await sbFetchPagesFast(table,q,1e3,{offset:true})||[];return await sbFetch(table,q)||[]}
async function matLoad(){
  var D={reqs:[],low:[],esf:[],inv:[],err:""};
  var tasks=[
    sbFetch("material_requests","select=id,material_name,qty,unit,status,urgent,need_by,order_num,requested_by,supplier,ordered_at,received_at,created_at&status=in.(in_purchase,ordered,received)&order=created_at.asc&limit=1000").then(function(r){D.reqs=r||[]}),
    sbFetch("warehouse","select=id,name,unit,qty,min_qty,warehouse_id&min_qty=gt.0&order=name&limit=2000").then(function(r){D.low=(r||[]).filter(function(x){return(+x.qty||0)<(+x.min_qty||0)})}),
    sbFetch("wh_documents","select=id,num,date,source_id&type=eq.inventory&status=eq.draft&source_kind=eq.store_inv&order=id&limit=20").then(function(r){D.inv=r||[]}).catch(function(){}),
    esfLoad().then(function(r){D.esf=r}).catch(function(){})
  ];
  try{await Promise.all(tasks)}catch(e){D.err=String(e&&e.message||e)}
  K.mat=D;
}
/* ЭСФ на товар (с даты начала сверки склада), к которой нет проведённого прихода — как в сверке у бухгалтера */
async function esfLoad(){
  var p=await sbFetch("erp_tech_params","select=key,value&key=in.(esf_check_from)")||[];
  var v=String((p[0]||{}).value||"").replace(/\D/g,"");if(v.length!==8)return[];
  var from=v.slice(0,4)+"-"+v.slice(4,6)+"-"+v.slice(6,8);
  var inv=(await sbFetch("incoming_invoices","select=id,num,date,supplier_name,status,total_with_nds&invoice_type=eq.goods&date=gte."+from+"&order=date.asc&limit=300")||[])
    .filter(function(x){return["CANCELLED","CANCELED","REVOKED"].indexOf(String(x.status||""))<0});
  if(!inv.length)return[];
  var ids=inv.map(function(x){return x.id}),got={};
  for(var i=0;i<ids.length;i+=60){var part=ids.slice(i,i+60).join(",");
    var d=await sbFetch("wh_documents","select=esf_id,source_kind,source_id&type=eq.receipt&status=eq.done&or=(esf_id.in.("+part+"),and(source_kind.eq.esf,source_id.in.("+part+")))")||[];
    d.forEach(function(x){if(x.esf_id)got[x.esf_id]=1;if(x.source_kind==="esf"&&x.source_id)got[x.source_id]=1})}
  return inv.filter(function(x){return!got[x.id]});
}
async function pfLoad(w){
  var D={items:[],moves:[],cnt:[],err:""};
  var t=[all("erp_pf_items","select=id,name,unit,min_qty,max_qty,active,supplier_site&active=is.true&order=name").then(function(r){D.items=r}),
    all("erp_pf_moves","select=id,item_id,kind,qty,order_num,item_idx,at&cancelled_at=is.null&order=id").then(function(r){D.moves=r}),
    sbFetch("erp_pf_counts","select=id&status=eq.draft&limit=1000").then(function(r){D.cnt=r||[]}).catch(function(){})];
  if(w.storeOnly){ /* кладовщик ПФ без своего участка: рабочий лист и технологии берём сами */
    if(typeof pwbLoadSheet==="function")t.push(Promise.resolve(pwbLoadSheet()).catch(function(){}));
    if(typeof ptLoad==="function")t.push(Promise.resolve(ptLoad()).catch(function(){}));
    if(typeof ordersData!=="undefined"&&!ordersData.length&&typeof loadOrdersFromDB==="function")t.push(Promise.resolve(loadOrdersFromDB()).catch(function(){}));
  }
  try{await Promise.all(t)}catch(e){D.err=String(e&&e.message||e)}
  K.pfd=D;
}

var oLoad=mdLoad;
window.mdLoad=async function(){
  var w=mdWho(),t=[];
  if(K.user!==me())await pfCheck();w=mdWho();
  if(!w.storeOnly)t.push(oLoad.apply(this,arguments));
  if(w.sklad)t.push(matLoad().catch(function(e){console.warn("Мои дела, склад:",e)}));
  if(w.pfKeeper)t.push(pfLoad(w).catch(function(e){console.warn("Мои дела, склад ПФ:",e)}));
  await Promise.all(t);
};

/* ---------- разделы ---------- */
function sec(id,icon,title,items,o){var s=Object.assign({ks:true,id:id,icon:icon,title:title,items:items,keys:items.map(function(x){return x.k}),count:true},o||{});return s}
function reqLine(r){return{k:"mr"+r.id,t:(r.urgent?"🔥 ":"")+(r.material_name||"материал")+" — "+F(r.qty)+" "+(r.unit||""),
  n:[r.order_num?"заказ "+r.order_num:"",r.requested_by?"заявил "+r.requested_by:"",r.supplier?"поставщик "+r.supplier:"",r.need_by?"нужно к "+dm(r.need_by):""].filter(Boolean).join(" · "),
  late:!!r.need_by&&r.need_by<today()}}
function matSecs(){
  var D=K.mat,out=[];if(!D)return out;var td=today();
  var ord=D.reqs.filter(function(r){return r.status==="ordered"}),inp=D.reqs.filter(function(r){return r.status==="in_purchase"});
  var rec=D.reqs.filter(function(r){return r.status==="received"});
  var byNeed=function(a,b){return String(a.need_by||"9999").localeCompare(String(b.need_by||"9999"))||(b.urgent?1:0)-(a.urgent?1:0)};
  ord.sort(byNeed);rec.sort(byNeed);
  var a=ord.map(reqLine);
  out.push(sec("k-recv","📥","Должны прийти на склад — заказано у поставщика",a,{warn:a.some(function(x){return x.late}),open:"store",
    hint:inp.length?"ещё в закупке у снабжения: "+inp.length+(inp.some(function(r){return r.urgent})?" (есть срочные)":""):""}));
  var b=rec.map(function(r){var x=reqLine(r);if(r.received_at)x.n=("пришло "+dm(r.received_at)+(x.n?" · "+x.n:""));return x});
  out.push(sec("k-issue","📤","Пришло на склад — выдать",b,{warn:b.some(function(x){return x.late}),open:"store"}));
  var c=D.low.map(function(m){return{k:"wh"+m.id,t:(m.name||"материал"),n:"есть "+F(m.qty)+" "+(m.unit||"")+", минимум "+F(m.min_qty)}});
  out.push(sec("k-low","⬇","Материалы ниже минимума",c,{open:"warehouse",hint:c.length?"":"минимум задан у материалов в разделе «Склад»"}));
  if(D.esf.length){var e=D.esf.map(function(x){return{k:"esf"+x.id,t:(x.supplier_name||"поставщик")+" · ЭСФ "+(x.num||""),n:"от "+dm(x.date)+(x.date?" · "+days(x.date,td)+" дн. назад":"")}});
    out.push(sec("k-esf","🧾","Пришла ЭСФ на товар, а прихода на склад нет",e,{open:"receipts",hint:"проверьте, приняли ли этот товар; если принят — оформите приход"}))}
  if(D.inv.length){var v=D.inv.map(function(x){return{k:"inv"+x.id,t:"Инвентаризация "+(x.num||""),n:(x.date?"от "+dm(x.date)+" · ":"")+"проводят директор или гл. бухгалтер"}});
    out.push(sec("k-inv","📋","Инвентаризация: подсчёт ждёт проведения",v,{count:false}))}
  return out;
}
function same(a,b){return String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase()}
function pfSigned(m){return m.kind==="in"?+m.qty:m.kind==="out"?-m.qty:+m.qty}
function pfRoute(r){
  var t=null;try{t=_pt.ok&&typeof ptRowTech==="function"?ptRowTech(r):null}catch(e){}if(!t)return null;
  var list=(_pt.stages||[]).filter(function(s){return s.tech===t.code}).sort(function(a,b){return(+a.seq||0)-(+b.seq||0)});
  var i=list.findIndex(function(s){return s.site==="PF"});if(i<0)return null;
  var before=list.slice(0,i).filter(function(s){return s.site&&s.site!=="KTO"}),after=list.slice(i+1).filter(function(s){return s.site&&s.site!=="KTO"&&s.site!=="PF"});
  if(!before.length||!after.length)return null;var op=function(s){return s.erp_operation||s.name};
  return{supplier:before[before.length-1].site,consumer:after[0].site,beforeOps:before.map(op),afterOps:after.map(op)};
}
function siteName(c){if(!c)return"—";try{return typeof ptSiteShort==="function"?ptSiteShort(c):c}catch(e){return c}}
function pfSecs(){
  var D=K.pfd,out=[];if(!D)return out;
  var mv=D.moves||[],pos={},stock={};
  mv.forEach(function(m){if(m.item_id){stock[m.item_id]=(stock[m.item_id]||0)+pfSigned(m);return}
    var k=m.order_num+"|"+m.item_idx,p=pos[k]||(pos[k]={left:0,ins:[]});p.left+=pfSigned(m);if(m.kind==="in")p.ins.push(m)});
  var send=[],lie=[];
  if(typeof _pt!=="undefined"&&_pt&&_pt.ok&&typeof mdRows==="function"){
    mdRows().forEach(function(r){
      var rt=pfRoute(r);if(!rt)return;var st=r.progress.stages||[],p=pos[r.orderNum+"|"+r.itemIdx]||{left:0,ins:[]};
      var dl=null;try{dl=typeof pwbDaysLeft==="function"?pwbDaysLeft(r):null}catch(e){}
      var nm=r.orderNum+" · №"+(r.itemIdx+1)+" "+((r.item&&r.item.name)||"");
      if(p.left>0){var f=p.ins[0],age=f?Math.floor((Date.now()-new Date(f.at).getTime())/864e5):0;
        lie.push({k:"pfl"+r.itemKey,dl:dl,t:nm+" × "+F(p.left),n:"для: "+siteName(rt.consumer)+(f?" · лежит "+age+" дн.":"")+(dl!=null?(dl<0?" · просрочен "+(-dl)+" дн.":" · до отгрузки "+dl+" дн."):""),late:dl!=null&&dl<0});return}
      try{if(typeof pwbIsDone==="function"&&pwbIsDone(r))return}catch(e){}
      if(p.ins.length)return;
      var bef=st.filter(function(s){return rt.beforeOps.some(function(o){return same(o,s.stage)})}),aft=st.filter(function(s){return rt.afterOps.some(function(o){return same(o,s.stage)})});
      if(bef.length&&bef.every(function(s){return s.posted})&&!aft.some(function(s){return s.started||s.posted}))
        send.push({k:"pfs"+r.itemKey,dl:dl,t:nm+" × "+F((r.item&&r.item.qty)||1),n:siteName(rt.supplier)+" → "+siteName(rt.consumer)+(dl!=null?(dl<0?" · просрочен "+(-dl)+" дн.":" · до отгрузки "+dl+" дн."):""),late:dl!=null&&dl<0});
    });
  }
  var byDl=function(a,b){return(a.dl==null?999:a.dl)-(b.dl==null?999:b.dl)};send.sort(byDl);lie.sort(byDl);
  out.push(sec("k-pf-in","📥","Готово к сдаче на склад ПФ",send,{warn:send.some(function(x){return x.late}),open:"pf",hint:send.length?"принять от участка: «📥 Передал на склад» в «Склад ПФ»":""}));
  out.push(sec("k-pf-lie","📦","Лежит на складе ПФ — выдать участку",lie,{count:false,warn:lie.some(function(x){return x.late}),open:"pf"}));
  var low=(D.items||[]).filter(function(i){return+i.min_qty>0&&(stock[i.id]||0)<+i.min_qty}).map(function(i){var s=stock[i.id]||0,mx=+i.max_qty||+i.min_qty;
    return{k:"pfi"+i.id,t:i.name,n:"есть "+F(s)+" "+(i.unit||"шт")+", минимум "+F(i.min_qty)+" · сделать "+F(Math.max(0,mx-s))+(i.supplier_site?" ("+siteName(i.supplier_site)+")":"")}});
  out.push(sec("k-pf-low","⬇","ПФ ниже минимума",low,{open:"pf",hint:low.length||(D.items||[]).some(function(i){return+i.min_qty>0})?"":"минимумы ПФ пока не заданы (задают Дархан или директор)"}));
  if((D.cnt||[]).length)out.push(sec("k-pf-cnt","📋","Пересчёт склада ПФ ждёт проведения",[{k:"pfc",t:"Посчитано позиций: "+D.cnt.length,n:"проводят Дархан или директор"}],{count:false}));
  return out;
}
var oCompute=mdCompute;
window.mdCompute=function(){
  var r=oCompute.apply(this,arguments);
  try{var w=mdWho();if(w.any){var add=[];if(w.sklad)add=add.concat(matSecs());if(w.pfKeeper)add=add.concat(pfSecs());
    if(add.length){MD.secs=MD.secs.filter(function(s){return!s.ks}).concat(add);MD.at=MD.at||Date.now()}}}catch(e){console.warn("Мои дела, склад:",e)}
  return r;
};

/* ---------- окно ---------- */
function secHtml(s){
  var n=s.items.length,col=!n?"var(--text3)":s.warn?"var(--red)":"var(--text)",can=!!(s.open&&n);
  var body=n?s.items.slice(0,5).map(function(x){return'<div style="padding:2px 0 2px 22px;font-size:12px;color:var(--text2)'+(x.late?";border-left:2px solid var(--red)":"")+'"><div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--text)" title="'+E(x.t)+'">'+E(x.t)+"</div>"+(x.n?'<div style="font-size:11px;color:var(--text3)">'+E(x.n)+"</div>":"")+"</div>"}).join("")+(n>5?'<div style="padding-left:22px;font-size:11px;color:var(--text3)">и ещё '+(n-5)+"</div>":""):"";
  if(s.hint)body+='<div style="padding-left:22px;font-size:11px;color:var(--text3)">'+E(s.hint)+"</div>";
  return'<div class="md-ks" style="border-top:1px solid var(--border);padding:7px 0"><div '+(can?'onclick="mdKsOpen(\''+s.open+'\')" style="cursor:pointer;display:flex;gap:6px;align-items:baseline" title="Открыть"':'style="display:flex;gap:6px;align-items:baseline"')+">"+
    '<span style="width:16px;text-align:center">'+s.icon+'</span><span style="flex:1;font-weight:600;color:'+col+'">'+E(s.title)+'</span><span style="font-weight:700;color:'+col+'">'+n+"</span>"+(can?'<span style="color:var(--accent);font-size:12px">открыть →</span>':"")+"</div>"+body+"</div>";
}
function draw(mine){
  var box=document.getElementById("md-box");if(!box||!mine.length)return;var w=mdWho();
  var kids=box.children,foot=kids[kids.length-1],scope=kids[1];
  var mat=mine.filter(function(s){return s.id.indexOf("k-pf")!==0}),pf=mine.filter(function(s){return s.id.indexOf("k-pf")===0});
  var h="";
  if(mat.length)h+=(w.storeOnly&&!pf.length?"":'<div style="font-size:11px;color:var(--text3);border-top:1px solid var(--border);padding-top:6px;margin-top:2px">🏬 Склад материалов — вы кладовщик</div>')+mat.map(secHtml).join("");
  if(pf.length)h+=(w.storeOnly&&!mat.length?"":'<div style="font-size:11px;color:var(--text3);border-top:1px solid var(--border);padding-top:6px;margin-top:2px">📦 Склад ПФ — вы кладовщик</div>')+pf.map(secHtml).join("");
  var wrap=document.createElement("div");wrap.id="md-ks-wrap";wrap.innerHTML=h;
  if(foot&&kids.length>2)box.insertBefore(wrap,foot);else box.appendChild(wrap);
  if(w.storeOnly&&scope){var tm=MD.at?new Date(MD.at).toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"}):"";
    scope.textContent=(pf.length&&!mat.length?"Склад полуфабрикатов (ПФ)":mat.length&&!pf.length?"Склад: приход, выдача и остатки":"Склад материалов и склад ПФ")+(tm?" · данные на "+tm:"")}
  if(w.storeOnly&&foot&&kids.length>2)foot.textContent="Число на колокольчике — дела по складу: что должно прийти, что выдать, чего ниже минимума. Красное — есть просроченные. Список обновляется сам раз в 10 минут.";
}
function wrapDraw(){
  if(typeof window.mdDraw!=="function"||window.mdDraw.__erpStub||window.mdDraw._ksW)return!!(window.mdDraw&&window.mdDraw._ksW);
  var o=window.mdDraw;var f=function(){var all=MD.secs,mine=all.filter(function(s){return s.ks});MD.secs=all.filter(function(s){return!s.ks});var r;
    try{r=o.apply(this,arguments)}finally{MD.secs=all}try{draw(mine)}catch(e){console.warn("Мои дела, склад: окно",e)}return r};
  f._ksW=true;window.mdDraw=f;return true;
}
var oLW=window.erpLazyWrap;window.erpLazyWrap=function(){var r;try{r=oLW&&oLW.apply(this,arguments)}finally{try{wrapDraw()}catch(e){}}return r};
if(!wrapDraw()){var tries=0,iv=setInterval(function(){if(wrapDraw()||++tries>240)clearInterval(iv)},500)}

function nav(id){try{return document.querySelector(".nav-item[onclick*=\"'"+id+"'\"]")}catch(e){return null}}
window.mdKsOpen=async function(where){
  var p=document.getElementById("md-panel");if(p)p.remove();
  try{
    if(where==="store"||where==="receipts"){showPage("purchases",nav("purchases"));var tab=document.querySelector("#page-purchases .tab[onclick*=\"'"+where+"'\"]");if(tab&&typeof showPurchExtraTab==="function")await showPurchExtraTab(where,tab)}
    else if(where==="warehouse")showPage("warehouse",nav("warehouse"));
    else if(where==="pf"&&typeof szOpen==="function"){await szOpen();if(typeof szPf==="function")szPf()}
  }catch(e){console.warn("Мои дела, склад: открыть",e)}
};
})();
