/* Этапы 2–3 разделения ERP (26.12.2026); erpLazyWrap() вызывается и после загрузки раздела по требованию.
   Этап 2: библиотеки Excel (xlsx, exceljs, jszip) и шаблон договора
   грузятся только когда нужны — при нажатии кнопки выгрузки/загрузки Excel или договора.
   Функции, которым они нужны, находятся сами по тексту (XLSX. / ExcelJS / JSZip / _CONTRACT_TEMPLATE_B64)
   и оборачиваются: первый вызов ждёт загрузки, дальше всё работает как раньше. */
(function(){
  var SRC={xlsx:"https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js",
           exceljs:"https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js",
           jszip:"https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js",
           dogovor:"erp-shablon-dogovora.js?v=85c8d35c"};
  var READY={xlsx:function(){return typeof XLSX!=="undefined"},exceljs:function(){return typeof ExcelJS!=="undefined"},
             jszip:function(){return typeof JSZip!=="undefined"},dogovor:function(){try{return typeof _CONTRACT_TEMPLATE_B64==="string"}catch(e){return false}}};
  var P={};
  function load(k){
    if(READY[k]())return Promise.resolve();
    if(P[k])return P[k];
    P[k]=new Promise(function(res,rej){var s=document.createElement("script");s.src=SRC[k];s.async=true;
      s.onload=function(){READY[k]()?res():(P[k]=null,rej(new Error(k)))};
      s.onerror=function(){P[k]=null;s.remove();rej(new Error(k))};document.head.appendChild(s)});
    return P[k];
  }
  var note=null;
  function busy(on){try{if(on){if(!note){note=document.createElement("div");note.textContent="⏳ Загружаю Excel…";
      note.style.cssText="position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:99999;background:#1a1d27;color:#e6e8ee;border:1px solid #2c3140;border-radius:8px;padding:8px 14px;font-size:13px;box-shadow:0 4px 18px rgba(0,0,0,.35)"}
      document.body.appendChild(note)}else if(note&&note.parentNode)note.parentNode.removeChild(note)}catch(e){}}
  window.erpLibs=function(keys){keys=[].concat(keys||["xlsx","exceljs","jszip"]);return Promise.all(keys.map(load))};
  function needOf(src){var k=[];if(/\bXLSX\b/.test(src))k.push("xlsx");if(/\bExcelJS\b/.test(src))k.push("exceljs");
    if(/\bJSZip\b/.test(src))k.push("jszip");if(/_CONTRACT_TEMPLATE_B64/.test(src)){k.push("dogovor");if(k.indexOf("jszip")<0)k.push("jszip")}return k}
  var wrapped=[];
  function wrapAll(){
    Object.getOwnPropertyNames(window).forEach(function(n){
      var f;try{f=window[n]}catch(e){return}
      if(typeof f!=="function"||f.__erpLazy||/^(erpLibs|alert|confirm|prompt|fetch)$/.test(n))return;
      var src;try{src=Function.prototype.toString.call(f)}catch(e){return}
      if(src.indexOf("[native code]")>=0||!/\bXLSX\b|\bExcelJS\b|\bJSZip\b|_CONTRACT_TEMPLATE_B64/.test(src))return;
      var keys=needOf(src);if(!keys.length)return;
      var w=function(){var self=this,args=arguments;
        if(keys.every(function(k){return READY[k]()}))return f.apply(self,args);
        busy(true);
        return window.erpLibs(keys).then(function(){busy(false);return f.apply(self,args)},function(){busy(false);
          alert("Не удалось загрузить модуль Excel. Проверьте интернет и нажмите ещё раз.")})};
      w.__erpLazy=true;w.__erpOrig=f;
      try{window[n]=w;wrapped.push(n)}catch(e){}
    });
    window.__erpLazyWrapped=wrapped;
  }
  window.erpLazyWrap=wrapAll;
  wrapAll();
})();
