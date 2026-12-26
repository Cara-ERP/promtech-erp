/* oz: со следующего дня дилеры и салоны меняют заказ только новыми строками; старая строка зачёркивается (23.12.2026) */
(function(){
"use strict";
var BLUE="#4f8ef7",AMBER="var(--amber,#f5a623)";
var BLUE_BG="rgba(79,142,247,.08)",AMBER_BG="rgba(245,166,35,.09)";
function E(v){return String(v==null?"":v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function role(){try{return getCurrentRole()||{}}catch(e){return{}}}
function isChan(){var c=String(role().channel||"");return c.indexOf("dealer_")===0||c.indexOf("salon_")===0}
function almDay(d){var t=d?new Date(d):new Date();if(isNaN(t.getTime()))return"";return new Date(t.getTime()+5*36e5).toISOString().slice(0,10)}
function dm(iso){return iso?iso.slice(8,10)+"."+iso.slice(5,7):""}
function who(){var r=role();return r.name||window._currentUser||""}
function money(n){return"₸"+Math.round(+n||0).toLocaleString("ru-RU")}
function A(it){return it&&it.attributes&&typeof it.attributes==="object"?it.attributes:{}}
window.ozStruck=function(it){return!!A(it)._strike};
window.ozAdded=function(it){return A(it)._added||null};
window.ozIsRest=function(it){return!!A(it)["Реставрация"]};
window.ozIsSvc=function(it){return!!A(it)["Услуга"]};
window.ozOld=function(order){return!!(order&&order.createdAt&&almDay(order.createdAt)<almDay())};
window.ozLocked=function(order){return isChan()&&ozOld(order)};
window.ozPrice=function(it){var s=A(it)._strike;if(s&&s.price!=null&&s.price!=="")return+s.price||0;return+(it&&it.price)||0};
function strikeNote(it){var s=A(it)._strike||{};return(s.why==="в архив"?"🗄 В архиве":"❌ Изменено")+(s.at?" "+dm(almDay(s.at)):"")+(s.by?" · "+s.by:"")+(s.to?" → новая строка поз. "+s.to:"")}
function addedNote(it){var a=A(it)._added||{};var f=A(it)._from;var r=A(it)._rest_of;return"＋ Добавлено"+(a.at?" "+dm(almDay(a.at)):"")+(a.by?" · "+a.by:"")+(f?" · вместо поз. "+f:"")+(r&&!f?" · возврат по поз. "+r:"")}
window.ozStrikeNote=strikeNote;window.ozAddedNote=addedNote;

/* ---------- сервер: закрыт ли заказ для правки (функция в базе; без неё — null) ---------- */
window.ozSrvLocked=async function(num){try{var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/erp_order_locked",{method:"POST",headers:Object.assign({},sbHeaders),body:JSON.stringify({p_num:num})});if(!r.ok)return null;var v=await r.json();return v===true?true:v===false?false:null}catch(e){return null}};

/* ---------- журнал «Все заказы» → «Товары» ---------- */
window.ozDecorRow=function(tr,it){if(!tr||!it||!tr.cells||tr.cells.length<2)return;var td=tr.cells[1],c0=tr.cells[0];
  if(ozStruck(it)){tr.style.opacity=".55";var sp=td.querySelector("span");if(sp)sp.style.textDecoration="line-through";c0.style.borderLeft="3px solid var(--text3)";td.insertAdjacentHTML("beforeend",'<div class="oz-note" style="font-size:11px;color:var(--text3)">'+E(strikeNote(it))+"</div>");tr.dataset.oz="struck";return}
  var rest=ozIsRest(it),add=ozAdded(it);
  if(rest){c0.style.borderLeft="3px solid "+AMBER;tr.style.background=AMBER_BG;td.insertAdjacentHTML("beforeend",'<div class="oz-note" style="font-size:11px;color:'+AMBER+'">🔧 Реставрация'+(A(it)._rest_of?" (возврат по поз. "+E(A(it)._rest_of)+")":"")+"</div>");tr.dataset.oz="rest"}
  else if(add){c0.style.borderLeft="3px solid "+BLUE;tr.style.background=BLUE_BG;tr.dataset.oz="added"}
  if(add)td.insertAdjacentHTML("beforeend",'<div class="oz-note" style="font-size:11px;color:'+BLUE+'">'+E(addedNote(it))+"</div>")};
function legendHtml(){return'<span style="border-left:3px solid '+BLUE+';padding-left:5px;margin-right:12px">добавлено позже</span><span style="border-left:3px solid '+AMBER+';padding-left:5px;margin-right:12px">🔧 реставрация</span><span style="border-left:3px solid var(--text3);padding-left:5px;opacity:.7"><s>зачёркнуто</s> — изменено или в архиве, в сумму не входит</span>'}
function itemsLegend(){var tb=document.getElementById("items-tbody");if(!tb)return;var tbl=tb.closest("table");if(!tbl||document.getElementById("oz-items-legend"))return;var d=document.createElement("div");d.id="oz-items-legend";d.style.cssText="font-size:11px;color:var(--text3);margin:4px 0 6px";d.innerHTML=legendHtml();tbl.parentNode.insertBefore(d,tbl)}
if(typeof renderOrders==="function"){var _ro=renderOrders;window.renderOrders=renderOrders=function(){var x=_ro.apply(this,arguments);try{itemsLegend()}catch(e){}return x}}

/* ---------- окно заказа: вкладка «Состав» ---------- */
function curOrder(){var n=window._editingOrderNum||(typeof editingOrderNum!=="undefined"?editingOrderNum:"");return(ordersData||[]).find(function(o){return o.num===n})}
function decorInfo(){var order=curOrder();var tb=document.getElementById("eo-items-tbody");if(!order||!tb)return;var rows=[].slice.call(tb.children).filter(function(tr){return!tr.classList.contains("oix-row")});var items=order.items||[];if(rows.length!==items.length)return;
  rows.forEach(function(tr,k){var it=items[k];if(!tr.cells||tr.cells.length<4)return;var td=tr.cells[0];
    if(ozStruck(it)){tr.style.opacity=".55";td.style.borderLeft="3px solid var(--text3)";td.style.textDecoration="line-through";td.insertAdjacentHTML("beforeend",'<div class="oz-note" style="font-size:11px;font-weight:400;color:var(--text3);text-decoration:none;display:block">'+E(strikeNote(it))+"</div>");var p=ozPrice(it);tr.cells[2].innerHTML="<s>"+money(p)+"</s>";tr.cells[3].innerHTML="<s>"+money(p*(+it.qty||1))+"</s>";tr.dataset.oz="struck";return}
    var add=ozAdded(it);
    if(ozIsRest(it)){td.style.borderLeft="3px solid "+AMBER;tr.style.background=AMBER_BG;tr.dataset.oz="rest"}else if(add){td.style.borderLeft="3px solid "+BLUE;tr.style.background=BLUE_BG;tr.dataset.oz="added"}
    if(add)td.insertAdjacentHTML("beforeend",'<div class="oz-note" style="font-size:11px;font-weight:400;color:'+BLUE+'">'+E(addedNote(it))+"</div>");
    if(!ozIsRest(it)&&!ozIsSvc(it))td.insertAdjacentHTML("beforeend",'<div style="margin-top:4px"><button type="button" class="btn btn-ghost btn-sm oz-rest-btn" style="font-size:11px;padding:2px 8px" onclick="event.stopPropagation();ozReturnRest('+k+')" title="Изделие вернули на реставрацию: в заказ добавится строка реставрации, она уйдёт в производство">🔧 Вернуть на реставрацию</button></div>')});
  var tbl=tb.closest("table");if(tbl&&!document.getElementById("oz-info-legend")){var d=document.createElement("div");d.id="oz-info-legend";d.style.cssText="font-size:11px;color:var(--text3);margin:6px 0";d.innerHTML=legendHtml();tbl.parentNode.insertBefore(d,tbl.nextSibling)}}
if(typeof renderOrderModalInfo==="function"){var _rmi=renderOrderModalInfo;window.renderOrderModalInfo=renderOrderModalInfo=function(){var x=_rmi.apply(this,arguments);try{decorInfo()}catch(e){console.warn(e)}return x}}

/* ---------- окно заказа: вкладка «Редактировать» ---------- */
var HEAD_IDS=["eo-num","eo-created-date","eo-date","eo-delivery-date","eo-payment","eo-status","eo-resp","eo-channel","eo-customer-name"];
function cardOf(k){return document.getElementById("eo-item-"+k)}
function lockInputs(card,keep){[].slice.call(card.querySelectorAll("input,select,textarea,button")).forEach(function(el){if(keep&&el.closest(".oz-bar"))return;if(el.closest(".oz-note-box"))return;el.disabled=true});var rb=card.querySelector(".remove-item-btn");if(rb)rb.style.display="none"}
function barHtml(k,locked,it){var b="";if(locked){b+='<button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 9px" onclick="ozEditLine('+k+')" title="Добавится новая строка с теми же данными — поменяйте в ней характеристики. Эта строка останется зачёркнутой">✏ Изменить</button>';b+='<button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 9px" onclick="ozArchiveLine('+k+')" title="Строка останется в заказе зачёркнутой и не войдёт в сумму">🗄 В архив</button>'}
  if(!ozIsRest(it)&&!ozIsSvc(it))b+='<button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 9px" onclick="ozAddRestRow('+k+')" title="Изделие вернули на реставрацию: добавится строка реставрации">🔧 Вернуть на реставрацию</button>';
  return b?'<div class="oz-bar" style="display:flex;gap:6px;flex-wrap:wrap;margin:2px 0 8px">'+b+"</div>":""}
function showStruck(card,text,undoK){card.classList.add("oz-struck");card.style.opacity=".6";card.style.borderLeft="3px solid var(--text3)";var nm=card.querySelector(".eoi-name");if(nm)nm.style.textDecoration="line-through";var old=card.querySelector(".oz-note-box");if(old)old.remove();var d=document.createElement("div");d.className="oz-note-box";d.style.cssText="margin:0 0 8px;padding:6px 10px;border-radius:8px;background:var(--bg3);font-size:12px;color:var(--text2);opacity:1";d.innerHTML=E(text)+(undoK!=null?' <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px;margin-left:6px" onclick="ozUndoLine('+undoK+')">↩ Отменить</button>':"");card.insertBefore(d,card.firstChild);var bar=card.querySelector(".oz-bar");if(bar)bar.style.display="none"}
function decorEdit(order){var box=document.getElementById("omt-edit");if(!order||!box)return;var locked=ozLocked(order);var ban=document.getElementById("oz-edit-banner");if(ban)ban.remove();
  if(locked){ban=document.createElement("div");ban.id="oz-edit-banner";ban.style.cssText="margin-bottom:12px;padding:10px 12px;border-radius:8px;background:rgba(79,142,247,.10);border-left:3px solid "+BLUE+";font-size:12px;line-height:1.5";ban.innerHTML="<b>🔒 Заказ оформлен "+E(dm(almDay(order.createdAt))+"."+almDay(order.createdAt).slice(0,4))+".</b> Со следующего дня строки заказа не меняются. Можно: <b>+ Добавить товар</b>, <b>➕ Доп. услуга</b>, <b>🔧 Реставрация</b> (новая строка в конце), у строки — <b>✏ Изменить</b> (новая строка, старая зачёркивается) или <b>🗄 В архив</b>. Даты, канал, статус и % оплаты меняет офис. Комментарий можно дописать.";box.insertBefore(ban,box.firstChild);
    HEAD_IDS.forEach(function(id){var el=document.getElementById(id);if(el)el.disabled=true});var pm=document.getElementById("eo-pm-slot");if(pm)[].slice.call(pm.querySelectorAll("input,select,button")).forEach(function(el){el.disabled=true});
    [].slice.call(box.querySelectorAll("button")).forEach(function(b){if(/deleteOrderFromModal/.test(b.getAttribute("onclick")||""))b.style.display="none"})}
  (order.items||[]).forEach(function(it,k){decorCard(order,k,locked)})}
function decorCard(order,k,locked){var card=cardOf(k);var it=(order.items||[])[k];if(!card||!it||!card.querySelector(".eoi-name")||card.dataset.ozDone)return;card.dataset.ozDone="1";
    if(ozStruck(it)){lockInputs(card,false);showStruck(card,strikeNote(it),null);return}
    if(locked)lockInputs(card,true);
    if(ozAdded(it)||ozIsRest(it)){card.style.borderLeft="3px solid "+(ozIsRest(it)?AMBER:BLUE)}
    var h=barHtml(k,locked,it);if(h){var main=card.querySelector(".item-card-main");var d=document.createElement("div");d.innerHTML=h;if(main)card.insertBefore(d.firstChild,main);else card.insertBefore(d.firstChild,card.firstChild)}}
if(typeof sfExpandItemCard==="function"){var _sfe=sfExpandItemCard;window.sfExpandItemCard=sfExpandItemCard=function(id){var x=_sfe.apply(this,arguments);try{var m=/^eo-item-(\d+)$/.exec(id||"");var o=curOrder();var c=document.getElementById(id);if(m&&o&&c){delete c.dataset.ozDone;decorCard(o,+m[1],ozLocked(o))}}catch(e){console.warn(e)}return x}}
function expandAll(){try{[].slice.call(document.querySelectorAll("#eo-items .item-card")).forEach(function(c){if(!c.querySelector(".eoi-name")&&typeof sfCollapsedCardHtml!=="undefined"&&sfCollapsedCardHtml.has(c.id))sfExpandItemCard(c.id)})}catch(e){}}
if(typeof openEditOrderModal==="function"){var _oem=openEditOrderModal;window.openEditOrderModal=openEditOrderModal=function(num){var x=_oem.apply(this,arguments);try{decorEdit((ordersData||[]).find(function(o){return o.num===num}))}catch(e){console.warn(e)}return x}}
function lastCard(){var rows=document.querySelectorAll("#eo-items .item-card");return rows[rows.length-1]}
function noteNew(card,html){var d=document.createElement("div");d.className="oz-new-note";d.style.cssText="margin:0 0 8px;padding:6px 10px;border-radius:8px;background:rgba(79,142,247,.10);border-left:3px solid "+BLUE+";font-size:12px";d.innerHTML=html;card.insertBefore(d,card.firstChild);card.style.borderLeft="3px solid "+BLUE}
function plainAttrs(it){var a=Object.assign({},A(it));Object.keys(a).forEach(function(k){if(k.charAt(0)==="_")delete a[k]});return a}
window.ozEditLine=function(k){var order=curOrder(),card=cardOf(k);if(!order||!card||card.dataset.ozStrike)return;var it=(order.items||[])[k];if(!it)return;
  card.dataset.ozStrike=JSON.stringify({why:"изменено"});showStruck(card,"❌ Будет зачёркнута при сохранении: вместо неё — новая строка ниже",k);
  var a=plainAttrs(it);addEditOrderItemRow({name:it.name,category:it.category||"",qty:it.qty,price:it.price,progress:0,status:"queue",date:it.date||"",attributes:a,techCard:it.techCard||null,_free:ozIsSvc(it)});
  var nc=lastCard();if(nc){nc.dataset.ozFromCard=card.id;card.dataset.ozCloneId=nc.id;noteNew(nc,"✏ Новая строка вместо поз. "+(k+1)+" — поменяйте характеристики и сохраните заказ.");nc.scrollIntoView({block:"nearest"})}updateEditOrderTotalOz()};
window.ozArchiveLine=function(k){var card=cardOf(k);if(!card||card.dataset.ozStrike)return;if(!confirm("Убрать поз. "+(k+1)+" в архив?\n\nСтрока останется в заказе зачёркнутой и не войдёт в сумму. Вернуть её сможет только офис."))return;card.dataset.ozStrike=JSON.stringify({why:"в архив"});showStruck(card,"🗄 Уйдёт в архив при сохранении",k);updateEditOrderTotalOz()};
window.ozUndoLine=function(k){var card=cardOf(k);if(!card)return;if(card.dataset.ozCloneId){var c=document.getElementById(card.dataset.ozCloneId);if(c)c.remove()}delete card.dataset.ozStrike;delete card.dataset.ozCloneId;card.classList.remove("oz-struck");card.style.opacity="";card.style.borderLeft="";var nm=card.querySelector(".eoi-name");if(nm)nm.style.textDecoration="";var nb=card.querySelector(".oz-note-box");if(nb)nb.remove();var bar=card.querySelector(".oz-bar");if(bar)bar.style.display="flex";updateEditOrderTotalOz()};
function restCat(){try{var c=(productCategories||[]).find(function(x){return/реставр/i.test(x)});return c||""}catch(e){return""}}
window.ozAddRestRow=function(k){var order=curOrder();if(!order)return;var it=(order.items||[])[k];if(!it)return;var n=k+1;
  addEditOrderItemRow({name:"Реставрация: "+it.name+" (возврат по поз. "+n+")",category:restCat(),qty:it.qty||1,price:0,progress:0,status:"queue",date:"",attributes:{"Реставрация":"возврат · "+order.num+" поз. "+n+" · "+it.name,"Дефект / работы":"",_rest_of:n},_free:true});
  var nc=lastCard();if(!nc)return;nc.dataset.ozRest=String(n);nc.style.borderLeft="3px solid "+AMBER;var d=document.createElement("div");d.className="oz-defect-box";d.style.cssText="margin:0 0 8px;padding:8px 10px;border-radius:8px;background:"+AMBER_BG+";border-left:3px solid "+AMBER+";font-size:12px";d.innerHTML='<b>🔧 Возврат на реставрацию по поз. '+n+"</b> · "+E(it.name)+'<div style="margin-top:6px"><label class="label">Что сломалось / что делаем <span style="color:var(--red)">*</span></label><input type="text" class="oz-defect" placeholder="Например: скол на столешнице, перетянуть сиденье" style="width:100%"></div><div style="margin-top:4px;color:var(--text3)">Цена 0 — по гарантии. Если реставрация платная, впишите цену в поле «Цена/ед».</div>';nc.insertBefore(d,nc.firstChild);var inp=d.querySelector(".oz-defect");if(inp)inp.focus();nc.scrollIntoView({block:"nearest"})};
window.ozReturnRest=function(k){var tab=document.querySelector("#order-modal-tabs .tab[onclick*=\"'edit'\"]");try{showOrderModalTab("edit",tab)}catch(e){}ozAddRestRow(k)};
function updateEditOrderTotalOz(){try{updateEditOrderTotal()}catch(e){}}
/* в сумме окна не считаем строки, которые будут зачёркнуты */
if(typeof updateEditOrderTotal==="function"){var _ueo=updateEditOrderTotal;window.updateEditOrderTotal=updateEditOrderTotal=function(){var x=_ueo.apply(this,arguments);try{var total=0;document.querySelectorAll("#eo-items .item-card").forEach(function(row){if(row.dataset.ozStrike||row.classList.contains("oz-struck"))return;var q=parseFloat((row.querySelector(".eoi-qty")||{}).value)||0,p=parseFloat((row.querySelector(".eoi-price")||{}).value)||0;total+=q*p});var el=document.getElementById("eo-total");if(el)el.textContent=fmtCurrency(total)}catch(e){}return x}}

/* ---------- сохранение из окна ---------- */
if(typeof saveEditedOrder==="function"){var _seo=saveEditedOrder;window.saveEditedOrder=saveEditedOrder=async function(){
  var num=typeof editingOrderNum!=="undefined"?editingOrderNum:window._editingOrderNum;var order=(ordersData||[]).find(function(o){return o.num===num});if(!order)return _seo.apply(this,arguments);
  expandAll();var err=document.getElementById("editorder-form-error");var bad=function(t){if(err){err.style.color="var(--red)";err.textContent=t}return false};
  var items=order.items||[],n=items.length,cards=[].slice.call(document.querySelectorAll("#eo-items .item-card"));var locked=ozLocked(order);
  if(isChan()&&order.createdAt){var srv=await ozSrvLocked(order.num);if(srv===true&&!locked)return bad("Наступил новый день: этот заказ уже нельзя менять, только добавлять строки. Закройте окно и откройте заказ заново.");}
  if(locked){for(var k=0;k<n;k++){if(!cards[k]||cards[k].id!=="eo-item-"+k)return bad("Строки этого заказа удалять и переставлять нельзя. Закройте окно без сохранения и откройте заказ заново.")}
    var e1=document.getElementById("eo-num");if(e1)e1.value=order.num}
  var now=new Date().toISOString(),by=who(),old=ozOld(order),i,card,attrs;
  for(i=0;i<cards.length;i++){card=cards[i];attrs={};try{attrs=JSON.parse(card.dataset.attrs||"{}")}catch(e){}
    var m=/^eo-item-(\d+)$/.exec(card.id||"");var existing=!!(m&&+m[1]<n);
    if(card.dataset.ozStrike&&!attrs._strike){var st={};try{st=JSON.parse(card.dataset.ozStrike)}catch(e){}var pe=card.querySelector(".eoi-price");var clone=card.dataset.ozCloneId?document.getElementById(card.dataset.ozCloneId):null;attrs._strike={at:now,by:by,why:st.why==="в архив"?"в архив":"изменено",price:parseFloat(pe&&pe.value)||0};if(clone&&cards.indexOf(clone)>=0)attrs._strike.to=cards.indexOf(clone)+1;if(pe){pe.disabled=false;pe.value=0;pe.disabled=true}}
    if(!existing){if(old&&!attrs._added)attrs._added={at:now,by:by};if(card.dataset.ozFromCard){var fc=document.getElementById(card.dataset.ozFromCard);if(fc&&cards.indexOf(fc)>=0)attrs._from=cards.indexOf(fc)+1}
      var d=card.querySelector(".oz-defect");if(d){if(!d.value.trim()){d.focus();return bad("Опишите, что сломалось и что делаем, в строке «🔧 Возврат на реставрацию»")}attrs["Дефект / работы"]=d.value.trim()}}
    card.dataset.attrs=JSON.stringify(attrs)}
  return _seo.apply(this,arguments)}}

/* ---------- запись в базу: у закрытого заказа только зачёркивание и новые строки ---------- */
async function ozReq(method,path,body,prefer){var h=Object.assign({},sbHeaders);if(prefer)h.Prefer=prefer;var r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{method:method,headers:h,body:body==null?undefined:JSON.stringify(body)});if(!r.ok){var t="";try{t=await r.text();var j=JSON.parse(t);t=j.message||t}catch(e){}throw new Error(t||r.status+" "+r.statusText)}return r}
if(typeof saveOrderToDB==="function"){var _sod=saveOrderToDB;window.saveOrderToDB=saveOrderToDB=async function(order){
  if(!(order&&isChan()&&ozOld(order)))return _sod.apply(this,arguments);
  window._orderSaveError="";
  try{var enc=encodeURIComponent(order.num);
    var oldRows=await sbFetch("order_items","select=id,attributes,price&order_num=eq."+enc+"&order=id.asc");oldRows=oldRows||[];var items=order.items||[];
    if(items.length<oldRows.length)throw new Error("строки этого заказа удалять нельзя");
    await ozReq("PATCH","orders?num=eq."+enc,{comment:order.comment||"",end_client:order.salonClientName||""},"return=minimal");
    for(var i=0;i<oldRows.length;i++){var oa=oldRows[i].attributes||{},na=(items[i]&&items[i].attributes)||{};if(na._strike&&!oa._strike){await ozReq("PATCH","order_items?id=eq."+oldRows[i].id,{price:0,attributes:Object.assign({},oa,{_strike:na._strike})},"return=minimal")}}
    var add=items.slice(oldRows.length);
    if(add.length)await ozReq("POST","order_items",add.map(function(it){return{order_num:order.num,name:it.name,item_type:it.itemType||it.item_type||"",category:it.category||"",qty:it.qty||1,price:it.price||0,progress:it.progress||0,status:it.status||"queue",resp:it.resp||"",date:it.date||"",attributes:it.attributes||{}}}),"return=minimal");
    return true}catch(e){console.warn("⚠️ Ошибка сохранения:",e.message);window._orderSaveError=e.message;return false}}}

/* ---------- % от суммы: у зачёркнутой строки берём её прежнюю цену ---------- */
if(typeof itemOrderAmount==="function"){window.itemOrderAmount=itemOrderAmount=function(item){return(item.qty||1)*ozPrice(item)}}
})();
