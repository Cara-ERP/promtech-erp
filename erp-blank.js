/* Бланк пожеланий клиента для нестандартного заказа (02.01.2027).
   1) Форма «Запрос на расчёт» (дилер, продавец салона, офис): тип изделия → поля по типу, обязательные отмечены *,
      без них запрос не отправить. Фото/эскиз с камеры телефона. Бланк пишется текстом в описание проекта
      и (если в базе есть столбец projects.blank) целиком в projects.blank.
   2) Карточка проекта: блок «📋 Бланк пожеланий» + печать.
   3) Техподготовка: «📋 Бланки на просчёт (N)» — запросы с бланками, «🛠 Разбор КТО» (внутренний комментарий,
      дилеру не виден). В Очереди КТО у позиции из проекта ссылка «📋 бланк».
   4) 📬 «📐 Открыть проект» у тех, у кого нет раздела CRM (КТО), открывает бланк в Техподготовке.
   Расчёт себестоимости не здесь (erp-sebest.js / erp-normy.js). Формат бланка читать через erpBlankGet. */
(function(){
"use strict";
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function $(id){return document.getElementById(id)}
function num(v){var n=parseFloat(String(v==null?"":v).replace(",",".").replace(/\s/g,""));return isFinite(n)?n:0}
function me(){try{var r=(typeof getCurrentRole==="function"&&getCurrentRole())||{};return{login:window._currentUser||"",name:r.name||window._currentUser||"",r:r}}catch(e){return{login:"",name:"",r:{}}}}
function toast(m,err){try{if(typeof prjToast==="function")return prjToast(m,err)}catch(e){}try{alert(m)}catch(e){}}

/* ---------- справочник полей ---------- */
var A=function(k){try{return(typeof attrCatalog!=="undefined"&&attrCatalog&&attrCatalog[k])||[]}catch(e){return[]}};
var L={
  material:["Массив бука","Массив дуба","МДФ","МДФ + шпон","ЛДСП","Фанера","Металл","Как в модели"],
  fasad:["Со стеклом","Глухие","С зеркалом","Открытые (без дверей)","Как в модели"],
  glass:["Прозрачное","Тонированное","Матовое","Рифлёное","Без стекла"],
  back:["Как корпус","Зеркало","Стекло","ДВП","Ткань"],
  handles:["Как в модели","Без ручек (тип-он)","Скрытые","Своя модель ручки"],
  legs:["Как в модели","Ножки","Цоколь","Подстолье","Своя модель"],
  top:["Как корпус","Шпон","Камень","Стекло","Керамика","МДФ крашеный"],
  light:["Нет","LED по полкам","LED по периметру"],
  opening:["Распашные","Купе","Выдвижные","Открытый стеллаж"],
  form:["Прямоугольный","Овальный","Круглый","Трапеция","Квадратный"],
  slide:["Не раздвижной","Раздвижной"],
  sleep:["1400×2000","1600×2000","1800×2000","2000×2000","900×2000"],
  headmat:["Ткань","Дерево","Ткань + дерево","Кожа/экокожа"],
  headdec:["Гладкое","Каретная стяжка","Вертикальные швы","Горизонтальные швы","Резьба","Узор по фото"],
  bedbase:["Ламели","Подъёмный механизм","Ламели + ящик"],
  softkind:["Диван","Кресло","Пуф","Стул","Банкетка","Полукресло"],
  stitch:["Гладко","Каретная стяжка","Канты","Стёжка","По фото"],
  fill:["Мягко","Средне","Жёстко"],
  arms:["Нет","Деревянные","Мягкие"],
  mech:["Нет","Еврокнижка","Дельфин","Выкатной","Аккордеон"],
  zamer:["Замер сделан","Нужен замер","По эскизу клиента"],
  plan:["Прямая","Угловая","П-образная","С островом"],
  yesno:["Нет","Да"],
  closers:["С доводчиками","Без доводчиков"]
};
/* f(key, подпись, список подсказок | "num", обязательно) */
function f(k,l,o,req,ph){return{k:k,l:l,o:o||null,req:!!req,ph:ph||""}}
var COMMON_COLOR=[f("color","Цвет / покраска",function(){return A("Цвет")},1,"напр.: Венге бук, RAL 7043, по образцу"),f("gloss","Блеск",function(){return A("Блеск")}),f("patina","Патина",function(){return A("Патина")})];
var SZ3={w:"Ширина",d:"Глубина",h:"Высота"},SZT={w:"Длина",d:"Ширина",h:"Высота"};
var TYPES=[
 {id:"vit",n:"Витрина",sz:SZ3,szReq:1,mat:"Материал корпуса",f:[f("fasad","Фасады",L.fasad,1),f("doors","Сколько дверей","num",1),f("shelves","Сколько полок","num",1),f("shelfmat","Полки из",["Стекло","Как корпус"]),f("glass","Стекло",L.glass),f("back","Задняя стенка",L.back),f("handles","Ручки",L.handles,1),f("legs","Ножки или цоколь",L.legs,1),f("light","Подсветка",L.light),f("cornice","Карниз",["Нет","Как в модели","Другой (в пожеланиях)"])]},
 {id:"shk",n:"Шкаф, стеллаж",sz:SZ3,szReq:1,mat:"Материал корпуса",f:[f("fasad","Фасады",L.fasad,1),f("doors","Сколько дверей","num",1),f("opening","Открывание",L.opening),f("shelves","Сколько полок","num",1),f("inner","Внутри (штанга, ящики)",["Только полки","Штанга для одежды","Ящики внутри","Штанга + полки"]),f("back","Задняя стенка",L.back),f("handles","Ручки",L.handles,1),f("legs","Ножки или цоколь",L.legs,1),f("cornice","Карниз",["Нет","Как в модели","Другой (в пожеланиях)"])]},
 {id:"sten",n:"Стенка, кабинет",sz:SZ3,szReq:1,mat:"Материал корпуса",f:[f("modules","Из каких секций",null,1,"напр.: 2 пенала + ТВ-тумба + полки, стол с тумбой"),f("fasad","Фасады",L.fasad,1),f("shelves","Полки",null,0,"сколько и где"),f("back","Задняя стенка",L.back),f("handles","Ручки",L.handles,1),f("legs","Ножки или цоколь",L.legs,1),f("light","Подсветка",L.light)]},
 {id:"kom",n:"Комод, тумба",sz:SZ3,szReq:1,mat:"Материал корпуса",f:[f("drawers","Сколько ящиков","num",1),f("doors","Двери",null,0,"сколько, если есть"),f("closers","Доводчики",L.closers),f("top","Столешница",L.top),f("handles","Ручки",L.handles,1),f("legs","Ножки или цоколь",L.legs,1)]},
 {id:"kon",n:"Консоль",sz:SZ3,szReq:1,mat:"Материал корпуса",f:[f("top","Столешница",L.top,1),f("legs","Ножки",L.legs,1),f("drawers","Ящики",null,0,"сколько, если есть"),f("mirror","Зеркало в комплекте",["Нет","Да, размер в пожеланиях"])]},
 {id:"stol",n:"Стол",sz:SZT,szReq:1,mat:"Материал",f:[f("form","Форма",L.form,1),f("slide","Раздвижной",L.slide,1),f("inserts","Вставки",null,0,"напр.: 2 × 500 мм"),f("top","Столешница",L.top,1),f("topthk","Толщина столешницы, мм","num"),f("edge","Кромка / профиль",["Прямая","Фрезерованная","Скос","Как в модели"]),f("base","Подстолье или ножки",L.legs,1),f("tglass","Стекло на столешницу",L.yesno)]},
 {id:"kro",n:"Кровать",sz:SZ3,szReq:0,szNote:"общие габариты, если знаете",mat:"Материал каркаса",f:[f("sleep","Спальное место",L.sleep,1),f("head","Высота изголовья, мм","num",1),f("headmat","Изголовье из",L.headmat,1),f("headdec","Отделка изголовья",L.headdec),f("fabric","Ткань",function(){return fabrics()},0,"если изголовье в ткани"),f("bedbase","Основание",L.bedbase,1),f("legs","Ножки",L.legs)]},
 {id:"soft",n:"Мягкая мебель, стул",sz:SZ3,szReq:0,szNote:"если не как в модели",mat:"Каркас / дерево",f:[f("softkind","Что",L.softkind,1),f("fabric","Ткань",function(){return fabrics()},1,"название ткани и цвет, или «позже — выберет клиент»"),f("stitch","Стёжка / узор",L.stitch),f("fill","Мягкость",L.fill),f("legs","Ножки",L.legs,1),f("arms","Подлокотники",L.arms),f("mech","Механизм",L.mech)]},
 {id:"kuh",n:"Кухня",sz:SZ3,szReq:0,szNote:"длина по стенам — в пожеланиях",mat:"Материал корпуса",photoReq:1,f:[f("zamer","Замер",L.zamer,1),f("plan","Планировка",L.plan,1),f("fasad","Фасады",null,0,"материал, фрезеровка"),f("top","Столешница",L.top),f("tech","Встроенная техника",null,0,"что встраиваем"),f("handles","Ручки",L.handles)]},
 {id:"dr",n:"Другое",sz:SZ3,szReq:1,mat:"Материал",f:[]}
];
function typeOf(id){return TYPES.filter(function(t){return t.id===id})[0]||null}
var _fab=null;
function fabrics(){var s={};A("Ткань").forEach(function(x){s[x]=1});(_fab||[]).forEach(function(x){s[x]=1});return Object.keys(s).slice(0,600)}
function loadFabrics(){if(_fab)return;_fab=[];try{
  if(typeof warehouseData!=="undefined"&&Array.isArray(warehouseData)&&warehouseData.length){warehouseData.forEach(function(w){if(/ткан|обивоч/i.test(w.category||""))_fab.push(String(w.name||"").trim())});return}
  if(typeof sbFetch==="function")sbFetch("warehouse","select=name&category=eq."+encodeURIComponent("Ткань/Обивочные")+"&limit=2000").then(function(r){(r||[]).forEach(function(w){var n=String(w.name||"").trim();if(n&&_fab.indexOf(n)<0)_fab.push(n)});var dl=$("blk-dl-fabric");if(dl)dl.innerHTML=fabrics().map(function(x){return'<option value="'+E(x)+'">'}).join("")}).catch(function(){})
}catch(e){}}

/* ---------- бланк в форме запроса ---------- */
var BL={type:"",vals:{}};
function fieldsOf(t){return[{k:"material",l:t.mat,o:L.material,req:t.id!=="kuh"&&t.id!=="dr"?1:0}].concat(COMMON_COLOR).concat(t.f)}
function inpHtml(fd){var id="blk-f-"+fd.k,v=BL.vals[fd.k]||"",lab='<label style="font-size:12px;color:var(--text3)">'+E(fd.l)+(fd.req?' <b style="color:var(--red)">*</b>':"")+"</label>";
  if(fd.o==="num")return"<div>"+lab+'<input id="'+id+'" data-k="'+fd.k+'" type="number" min="0" inputmode="numeric" value="'+E(v)+'" placeholder="'+E(fd.ph)+'" oninput="erpBlankSet(this)" style="width:100%"></div>';
  var o=typeof fd.o==="function"?fd.o():fd.o,dl=o&&o.length?'<datalist id="blk-dl-'+fd.k+'">'+o.map(function(x){return'<option value="'+E(x)+'">'}).join("")+"</datalist>":"";
  return"<div>"+lab+'<input id="'+id+'" data-k="'+fd.k+'" type="text" autocomplete="off" value="'+E(v)+'"'+(dl?' list="blk-dl-'+fd.k+'"':"")+' placeholder="'+E(fd.ph||(o&&o.length?"выберите или впишите":""))+'" oninput="erpBlankSet(this)" style="width:100%">'+dl+"</div>"}
function formHtml(){var t=typeOf(BL.type);
  var chips=TYPES.map(function(x){var on=x.id===BL.type;return'<button type="button" class="btn btn-sm '+(on?"btn-primary":"btn-ghost")+'" style="margin:0 6px 6px 0" onclick="erpBlankType(\''+x.id+'\')">'+E(x.n)+"</button>"}).join("");
  var h='<div style="font-weight:700;margin-bottom:6px">📋 Бланк пожеланий клиента</div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Выберите тип изделия. Поля со <b style="color:var(--red)">*</b> обязательны: без них запрос не отправится, и КТО не придётся переспрашивать.</div>'+
    '<div>'+chips+"</div>";
  if(!t)return h+(isClient()?'<div style="font-size:12px;color:var(--amber,#b7791f)">Сначала выберите тип изделия <b style="color:var(--red)">*</b></div>':'<div style="font-size:12px;color:var(--text3)">Для офиса бланк по желанию: без типа проект создаётся как раньше.</div>');
  var s=t.sz,sv=function(k){return E(BL.vals["sz_"+k]||"")};
  h+='<div style="margin-top:4px"><label style="font-size:12px;color:var(--text3)">Размеры, мм'+(t.szReq?' <b style="color:var(--red)">*</b>':"")+(t.szNote?" ("+E(t.szNote)+")":"")+'</label><div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+
    ["w","d","h"].map(function(k){return'<input id="blk-sz-'+k+'" data-k="sz_'+k+'" type="number" min="0" inputmode="numeric" placeholder="'+E(s[k])+'" title="'+E(s[k])+'" value="'+sv(k)+'" oninput="erpBlankSet(this)" style="width:110px">'}).join('<span style="color:var(--text3)">×</span>')+
    (t.id==="stol"?'<span style="font-size:11px;color:var(--text3)">круглый стол: диаметр в «Длина», «Ширина» пусто</span>':"")+
    '<span style="margin-left:auto"></span><label style="font-size:12px;color:var(--text3)">Кол-во <b style="color:var(--red)">*</b></label><input id="blk-qty" data-k="qty" type="number" min="1" value="'+E(BL.vals.qty||"1")+'" oninput="erpBlankSet(this)" style="width:70px"></div></div>';
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;margin-top:8px">'+fieldsOf(t).map(inpHtml).join("")+"</div>";
  h+='<div style="margin-top:8px"><label style="font-size:12px;color:var(--text3)">📷 Фото примера или эскиз с телефона'+(t.photoReq?' <b style="color:var(--red)">*</b>':"")+'</label>'+
    '<input id="blk-photo" type="file" accept="image/*" capture="environment" multiple onchange="erpBlankPhotos(this)" style="width:100%"><div id="blk-photo-n" style="font-size:11px;color:var(--text3)"></div></div>';
  return h}
function render(){var b=$("blk-inner")||$("blk-box");if(!b)return;var keep=BL.photos||[];b.innerHTML=formHtml();var n=$("blk-photo-n");if(n&&keep.length)n.textContent="Добавлено фото: "+keep.length}
window.erpBlankType=function(id){BL.type=id;render();loadFabrics();var first=document.querySelector("#blk-box #blk-sz-w");if(first)try{first.focus()}catch(e){}};
window.erpBlankSet=function(el){BL.vals[el.dataset.k]=el.value;el.style.borderColor=""};
window.erpBlankPhotos=function(el){BL.photos=(BL.photos||[]).concat([].slice.call(el.files||[]));var n=$("blk-photo-n");if(n)n.textContent="Добавлено фото: "+BL.photos.length;try{el.value=""}catch(e){}};

function sizeStr(v,t){var w=num(v.sz_w),d=num(v.sz_d),h=num(v.sz_h);if(!w&&!d&&!h)return"";if(t&&t.id==="stol"&&w&&!d&&/Круг/i.test(v.form||""))return"Ø"+w+(h?"×"+h:"");return[w,d,h].filter(function(x){return x}).join("×")}
function collect(){var t=typeOf(BL.type);if(!t)return{err:["Тип изделия"],t:null};var v=BL.vals,miss=[],bad=[];
  if(t.szReq){var round=t.id==="stol"&&/Круг/i.test(v.form||"");if(!num(v.sz_w))miss.push(t.sz.w);if(!round&&!num(v.sz_d))miss.push(t.sz.d);if(t.id!=="stol"&&!num(v.sz_h))miss.push(t.sz.h)}
  if(!(num(v.qty)>0))miss.push("Кол-во");
  var fl={};fieldsOf(t).forEach(function(fd){var x=String(v[fd.k]||"").trim();if(fd.req&&!x){miss.push(fd.l);bad.push(fd.k)}if(x)fl[fd.k]={l:fd.l,v:x}});
  if(t.photoReq&&!(BL.photos||[]).length&&!(($("prjn-files")||{}).files||[]).length)miss.push("Фото или эскиз");
  var b={v:1,type:t.id,typeName:t.n,size:{w:num(v.sz_w)||null,d:num(v.sz_d)||null,h:num(v.sz_h)||null},sizeText:sizeStr(v,t),qty:num(v.qty)||1,fields:fl,by:me().login,at:new Date().toISOString()};
  return{err:miss,bad:bad,t:t,b:b}}
function text(b){if(!b)return"";var ln=["📋 БЛАНК ПОЖЕЛАНИЙ: "+(b.typeName||b.type)];ln.push("Размер: "+(b.sizeText?b.sizeText+" мм":"—")+" · Кол-во: "+(b.qty||1));
  Object.keys(b.fields||{}).forEach(function(k){var x=b.fields[k];ln.push(x.l+": "+x.v)});return ln.join("\n")}
window.erpBlankText=text;
window.erpBlankGet=function(p){try{if(p!=null&&typeof p!=="object"){var id=p;p=(typeof prjData!=="undefined"&&prjData||[]).filter(function(x){return String(x.id)===String(id)||x.num===id})[0]||(KB.list||[]).filter(function(x){return String(x.id)===String(id)||x.num===id})[0]}if(!p)return null;var b=p.blank;if(typeof b==="string")b=JSON.parse(b);return b&&b.type?b:null}catch(e){return null}};

function install(){
  var o=window.prjOpenNew;if(typeof o==="function"&&!o.__erpStub&&!o._blk){
    var w=function(){var r=o.apply(this,arguments);try{inject()}catch(e){console.warn("бланк:",e)}return r};w._blk=1;window.prjOpenNew=w}
  var c=window.prjCreate;if(typeof c==="function"&&!c.__erpStub&&!c._blk){
    var w2=async function(){if(!$("blk-box"))return c.apply(this,arguments);return create(c,this,arguments)};w2._blk=1;window.prjCreate=w2}
  var rc=window.prjRenderCard;if(typeof rc==="function"&&!rc._blk){var w3=function(){var r=rc.apply(this,arguments);try{cardBlock()}catch(e){console.warn("бланк в карточке:",e)}return r};w3._blk=1;window.prjRenderCard=w3}
  var nt=window.prjFromNt;if(typeof nt==="function"&&!nt._blk){var w4=function(id){if(!hasCrm()){try{closeModal("ntModal")}catch(e){}return window.erpBlankKto(id)}return nt.apply(this,arguments)};w4._blk=1;window.prjFromNt=w4}
  var rp=window.renderProjects;if(typeof rp==="function"&&!rp._blk){var w7=function(){var r=rp.apply(this,arguments);try{relabel()}catch(e){}return r};w7._blk=1;window.renderProjects=w7}
  var pm=window.openProductModal;if(typeof pm==="function"&&!pm._blk){var w8=function(){var r=pm.apply(this,arguments);try{hideDelReq()}catch(e){}if(r&&typeof r.then==="function")r.then(function(){try{hideDelReq()}catch(e){}});return r};w8._blk=1;window.openProductModal=w8}
  var tr=window.tpRender;if(typeof tr==="function"&&!tr._blk){var w5=function(){var r=tr.apply(this,arguments);try{tpHook()}catch(e){}return r};w5._blk=1;window.tpRender=w5}
  var kr=window.kqRerender;if(typeof kr==="function"&&!kr._blk){var w6=function(){var r=kr.apply(this,arguments);try{tpHook()}catch(e){}return r};w6._blk=1;window.kqRerender=w6}
  return typeof window.prjOpenNew==="function"&&window.prjOpenNew._blk&&window.prjCreate&&window.prjCreate._blk}
/* у дилеров и салонов кнопка «+ Новый проект» называется «+ Запрос на расчёт» (его слово 02.01), у офиса как было */
function relabel(){var cl=isClient();[].slice.call(document.querySelectorAll('#page-crm button[onclick="prjOpenNew()"]')).forEach(function(b){var t=cl?"+ Запрос на расчёт":"+ Новый проект";if(/Новый проект|Запрос на расчёт/.test(b.textContent)&&b.textContent!==t)b.textContent=t});
  var box=document.getElementById("prj-list");if(box&&cl&&/Нажмите «\+ Новый проект»/.test(box.textContent)){box.innerHTML=box.innerHTML.replace("Нажмите «+ Новый проект».","Нажмите «+ Запрос на расчёт».")}}
/* карточка товара: галочку «Пометить на удаление» дилерам и салонам не показываем (его слово 02.01), у офиса как было */
function hideDelReq(){var el=document.getElementById("pm-delete-request");if(!el)return;var r=me().r||{};if(r.channel||isClient()){el.style.display="none";var c=document.getElementById("pm-delete-check");if(c)c.checked=false}}
function hasCrm(){var u=me();if(u.login==="director")return true;var p=(u.r&&u.r.pages)||[];return p.indexOf("crm")>=0}
function inject(){BL={type:"",vals:{qty:"1"},photos:[]};var t=$("prjn-title");if(!t||$("blk-box"))return;
  var wrap=t.parentNode,box=document.createElement("div");box.id="blk-box";
  box.style.cssText="padding:10px 12px;border-radius:10px;border:1px solid var(--accent);background:rgba(79,142,247,.06)";
  box.innerHTML='<div id="blk-inner"></div>';wrap.parentNode.insertBefore(box,wrap);render();
  var lab=wrap.querySelector("label");if(lab)lab.innerHTML='Название <span style="font-size:11px">(можно пусто: соберу из типа и размера)</span>';
  t.placeholder="Напр.: Витрина по фото клиента";
  var d=$("prjn-desc");if(d){var dw=d.parentNode,dl=dw.querySelector("label");if(dl)dl.innerHTML='<b style="color:var(--text2)">Прочие пожелания</b> — всё, что не вошло в поля выше';d.placeholder="Напр.: резьба по фото, особая фурнитура, место установки, подъём на этаж, пожелания по сроку…";d.rows=3;dw.style.marginTop="8px";box.appendChild(dw)}
  var fl=$("prjn-files");if(fl){var l2=fl.parentNode.querySelector("label");if(l2)l2.textContent="Чертежи, скрины, файлы (можно несколько)"}
  var bt=$("prjn-save");if(bt&&isClient())bt.textContent="📨 Отправить бланк";
  loadFabrics()}
function isClient(){try{return typeof prjIsClient==="function"&&!!prjIsClient()}catch(e){return false}}
async function create(orig,self,args){if(!BL.type&&!isClient())return orig.apply(self,args);var r=collect();
  if(r.err.length){toast("Заполните в бланке: "+r.err.join(", "),1);(r.bad||[]).forEach(function(k){var el=$("blk-f-"+k);if(el)el.style.borderColor="var(--red)"});
    if(r.t){["w","d","h"].forEach(function(k){var el=$("blk-sz-"+k);if(el&&!num(el.value)&&r.err.indexOf(r.t.sz[k])>=0)el.style.borderColor="var(--red)"})}
    var box=$("blk-box");if(box)try{box.scrollIntoView({block:"start"})}catch(e){}return}
  var b=r.b,ti=$("prjn-title");if(ti&&!ti.value.trim())ti.value=b.typeName+(b.sizeText?" "+b.sizeText:"")+" по бланку";
  var d=$("prjn-desc"),free=d?d.value.trim():"";if(d)d.value=text(b)+(free?"\nПрочие пожелания: "+free:"");
  if(free)b.wish=free;
  var bs=$("prjn-base"),ch=$("prjn-chg");if(bs&&bs.value.trim())b.base=bs.value.trim();if(ch&&ch.value.trim())b.chg=ch.value.trim();
  try{var bp=b.base&&(typeof catalogData!=="undefined"&&catalogData||[]).filter(function(x){return x.name===b.base})[0];if(bp)b.base_id=bp.id}catch(e){}
  var po=window.prjOpen,newId=null;window.prjOpen=function(id){newId=id;window.prjOpen=po;return po.apply(this,arguments)};
  try{await orig.apply(self,args)}finally{if(window.prjOpen!==po)window.prjOpen=po}
  if(newId==null){if(d)d.value=free;return}
  /* фото с телефона — к файлам запроса */
  if((BL.photos||[]).length){try{var cl=typeof prjIsClient==="function"&&prjIsClient();await prjUploadFiles(newId,cl?"customer":"designer",BL.photos,false);try{prjRenderCard()}catch(e){}}catch(e){toast("Фото не загрузились: "+(e.message||e),1)}}
  try{await sbPatch("projects","id=eq."+newId,{blank:b});var p=(prjData||[]).filter(function(x){return x.id===newId})[0];if(p){p.blank=b;try{prjRenderCard()}catch(e){}}}
  catch(e){/* столбца blank ещё нет: бланк уже в описании текстом */}
}

/* ---------- карточка проекта ---------- */
function blankHtml(b,opt){opt=opt||{};var rows=[["Тип",b.typeName||b.type],["Размер, мм",b.sizeText||"—"],["Кол-во",b.qty||1]];
  if(b.base)rows.push(["Основа из каталога",b.base]);if(b.chg)rows.push(["Что меняем",b.chg]);
  Object.keys(b.fields||{}).forEach(function(k){rows.push([b.fields[k].l,b.fields[k].v])});if(b.wish)rows.push(["Прочие пожелания",b.wish]);
  return'<table style="width:100%;border-collapse:collapse;font-size:13px">'+rows.map(function(r){return'<tr><td style="padding:3px 8px 3px 0;color:var(--text3,#666);width:38%;vertical-align:top;border-bottom:1px solid var(--border,#ddd)">'+E(r[0])+'</td><td style="padding:3px 0;border-bottom:1px solid var(--border,#ddd);font-weight:600">'+E(r[1])+"</td></tr>"}).join("")+"</table>"}
function cardBlock(){var p=(typeof prjData!=="undefined"&&prjData||[]).filter(function(x){return x.id===prjCurId})[0];if(!p)return;var b=window.erpBlankGet(p);if(!b)return;
  var body=$("prjModalBody");if(!body||$("blk-card"))return;var hd=body.querySelector(".modal-header");var el=document.createElement("div");el.id="blk-card";
  el.style.cssText="margin:8px 0 12px;padding:10px 12px;border-radius:10px;border:1px solid var(--accent);background:rgba(79,142,247,.06)";
  el.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px"><b>📋 Бланк пожеланий</b><span style="font-size:11px;color:var(--text3)">'+E(b.typeName||"")+'</span><button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="erpBlankPrint('+p.id+')">🖨 Печать бланка</button></div>'+blankHtml(b)+'<div id="blk-sebest"></div>';
  if(hd&&hd.nextSibling)body.insertBefore(el,hd.nextSibling);else body.insertBefore(el,body.firstChild)
  sebest($("blk-sebest"),p,b)}
function sebest(el,p,b){if(!el||typeof window.erpSebestBlock!=="function")return;try{window.erpSebestBlock(el,{product_id:b.base_id||null,name:b.base||p.title,qty:b.qty||1,size:b.size||null,tech:null,project_id:p.id,blank:b})}catch(e){console.warn("себестоимость в бланке:",e)}}
window.erpBlankPrint=function(id){var p=(typeof prjData!=="undefined"&&prjData||[]).concat(KB.list||[]).filter(function(x){return String(x.id)===String(id)})[0];if(!p)return;var b=window.erpBlankGet(p);if(!b)return;
  var fl=(KB.files[p.id]||((typeof prjFiles!=="undefined"&&prjFiles)||[]).filter(function(x){return x.project_id===p.id&&!x.internal}));
  var html='<!doctype html><html><head><meta charset="utf-8"><title>Бланк '+E(p.num||"")+'</title><style>body{font-family:Arial,sans-serif;margin:24px;color:#111}h2{margin:0 0 4px}td{font-size:13px}</style></head><body>'+
    "<h2>Бланк пожеланий "+E(p.num||"")+"</h2><div style=\"margin-bottom:10px;color:#555\">"+E(p.title||"")+" · "+E(p.customer_name||p.channel||"")+" · от "+E(p.created_by_name||p.created_by||"")+(p.due_date?" · срок "+E(p.due_date):"")+"</div>"+
    blankHtml(b).replace(/var\(--[a-z0-9]+,?([^)]*)\)/g,"$1")+
    (fl.length?'<div style="margin-top:12px;font-size:12px">Файлы и фото в ERP: '+fl.map(function(x){return E(x.file_name)}).join(", ")+"</div>":"")+
    '<div style="margin-top:40px;display:flex;gap:60px;font-size:13px"><div>Принял КТО: ____________</div><div>Дата: ____________</div></div></body></html>';
  var w=window.open("","_blank");if(!w){toast("Браузер не дал открыть окно печати",1);return}w.document.write(html);w.document.close();try{w.focus();setTimeout(function(){w.print()},300)}catch(e){}};

/* ---------- Техподготовка: бланки на просчёт ---------- */
var KB={list:[],files:{},cm:{},loaded:false,loading:false,cols:true};
window.KB_BLANK=KB;
async function kbLoad(force){if(KB.loading||(KB.loaded&&!force))return;KB.loading=true;
  try{var since=new Date(Date.now()-120*864e5).toISOString().slice(0,10);var q="select=id,num,title,channel,customer_name,description,status,due_date,created_by,created_by_name,created_at,responsible_name,blank&created_at=gte."+since+"&order=created_at.desc&limit=300";
    var rows;try{rows=await sbFetch("projects",q)}catch(e){rows=await sbFetch("projects",q.replace(",blank",""));KB.cols=false}
    KB.list=(rows||[]).filter(function(p){return p.status!=="closed"});
    var ids=KB.list.map(function(p){return p.id});KB.files={};KB.cm={};
    if(ids.length){var inn="project_id=in.("+ids.join(",")+")";var r=await Promise.all([sbFetch("project_files","select=id,project_id,file_name,storage_path,mime,internal&"+inn+"&order=created_at.asc&limit=3000"),sbFetch("project_comments","select=id,project_id,author_name,text,internal,created_at&"+inn+"&order=created_at.asc&limit=3000")]);
      (r[0]||[]).forEach(function(x){(KB.files[x.project_id]=KB.files[x.project_id]||[]).push(x)});(r[1]||[]).forEach(function(x){if(/^🛠 Разбор КТО/.test(x.text||""))(KB.cm[x.project_id]=KB.cm[x.project_id]||[]).push(x)})}
    KB.loaded=true}catch(e){KB.err=e.message||String(e)}KB.loading=false}
function hasBlankText(p){return/📋 БЛАНК ПОЖЕЛАНИЙ/.test(p.description||"")}
function kbOpen(p){return p.status==="request"||p.status==="calc"}
function kbCount(){return KB.list.filter(function(p){return kbOpen(p)&&(window.erpBlankGet(p)||hasBlankText(p))&&!(KB.cm[p.id]||[]).length}).length}
function tpHook(){var kc=$("tp-v-kc");if(kc&&!$("tp-v-kb")){var b=document.createElement("button");b.className="btn btn-ghost btn-sm";b.id="tp-v-kb";b.title="Запросы на просчёт от дилеров и салонов с бланком пожеланий клиента";b.textContent="📋 Бланки на просчёт";b.onclick=function(){window.erpBlankKto()};kc.parentNode.insertBefore(b,kc.nextSibling);
    kbLoad().then(function(){var x=$("tp-v-kb");if(x){var n=kbCount();x.textContent="📋 Бланки на просчёт"+(n?" ("+n+")":"")}})}
  kqLinks()}
/* ссылка «📋 бланк» в Очереди КТО */
var _kqLinkProj=null;
function kqLinks(){var tb=$("kq-table");if(!tb||tb._blk===tb.rows.length)return;var oi={};(typeof ordersData!=="undefined"&&ordersData||[]).forEach(function(o){if(o&&o.num&&!oi[o.num])oi[o.num]=o});
  var need=[];[].slice.call(tb.querySelectorAll("tr[data-key]")).forEach(function(tr){var k=tr.getAttribute("data-key"),i=k.lastIndexOf("|"),o=oi[k.slice(0,i)],it=o&&(o.items||[])[+k.slice(i+1)];var pr=it&&it.attributes&&it.attributes["Проект"];if(pr){tr.dataset.prj=pr;need.push(pr)}});
  tb._blk=tb.rows.length;if(!need.length)return;
  kbLoad().then(function(){[].slice.call(tb.querySelectorAll("tr[data-prj]")).forEach(function(tr){if(tr.querySelector(".kb-lnk"))return;var p=KB.list.filter(function(x){return x.num===tr.dataset.prj})[0];var td=tr.cells[tr.cells.length-5]||tr.cells[2];if(!td)return;
    var a=document.createElement("a");a.href="#";a.className="kb-lnk";a.style.cssText="display:block;font-size:11px;color:var(--accent);margin-top:2px";a.textContent=(p&&(window.erpBlankGet(p)||hasBlankText(p))?"📋 бланк ":"📐 ")+tr.dataset.prj;a.onclick=function(ev){ev.preventDefault();window.erpBlankKto(p?p.id:tr.dataset.prj)};td.appendChild(a)})})}
function fileUrl(x){try{return prjFileUrl(x.storage_path)}catch(e){return"#"}}
function kbItem(p,open){var b=window.erpBlankGet(p),fl=(KB.files[p.id]||[]).filter(function(x){return!x.internal||true}),cm=KB.cm[p.id]||[];
  var st={request:"Запрос",calc:"В расчёте",order:"В заказе"}[p.status]||p.status;
  var h='<div class="card" style="padding:10px 12px;margin-bottom:8px'+(cm.length?";opacity:.85":"")+'" id="kb-'+p.id+'">'+
    '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;cursor:pointer" onclick="erpBlankToggle('+p.id+')"><b style="font-family:monospace">'+E(p.num||"#"+p.id)+"</b> "+E(p.title||"")+
    ' <span class="badge" style="font-size:10px">'+E(st)+'</span>'+(b?' <span class="badge" style="font-size:10px">📋 '+E(b.typeName)+"</span>":"")+(cm.length?' <span style="font-size:11px;color:var(--green)">✓ разбор КТО есть</span>':"")+
    '<span style="margin-left:auto;font-size:11px;color:var(--text3)">'+E(p.customer_name||p.channel||"")+" · "+E(String(p.created_at||"").slice(0,10))+(p.due_date?" · срок "+E(p.due_date):"")+"</span></div>";
  if(open){h+='<div style="margin-top:8px">'+(b?blankHtml(b):'<pre style="white-space:pre-wrap;font-family:inherit;font-size:13px;margin:0">'+E(p.description||"(описания нет)")+"</pre>")+"</div>";
    h+='<div id="kb-sebest-'+p.id+'" data-pid="'+p.id+'"></div>';
    if(fl.length)h+='<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">'+fl.map(function(x){var img=/^image\//.test(x.mime||"");return'<a href="'+E(fileUrl(x))+'" target="_blank" rel="noopener" style="font-size:12px">'+(img?'<img src="'+E(fileUrl(x))+'" style="height:70px;border-radius:6px;display:block">':"📎 ")+E(img?"":x.file_name)+"</a>"}).join("")+"</div>";
    h+='<div style="display:flex;gap:6px;margin-top:8px">'+(b?'<button class="btn btn-ghost btn-sm" onclick="erpBlankPrint('+p.id+')">🖨 Печать бланка</button>':"")+(hasCrm()?'<button class="btn btn-ghost btn-sm" onclick="erpBlankToCrm('+p.id+')">📐 Открыть проект</button>':"")+"</div>";
    if(cm.length)h+='<div style="margin-top:8px">'+cm.map(function(c){return'<div style="font-size:12px;padding:6px 8px;border-radius:6px;background:var(--bg3);margin-bottom:4px;white-space:pre-wrap"><span style="color:var(--text3)">'+E(c.author_name||"")+" · "+E(String(c.created_at||"").slice(0,16).replace("T"," "))+"</span>\n"+E(c.text)+"</div>"}).join("")+"</div>";
    h+='<div style="margin-top:8px;display:grid;gap:6px"><label style="font-size:12px;color:var(--text3)">🛠 Разбор КТО: детали, материалы, себестоимость (видно офису, дилеру и салону не видно)</label>'+
      '<textarea id="kb-ta-'+p.id+'" rows="3" style="width:100%" placeholder="Напр.: корпус МДФ 18 — 2,1 листа, стекло 4 мм 1,8 м², фасады 4 шт, себестоимость ≈ 310 000 ₸, срок 18 раб. дней"></textarea>'+
      '<div style="display:flex;gap:6px;align-items:center"><input id="kb-cost-'+p.id+'" type="number" min="0" placeholder="Себестоимость, ₸" style="width:170px"><button class="btn btn-primary btn-sm" onclick="erpBlankKtoSave('+p.id+')">💾 Записать разбор</button></div></div>'}
  return h+"</div>"}
var _kbOpen={};
window.erpBlankToggle=function(id){_kbOpen[id]=!_kbOpen[id];kbRender()};
window.erpBlankToCrm=function(id){try{closeModal("kbModal")}catch(e){}var m=$("kbModal");if(m)m.classList.remove("open");try{showPage("crm",document.querySelector("[onclick*=\"showPage('crm'\"]"))}catch(e){}try{showOrdersTab("projects",document.getElementById("crm-tab-projects"))}catch(e){}
  Promise.resolve(typeof loadProjects==="function"?loadProjects():null).catch(function(){}).then(function(){try{prjOpen(+id)}catch(e){}})};
function kbModal(){var m=$("kbModal");if(!m){m=document.createElement("div");m.className="modal-overlay";m.id="kbModal";m.innerHTML='<div class="modal" style="max-width:900px;width:96vw;max-height:92vh;overflow:auto" id="kbBody"></div>';m.addEventListener("click",function(ev){if(ev.target===m)m.classList.remove("open")});document.body.appendChild(m)}return m}
var KBF={all:false,q:""};
function kbRender(){var body=$("kbBody");if(!body)return;kbRender0(body);[].slice.call(body.querySelectorAll("[id^=kb-sebest-]")).forEach(function(el){var p=KB.list.filter(function(x){return String(x.id)===el.dataset.pid})[0],b=p&&window.erpBlankGet(p);if(p&&b)sebest(el,p,b)})}
function kbRender0(body){
  if(KB.err&&!KB.list.length){body.innerHTML='<div class="modal-header"><div class="modal-title">📋 Бланки на просчёт</div><button class="modal-close" onclick="document.getElementById(\'kbModal\').classList.remove(\'open\')">✕</button></div><div style="color:var(--red)">Не удалось прочитать проекты: '+E(KB.err)+"</div>";return}
  var q=KBF.q.toLowerCase().trim();var list=KB.list.filter(function(p){if(!KBF.all&&!kbOpen(p))return false;if(q&&((p.num||"")+" "+(p.title||"")+" "+(p.customer_name||"")).toLowerCase().indexOf(q)<0)return false;return true});
  list.sort(function(a,b){var ab=(window.erpBlankGet(a)||hasBlankText(a))?0:1,bb=(window.erpBlankGet(b)||hasBlankText(b))?0:1;return ab-bb||String(b.created_at).localeCompare(String(a.created_at))});
  body.innerHTML='<div class="modal-header"><div class="modal-title">📋 Бланки на просчёт</div><button class="modal-close" onclick="document.getElementById(\'kbModal\').classList.remove(\'open\')">✕</button></div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Запросы дилеров и салонов на нестандартное изделие (последние 120 дней). Откройте запрос, прочитайте бланк и фото, запишите разбор: детали, материалы и себестоимость. Цену утверждает директор в проекте, как и раньше.</div>'+
    '<div style="display:flex;gap:8px;align-items:center;margin-bottom:10px;flex-wrap:wrap"><input placeholder="Поиск: номер, название, заказчик" value="'+E(KBF.q)+'" oninput="KB_BLANK_F.q=this.value;erpBlankKtoRender()" style="width:260px"><label style="font-size:13px"><input type="checkbox"'+(KBF.all?" checked":"")+' onchange="KB_BLANK_F.all=this.checked;erpBlankKtoRender()"> показать и взятые в заказ</label><button class="btn btn-ghost btn-sm" onclick="erpBlankKto(null,true)">↻ Обновить</button><span style="margin-left:auto;font-size:12px;color:var(--text3)">Показано: '+list.length+"</span></div>"+
    (list.length?list.map(function(p){return kbItem(p,!!_kbOpen[p.id])}).join(""):'<div style="padding:16px;color:var(--text3)">Открытых запросов нет.</div>')}
window.KB_BLANK_F=KBF;window.erpBlankKtoRender=function(){kbRender();var el=document.querySelector('#kbBody input[oninput*="KB_BLANK_F.q"]');if(el&&document.activeElement!==el){}};
window.erpBlankKto=async function(focus,force){var m=kbModal();m.classList.add("open");var body=$("kbBody");if(body&&!KB.loaded)body.innerHTML='<div style="padding:16px">Загружаю запросы…</div>';
  await kbLoad(!!force);if(focus!=null){var p=KB.list.filter(function(x){return String(x.id)===String(focus)||x.num===focus})[0];if(p){_kbOpen[p.id]=true;if(!kbOpen(p))KBF.all=true}}
  kbRender();if(focus!=null){var p2=KB.list.filter(function(x){return String(x.id)===String(focus)||x.num===focus})[0];var el=p2&&$("kb-"+p2.id);if(el)try{el.scrollIntoView({block:"start"})}catch(e){}}
  var x=$("tp-v-kb");if(x){var n=kbCount();x.textContent="📋 Бланки на просчёт"+(n?" ("+n+")":"")}};
window.erpBlankKtoSave=async function(id){var ta=$("kb-ta-"+id),c=$("kb-cost-"+id);var t=(ta&&ta.value||"").trim(),cost=num(c&&c.value);if(!t&&!cost){toast("Впишите разбор или себестоимость",1);return}
  var u=me(),txt="🛠 Разбор КТО:"+(cost?" себестоимость ≈ "+Math.round(cost).toLocaleString("ru-RU")+" ₸.":"")+(t?"\n"+t:"");
  try{var row=await sbInsert("project_comments",{project_id:id,author:u.login,author_name:u.name,side:"staff",text:txt,internal:true});(KB.cm[id]=KB.cm[id]||[]).push(row||{author_name:u.name,text:txt,created_at:new Date().toISOString()});
    try{await sbPatch("projects","id=eq."+id,{updated_at:new Date().toISOString()})}catch(e){}
    try{if(typeof prjComments!=="undefined"&&row)prjComments.push(row)}catch(e){}
    toast("Разбор записан. Директор увидит его в проекте");kbRender();var x=$("tp-v-kb");if(x){var n=kbCount();x.textContent="📋 Бланки на просчёт"+(n?" ("+n+")":"")}}
  catch(e){toast("Не записалось: "+(e.message||e),1)}};

if(!install()){var tries=0,iv=setInterval(function(){install();if((window.prjCreate&&window.prjCreate._blk&&window.prjOpenNew&&window.prjOpenNew._blk)||++tries>240)clearInterval(iv)},500)}
var oLW=window.erpLazyWrap;window.erpLazyWrap=function(){var r;try{r=oLW&&oLW.apply(this,arguments)}finally{try{install()}catch(e){}}return r};
})();
