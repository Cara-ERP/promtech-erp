/* Просчёт нестандартного товара дилером/салоном, этап 1 (29.12.2026).
   Только страница, база не меняется.
   1) В окне заказа у дилера и салона (канал без права ставить цены) постоянная подсказка над товарами
      и кнопка «📨 Отправить на просчёт».
   2) В поиске товара внизу списка всегда строка «Нет нужного размера или изделия? 📨 Отправить на просчёт»,
      а не только когда ничего не найдено. Введённый текст уходит в название запроса.
   3) Запрос открывается поверх заказа, заказ не закрывается (правка в erp-prodazhi.js, prjQuickRequest). */
(function(){
  var HINT_TXT='<b>Нет нужного товара или размера?</b> Не вписывайте его вручную. Отправьте на просчёт: '+
    'там утвердят наименование, размер и цены. Когда цена утверждена, добавьте позицию через «📐 Из проекта», цена подставится сама.';
  function restricted(){try{return typeof orderRestricted==='function'&&orderRestricted()}catch(e){return false}}
  function hintHtml(){return '<div style="flex:1;min-width:220px;line-height:1.5">📐 '+HINT_TXT+'</div>'+
    '<button type="button" class="btn btn-ghost btn-sm" style="white-space:nowrap;border-color:var(--accent);color:var(--accent);font-weight:600" onclick="window._pqLastQ=\'\';prjQuickRequest()">📨 Отправить на просчёт</button>'}
  var BOX_STYLE='display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:0 0 8px;padding:9px 12px;border-radius:8px;'+
    'background:rgba(79,142,247,.08);border:1px solid var(--accent);font-size:12px;color:var(--text2)';
  function ensure(id,before){
    var el=document.getElementById(id);if(el)return el;
    var ref=document.getElementById(before);if(!ref||!ref.parentNode)return null;
    el=document.createElement('div');el.id=id;el.style.cssText=BOX_STYLE;el.innerHTML=hintHtml();
    ref.parentNode.insertBefore(el,ref);return el;
  }
  function pqHint(){
    var show=restricted();
    var a=ensure('co-proschet-hint','co-items');if(a)a.style.display=show?'flex':'none';
  }
  window.pqHint=pqHint;

  /* окно заказа: при каждом открытии решаем, показывать ли подсказку */
  var _sm=window.showModal;
  if(typeof _sm==='function'){
    window.showModal=function(id){var r=_sm.apply(this,arguments);if(id==='newCustOrderModal'){try{pqHint()}catch(e){}}return r};
    try{showModal=window.showModal}catch(e){}
  }

  /* поиск товара в строке заказа */
  var _ocs=window.onCatalogSearch;
  if(typeof _ocs==='function'){
    var wrapped=function(input,rowId){
      try{window._pqLastQ=(input&&input.value||'').trim()}catch(e){}
      var r=_ocs.apply(this,arguments);
      try{
        if(!restricted())return r;
        var q=window._pqLastQ||'';if(q.length<2)return r;
        var drop=document.getElementById('drop-'+rowId);if(!drop||drop.style.display==='none')return r;
        if(/Загрузка каталога|Каталог пуст/.test(drop.textContent))return r;
        var link=drop.querySelector('a[onmousedown*="prjQuickRequest"]');
        if(link){
          /* ничего не найдено: тот же смысл, понятнее */
          drop.innerHTML='<div style="padding:8px 12px;font-size:12px;color:var(--text3);line-height:1.5">Такого товара или размера нет среди разрешённых. '+
            'Не вписывайте вручную: <a href="#" onmousedown="event.preventDefault();prjQuickRequest()" style="color:var(--accent);font-weight:600">📨 отправьте на просчёт</a>. '+
            'Там утвердят наименование, размер и цены. После утверждения выберите «📐 Из проекта».</div>';
        }else if(!drop.querySelector('.pq-foot')){
          var f=document.createElement('div');f.className='pq-foot';
          f.style.cssText='padding:8px 12px;font-size:12px;border-top:1px solid var(--border);color:var(--text3);background:var(--bg3)';
          f.innerHTML='Нет нужного размера или изделия? <a href="#" onmousedown="event.preventDefault();prjQuickRequest()" style="color:var(--accent);font-weight:600">📨 Отправить на просчёт</a>';
          drop.appendChild(f);
        }
      }catch(e){}
      return r;
    };
    window.onCatalogSearch=wrapped;try{onCatalogSearch=wrapped}catch(e){}
  }
})();

/* Этап 2 (29.12.2026): из 📬 «📐 Открыть проект» */
window.prjFromNt=function(id){
  try{closeModal('ntModal')}catch(e){}
  try{showPage('crm',document.querySelector("[onclick*=\"showPage('crm'\"]"))}catch(e){}
  try{showOrdersTab('projects',document.getElementById('crm-tab-projects'))}catch(e){}
  Promise.resolve().then(function(){return typeof loadProjects==='function'?loadProjects():null}).catch(function(){}).then(function(){
    try{prjOpen(+id)}catch(e){try{alert('Проект не найден или нет доступа')}catch(_){}}
  });
};
