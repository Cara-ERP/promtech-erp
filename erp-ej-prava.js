// ── Журнал выработки: по умолчанию только просмотр; вести журнал — директор, гл. бухгалтер и у кого галочка «Вести журнал выработки» ──
const EJ_FULL_LOGINS=["director","accountant"];
function ejCanEdit(){
  const k=String(window._currentUser||"").toLowerCase(); if(!k) return false;
  if(EJ_FULL_LOGINS.includes(k)) return true;
  const r=((typeof getCurrentRole==="function")?getCurrentRole():null)||window._currentRole;
  return !!(r&&Array.isArray(r.pages)&&r.pages.includes("ejournal_edit"));
}
let _ejRoWarned=0;
function ejRoSay(){ if(Date.now()-_ejRoWarned<4000) return; _ejRoWarned=Date.now(); alert("Журнал выработки открыт только для просмотра.\nВести журнал (создавать, менять, проводить) могут директор, гл. бухгалтер и те, кому в окне пользователя поставлена галочка «Вести журнал выработки»."); }
(function(){
  const wrap=(name,quiet)=>{ const f=window[name]; if(typeof f!=="function") return; window[name]=function(...a){ if(!ejCanEdit()){ if(!(quiet&&a[0]===true)) ejRoSay(); return; } return f.apply(this,a); }; };
  ["ejPost","ejUnpost","ejMarkStages","ejNew","ejAddOrder","ejAddFree","ejDup","ejDel","ejTeamAdd","ejTeamDel","ejSyncRates","ejRecalcRates"].forEach(n=>wrap(n,false));
  wrap("ejSave",true);
  const md=window.ejMarkDirty; if(typeof md==="function") window.ejMarkDirty=function(...a){ if(!ejCanEdit()) return; return md.apply(this,a); };
  const rr=window.ejRender; if(typeof rr==="function") window.ejRender=function(...a){ const out=rr.apply(this,a); try{ ejRoApply(); }catch(e){} return out; };
  const eo=window.ejOpen; if(typeof eo==="function") window.ejOpen=async function(...a){ const out=await eo.apply(this,a); try{ ejRoApply(); }catch(e){} return out; };
  const pi=window.ejpInit; if(typeof pi==="function") window.ejpInit=function(...a){ const out=pi.apply(this,a); try{ ejRoApply(); }catch(e){} return out; };
  const pn=window.ejpNew; if(typeof pn==="function") window.ejpNew=function(...a){ if(!ejCanEdit()){ ejRoSay(); return; } return pn.apply(this,a); };
  // окно пользователя: галочка «Вести журнал выработки»
  const bf=window.usrBrgRightsFill; if(typeof bf==="function") window.usrBrgRightsFill=function(login,pages){ const out=bf.apply(this,arguments); try{
    const c=document.getElementById("u-ej-edit"), n=document.getElementById("u-ej-note"); if(c){ const full=EJ_FULL_LOGINS.includes(String(login||"").toLowerCase());
      c.checked=full||(pages||[]).includes("ejournal_edit"); c.disabled=full; if(n) n.textContent=full?"Этот логин всегда может вести журнал.":"Без галочки раздел «Журнал выработки» только для просмотра."; } }catch(e){} return out; };
  const bp=window.usrBrgRightsPages; if(typeof bp==="function") window.usrBrgRightsPages=function(login,pages){ let out=bp.apply(this,arguments).filter(p=>p!=="ejournal_edit");
    try{ const c=document.getElementById("u-ej-edit"); if(c&&c.checked&&!EJ_FULL_LOGINS.includes(String(login||"").toLowerCase())){ out.push("ejournal_edit"); if(!out.includes("ejournal")) out.push("ejournal"); } }catch(e){} return out; };
})();
function ejRoApply(){
  const ro=!ejCanEdit();
  const m=document.getElementById("ejModal"); if(m) m.classList.toggle("ej-ro",ro);
  const pg=document.getElementById("page-ejournal"); if(pg) pg.classList.toggle("ej-ro",ro);
  let b=document.getElementById("ej-ro-banner");
  if(ro && m && !b){ b=document.createElement("div"); b.id="ej-ro-banner"; b.style.cssText="margin:0 0 8px;padding:6px 10px;border:1px solid var(--border);border-radius:8px;background:var(--bg3);font-size:12px;color:var(--text2)";
    b.textContent="👁 Только просмотр. Вести журнал могут директор, гл. бухгалтер и те, у кого в окне пользователя стоит галочка «Вести журнал выработки».";
    const body=document.getElementById("ej-list"); if(body&&body.parentNode) body.parentNode.insertBefore(b, body); }
  if(!ro && b) b.remove();
}
(function(){ const st=document.createElement("style"); st.textContent=
  ".ej-ro button[onclick^='ejNew'],.ej-ro button[onclick^='ejpNew']{display:none!important}"+
  "#ejModal.ej-ro #ej-body input,#ejModal.ej-ro #ej-body select,#ejModal.ej-ro #ej-body textarea{pointer-events:none;background:transparent;border-color:transparent}"+
  "#ejModal.ej-ro #ej-body button:not([onclick*='Print']):not([onclick*='print']){display:none!important}";
  document.head.appendChild(st); })();
