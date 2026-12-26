/* mrq: «🛒 Заявки на материал» (этап 1) — заявку подаёт любой со входом, снабжение ведёт её до выдачи */
(function(){
var MR={view:"mine",all:"open",q:"",mats:null,sites:null,edit:null,busy:false,hl:0,at:0,pre:null,files:[],keep:[]};var BK="project-files",MAXF=5;
var ST={requested:"🟡 Заявлено",in_purchase:"🔵 Взято в закупку",ordered:"🟣 Заказано",received:"✅ Пришло на склад",issued:"📦 Выдано",cancelled:"✕ Отменено"};
var NX={requested:["in_purchase","Взять в закупку"],in_purchase:["ordered","Заказано у поставщика"],ordered:["received","Пришло на склад"],received:["issued","Выдано"]};
var OPEN=["requested","in_purchase","ordered","received"];
var UNITS=["шт","лист","м²","м","п.м","кг","л","упак","компл","рулон"];
function me(){return String(window._currentUser||"").toLowerCase()}
function U(l){try{return(window._USERS||{})[l]||null}catch(e){return null}}
function meName(){var u=U(me());return(u&&u.name)||me()}
function nk(s){var t=String(s||"").toLowerCase();var a="ёңғүұқәөіһ",b="енгуукаоих";t=t.replace(/[ёңғүұқәөіһ]/g,function(c){return b[a.indexOf(c)]}).replace(/[^a-zа-я\s]/g," ").trim().split(/\s+/);return t.slice(0,2).join(" ")}
function can(){var l=me();return!!l&&l!=="__pin__"&&!/^(dealer_|salon_)/.test(l)}
function mgr(){var l=me();if(["director","accountant","darhan"].indexOf(l)>=0)return true;var u=U(l);return!!u&&(nk(u.name)==="шегебаев аслан"||(u.pages||[]).indexOf("snab_notify")>=0)}
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function p2(n){return(n<10?"0":"")+n}
function iso(d){return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate())}
function dm(s){if(!s)return"";var p=String(s).slice(0,10).split("-");return p[2]+"."+p[1]}
function num(n){return(Math.round((+n||0)*1000)/1000).toLocaleString("ru-RU")}
async function api(m,path,body){var r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{method:m,headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:body?JSON.stringify(body):undefined});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"[]")}
function purl(p){return SUPABASE_URL+"/storage/v1/object/public/"+BK+"/"+String(p).split("/").map(encodeURIComponent).join("/")}
function thumbs(a,sz){return(a||[]).map(function(p){return'<a href="'+E(purl(p))+'" target="_blank" rel="noopener"><img src="'+E(purl(p))+'" alt="фото" style="width:'+sz+'px;height:'+sz+'px;object-fit:cover;border-radius:6px;border:1px solid var(--border)"></a>'}).join(" ")}
function shrink(f){return new Promise(function(ok){try{if(!/^image\//.test(f.type||"")||!window.createImageBitmap){ok(f);return}createImageBitmap(f).then(function(b){var k=Math.min(1,1600/Math.max(b.width,b.height)),c=document.createElement("canvas");c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext("2d").drawImage(b,0,0,c.width,c.height);c.toBlob(function(x){ok(x&&x.size<f.size?x:f)},"image/jpeg",0.82)}).catch(function(){ok(f)})}catch(e){ok(f)}})}
async function upload(f){var b=await shrink(f),ext=b.type==="image/jpeg"?"jpg":String((f.name||"").split(".").pop()||"jpg").replace(/[^a-z0-9]/gi,"").slice(0,5)||"jpg";var path="mreq/"+(me()||"x").replace(/[^a-z0-9_]/g,"_")+"/"+Date.now()+"_"+Math.random().toString(36).slice(2,7)+"."+ext;var r=await fetch(SUPABASE_URL+"/storage/v1/object/"+BK+"/"+path,{method:"POST",headers:{apikey:SUPABASE_KEY,Authorization:"Bearer "+SUPABASE_KEY,"Content-Type":b.type||"image/jpeg","x-upsert":"false"},body:b});if(!r.ok){var t=await r.text().catch(function(){return""});throw new Error("фото не загрузилось: "+r.status+" "+t.slice(0,120))}return path}
function pend(){var h=MR.keep.map(function(p,i){return'<span style="position:relative;display:inline-block">'+thumbs([p],64)+'<button class="btn btn-ghost btn-sm" style="position:absolute;top:-6px;right:-6px;padding:0 5px;font-size:11px" onclick="mrqDropK('+i+')">✕</button></span>'}).join(" ");h+=MR.files.map(function(f,i){return'<span style="display:inline-flex;align-items:center;gap:4px;font-size:12px;border:1px solid var(--border);border-radius:6px;padding:3px 6px">📷 '+E((f.name||"фото").slice(-24))+'<button class="btn btn-ghost btn-sm" style="padding:0 5px;font-size:11px" onclick="mrqDropF('+i+')">✕</button></span>'}).join(" ");return h}
function rows(){try{return materialRequestsData||[]}catch(e){return[]}}
function setRows(a){try{materialRequestsData=a}catch(e){}}
async function load(){
  try{setRows(await api("GET","material_requests?select=*&order=created_at.desc&limit=1000"));MR.at=Date.now()}catch(e){}
  if(!MR.sites)try{MR.sites=await api("GET","erp_sites?select=code,name,chief,sort&order=sort")}catch(e){MR.sites=[]}
  if(!MR.mats)try{MR.matRows=await api("GET","erp_materials?select=id,name&active=eq.true&order=name&limit=5000");MR.mats=MR.matRows.map(function(x){return x.name})}catch(e){MR.matRows=null;try{var a=await api("GET","material_aliases?select=material_name");MR.mats=[...new Set(a.map(function(x){return x.material_name}).filter(Boolean))].sort()}catch(e2){MR.mats=[]}}
  badge();
}
function mySite(){var l=me();if(l==="tukeni"||l==="nurlanov")return"KTO";var k=nk(meName());var s=(MR.sites||[]).find(function(x){return x.chief&&nk(x.chief)===k});return s?s.code:""}
function siteName(c){var s=(MR.sites||[]).find(function(x){return x.code===c});return s?s.name:(c||"")}
function badge(){
  var b=document.getElementById("mrq-btn"),c=document.getElementById("mrq-count");if(!b)return;b.style.display=can()?"":"none";
  var n=mgr()?rows().filter(function(r){return r.status==="requested"}).length:0;
  if(c){c.textContent=n>99?"99+":String(n);c.style.display=n?"":"none";c.style.background=rows().some(function(r){return r.status==="requested"&&r.urgent})?"var(--red)":"var(--accent)"}
}
function shell(){
  var m=document.getElementById("mrqModal");if(m)return m;
  m=document.createElement("div");m.className="modal-overlay";m.id="mrqModal";
  m.innerHTML='<div class="modal" style="max-width:820px;width:96vw"><div class="modal-header"><div class="modal-title">🛒 Заявки на материал</div><button class="modal-close" onclick="closeModal(\'mrqModal\')">✕</button></div><div class="modal-body" id="mrq-body" style="max-height:calc(100vh - 140px);overflow:auto"></div></div>';
  document.body.appendChild(m);return m;
}
function late(r){return r.need_by&&OPEN.indexOf(r.status)>=0&&r.status!=="received"&&r.need_by<iso(new Date)}
function acts(r,small){
  var a="",cls='class="btn btn-ghost btn-sm" style="font-size:11px"';
  if(mgr()){var nx=NX[r.status];if(nx)a+='<button '+cls+' onclick="mrqStatus('+r.id+',\''+nx[0]+'\')">'+nx[1]+' →</button>';
    if(OPEN.indexOf(r.status)>=0)a+='<button '+cls+' onclick="mrqStatus('+r.id+',\'cancelled\')">✕</button>';
    if(r.status==="cancelled")a+='<button '+cls+' onclick="mrqStatus('+r.id+',\'requested\')">↩</button>';}
  else if(r.req_login===me()&&r.status==="requested"){a+='<button '+cls+' onclick="mrqEdit('+r.id+')">✏</button><button '+cls+' onclick="mrqStatus('+r.id+',\'cancelled\')">✕ Отменить</button>'}
  return a;
}
function where(r){return(r.order_num?"<b>"+E(r.order_num)+"</b>"+(r.item_idx!=null?" №"+(r.item_idx+1):"")+" ":"")+E(r.item_name||"")}
function card(r){
  var info=[r.need_by?'<span style="color:'+(late(r)?"var(--red)":"var(--text2)")+'">нужно к '+dm(r.need_by)+"</span>":"",r.site?E(siteName(r.site)):"",E(r.requested_by||""),"подана "+dm(r.created_at)].filter(Boolean).join(" · ");
  return'<div id="mrq-r'+r.id+'" style="border:1px solid var(--border);border-radius:8px;padding:9px 12px;margin-bottom:7px'+(r.urgent&&OPEN.indexOf(r.status)>=0?";border-left:4px solid var(--red)":"")+(MR.hl===r.id?";box-shadow:0 0 0 2px var(--accent)":"")+'"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>'+(r.urgent?"🔥 ":"")+E(r.material_name)+"</b>"+(+r.qty?" — "+num(r.qty)+" "+E(r.unit||""):"")+'</div><div style="font-size:12px;white-space:nowrap">'+(ST[r.status]||E(r.status))+(r.status_by?' <span style="color:var(--text3)">· '+E(r.status_by)+"</span>":"")+'</div></div><div style="font-size:12px;color:var(--text2);margin-top:2px">'+info+'</div>'+(r.order_num||r.item_name?'<div style="font-size:12px;margin-top:2px">'+where(r)+"</div>":"")+(r.note?'<div style="font-size:12px;margin-top:2px">📝 '+E(r.note)+"</div>":"")+(r.supplier?'<div style="font-size:12px;margin-top:2px">🏭 '+E(r.supplier)+"</div>":"")+((r.photos||[]).length?'<div style="margin-top:5px;display:flex;gap:6px;flex-wrap:wrap">'+thumbs(r.photos,64)+"</div>":"")+(r.cancel_reason&&r.status==="cancelled"?'<div style="font-size:12px;color:var(--text3);margin-top:2px">причина: '+E(r.cancel_reason)+"</div>":"")+'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+acts(r)+"</div></div>";
}
function form(){
  var f=MR.edit||MR.pre||{},d=new Date;d.setDate(d.getDate()+2);var site=f.site||mySite();
  var so='<option value="">—</option>'+(MR.sites||[]).filter(function(s){return s.code!=="PF"}).map(function(s){return'<option value="'+E(s.code)+'"'+(s.code===site?" selected":"")+">"+E(s.name)+"</option>"}).join("");
  var I='style="width:100%"';
  return'<div style="display:grid;grid-template-columns:1fr 110px 110px;gap:8px 10px;align-items:end">'
   +'<div style="grid-column:1/-1"><label style="font-size:12px">Материал *</label><input id="mrq-f-name" list="mrq-mats" '+I+' value="'+E(f.material_name||"")+'" placeholder="Например: МДФ 18 мм, стекло 4 мм, ткань Шедевр"><datalist id="mrq-mats">'+(MR.mats||[]).concat([...new Set(rows().map(function(r){return r.material_name}))]).filter(function(v,i,a){return v&&a.indexOf(v)===i}).slice(0,800).map(function(n){return'<option value="'+E(n)+'">'}).join("")+'</datalist></div>'
   +'<div><label style="font-size:12px">Сколько</label><input id="mrq-f-qty" type="number" min="0" step="any" '+I+' value="'+(f.qty!=null&&+f.qty?E(f.qty):"")+'"></div>'
   +'<div><label style="font-size:12px">Ед.</label><input id="mrq-f-unit" list="mrq-units" '+I+' value="'+E(f.unit||"шт")+'"><datalist id="mrq-units">'+UNITS.map(function(u){return'<option value="'+u+'">'}).join("")+'</datalist></div>'
   +'<div><label style="font-size:12px">Нужно к</label><input id="mrq-f-need" type="date" '+I+' value="'+E(f.need_by||iso(d))+'"></div>'
   +'<div><label style="font-size:12px">Заказ (если для заказа)</label><input id="mrq-f-order" '+I+' value="'+E(f.order_num||"")+'" placeholder="НФНФ-…"></div>'
   +'<div><label style="font-size:12px">Позиция №</label><input id="mrq-f-pos" type="number" min="1" '+I+' value="'+(f.item_idx!=null?f.item_idx+1:"")+'"></div>'
   +'<div><label style="font-size:12px">Участок</label><select id="mrq-f-site" '+I+'>'+so+'</select></div>'
   +'<div style="grid-column:1/-1"><label style="font-size:12px">Размеры, цвет, для чего</label><textarea id="mrq-f-note" rows="2" '+I+' placeholder="Например: стекло 4 мм, 600×400 — 2 шт, 300×400 — 1 шт; зеркало с фацетом">'+E(f.note||"")+'</textarea></div>'
   +'<div style="grid-column:1/-1"><label style="font-size:12px">📷 Фото (до '+MAXF+', с телефона можно снять сразу)</label><br><input type="file" id="mrq-f-photo" accept="image/*" multiple onchange="mrqPick(this)"><div id="mrq-f-ph" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">'+pend()+'</div></div>'
   +'<label style="grid-column:1/-1;font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" id="mrq-f-urg"'+(f.urgent?" checked":"")+'> 🔥 Срочно (работа стоит)</label>'
   +(f.item_name&&!MR.edit?'<div style="grid-column:1/-1;font-size:12px;color:var(--text2)">Для: '+E(f.item_name)+"</div>":"")
   +'</div><div style="display:flex;gap:8px;margin-top:12px;justify-content:flex-end">'+(MR.edit?'<button class="btn btn-ghost" onclick="mrqCancelEdit()">Отмена</button>':"")+'<button class="btn btn-primary" id="mrq-save" onclick="mrqSave()">'+(MR.edit?"💾 Сохранить":"📨 Отправить заявку")+"</button></div>"
   +(mgr()?"":'<div style="font-size:12px;color:var(--text3);margin-top:8px">Заявка уйдёт в снабжение. Пока её не взяли в закупку, её можно изменить или отменить во вкладке «Мои заявки».</div>');
}
function list(){
  var ms=mySite(),l=me();
  var a=rows().filter(function(r){
    if(MR.view==="mine")return r.req_login===l||(ms&&r.site===ms);
    if(MR.all==="open"&&OPEN.indexOf(r.status)<0)return false;
    if(MR.q){var t=(r.material_name+" "+(r.note||"")+" "+(r.order_num||"")+" "+(r.requested_by||"")+" "+(r.supplier||"")).toLowerCase();if(t.indexOf(MR.q)<0)return false}
    return true});
  if(MR.view==="all")a.sort(function(x,y){return(OPEN.indexOf(x.status)<0)-(OPEN.indexOf(y.status)<0)||(y.urgent?1:0)-(x.urgent?1:0)||String(x.need_by||"9").localeCompare(String(y.need_by||"9"))});
  return a.slice(0,300);
}
function render(){
  var box=document.getElementById("mrq-body");if(!box)return;
  var tab=function(v,lb){return'<button class="btn btn-sm '+(MR.view===v?"btn-primary":"btn-ghost")+'" onclick="mrqView(\''+v+'\')">'+lb+"</button>"};
  var n=rows().filter(function(r){return r.status==="requested"}).length;
  var h='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px">'+tab("new",MR.edit?"✏ Изменить заявку":"＋ Новая заявка")+tab("mine","Мои заявки")+(mgr()?tab("all","Все заявки"+(n?" ("+n+" новых)":"")):"");
  if(MR.view==="all")h+='<select style="font-size:12px" onchange="mrqAll(this.value)"><option value="open"'+(MR.all==="open"?" selected":"")+'>в работе</option><option value="any"'+(MR.all==="any"?" selected":"")+'>все, с закрытыми</option></select><input type="search" placeholder="🔍 поиск" style="font-size:12px;width:150px" value="'+E(MR.q)+'" oninput="mrqQ(this.value)">';
  h+="</div>";
  if(MR.view==="new")h+=form();
  else{var a=list();h+=a.length?a.map(card).join(""):'<div style="padding:16px;color:var(--text3);text-align:center">Заявок нет.</div>'}
  box.innerHTML=h;
  if(MR.hl){var el=document.getElementById("mrq-r"+MR.hl);if(el&&el.scrollIntoView)el.scrollIntoView({block:"center"})}
}
function rerender(){render();try{if(document.getElementById("mreq-tbody"))renderMaterialRequests()}catch(e){}badge()}
window._mrqMgr=mgr;window.mrqOpen=async function(view,pre){shell();MR.pre=pre||null;MR.edit=null;MR.files=[];MR.keep=[];MR.hl=0;MR.view=view||(mgr()?"all":"new");showModal("mrqModal");render();await load();render()};
window.mrqView=function(v){MR.view=v;if(v!=="new")MR.edit=null;render()};
window.mrqAll=function(v){MR.all=v;render()};
window.mrqQ=function(v){MR.q=String(v||"").toLowerCase().trim();render();var i=document.querySelector('#mrq-body input[type=search]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}};
window.mrqEdit=function(id){var r=rows().find(function(x){return x.id===id});if(!r)return;MR.edit=r;MR.files=[];MR.keep=(r.photos||[]).slice();MR.view="new";render()};
window.mrqPick=function(inp){var a=[].slice.call(inp.files||[]);var room=MAXF-MR.keep.length-MR.files.length;if(a.length>room)alert("Можно приложить до "+MAXF+" фото.");a.slice(0,Math.max(0,room)).forEach(function(f){if(f.size>25*1024*1024)alert("Фото «"+f.name+"» больше 25 МБ.");else MR.files.push(f)});inp.value="";var b=document.getElementById("mrq-f-ph");if(b)b.innerHTML=pend()};
window.mrqDropF=function(i){MR.files.splice(i,1);var b=document.getElementById("mrq-f-ph");if(b)b.innerHTML=pend()};
window.mrqDropK=function(i){MR.keep.splice(i,1);var b=document.getElementById("mrq-f-ph");if(b)b.innerHTML=pend()};
window.mrqCancelEdit=function(){MR.edit=null;MR.files=[];MR.keep=[];MR.view="mine";render()};
window.mrqSave=async function(){
  if(MR.busy)return;var g=function(i){var e=document.getElementById(i);return e?e.value:""};
  var name=g("mrq-f-name").trim();if(!name){alert("Укажите материал.");return}
  var pos=parseInt(g("mrq-f-pos"),10),ord=g("mrq-f-order").trim();
  var b={material_name:name,qty:parseFloat(String(g("mrq-f-qty")).replace(",","."))||0,unit:g("mrq-f-unit").trim(),need_by:g("mrq-f-need")||null,
    order_num:ord||null,item_idx:ord&&pos>0?pos-1:null,site:g("mrq-f-site")||null,note:g("mrq-f-note").trim()||null,urgent:!!(document.getElementById("mrq-f-urg")||{}).checked};
  if(MR.matRows){var lk=name.toLowerCase().replace(/\s+/g," ");var mm=MR.matRows.find(function(x){return String(x.name).toLowerCase().replace(/\s+/g," ")===lk});b.material_id=mm?mm.id:null}
  var pre=MR.edit||MR.pre||{};if(pre.item_name&&ord&&ord===pre.order_num&&b.item_idx===pre.item_idx)b.item_name=pre.item_name;else if(!MR.edit)b.item_name="";
  MR.busy=true;var btn=document.getElementById("mrq-save");if(btn)btn.disabled=true;
  try{
    while(MR.files.length){MR.keep.push(await upload(MR.files[0]));MR.files.shift()}b.photos=MR.keep.slice();
    if(MR.edit){var r=await api("PATCH","material_requests?id=eq."+MR.edit.id,b);if(!r.length)throw new Error("база не приняла (заявку уже взяли в закупку или сеанс истёк)")}
    else{b.source=MR.pre&&MR.pre.source||"manual";b.status="requested";await api("POST","material_requests",b)}
    try{if(typeof prjToast==="function")prjToast(MR.edit?"✅ Заявка изменена":"📨 Заявка отправлена в снабжение")}catch(e){}
    MR.edit=null;MR.pre=null;MR.files=[];MR.keep=[];MR.view="mine";await load();rerender();
  }catch(e){alert("Не удалось сохранить заявку: "+e.message)}
  MR.busy=false;if(btn)btn.disabled=false;
};
async function setStatus(id,st){
  var r=rows().find(function(x){return x.id===id});var b={status:st};
  if(st==="cancelled"){var why=prompt("Почему отменяете заявку?",r&&r.req_login===me()?"больше не нужно":"");if(!why||!why.trim())return false;b.cancel_reason=why.trim()}
  if(st==="ordered"){var sp=prompt("У кого заказали? (поставщик, можно оставить пустым)",r&&r.supplier||"");if(sp===null)return false;if(sp.trim())b.supplier=sp.trim()}
  var res=await api("PATCH","material_requests?id=eq."+id,b);if(!res.length)throw new Error("база не приняла (нет права или сеанс истёк)");
  var i=rows().findIndex(function(x){return x.id===id});if(i>=0)rows()[i]=res[0];return true;
}
window.mrqStatus=async function(id,st){try{if(await setStatus(id,st)){await load();rerender()}}catch(e){alert("Не удалось изменить заявку: "+e.message)}};
window.mrqFromNt=async function(id){try{closeModal("ntModal")}catch(e){}shell();MR.edit=null;MR.pre=null;showModal("mrqModal");await load();var r=rows().find(function(x){return x.id===id});MR.view=mgr()?"all":"mine";MR.all="any";MR.hl=id;if(!r)MR.view="mine";render()};
/* старые места: Рабочий лист «🛒 Запросить закупку», Закупки «+ Заявка вручную», таблица и канбан Закупок */
window.requestMaterialFromWorksheet=function(name,qty,unit){
  var p={material_name:name||"",qty:qty||"",unit:unit||"",source:"worksheet"};
  try{var row=(prodWbRows||[]).find(function(r){return r.itemKey===_pwbCurrentItemKey});if(row){p.order_num=row.orderNum;p.item_idx=row.itemIdx;p.item_name=row.item&&row.item.name||""}}catch(e){}
  mrqOpen("new",p);
};
window.openNewMaterialRequestModal=function(){mrqOpen("new")};
window.updateMaterialRequestStatus=async function(id,st){try{await setStatus(id,st)}catch(e){alert("Не удалось изменить статус заявки: "+e.message)}rerender()};
window.updatePurchKpis=function(){var c={requested:0,in_purchase:0,received:0};rows().forEach(function(r){if(r.status==="requested")c.requested++;else if(r.status==="in_purchase"||r.status==="ordered")c.in_purchase++;else if(r.status==="received"||r.status==="issued")c.received++});var s=function(i,v){var e=document.getElementById(i);if(e)e.textContent=v};s("pk-requested",c.requested);s("pk-inpurchase",c.in_purchase);s("pk-received",c.received);try{var sum=goodsReceiptsData.reduce(function(a,r){return a+(r.items||[]).reduce(function(b,it){return b+(it.amount||0)},0)},0);s("pk-sum","₸"+Math.round(sum).toLocaleString("ru-RU"))}catch(e){}};
window.renderMaterialRequests=function(){
  var tb=document.getElementById("mreq-tbody");if(!tb)return;updatePurchKpis();
  var th=document.querySelector("#mreq-table-view thead tr");if(th&&!th.dataset.mrq){th.dataset.mrq=1;th.innerHTML="<th>Подана / нужно к</th><th>Материал</th><th>Кол-во</th><th>Заказ / изделие</th><th>Участок</th><th>Заявил</th><th>Статус</th><th></th>"}
  var sel=document.getElementById("mreq-f-status");if(sel&&!sel.dataset.mrq){sel.dataset.mrq=1;sel.innerHTML='<option value="open">В работе</option><option value="">Все статусы</option>'+Object.keys(ST).map(function(k){return'<option value="'+k+'">'+ST[k]+"</option>"}).join("");sel.value="open"}
  var f=sel?sel.value:"",q=((document.getElementById("mreq-f-search")||{}).value||"").toLowerCase();
  var a=rows().filter(function(r){if(f==="open"){if(OPEN.indexOf(r.status)<0)return false}else if(f&&r.status!==f)return false;return!q||(r.material_name+" "+(r.note||"")+" "+(r.requested_by||"")).toLowerCase().indexOf(q)>=0});
  tb.innerHTML=a.length?a.map(function(r){return'<tr><td style="font-size:12px;color:var(--text3)">'+dm(r.created_at)+(r.need_by?'<br><span style="color:'+(late(r)?"var(--red)":"var(--text2)")+'">к '+dm(r.need_by)+"</span>":"")+'</td><td style="font-weight:500">'+(r.urgent?"🔥 ":"")+E(r.material_name)+(r.note?'<div style="font-size:11px;color:var(--text3);font-weight:400">'+E(r.note)+"</div>":"")+(r.supplier?'<div style="font-size:11px;color:var(--text3);font-weight:400">🏭 '+E(r.supplier)+"</div>":"")+((r.photos||[]).length?'<div style="margin-top:3px">'+thumbs(r.photos,36)+"</div>":"")+'</td><td style="font-family:monospace">'+(+r.qty?num(r.qty)+" "+E(r.unit||""):"—")+'</td><td style="font-size:12px">'+(where(r)||"—")+'</td><td style="font-size:12px">'+E(siteName(r.site)||"—")+'</td><td style="font-size:12px">'+E(r.requested_by||"—")+'</td><td style="font-size:12px;white-space:nowrap">'+(ST[r.status]||E(r.status))+'</td><td style="white-space:nowrap">'+acts(r)+"</td></tr>"}).join(""):'<tr><td colspan="8" style="text-align:center;color:var(--text3);padding:20px">Заявок нет</td></tr>';
};
window.renderMaterialRequestsKanban=function(){
  var cols={requested:[],in_purchase:[],received:[]};rows().forEach(function(r){var k=r.status==="ordered"?"in_purchase":r.status;if(cols[k])cols[k].push(r)});
  Object.keys(cols).forEach(function(k){var el=document.getElementById("mk-col-"+k),c=document.getElementById("mk-count-"+k);if(c)c.textContent=cols[k].length;if(!el)return;
    el.innerHTML=cols[k].length?cols[k].map(function(r){return'<div class="card" style="padding:10px 12px'+(r.urgent?";border-left:4px solid var(--red)":"")+'"><div style="font-weight:600;font-size:13px;margin-bottom:4px">'+(r.urgent?"🔥 ":"")+E(r.material_name)+'</div><div style="font-size:11px;color:var(--text3);margin-bottom:6px">'+(+r.qty?num(r.qty)+" "+E(r.unit||""):"")+(r.need_by?" · к "+dm(r.need_by):"")+(r.order_num?" · "+E(r.order_num):"")+(r.status==="ordered"?" · заказано":"")+'</div><div style="display:flex;gap:4px;flex-wrap:wrap">'+acts(r)+"</div></div>"}).join(""):'<div style="text-align:center;color:var(--text3);font-size:12px;padding:16px">Пусто</div>'});
};
setInterval(function(){if(can()&&mgr()&&Date.now()-MR.at>(document.visibilityState==="visible"?120e3:600e3))load();else badge()},5000);
})();
