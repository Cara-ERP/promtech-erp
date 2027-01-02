/* Группа 1: Сводка, Финансы, Показатели, Проблемы учёта.
   Формат: [раздел(ы), вид(ы) элемента, текст(ы) на экране, подсказка]. Разделы — id страницы без «page-», «*» — везде. */
window.PDK_RULES=(window.PDK_RULES||[]).concat([
/* ---------- Сводка ---------- */
["svodka","lbl","План месяца","План выручки и операционной прибыли на месяц и сколько уже выполнено. Отметка на шкале показывает, сколько должно быть к сегодняшнему дню."],
["svodka","btn","Квартал","Показать текущий квартал. Выбранный период действует и в Финансах, Деньгах и Центрах прибыли."],
["svodka","btn","Всё время","Показать всё время с начала учёта в программе. Сравнивать с прошлым периодом при этом не с чем."],

/* ---------- Финансы: вкладки ---------- */
["finance","tab","P&L","Отчёт о прибылях и убытках: выручка, расходы и прибыль за выбранный период."],
["finance","tab","Дебиторка","Кто из покупателей должен нам по заказам и на сколько дней просрочил оплату."],
["finance","tab","Долги поставщикам","Сколько мы должны поставщикам по неоплаченным ЭСФ и что уже просрочено."],
["finance","tab","Закупки","Что поставщики поставили по ЭСФ и сколько мы им заплатили за период."],
["finance","tab","Маржинальность","Маржа по товарам, категориям и каналам: выручка минус материалы и труд. Это оценка, потому что техкарт с материалами пока почти нет."],
["finance","tab","Точка безубыточности","Какая выручка нужна, чтобы покрыть постоянные затраты, и какой сейчас запас сверх неё. Здесь же план постоянных затрат."],
["finance","tab","ДДС","Движение денежных средств: откуда пришли и куда ушли деньги. Считается по общему журналу."],
["finance","tab","ОСВ","Оборотно-сальдовая ведомость по счетам общего журнала: остаток на начало, обороты за период и остаток на конец."],
["finance","tab","P&L по видам","Выручка и прибыль отдельно по стульям, столам, мягкой и корпусной мебели и кроватям."],
["finance","tab","По возрасту заказа","Из заказов какого возраста сложилась реализация месяца и сколько дней в среднем проходит от заказа до отгрузки."],
["finance","tab","Оборачиваемость","Сколько дней деньги лежат в запасах и в долгах покупателей и сколько дней мы платим поставщикам. Из этого складывается цикл денег."],
["finance","tab","ABC","Что даёт основную выручку. A — первые позиции, которые вместе дают 80% выручки, B — следующие 15%, C — остальное."],
["finance","tab","Каналы","Салоны, дилеры и офис: цена к прайсу, оценка маржи после производства и коммерческих расходов, долги и авансы."],
["finance","tab","Выработка","Выручка и зарплата производства на одного работника, по месяцам и по участкам."],
["finance","tab","Скидки и брак","Сколько недополучили из-за скидок, отгрузок почти бесплатно, гарантийных реставраций и возвратов."],
["finance","tab","Бюджет","План на год по месяцам и статьям и сравнение с фактом по общему журналу. Отсюда берут план «План месяца» на Сводке и цели в Показателях."],
["finance","th","Выполнение","Факт в процентах от плана."],
["finance","tab","Себестоимость до заказа","Примерная себестоимость изделия ещё до заказа: материалы, сдельная и накладные расходы. Помогает проверить цену."],

/* ---------- P&L ---------- */
["finance","lbl","Прямые материалы","Материалы на выпуск за период: по складу, а где складских данных нет, оценка по ЭСФ."],
["finance","lbl","Зарплата произв.","Сдельная зарплата производства за период из Зарплатной ведомости."],
["finance","lbl","Маржинальная прибыль","Выручка минус материалы, сдельная и производственные расходы."],
["finance","lbl","Маржинальность","Маржинальная прибыль в процентах от выручки. Зелёный цвет от 30%, жёлтый от 15%."],
["finance","lbl",["EBIT (опер. прибыль)","Операционная прибыль"],"Прибыль от основной работы до процентов по кредитам и налога на прибыль."],
["finance","lbl","Чистая прибыль","Прибыль после налога на прибыль. Если режим налога не задан в общих настройках, вместо суммы стоит вопрос."],
["finance","th","% выручки","Какую долю выручки составляет эта строка."],
["finance","th","МСФО 18","Та же прибыль, собранная по новому стандарту МСФО (IFRS) 18: операционная часть, инвестиционная и финансовая."],
["finance","lbl","Оценка себестоимости по категориям (без техкарт)","Примерная себестоимость по видам мебели, пока для моделей нет техкарт с материалами."],
["finance","lbl","Постоянные затраты / мес","Затраты, которые почти не зависят от объёма продаж: оклады, аренда, коммунальные и прочие."],

/* ---------- Дебиторка ---------- */
["finance","lbl","Текущая (в срок)","Долг покупателей, у которого срок оплаты ещё не наступил."],
["finance","lbl","Просроченная","Долг покупателей, у которого срок оплаты уже прошёл."],
["finance","lbl","Средн. просрочка","Сколько дней в среднем просрочены неоплаченные заказы."],
["finance","lbl",["Анализ по срокам (Aging)","Анализ по срокам"],"Долги, разложенные по тому, сколько дней прошло после срока оплаты."],
["finance","th","Срок оплаты","Дата, до которой покупатель должен оплатить заказ."],
["finance","th","Просрочка","Сколько дней прошло после срока оплаты."],

/* ---------- Долги поставщикам, Закупки ---------- */
["finance","th","Просрочено","Часть долга, срок оплаты которой уже прошёл."],
["finance","th","Самая старая неоплаченная ЭСФ","Дата самой ранней ЭСФ этого поставщика, которая ещё не оплачена полностью."],
["finance","th","Оплатить до","Срок оплаты самой старой ЭСФ. Срок оплаты поставщикам задаётся в общих настройках на Сводке."],
["finance","th","ЭСФ (поставлено)","Сумма ЭСФ поставщика за период, то есть сколько он нам поставил."],
["finance","th","Аванс","Сколько мы заплатили поставщику сверх того, что он уже поставил."],

/* ---------- Маржинальность ---------- */
["finance","th","Материалы","Оценка материалов на эту выручку."],
["finance","th","Труд","Оценка сдельной зарплаты на эту выручку."],
["finance","th","Себестоимость","Материалы плюс труд."],
["finance","th","Маржа","Выручка минус себестоимость."],
["finance","th","Маржа %","Маржа в процентах от выручки."],

/* ---------- Точка безубыточности ---------- */
["finance","lbl","Постоянные затраты (за период)","Затраты, которые не зависят от объёма продаж, за выбранный период."],
["finance","lbl","Точка безубыточности","Выручка, при которой прибыль равна нулю: постоянные затраты, делённые на маржинальность."],
["finance","lbl","Выручка (за период)","Сумма реализаций за выбранный период."],
["finance","lbl","Запас прочности","На сколько выручка выше точки безубыточности. Знак минус значит, что выручки не хватает."],
["finance","lbl","Запас прочности %","Запас прочности в процентах от точки безубыточности. Зелёный цвет от 20%."],
["finance","th","План (₸)","Сколько по плану платим по этой статье в месяц."],
["finance","th","День оплаты","Число месяца, когда обычно платим по этой статье."],
["finance","th","Факт (₸)","Сколько на самом деле заплачено по этой статье за месяц, по операциям в Деньгах."],
["finance","th","Откл. (₸)","Факт минус план."],
["finance","th","✓ Проведено","Отметка, что платёж по статье за месяц проведён. Если по статье нет операций в Деньгах, P&L берёт проведённый план."],
["finance","th","База распределения","По какому признаку эта общепроизводственная статья делится между видами мебели."],

/* ---------- ДДС и ОСВ ---------- */
["finance","th","Сч.","Номер счёта по типовому плану счетов."],
["finance","th","Сальдо на начало","Остаток по счёту на первый день периода: дебет слева, кредит справа."],
["finance","th","Обороты за период","Сколько прошло по счёту за период: по дебету и по кредиту."],
["finance","th","Сальдо на конец","Остаток по счёту на последний день периода."],
["finance","th","Нетто","Поступления минус выплаты по этой строке."],

/* ---------- P&L по видам ---------- */
["finance","btn","Пересчитать","Заново посчитать таблицу по видам с текущими настройками распределения."],

/* ---------- Оборачиваемость ---------- */
["finance","th","Запасы","Запасы на складе на конец месяца по общему журналу."],
["finance","th","Покупатели должны","Долг покупателей на конец месяца."],
["finance","th","Должны поставщикам","Наш долг поставщикам на конец месяца."],
["finance","th","Цикл, дн.","Дни запасов плюс дни долга покупателей минус дни долга поставщикам. Столько дней наши деньги заморожены в работе."],
["finance","th","Авансы получ.","Предоплаты покупателей, по которым мы ещё не отгрузили."],
["finance","th","Авансы выдан.","Предоплаты поставщикам, по которым ещё нет поставки."],
["finance","th,card","Цикл с авансами","Цикл денег с учётом авансов: плюс авансы выданные, минус авансы полученные, в днях."],
["finance","th","Себестоим.","Себестоимость проданного за месяц."],
["finance","th","Закупки","Поставки от поставщиков за месяц."],
["finance","card","Авансы полученные","Предоплаты покупателей, по которым мы ещё не отгрузили. Рядом сколько это дней выручки."],
["finance","card","Авансы выданные","Предоплаты поставщикам, по которым ещё нет поставки. Рядом сколько это дней закупок."],

/* ---------- ABC ---------- */
["finance","th",["Доля","Доля %"],"Доля этой строки в выручке за период."],
["finance","th",["Накопл.","Накопл. %"],"Доля выручки вместе со всеми строками выше. По ней делятся группы A, B и C."],
["finance","th","Группа","A — вместе дают 80% выручки, B — следующие 15%, C — остальное."],
["finance","th","Доля A-моделей %","Какая часть выручки этого покупателя приходится на модели группы A."],
["finance","th","Месяцев с продажами","В скольких месяцах периода была хотя бы одна продажа."],
["finance","th","Ср. цена","Выручка, делённая на количество."],
["finance","btn","Наименования 1С","Строки как они названы в реализациях 1С, без сведения к модели."],

/* ---------- Каналы ---------- */
["finance","th","Маржа после пр-ва","Выручка минус оценка себестоимости производства."],
["finance","th","Маржа после пр-ва %","Маржа после производства в процентах от выручки."],
["finance","th","Коммерческие","Коммерческие расходы канала: реклама, аренда салона, комиссии и прочее по статье «Коммерческие»."],
["finance","th","Маржа после коммерч.","Маржа после производства минус коммерческие расходы канала."],
["finance","th",["Почти даром, строк","Почти даром, по прайсу"],"Отгрузки по символической цене: сколько строк и сколько они стоят по прайсу."],

/* ---------- Выработка ---------- */
["finance","th","Работников пр-ва","Сколько работников производства получили начисления в этом месяце."],
["finance","th","Оклады пр-ва","Окладная часть зарплаты работников производства."],
["finance","th",["Прочее пр-ва","Прочее"],"Остальные начисления: бригадирские, премии, отпускные, больничные."],
["finance","th","Выручка на 1 раб. пр-ва","Выручка месяца, делённая на число работников производства."],
["finance","th","Выручка на 1 сотрудника","Выручка месяца, делённая на всех сотрудников с начислениями."],
["finance","th",["Сдельная на 1 раб.","Сдельная на 1 чел."],"Средняя сдельная на одного работника."],
["finance","th","ЗП пр-ва к выручке %","Зарплата производства в процентах от выручки месяца."],
["finance","th","Доля сдельной %","Какая часть зарплаты участка приходится на сдельную."],

/* ---------- Скидки и брак ---------- */
["finance","th","Прайс с наценками","Цена по прайсу каталога с наценками за отделку, до скидки."],
["finance","th","Цена факт","Цена, по которой позиция стоит в заказе."],
["finance","th","Скидка","Прайс с наценками минус фактическая цена."],

/* ---------- Себестоимость до заказа ---------- */
["finance","lbl","по нормам модели","Материалы по нормам из справочника «Нормы материалов» для этой модели, с поправкой на размер."],
["finance","lbl","доля от розничной цены","Материалы как доля розничной цены, по данным прошлого года."],
["finance","lbl","по аналогу × поправка","Материалы похожей модели, умноженные на поправку на размер."],
["finance","lbl","списком из ЭСФ","Материалы, выбранные списком по ценам из ЭСФ поставщиков."],
["finance","lbl","× поправка на размер","Во сколько раз изделие больше или меньше обычного размера модели."],

/* ---------- Показатели ---------- */
["kpi","th","Реализация","Реализация месяца. Сравнивается с точкой безубыточности."],
["kpi","th","ЗП к реализации","Начисленная зарплата в процентах от реализации месяца."],
["kpi","th","Материалы","Оплаты поставщикам, на производство и в подотчёт в процентах от поступлений от покупателей."],
["kpi","th","Оценка маржи","Примерная маржа месяца по видам мебели по марже 2025 года."],
["kpi","th","Деньги осн. работы","Поступления от покупателей минус текущие платежи, без стройки, учредителя и переводов между своими счетами."],
["kpi","th","Стройка и учредитель","Платежи на стройку, дивиденды и изъятия учредителя в процентах от денег основной работы."],
["kpi","th","Деньги на конец","Деньги на счетах и в кассах на конец месяца. Сравнивается с резервом."],
["kpi","th","Без заказа","Доля оплат покупателей, которые не привязаны к заказу."],
["kpi","btn","Цели","Цели, с которыми сравниваются показатели: зелёный цвет — цель выполнена, красный — нет."],

/* ---------- Проблемы учёта ---------- */
["problemy","tab","Автопроверки","Что программа сама нашла в учёте: дубли, минусы в кассах, деньги без контрагента и другое."],
["problemy","tab","Журнал","Проблемы, записанные вручную или взятые в работу, со статусом и комментарием."],
["problemy","btn","Пороги","Суммы и сроки, от которых проверки считают строку проблемой: крупный расход, аванс без реализации, задержка внесения."],
["problemy","btn","Записать проблему","Записать свою находку в журнал, чтобы не потерять и отметить, когда исправлено."],
["problemy","lbl",/^показать оставить как есть/,"Показать и находки, которые вы пометили «оставить как есть». Обычно они скрыты."],
["problemy","th","Статус","Новая, разбираю, исправлено или оставить как есть. «Оставить как есть» скрывает находку из проверок."]
]);
/* podskazki: всплывающие подсказки по ERP (02.01.2027).
   Один механизм на всю программу: словарь «раздел → вид элемента → текст на экране → подсказка».
   После каждой перерисовки раздела подсказки ставятся сами (MutationObserver), страница и данные не меняются.
   Компьютер: наведение мыши. Телефон: нажатие на заголовок/надпись, долгое нажатие на кнопку или вкладку.
   Элементы, у которых уже есть своя подсказка (title), не трогаем; на телефоне долгое нажатие покажет и её.
   Тексты подсказок — постоянные, без цифр из базы, поэтому ничего сверх прав роли не показывают. */
(function(){
if(window.__pdkLoaded)return;window.__pdkLoaded=true;
var KIND={
  tab:".tab",
  th:"th",
  btn:"button",
  lbl:".pl-kpi-label,.bep-kpi-label,.card-title,.section-title,label,summary,.svd-t>span:first-child",
  card:".card>div:first-child"
};
var R=window.PDK_RULES||[];
function N(t){t=String(t||"").toLowerCase().replace(/ё/g,"е");
  t=t.replace(/[^\p{L}\p{N}%×\s.,\-+()/«»:]/gu," ").replace(/[«»]/g,"").replace(/\(\s*\)/g," ").replace(/\s+/g," ").trim();
  t=t.replace(/\s*\((?:[^()]*\d[^()]*)\)$/,"").replace(/\s+\d[\d\s]*$/,"").replace(/[:.,\s]+$/,"").trim();
  return t}
var IDX=null;
function build(){IDX={};R.forEach(function(r){var pages=String(r[0]).split(","),kinds=String(r[1]).split(","),keys=[].concat(r[2]);
  pages.forEach(function(p){kinds.forEach(function(k){var sel=KIND[k]||k;var a=IDX[p]=IDX[p]||{},b=a[sel]=a[sel]||{m:{},re:[]};
    keys.forEach(function(key){if(key instanceof RegExp)b.re.push([key,r[3]]);else b.m[N(key)]=r[3]})})})})}
function roots(){var out=[];document.querySelectorAll(".page.active").forEach(function(p){out.push([p.id.replace(/^page-/,""),p])});return out}
function tipFor(b,txt){if(b.m.hasOwnProperty(txt))return b.m[txt];for(var i=0;i<b.re.length;i++)if(b.re[i][0].test(txt))return b.re[i][1];return null}
function mark(el,tip){if(el.getAttribute("data-pdk")===tip)return;el.setAttribute("data-pdk",tip);
  if(!isInteractive(el))el.setAttribute("data-pdk-u","1")}
function isInteractive(el){return !!el.closest("button,a,input,select,textarea,.tab,[onclick],[role=button]")}
function scan(){if(!IDX)build();var rs=roots();
  rs.forEach(function(pr){["*",pr[0]].forEach(function(p){var a=IDX[p];if(!a)return;
    Object.keys(a).forEach(function(sel){var b=a[sel],els;try{els=pr[1].querySelectorAll(sel)}catch(e){return}
      for(var i=0;i<els.length&&i<5000;i++){var el=els[i];
        if(el.hasAttribute("title")&&el.getAttribute("title")&&!el.hasAttribute("data-pdk"))continue;
        var raw=el.textContent;if(!raw||raw.length>90)continue;
        if(el.__pdkRaw===raw)continue;el.__pdkRaw=raw;
        var t=tipFor(b,N(raw));
        if(t)mark(el,t);else if(el.hasAttribute("data-pdk")){el.removeAttribute("data-pdk");el.removeAttribute("data-pdk-u")}}})})});}
var timer=null;function later(){if(timer)return;timer=setTimeout(function(){timer=null;try{scan()}catch(e){if(window.console)console.warn("podskazki",e)}},250)}
/* ---- пузырь ---- */
var box=null,cur=null,showT=null,hideT=null;
function css(){if(document.getElementById("pdk-css"))return;var s=document.createElement("style");s.id="pdk-css";
  s.textContent="#pdk-tip{position:fixed;z-index:2147483000;max-width:min(300px,calc(100vw - 16px));background:#1f2633;color:#f3f5f8;font:12.5px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;"+
  "padding:8px 11px;border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;opacity:0;transition:opacity .12s;white-space:normal;text-align:left;font-weight:400;letter-spacing:0;text-transform:none}"+
  "#pdk-tip.on{opacity:1}"+
  "[data-pdk-u]{text-decoration:underline dotted rgba(140,150,170,.75);text-underline-offset:3px;cursor:help}";
  document.head.appendChild(s)}
function show(el,text){if(!text)return;css();if(!box){box=document.createElement("div");box.id="pdk-tip";box.setAttribute("role","tooltip");document.body.appendChild(box)}
  box.textContent=text;box.className="";box.style.left="0px";box.style.top="0px";box.style.display="block";
  var r=el.getBoundingClientRect(),vw=window.innerWidth||document.documentElement.clientWidth,vh=window.innerHeight||document.documentElement.clientHeight;
  var bw=box.offsetWidth||260,bh=box.offsetHeight||40;
  var left=Math.max(8,Math.min(vw-bw-8,r.left+r.width/2-bw/2)),top=r.bottom+8;
  if(top+bh>vh-8)top=Math.max(8,r.top-bh-8);
  box.style.left=Math.round(left)+"px";box.style.top=Math.round(top)+"px";box.className="on";cur=el}
function hide(){clearTimeout(showT);showT=null;if(box){box.className="";box.style.display="none"}cur=null}
function tipOf(el){return el.getAttribute("data-pdk")||el.getAttribute("title")||""}
/* мышь */
document.addEventListener("mouseover",function(e){if(touchMode)return;var el=e.target.closest&&e.target.closest("[data-pdk]");
  if(!el){if(cur)hide();return}if(el===cur)return;clearTimeout(showT);showT=setTimeout(function(){show(el,el.getAttribute("data-pdk"))},350)},true);
document.addEventListener("mouseout",function(e){if(touchMode)return;var el=e.target.closest&&e.target.closest("[data-pdk]");if(!el)return;
  if(e.relatedTarget&&el.contains(e.relatedTarget))return;hide()},true);
document.addEventListener("mousedown",function(){if(!touchMode)hide()},true);
/* палец */
var touchMode=false,lp=null,lpT=null,lpShown=false,sx=0,sy=0,blockClickUntil=0;
document.addEventListener("pointerdown",function(e){if(e.pointerType!=="touch"&&e.pointerType!=="pen"){touchMode=false;return}touchMode=true;
  if(e.target.closest&&e.target.closest("input,textarea,select,[contenteditable]")){if(cur)hide();return}
  var el=e.target.closest&&e.target.closest("[data-pdk],[title]");
  if(cur&&cur!==el)hide();
  if(!el||!tipOf(el))return;lp=el;lpShown=false;sx=e.clientX;sy=e.clientY;clearTimeout(lpT);
  lpT=setTimeout(function(){if(lp){show(lp,tipOf(lp));lpShown=true;blockClickUntil=Date.now()+900;try{navigator.vibrate&&navigator.vibrate(10)}catch(_){}}},480)},true);
document.addEventListener("pointermove",function(e){if(!lp)return;if(Math.abs(e.clientX-sx)>10||Math.abs(e.clientY-sy)>10){clearTimeout(lpT);lp=null}},true);
document.addEventListener("pointerup",function(){clearTimeout(lpT);lp=null},true);
document.addEventListener("pointercancel",function(){clearTimeout(lpT);lp=null},true);
document.addEventListener("contextmenu",function(e){if(lpShown&&Date.now()<blockClickUntil){e.preventDefault()}},true);
document.addEventListener("click",function(e){
  if(Date.now()<blockClickUntil){blockClickUntil=0;e.preventDefault();e.stopPropagation();return}
  if(!touchMode)return;var el=e.target.closest&&e.target.closest("[data-pdk-u]");
  if(el&&!isInteractive(e.target)){if(cur===el){hide()}else{show(el,el.getAttribute("data-pdk"))}}
},true);
window.addEventListener("scroll",function(){if(cur)hide()},true);
window.addEventListener("resize",function(){if(cur)hide()});
/* запуск */
function start(){build();scan();try{new MutationObserver(later).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["class"]})}catch(e){}}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",start);else start();
window.pdkRescan=function(){IDX=null;document.querySelectorAll("[data-pdk]").forEach(function(el){el.__pdkRaw=null});scan()};
})();
