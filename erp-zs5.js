/* zs5: ПФ этап 4 — приход на склад ПФ по заказу на склад и выдача под заказ покупателя (движения erp_pf_moves) */
(function(){
var MV={rows:[],loaded:false,err:""};
var ZSBOSS=["darhan","demesinov","director","accountant"];
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function n(v){v=parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(v)?v:0}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function me(){return String(window._currentUser||"").toLowerCase()}
function today(){return new Date(Date.now()+5*3600e3).toISOString().slice(0,10)}
function dmy(t){return t?new Date(new Date(t).getTime()+5*3600e3).toISOString().slice(0,16).replace("T"," ").split(" ").map(function(p,i){return i?p:p.split("-").reverse().join(".")}).join(" "):""}
async function load(){try{MV.rows=await sbFetchAllPages("erp_pf_moves","select=*&order=id")||[];MV.err=""}catch(e){MV.rows=[];MV.err=e.message}MV.loaded=true}
window.zsPfMovesLoad=load;
function live(){return MV.rows.filter(function(m){return!m.cancelled_at})}
function bal(id){return live().filter(function(m){return m.item_id===id}).reduce(function(a,m){return a+(m.kind==="in"?+m.qty:m.kind==="out"?-m.qty:+m.qty)},0)}
function zsIn(num){return live().filter(function(m){return m.zs_num===num&&m.kind==="in"}).reduce(function(a,m){return a+(+m.qty||0)},0)}
window.zsPfBal=bal;
window.zsPfCell=function(it){var b=bal(it.id);return'<td style="text-align:right;white-space:nowrap"><b>'+fq(b)+'</b> <span style="cursor:pointer" title="Выдать под заказ покупателя" onclick="zsPfOut('+it.id+')">📤</span> <span style="cursor:pointer" title="Движения" onclick="zsPfHist('+it.id+')">📜</span></td>'};
/* сколько по ЗС готово: последний этап цепочки, иначе наибольшее по этапам */
function ready(z){var D=typeof zsData==="function"?zsData():null,it=typeof zsCatItem==="function"?zsCatItem(z.item_name):null,q={};
  ((D&&D.prog[z.num])||[]).forEach(function(p){var k=(it&&typeof zsChainIdx==="function")?zsChainIdx(it,p.op,p.src==="b"):-1;var key=k>=0?"#"+k:p.op;q[key]=(q[key]||0)+(+p.qty||0)});
  if(it&&(it.stages||[]).length>=2)return q["#"+(it.stages.length-1)]||0;
  return Object.keys(q).reduce(function(a,k){return Math.max(a,q[k])},0)}
/* карточка заказа на склад: что сдано на склад ПФ */
window.zsStockNote=function(z){var it=typeof zsCatItem==="function"?zsCatItem(z.item_name):null,got=zsIn(z.num),rd=ready(z),boss=ZSBOSS.indexOf(me())>=0;
  var h='<div style="font-size:12px;margin:-2px 0 8px;padding:6px 8px;border-radius:6px;background:var(--surface2,rgba(127,127,127,.06))">📦 Склад ПФ: сдано по этому заказу <b>'+fq(got)+"</b> из готовых "+fq(rd)+(it?" · на складе сейчас "+fq(bal(it.id))+" "+E(it.unit||"шт"):' · <span style="color:var(--amber,#f5a623)">этого ПФ нет в каталоге — добавьте его в «📚 Каталог ПФ», чтобы вести склад</span>');
  if(it&&boss&&z.status!=="cancelled")h+=' <button class="btn btn-ghost btn-sm" onclick="zsPfIn(\''+E(z.num)+'\')">📥 Сдать на склад ПФ</button>';
  return h+"</div>"};
window.zsPfIn=async function(num){var D=zsData(),z=(D.list||[]).find(function(x){return x.num===num});if(!z)return;var it=zsCatItem(z.item_name);if(!it){alert("Этого ПФ нет в каталоге.");return}
  var left=Math.max(0,ready(z)-zsIn(num));var v=prompt("Сколько сдать на склад ПФ по "+num+" ("+z.item_name+")?\nГотово по последнему этапу: "+fq(ready(z))+", уже сдано: "+fq(zsIn(num)),left?String(left):"");if(v===null)return;var q=n(v);if(!(q>0)){alert("Количество должно быть больше нуля.");return}
  if(zsIn(num)+q>ready(z)&&!confirm("Сдаётся больше, чем готово по журналам ("+fq(zsIn(num)+q)+" из "+fq(ready(z))+"). Сдать всё равно?"))return;
  try{await sbInsert("erp_pf_moves",{kind:"in",item_id:it.id,qty:q,zs_num:num,site:it.supplier_site||null,note:"приход по "+num});await load();if(typeof zsSel==="function")zsSel(num);if(typeof brdToast==="function")brdToast("✓ На склад ПФ: "+z.item_name+" × "+fq(q))}
  catch(e){alert("Не удалось записать приход: "+e.message)}};
/* выдача под заказ покупателя */
window.zsPfOut=function(id){var it=(zsCatAll()||[]).find(function(x){return x.id===id});if(!it)return;var b=document.getElementById("zs-box");if(!b)return;
  var ords=(ordersData||[]).filter(function(o){return!o.archived}).slice(0,800);
  b.innerHTML='<div style="font-weight:700;font-size:16px;margin-bottom:10px">📤 Выдать со склада ПФ: '+E(it.name)+'</div><div style="font-size:13px;margin-bottom:8px">На складе: <b>'+fq(bal(id))+" "+E(it.unit||"шт")+'</b></div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;font-size:13px"><label>Количество<input id="zpo-q" type="text" inputmode="decimal" style="width:100%"></label><label>Под заказ покупателя (номер)<input id="zpo-o" list="zpo-ol" type="text" placeholder="НФНФ-…" style="width:100%"></label><datalist id="zpo-ol">'+ords.map(function(o){return'<option value="'+E(o.num)+'">'+E(o.customer||"")+"</option>"}).join("")+'</datalist><label style="grid-column:1/-1">Примечание<input id="zpo-n" type="text" style="width:100%"></label></div><div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" onclick="zsPfOutSave('+id+')">📤 Выдать</button><button class="btn btn-ghost" onclick="zsCatOpen()">Отмена</button></div>';
  setTimeout(function(){var q=document.getElementById("zpo-q");if(q)q.focus()},30)};
window.zsPfOutSave=async function(id){var g=function(x){return(document.getElementById(x)||{}).value||""};var q=n(g("zpo-q")),o=g("zpo-o").trim(),note=g("zpo-n").trim();
  if(!(q>0)){alert("Количество должно быть больше нуля.");return}if(q>bal(id)){alert("На складе ПФ только "+fq(bal(id))+".");return}
  if(!o&&!confirm("Заказ покупателя не указан. Выдать без заказа?"))return;
  if(o&&!(ordersData||[]).some(function(x){return x.num===o})&&!confirm("Заказа «"+o+"» нет в загруженных заказах. Всё равно выдать?"))return;
  var it=(zsCatAll()||[]).find(function(x){return x.id===id});
  try{await sbInsert("erp_pf_moves",{kind:"out",item_id:id,qty:q,for_order:o||null,site:it&&it.consumer_site||null,note:note||(o?"под заказ "+o:"выдано")});await load();zsCatOpen()}catch(e){alert("Не удалось выдать: "+e.message)}};
/* движения по ПФ */
window.zsPfHist=function(id){var it=(zsCatAll()||[]).find(function(x){return x.id===id});if(!it)return;var b=document.getElementById("zs-box");if(!b)return;var rows=MV.rows.filter(function(m){return m.item_id===id}).slice().reverse();var bossPf=["darhan","director"].indexOf(me())>=0;
  b.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">📜 Движения склада ПФ: '+E(it.name)+'</div><button class="btn btn-ghost btn-sm" onclick="zsCatOpen()">← Каталог</button></div><div style="font-size:13px;margin-bottom:8px">На складе: <b>'+fq(bal(id))+" "+E(it.unit||"шт")+'</b></div><div style="overflow:auto;max-height:60vh"><table class="data-table" style="font-size:12px"><thead><tr><th>Когда</th><th>Что</th><th style="text-align:right">Кол-во</th><th>Заказ</th><th>Кто</th><th></th></tr></thead><tbody>'+(rows.length?rows.map(function(m){var c=!!m.cancelled_at,own=String(m.by_login||"").toLowerCase()===me()&&new Date(new Date(m.at).getTime()+5*3600e3).toISOString().slice(0,10)===today();return"<tr"+(c?' style="opacity:.45;text-decoration:line-through"':"")+"><td>"+dmy(m.at)+"</td><td>"+(m.kind==="in"?"📥 приход":m.kind==="out"?"📤 выдача":"✎ поправка")+'</td><td style="text-align:right">'+fq(m.qty)+"</td><td>"+E(m.zs_num||m.for_order||m.order_num||"")+"</td><td>"+E(m.by_name||m.by_login||"")+"</td><td>"+(!c&&(own||bossPf)?'<button class="btn btn-ghost btn-sm" onclick="zsPfCancel('+m.id+','+id+')">Отменить</button>':c?"отменено":"")+"</td></tr>"}).join(""):'<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:12px">Движений нет. Начальный остаток вносит начальник производства поправкой в «📦 Склад ПФ» после пересчёта.</td></tr>')+"</tbody></table></div>"};
window.zsPfCancel=async function(mid,id){if(!confirm("Отменить это движение?"))return;try{await sbPatch("erp_pf_moves","id=eq."+mid,{cancelled_at:new Date().toISOString()});await load();zsPfHist(id)}catch(e){alert("Не удалось отменить: "+e.message)}};
/* окна заказов на склад и каталога читают движения заново */
(function(){var o=window.zsOpen;if(typeof o==="function")window.zsOpen=async function(){await load();return o.apply(this,arguments)}})();
(function(){var o=window.zsCatOpen;if(typeof o==="function")window.zsCatOpen=async function(){await load();return o.apply(this,arguments)}})();
})();
