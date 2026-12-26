/* «Отдельная сдельная» в бригаде: человек виден бригадиру (задания, «Кто делал», листы),
   но в общий пул и КТУ бригады не входит. Хранится в brigades.solo (список имён). */
function bsKey(n){return String(n||"").trim().toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ")}
function bsSel(p){p=String(p||"");return p.replace(/(^|&)select=([^&]*)/,function(a,s,c){if(c==="*"||!/(^|,)members(,|$)/.test(c)||/(^|,)solo(,|$)/.test(c))return a;return s+"select="+c+",solo"})}
function bsFix(j){if(!Array.isArray(j))return j;j.forEach(function(b){if(!b||!("members" in b))return;var s=Array.isArray(b.solo)?b.solo.filter(Boolean):[];b.solo=s;var seen={},v=[];(b.members||[]).concat(s).forEach(function(n){var nm=typeof n==="string"?n:n&&n.name;var k=bsKey(nm);if(nm&&!seen[k]){seen[k]=1;v.push(nm)}});b.vis=v});return j}
function bsSoloHtml(b,ro){var s=(b&&b.solo)||[];var esc=typeof _brgEsc==="function"?_brgEsc:function(t){return String(t)};
  return '<div style="margin-top:12px;padding-top:10px;border-top:1px dashed var(--border)"><div style="font-weight:600;margin-bottom:4px">Сдельная отдельно</div>'
  +'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Бригадир видит этих людей и даёт им задания. В общий пул и КТУ они не входят: их этапы, назначенные лично на них, идут в их «Журнал выработки».</div>'
  +'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">'+(s.map(function(n,i){return '<span class="badge badge-amber" style="font-size:12px;display:inline-flex;gap:6px;align-items:center">'+esc(n)+(ro?"":'<span style="cursor:pointer" title="Убрать" onclick="bsSoloDel('+i+')">✕</span>')+'</span>'}).join("")||'<span style="font-size:12px;color:var(--text3)">никого</span>')+'</div>'
  +'<div style="display:'+(ro?"none":"flex")+';gap:6px;flex-wrap:wrap"><input id="bs-new-solo" list="brg-emp-list" placeholder="Фамилия Имя" style="width:260px"><button class="btn btn-ghost btn-sm" onclick="bsSoloAdd()">＋ Сдельная отдельно</button></div></div>'}
async function bsSoloSave(b,list){var old=b.solo;b.solo=list;try{await sbPatch("brigades","id=eq."+b.id,{solo:list});bsFix([b]);try{_exBr=null}catch(e){}try{window._pwbBrigMem=null}catch(e){}renderBrigades()}catch(e){b.solo=old;alert("Не удалось сохранить: "+e.message)}}
async function bsSoloAdd(){if(brgReadOnly()){alert("У вас просмотр бригад без права изменений.");return}var b=_brgBrigade(),inp=document.getElementById("bs-new-solo");if(!b||!inp)return;var name=inp.value.trim();if(!name)return;
  if((b.members||[]).some(function(n){return bsKey(n)===bsKey(name)})){alert("«"+name+"» уже в общем составе и делит пул. Сначала уберите его из состава (✕ выше), потом добавьте сюда.");return}
  if((b.solo||[]).some(function(n){return bsKey(n)===bsKey(name)})){inp.value="";return}
  var e=(typeof employeesData!=="undefined"?employeesData:[]).find(function(x){return bsKey(x.name)===bsKey(name)});
  if(!e&&!confirm("«"+name+"» нет в списке сотрудников. Добавить всё равно?"))return;
  await bsSoloSave(b,(b.solo||[]).concat([e?e.name:name]))}
async function bsSoloDel(i){if(brgReadOnly()){alert("У вас просмотр бригад без права изменений.");return}var b=_brgBrigade();if(!b)return;var n=(b.solo||[])[i];if(!n||!confirm("Убрать «"+n+"» из бригады («сдельная отдельно»)? Его журнал выработки не меняется."))return;
  var l=(b.solo||[]).slice();l.splice(i,1);await bsSoloSave(b,l)}
(function(){var f=window.brgAddMember;if(typeof f!=="function"||f._bs)return;window.brgAddMember=async function(){var b=_brgBrigade(),inp=document.getElementById("brg-new-member");var name=inp?inp.value.trim():"";
  if(b&&name&&(b.solo||[]).some(function(n){return bsKey(n)===bsKey(name)})){alert("«"+name+"» уже в «Сдельная отдельно». Если он должен делить пул, сначала уберите его оттуда.");return}return f.apply(this,arguments)};window.brgAddMember._bs=1})();
