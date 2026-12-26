/* ---------- Этап 5: КТУ с причиной ---------- */
(function(){
var WHY={absent:"пропуск",quality:"качество",overtime:"переработка",mentor:"обучал новичка",other:"другое"};
window.KTU_WHY=WHY;
var E=function(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})};
var num=function(v){var n=parseFloat(String(v==null?"":v).replace(",","."));return isNaN(n)?1:n};
function whyText(w,note){if(!w)return"";return(WHY[w]||w)+(note?": "+note:"")}
window.ktuWhyText=whyText;
function meName(){try{var r=window._currentRole;if(r&&r.name)return r.name;var u=(window._USERS||{})[window._currentUser];return(u&&u.name)||window._currentUser||""}catch(e){return window._currentUser||""}}
function nowStr(){var d=new Date(),p=function(n){return(n<10?"0":"")+n};return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+" "+p(d.getHours())+":"+p(d.getMinutes())}
/* окно выбора причины */
window.ktuWhyDialog=function(name,k,cur){return new Promise(function(resolve){
  var ov=document.createElement("div");ov.className="modal-overlay open";ov.id="ktuWhyModal";ov.style.zIndex=10001;
  var c=cur||{};
  ov.innerHTML='<div class="modal" style="max-width:420px"><div class="modal-header"><div class="modal-title">Причина КТУ '+E(k)+'</div></div>'+
    '<div style="font-size:13px;margin-bottom:8px">'+E(name)+'</div>'+
    '<div id="kw-list" style="display:flex;flex-direction:column;gap:6px;margin-bottom:8px">'+Object.keys(WHY).map(function(w){return'<label style="display:flex;gap:8px;align-items:center;font-size:14px;cursor:pointer"><input type="radio" name="kw" value="'+w+'"'+(c.why===w?" checked":"")+'> '+WHY[w]+"</label>"}).join("")+"</div>"+
    '<input id="kw-note" type="text" placeholder="Пояснение (для «другое» обязательно)" value="'+E(c.note||"")+'" style="width:100%;font-size:13px;margin-bottom:6px">'+
    '<div id="kw-err" style="color:var(--red);font-size:12px;min-height:16px"></div>'+
    '<div style="font-size:11px;color:var(--text3);margin-bottom:10px">Причину видят Дархан, директор и Ерлан. Работнику в кабинете она не показывается.</div>'+
    '<div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn btn-ghost btn-sm" id="kw-no">Отмена</button><button class="btn btn-primary btn-sm" id="kw-ok">Сохранить</button></div></div>';
  document.body.appendChild(ov);
  var done=function(v){ov.remove();resolve(v)};
  ov.querySelector("#kw-no").onclick=function(){done(null)};
  ov.querySelector("#kw-ok").onclick=function(){var r=ov.querySelector('input[name="kw"]:checked'),note=ov.querySelector("#kw-note").value.trim();
    if(!r){ov.querySelector("#kw-err").textContent="Выберите причину.";return}
    if(r.value==="other"&&!note){ov.querySelector("#kw-err").textContent="Напишите, какая причина.";return}
    done({why:r.value,note:note})};
})};
/* ---- расчёт бригады ---- */
window.brgWhyChip=function(i){try{var m=_brg.month,r=m&&m.rows[i];if(!r||m.dist_mode==="percent")return'<div id="brg-why-'+i+'"></div>';
  var k=num(r.ktu);var h="";
  if(k!==1){var ed=!(typeof _brgLocked==="function"&&_brgLocked(m));
    if(r.why)h='<div title="'+E((r.why_by?"поставил "+r.why_by:"")+(r.why_at?" · "+r.why_at:""))+'" style="font-size:11px;color:var(--text3);text-align:right;max-width:140px;margin-left:auto;'+(ed?"cursor:pointer;text-decoration:underline dotted":"")+'"'+(ed?' onclick="brgWhyEdit('+i+')"':"")+">"+E(whyText(r.why,r.why_note))+"</div>";
    else h='<div style="font-size:11px;color:var(--amber,#f5a623);text-align:right;'+(ed?"cursor:pointer":"")+'"'+(ed?' onclick="brgWhyEdit('+i+')"':"")+' title="КТУ поставлен без причины. Причина нужна, если КТУ поменять">без причины</div>'}
  return'<div id="brg-why-'+i+'">'+h+"</div>"}catch(e){return""}};
function chipRefresh(i){var el=document.getElementById("brg-why-"+i);if(el)el.outerHTML=brgWhyChip(i)}
window.brgWhyEdit=async function(i){var r=_brg.month.rows[i];var v=await ktuWhyDialog(r.name,num(r.ktu),{why:r.why,note:r.why_note});if(!v)return;
  r.why=v.why;if(v.note)r.why_note=v.note;else delete r.why_note;r.why_by=meName();r.why_at=nowStr();chipRefresh(i);brgMarkDirty()};
if(typeof brgSetKtu==="function"){var _orig=brgSetKtu;
  window.brgSetKtu=brgSetKtu=async function(i,v){var m=_brg.month,r=m.rows[i],prev=num(r.ktu),k=v===""?1:num(v);
    if(k!==1&&m.dist_mode!=="percent"&&(k!==prev||!r.why)){
      var w=await ktuWhyDialog(r.name,k,{why:r.why,note:r.why_note});
      if(!w){var inp=document.getElementById("brg-k-"+i);if(inp)inp.value=r.ktu==null?1:r.ktu;return}
      r.why=w.why;if(w.note)r.why_note=w.note;else delete r.why_note;r.why_by=meName();r.why_at=nowStr();
    }else if(k===1){delete r.why;delete r.why_note;delete r.why_by;delete r.why_at}
    _orig(i,v);chipRefresh(i)}}
/* ---- этап в Рабочем листе ---- */
if(typeof updatePwbAssigneeKtu==="function"){var _origA=updatePwbAssigneeKtu;
  window.updatePwbAssigneeKtu=updatePwbAssigneeKtu=async function(idx,ai,val){var p=prodProgress[_pwbCurrentItemKey],a=p&&p.stages[idx]&&p.stages[idx].assignees[ai];if(!a)return _origA(idx,ai,val);
    var prev=num(a.ktu),k=num(val);
    if(k!==1&&(k!==prev||!a.why)){var w=await ktuWhyDialog(a.name,k,{why:a.why,note:a.whyNote});
      if(!w){if(typeof renderPwbStagesList==="function")renderPwbStagesList();return}
      a.why=w.why;if(w.note)a.whyNote=w.note;else delete a.whyNote;a.whyBy=meName();a.whyAt=nowStr()}
    else if(k===1){delete a.why;delete a.whyNote;delete a.whyBy;delete a.whyAt}
    _origA(idx,ai,val);if(typeof renderPwbStagesList==="function")renderPwbStagesList()}}
window.pwbWhyChip=function(a){if(!a||num(a.ktu)===1)return"";return a.why?'<span style="font-size:10px;opacity:.8" title="'+E((a.whyBy?"поставил "+a.whyBy:"")+(a.whyAt?" · "+a.whyAt:""))+'">('+E(whyText(a.why,a.whyNote))+")</span>":'<span style="font-size:10px;color:var(--amber,#f5a623)">(без причины)</span>'};
/* ---- отчёт ---- */
function canSee(){return["darhan","director","accountant","hr"].indexOf(String(window._currentUser||"").toLowerCase())>=0}
window.brgKtuBtnSync=function(){var b=document.getElementById("brg-btn-ktu");if(b)b.style.display=canSee()?"":"none"};
if(typeof renderBrigades==="function"){var _rb=renderBrigades;window.renderBrigades=renderBrigades=function(){var r=_rb.apply(this,arguments);try{brgKtuBtnSync()}catch(e){}return r}}
window.brgKtuReport=async function(){
  var per=(_brg&&_brg.period)||(document.getElementById("brg-period")||{}).value;if(!per)return;
  var rows=[];
  try{var ms=await sbFetch("brigade_months","select=brigade_id,period,rows,dist_mode&period=eq."+per)||[];
    var bn={};((_brg&&_brg.list)||(typeof _pwbMk!=="undefined"&&_pwbMk.brigades)||[]).forEach(function(b){bn[String(b.id)]=b.name});
    ms.forEach(function(m){if(m.dist_mode==="percent")return;(m.rows||[]).forEach(function(r){var k=num(r.ktu);if(k===1)return;rows.push({src:"👥 "+(bn[String(m.brigade_id)]||("бригада "+m.brigade_id)),name:r.name,k:k,why:r.why,note:r.why_note,by:r.why_by,at:r.why_at})})})}catch(e){alert("Не удалось загрузить расчёты: "+e.message);return}
  try{Object.keys(prodProgress||{}).forEach(function(key){((prodProgress[key]||{}).stages||[]).forEach(function(s){var d=s.postedDate||s.startedDate||"";if(d&&d.slice(0,7)!==per)return;if(!d&&!s.started)return;
    (s.assignees||[]).forEach(function(a){var k=num(a.ktu);if(k===1)return;var on=key.split("|")[0];rows.push({src:"📋 "+on+" · "+(s.stage||""),name:a.name,k:k,why:a.why,note:a.whyNote,by:a.whyBy,at:a.whyAt})})})})}catch(e){}
  var nw=rows.filter(function(r){return!r.why}).length;
  var h='<div style="font-size:13px;margin-bottom:8px">'+(rows.length?"КТУ не 1: "+rows.length+(nw?' · <span style="color:var(--amber,#f5a623)">без причины: '+nw+"</span> (поставлены раньше или без отметки)":""):"За этот месяц КТУ у всех 1.")+"</div>";
  if(rows.length)h+='<div style="overflow:auto;max-height:60vh"><table class="tbl" style="font-size:12px"><thead><tr><th>Где</th><th>Работник</th><th style="text-align:right">КТУ</th><th>Причина</th><th>Кто поставил</th><th>Когда</th></tr></thead><tbody>'+
    rows.sort(function(a,b){return(a.why?1:0)-(b.why?1:0)||a.src.localeCompare(b.src,"ru")}).map(function(r){return"<tr><td>"+E(r.src)+"</td><td>"+E(r.name)+'</td><td style="text-align:right">'+E(r.k)+"</td><td>"+(r.why?E(whyText(r.why,r.note)):'<span style="color:var(--amber,#f5a623)">—</span>')+"</td><td>"+E(r.by||"")+"</td><td>"+E(r.at||"")+"</td></tr>"}).join("")+"</tbody></table></div>";
  var ov=document.createElement("div");ov.className="modal-overlay open";ov.id="ktuRepModal";ov.style.zIndex=10000;
  ov.innerHTML='<div class="modal" style="max-width:860px"><div class="modal-header"><div class="modal-title">📋 КТУ с причиной · '+E(per)+'</div><button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'ktuRepModal\').remove()">✕</button></div>'+h+"</div>";
  document.body.appendChild(ov)};
})();
