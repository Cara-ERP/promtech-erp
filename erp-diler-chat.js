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

/* Этап 3 (29.12.2026): кнопка «💬 Написать по заказу» в карточке заказа дилера. */
(function(){
  function orderOf(num){try{return ordersData.find(function(o){return String(o.num)===String(num)})||null}catch(e){return null}}
  function curNum(){return window._editingOrderNum||(typeof editingOrderNum!=="undefined"?editingOrderNum:null)}
  function isDealerOrder(o){return !!(o&&String(o.channel||"").indexOf("dealer_")===0)}
  function roomFor(ch){return (CH.rooms||[]).find(function(r){return r.kind==="dealer"&&r.channel===ch})||null}
  function refresh(){
    var b=document.getElementById("dc-order-btn"); if(!b) return;
    var o=orderOf(curNum()), show=false;
    try{ show=isDealerOrder(o)&&chAllowed(); }catch(e){}
    b.style.display=show?"":"none";
  }
  window.dcRefreshOrderBtn=refresh;
  window.dcWriteByOrder=async function(){
    var num=curNum(), o=orderOf(num);
    if(!isDealerOrder(o)){chToast("Это не заказ дилера",1);return}
    var room=roomFor(o.channel);
    if(!room){ try{ await chLoadRooms(); }catch(e){} room=roomFor(o.channel); }
    if(!room){ chToast("Переписки с этим дилером у вас нет. Её участников задаёт директор.",1); return }
    try{ closeModal("editOrderModal"); }catch(e){}
    CH.cur=room.id;
    try{ showPage("chat"); }catch(e){}
    await new Promise(function(r){setTimeout(r,50)});
    await chOpenRoom(room.id);
    var inp=document.getElementById("ch-input");
    if(inp){
      var pre="По заказу "+o.num+": ";
      if(!inp.value) inp.value=pre; else if(inp.value.indexOf(o.num)<0) inp.value=pre+inp.value;
      try{ chGrow(inp); }catch(e){}
      inp.focus(); try{ inp.setSelectionRange(inp.value.length, inp.value.length); }catch(e){}
    }
  };
  function install(){
    var hdr=document.querySelector("#editOrderModal .modal-header"); if(!hdr||document.getElementById("dc-order-btn")) return;
    var b=document.createElement("button");
    b.id="dc-order-btn"; b.className="btn btn-ghost btn-sm"; b.style.marginRight="8px"; b.style.display="none";
    b.title="Открыть переписку с дилером и начать сообщение с номером этого заказа";
    b.textContent="💬 Написать по заказу";
    b.onclick=function(){ window.dcWriteByOrder(); };
    var hist=hdr.querySelector(".erp-hist-btn");
    if(hist&&hist.nextSibling) hdr.insertBefore(b, hist.nextSibling); else hdr.appendChild(b);
    var lbl=document.getElementById("eo-num-label");
    if(lbl&&window.MutationObserver) new MutationObserver(refresh).observe(lbl,{childList:true,characterData:true,subtree:true});
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded", install); else install();
})();

/* Этап 4 (29.12.2026): из 📬 Уведомлений открыть переписку дилера. Уведомление закрывается само, когда переписку прочитали. */
window.dcOpenFromNt = async function(roomId){
  roomId = +roomId;
  try{ closeModal("ntModal"); }catch(e){}
  CH.cur = roomId;
  try{ showPage("chat"); }catch(e){}
  await new Promise(function(r){ setTimeout(r, 50); });
  if(!(CH.rooms||[]).some(function(r){ return r.id === roomId; })){ try{ await chLoadRooms(); }catch(e){} }
  if(!(CH.rooms||[]).some(function(r){ return r.id === roomId; })){ chToast("Эта переписка вам больше не видна", 1); return; }
  await chOpenRoom(roomId);
};
