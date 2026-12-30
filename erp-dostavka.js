/* Доставка в заказе и печать «как в 1С-УНФ» (30.12.2026).
   1) В окне заказа → «✏️ Редактировать» блок «🚚 Доставка»: получатель, адрес, телефон, этаж, код, подъезд
      (колонки orders.delivery_*). Пустые поля в печати берутся из конечного клиента / карточки клиента.
   2) erpOrderDelivery(order) и erpOrderPaid(order) — общие данные для сопроводительной накладной и договора.
   3) «🧾 Договор на изготовление» — одностраничный договор по образцу печатной формы 1С «ПечатьДоговор». */
(function(){
  var F=["recipient","address","phone","floor","code","entrance"];
  var COL={recipient:"delivery_recipient",address:"delivery_address",phone:"delivery_phone",floor:"delivery_floor",code:"delivery_code",entrance:"delivery_entrance"};
  var CH={office:"Частное лицо",salon_armada:"Салон Армада",salon_nazarbayeva:"Салон Назарбаева",dealer_astana:"Дилер Астана",dealer_aktau:"Дилер Актау",dealer_atyrau:"Дилер Атырау",dealer_shymkent:"Дилер Шымкент",dealer_aktobe:"Дилер Актобе"};
  function E(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
  function clean(v){v=String(v==null?"":v).trim();return v==="—"||v==="-"?"":v}
  function person(name){name=clean(name);if(!name||typeof personsData==="undefined")return null;var n=name.toLowerCase();
    return (personsData||[]).find(function(p){return (p.name||"").trim().toLowerCase()===n})||null}
  /* Покупатель для печати: без значков и без кода канала */
  window.erpBuyerLabel=function(o){var n="";try{n=resolveCustomerName(o)}catch(e){n=(o&&o.customer)||""}
    n=clean(String(n||"").replace(/^[^\wА-Яа-яЁё«"]+/,""));if(!n||/salon_|dealer_/.test(n))n=CH[(o&&o.channel)||""]||n||"—";return n};

  /* Данные доставки для печати: то, что введено в заказе, иначе — конечный клиент / покупатель и его карточка */
  window.erpOrderDelivery=function(o){var d=(o&&o.dlv)||{},r={},src={};
    var endc=clean(o&&o.salonClientName),cust=erpBuyerLabel(o||{});
    r.recipient=clean(d.recipient)||endc||cust;src.recipient=clean(d.recipient)?"order":"auto";
    var p=person(clean(d.recipient)||endc)||((o&&(o.channel||"office")==="office")?person(cust):null);
    ["address","phone"].forEach(function(k){var v=clean(d[k]);if(v){r[k]=v;src[k]="order"}else{r[k]=p?clean(p[k]):"";src[k]=r[k]?"card":""}});
    ["floor","code","entrance"].forEach(function(k){r[k]=clean(d[k])});
    r.src=src;return r};

  /* Предоплата: поступившие оплаты по заказу; если оплат нет — по % оплаты заказа */
  window.erpOrderPaid=function(o,total){var s=0;(o&&o.paymentHistory||[]).forEach(function(p){s+=+p.amount||0});
    s=Math.round(s);if(s>0)return s;return Math.round((+total||0)*((+(o&&o.payment)||0)/100))};

  /* Цена по прайсу из строки «520 000 ₸ → …» (атрибут «Цена по прайсу»), иначе цена строки */
  window.erpItemBasePrice=function(it){var a=(it&&it.attributes)||{},t=a["Цена по прайсу"];if(!t)return +(it&&it.price)||0;
    var m=/^\s*([\d\s\u00a0]+(?:[.,]\d+)?)\s*₸/.exec(String(t));if(!m)return +it.price||0;
    var v=parseFloat(m[1].replace(/[\s\u00a0]/g,"").replace(",","."));return v>0?v:(+it.price||0)};
  window.erpItemChar=function(it){var a=(it&&it.attributes)||{};var c=[a["Основа"],a["Цвет"],a["Патина"],a["Блеск"],a["Ткань"],a["Прочее"]].filter(Boolean);if(it&&it.note)c.push(it.note);return c.join(", ")};

  /* ---------- блок «Доставка» в окне заказа ---------- */
  function ensureBlock(){if(document.getElementById("eo-dlv-box"))return;var cm=document.getElementById("eo-comment");if(!cm)return;
    var row=cm.closest(".form-row")||cm.parentNode;var box=document.createElement("div");box.id="eo-dlv-box";
    box.style.cssText="margin-bottom:12px;padding:10px 12px;background:var(--bg3);border-radius:8px;border-left:3px solid var(--green,#3ecf8e)";
    box.innerHTML='<label class="label" style="margin-bottom:6px">🚚 Доставка <span style="font-size:11px;color:var(--text3);font-weight:400">(идёт в сопроводительную накладную и договор)</span></label>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px">'+
      '<div><div style="font-size:11px;color:var(--text3)">Получатель (заказчик)</div><input id="eo-dlv-recipient" type="text" style="font-size:13px"></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Телефон получателя</div><input id="eo-dlv-phone" type="tel" style="font-size:13px"></div></div>'+
      '<div style="margin-bottom:8px"><div style="font-size:11px;color:var(--text3)">Адрес доставки</div><input id="eo-dlv-address" type="text" style="font-size:13px;width:100%"></div>'+
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">'+
      '<div><div style="font-size:11px;color:var(--text3)">Этаж</div><input id="eo-dlv-floor" type="text" style="font-size:13px"></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Код</div><input id="eo-dlv-code" type="text" style="font-size:13px"></div>'+
      '<div><div style="font-size:11px;color:var(--text3)">Подъезд</div><input id="eo-dlv-entrance" type="text" style="font-size:13px"></div></div>'+
      '<div id="eo-dlv-hint" style="font-size:11px;color:var(--text3);margin-top:6px"></div>';
    row.parentNode.insertBefore(box,row.nextSibling)}
  function fillBlock(o){ensureBlock();if(!document.getElementById("eo-dlv-box")||!o)return;var d=o.dlv||{},auto=erpOrderDelivery(Object.assign({},o,{dlv:{}}));
    F.forEach(function(k){var el=document.getElementById("eo-dlv-"+k);if(!el)return;el.value=d[k]||"";
      el.placeholder=auto[k]?"сейчас в печати: "+auto[k]:(k==="address"?"Город, улица, дом, квартира / ЖК":"");el.disabled=!window._ordersHasDelivery});
    var h=document.getElementById("eo-dlv-hint");if(h)h.innerHTML=window._ordersHasDelivery?"Пустое поле — в печать идёт то, что написано серым (конечный клиент и его карточка).":"⚠ Поля доставки ещё не записаны в базу — заполнять пока нельзя."}
  function readBlock(){var r={};F.forEach(function(k){var el=document.getElementById("eo-dlv-"+k);r[k]=el?clean(el.value):""});return r}
  function infoLine(o){var el=document.getElementById("eo-info-customer");if(!el||!o)return;var old=document.getElementById("eo-dlv-info");if(old)old.remove();
    var d=erpOrderDelivery(o);var parts=[];if(d.address)parts.push("📍 "+E(d.address));if(d.phone)parts.push("☎ "+E(d.phone));if(!parts.length)return;
    var div=document.createElement("div");div.id="eo-dlv-info";div.style.cssText="font-size:12px;color:var(--text3);margin-top:3px";div.innerHTML="🚚 "+E(d.recipient)+" &nbsp;·&nbsp; "+parts.join(" &nbsp;·&nbsp; ");el.appendChild(div)}

  if(typeof openEditOrderModal==="function"){var _oeo=openEditOrderModal;window.openEditOrderModal=openEditOrderModal=function(num){var x=_oeo.apply(this,arguments);
    try{var o=(ordersData||[]).find(function(q){return q.num===num});fillBlock(o);infoLine(o);setTimeout(function(){try{infoLine(o)}catch(e){}},400)}catch(e){console.warn("dostavka",e)}return x}}

  if(typeof saveEditedOrder==="function"){var _seo=saveEditedOrder;window.saveEditedOrder=saveEditedOrder=async function(){
    try{var num=typeof editingOrderNum!=="undefined"?editingOrderNum:window._editingOrderNum;var o=(ordersData||[]).find(function(q){return q.num===num});
      if(o&&window._ordersHasDelivery&&document.getElementById("eo-dlv-box")){var nv=readBlock(),ov=o.dlv||{};
        if(F.some(function(k){return (ov[k]||"")!==nv[k]}))o._dlvNew=nv;else delete o._dlvNew}}catch(e){console.warn("dostavka",e)}
    return _seo.apply(this,arguments)}}

  if(typeof saveOrderToDB==="function"){var _sod=saveOrderToDB;window.saveOrderToDB=saveOrderToDB=async function(order){var ok=await _sod.apply(this,arguments);
    if(ok&&order&&order._dlvNew&&window._ordersHasDelivery){var nv=order._dlvNew,body={};F.forEach(function(k){body[COL[k]]=nv[k]||null});
      try{await sbPatch("orders","num=eq."+encodeURIComponent(order.num),body);order.dlv=nv;delete order._dlvNew}
      catch(e){window._orderSaveError="доставка: "+(e.message||e);console.warn("dostavka save",e);return false}}
    return ok}}

  /* ---------- Договор на изготовление (по форме 1С «ПечатьДоговор») ---------- */
  var TERMS=[
    [0,"Заказ индивидуальный, возврату не подлежит."],
    [0,"Изменения по заказу принимаются в течении 2-х (двух) дней со дня оформления договора, с обязательным внесением в данный Договор."],
    [0,"Время доставки с 10.00 до 19.00."],
    [1,"Доставка по г.Алматы - бесплатно до подъезда, ворот частного дома или до точки вынужденной остановки грузомашины. Согласен(на) оплатить услуги подъема согласно \"Прайс-листу на платные услуги по доставке\". ______________________"],
    [0,"Доставка за пределы административных границ г. Алматы - 500 тенге/1 км., но не менее 10 000 тенге (и не более чем 30 км от черты города). Напоминание: преимущество о назначении времени и даты за пределы г. Алматы остается за продавцом. Доставка малогабаритного Товара не производится (единичные СТУЛ, ПУФИК или подобные им по массе и габаритам)."],
    [0,"Изготовитель оставляет за собой право на внесение любых технических изменений, без ущерба дизайну, которые сочтет необходимыми, без предварительного уведомления заказчика."],
    [1,"С гарантийными обязательствами указанных в «Инструкции по эксплуатации мебели фабрики «CARA hardwood» ознакомлен(а). ______________________"],
    [0,"Окраска изделия по образцу клиента и/или окраска по палитре RAL, но вне палитры предложенных стандартных цветов - наценка от 10% к стоимости изделия."],
    [0,"Максимальное сочетание цвета каркаса к образцу заказчика - до 80-90%."],
    [0,"По техническим причинам Изготовитель имеет право отказать заказчику в подборе цвета каркаса по образцу."],
    [0,"Гарантия на стеклянные, ламинированные, каменные и акриловые столешницы не распространяется."],
    [0,"Защитная пленка на сидении стульев и прочей мебели снимается Заказчиком."],
    [0,"Срок хранения готовых изделий на складе Изготовителя составляет не более 10 (десяти) суток со дня их изготовления. Стоимость дальнейшего хранения составит 1000 тенге в сутки за каждый квадратный метр занимаемой площади."],
    [0,"Заказчик обязан, при получении Товара, в запакованном виде от транспортной компании или от третьих лиц, убедиться в отсутствии на упаковках: вмятин, пробития, потертости, следов намокания или других повреждений, полученных по вине транспортной компании или третьих лиц во время перевозки. Покупатель обязан непосредственно на месте получения Товара произвести фото и видеосъемку состояния упаковки, процесс распаковки и полной проверки целостности Товара до начала его эксплуатации. В случае обнаружения брака, претензии должны предъявляться транспортной компании или третьим лицам, ответственным за доставку Товара."],
    [0,"За нарушение сроков исполнения обязательств по Договору стороны несут взаимную ответственность: при задержке поставки со стороны Изготовителя - 0.1% от суммы предоплаты в пользу Заказчика; при задержке оплаты со стороны Покупателя - 0.1% от суммы остатка в пользу Изготовителя."],
    [0,"На всю мебель предоставляется гарантия 12 (двенадцать) месяцев при условии соблюдения \"Инструкция по эксплуатации мебели фабрики «CARA hardwood»\"."]];
  window.erpContract1CTerms=TERMS;

  window.erpContract1CData=function(num){var o=(ordersData||[]).find(function(q){return q.num===num});if(!o)return null;
    var struck=function(it){try{return typeof ozStruck==="function"&&ozStruck(it)}catch(e){return false}};
    var items=(o.items||[]).filter(function(it){return !struck(it)}).map(function(it,i){var q=+it.qty||0,p=+it.price||0,b=erpItemBasePrice(it);if(b<p)b=p;
      return {idx:i+1,name:it.name||"",qty:q,base:b,disc:Math.round((b-p)*q*100)/100,sum:Math.round(q*p*100)/100,ch:erpItemChar(it)}});
    var total=0;items.forEach(function(r){total+=r.sum});total=Math.round(total*100)/100;var paid=erpOrderPaid(o,total);
    var d=erpOrderDelivery(o),seller=clean(o.seller)||clean(o.resp);var buyer=erpBuyerLabel(o);
    return {order:o,num:o.num,buyer:buyer,manager:seller||buyer,client:d.recipient,address:d.address,phone:d.phone,
      created:o.createdDate||o.date||"",due:o.deliveryDate||o.date||"",items:items,total:total,paid:paid,rest:Math.max(0,Math.round((total-paid)*100)/100),comment:o.comment||""}};

  window.erpContract1CHtml=function(d){var f=function(n){return (+n||0).toLocaleString("ru-RU",{minimumFractionDigits:0,maximumFractionDigits:2})};
    var B="border:1px solid #000;padding:2px 4px;vertical-align:top;";var H=B+"font-weight:bold;";
    var rows=d.items.map(function(r){return '<tr><td style="'+B+'text-align:center">'+r.idx+'</td><td style="'+B+'">'+E(r.name)+'</td><td style="'+B+'text-align:right">'+f(r.qty)+'</td><td style="'+B+'text-align:right">'+f(r.base)+'</td><td style="'+B+'text-align:right">'+(r.disc?f(r.disc):"")+'</td><td style="'+B+'font-size:7.5pt">'+E(r.ch)+'</td><td style="'+B+'text-align:right;font-weight:600">'+f(r.sum)+'</td></tr>'}).join("");
    var tot=function(l,v,b){return '<tr><td style="'+H+'">'+l+'</td><td style="'+B+'text-align:right;'+(b?"font-weight:bold":"")+'">'+(v==null?"&nbsp;":f(v))+'</td></tr>'};
    return '<div class="inv-paper" style="font-size:8.5pt">'+
      '<table style="width:100%;border-collapse:collapse;margin-bottom:8px">'+
      '<tr><td style="'+H+'width:22%">'+E(d.buyer)+'</td><td colspan="2" style="'+H+'text-align:center">ДОГОВОР НА ИЗГОТОВЛЕНИЕ МЕБЕЛИ ПО ИНДИВИДУАЛЬНОМУ ЗАКАЗУ №</td><td style="'+H+'text-align:center;white-space:nowrap">'+E(d.num)+'</td></tr>'+
      '<tr><td style="'+H+'">Менеджер</td><td style="'+B+'text-align:center;font-weight:600">'+E(d.manager)+'</td><td style="'+H+'white-space:nowrap">Дата оформления заказа</td><td style="'+H+'text-align:center">'+E(d.created)+'</td></tr>'+
      '<tr><td style="'+H+'">Заказчик</td><td style="'+B+'font-weight:600">'+E(d.client)+(d.phone?' &nbsp;☎ '+E(d.phone):'')+'</td><td style="'+H+'white-space:nowrap">Дата исполнения заказа</td><td style="'+H+'text-align:center">'+E(d.due)+'</td></tr>'+
      '<tr><td style="'+H+'">Адрес</td><td colspan="3" style="'+B+'">'+(E(d.address)||"&nbsp;")+'</td></tr></table>'+
      '<table style="width:100%;border-collapse:collapse"><tr style="background:#eee"><th style="'+B+'width:22px">№</th><th style="'+B+'">Номенклатура</th><th style="'+B+'width:52px">Количество</th><th style="'+B+'width:72px">Цена</th><th style="'+B+'width:72px">Скидка/Наценка</th><th style="'+B+'">Характеристика</th><th style="'+B+'width:80px">Всего</th></tr>'+rows+'</table>'+
      '<table style="width:100%;border-collapse:collapse;margin-top:-1px"><tr><td style="width:45%;vertical-align:top;padding:0;border:none"><table style="width:100%;border-collapse:collapse">'+
      tot("Всего за товар",d.total,true)+tot("Услуги подъема и заноса:",null)+tot("УПАКОВКА (если есть):",null)+tot("Доставка по РК (если есть):",null)+tot("ИТОГО:",d.total,true)+tot("ПРЕДОПЛАТА:",d.paid,true)+tot("ОСТАТОК:",d.rest,true)+
      '</table></td><td style="'+B+'vertical-align:top"><div style="font-weight:bold;text-align:center;margin-bottom:4px">ПОЯСНЕНИЯ К ЗАКАЗУ</div><div style="white-space:pre-wrap">'+E(d.comment)+'</div></td></tr></table>'+
      '<ol style="margin:10px 0 0 0;padding-left:18px;font-size:7.5pt;line-height:1.35">'+TERMS.map(function(t){return '<li style="margin-bottom:2px'+(t[0]?';font-weight:bold':'')+'">'+E(t[1])+'</li>'}).join("")+'</ol>'+
      '<div style="font-size:7.5pt;margin-top:4px">Заказ подтверждаю, с условиями Договора ознакомлен(а) и согласен(на). ______________________</div></div>'};

  window.generateContract1C=function(num){var d=erpContract1CData(num);if(!d){alert("Заказ не найден");return}
    var t=document.getElementById("inv-preview-title"),b=document.getElementById("inv-preview-body");if(!t||!b){alert("Окно печати не найдено");return}
    t.textContent="Договор "+d.num+" · "+d.client;b.innerHTML=erpContract1CHtml(d);
    var xb=document.querySelector('#invoicePreviewModal button[onclick^="downloadInvoiceExcel"]');if(xb)xb.style.display="none";
    showModal("invoicePreviewModal")};
})();
