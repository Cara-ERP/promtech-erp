/* Переписка дилера с PromTech (этап 2, 29.12.2026).
   Дилер видит в «Чате» только свою переписку с PromTech (вид dealer), без общего чата,
   личных, групп и заданий. Сотрудники из списка dealer_chat_staff видят переписки дилеров.
   Акт сверки у дилера берёт начальное сальдо только своё (rpc erp_dealer_recon). */
(function(){
  function meDealer(){try{return chIsDealer(chMe(), (typeof getCurrentRole==="function"&&getCurrentRole())||undefined)}catch(e){return false}}
  window.dcIsDealerMe = meDealer;

  var _title = chRoomTitle;
  window.chRoomTitle = chRoomTitle = function(room){
    if(room && room.kind === "dealer") return meDealer() ? "PromTech" : (room.title || "Дилер");
    return _title(room);
  };

  var _av = chAvatar;
  window.chAvatar = chAvatar = function(room){
    if(room && room.kind === "dealer") return '<div class="ch-av" style="background:#f59e0b">🤝</div>';
    return _av(room);
  };

  var _people = chPeople;
  window.chPeople = chPeople = function(){
    if(meDealer()) return [];
    return _people().filter(function(p){ return !chIsDealer(p.login); });
  };

  var _main = chRenderMain;
  window.chRenderMain = chRenderMain = function(){
    _main.apply(this, arguments);
    try{
      var room = CH.rooms.find(function(r){ return r.id === CH.cur; });
      if(!room || room.kind !== "dealer") return;
      var s = document.querySelector("#ch-main .ch-head-s");
      if(!s) return;
      var staff = (room.members||[]).map(function(m){ return m.login; }).filter(function(l){ return !chIsDealer(l); });
      var txt = meDealer()
        ? "Отвечает: " + (staff.map(function(l){ return chName(l).split(" ").slice(0,2).join(" "); }).join(", ") || "PromTech")
        : "Переписка с дилером · номер заказа в тексте открывает заказ";
      s.textContent = txt; s.title = txt;
    }catch(e){}
  };

  function sideButtons(){
    var top = document.querySelector("#page-chat .ch-side-top > div");
    if(top) top.style.display = meDealer() ? "none" : "";
    var q = document.getElementById("ch-q");
    if(q && meDealer()) q.placeholder = "Поиск по переписке";
  }
  var _show = chOnShow;
  window.chOnShow = chOnShow = async function(){
    sideButtons();
    var r = await _show.apply(this, arguments);
    sideButtons();
    return r;
  };

  /* Акт сверки: дилер получает из базы только своё начальное сальдо. */
  if(typeof daLoadCfg === "function"){
    var _da0 = daLoadCfg;
    window.daLoadCfg = daLoadCfg = async function(force){
      if(!meDealer()) return _da0.apply(this, arguments);
      if(_da.cfg && !force) return _da.cfg;
      try{ var r = await chRpc("erp_dealer_recon"); _da.cfg = r || {dealers:{}}; }
      catch(e){ _da.cfg = _da.cfg || {dealers:{}}; console.warn("Сальдо для сверки:", e.message); }
      if(!_da.cfg.dealers) _da.cfg.dealers = {};
      return _da.cfg;
    };
  }
})();
