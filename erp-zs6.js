/* zs6: ПФ этап 5 — «📦 Из заказов на склад» в расчёте бригады: строки работы на склад из открытых заказов на склад */
(function(){
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function n(v){v=parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(v)?v:0}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function lk(t){return String(t||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
var S={rows:[]};
function ov(){var o=document.getElementById("zs-ov");if(o)return o;o=document.createElement("div");o.id="zs-ov";o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:24px 8px;overflow:auto";o.innerHTML='<div id="zs-box" style="background:var(--surface,#fff);color:var(--text);border-radius:12px;max-width:1000px;width:100%;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.3)"></div>';o.addEventListener("click",function(e){if(e.target===o&&typeof zsClose==="function")zsClose()});document.body.appendChild(o);return o}
/* цена за штуку для бригады: из прошлых месяцев бригады (по названию, по названию каталога и синонимам) */
function priceFor(name){var memo=(_brg&&_brg.priceMemo)||{};var it=typeof zsCatItem==="function"?zsCatItem(name):null;var alt=[name].concat(it?[it.name].concat(it.aliases||[]):[]);for(var i=0;i<alt.length;i++){var p=memo[typeof _brgPK==="function"?_brgPK(alt[i]):lk(alt[i])];if(p>0)return p}return 0}
/* сколько уже сделано на первом этапе по ЗС: из базы без этого месяца этой бригады + строки этого месяца на экране */
function doneFirst(z,m,bname){var D=zsData(),it=typeof zsCatItem==="function"?zsCatItem(z.item_name):null,q=0;
  (D.prog[z.num]||[]).forEach(function(p){if(p.src==="b"&&p.who===bname&&p.period===m.period)return;var k=it&&typeof zsChainIdx==="function"?zsChainIdx(it,p.op,p.src==="b"):(p.src==="b"?0:-1);if(k===0)q+=+p.qty||0});
  (m.jobs||[]).forEach(function(j){if(j.zs===z.num)q+=n(j.qty)});return q}
window.zsBrgAddOpen=async function(){var m=_brg&&_brg.month,b=typeof _brgBrigade==="function"?_brgBrigade():null;if(!m||!b)return;if(typeof _brgLocked==="function"&&_brgLocked(m)){alert("Расчёт закрыт — менять нельзя.");return}
  ov();var box=document.getElementById("zs-box");box.innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';
  try{if(typeof zsCatLoad==="function")await zsCatLoad(true)}catch(e){}
  try{var D=zsData();D.list=await sbFetch("erp_stock_orders","select=*&order=id.desc")||[];D.prog={};(await (await fetch(SUPABASE_URL+"/rest/v1/rpc/erp_zs_progress",{method:"POST",headers:Object.assign({},sbHeaders),body:"{}"})).json()||[]).forEach(function(p){(D.prog[p.num]||(D.prog[p.num]=[])).push(p)});D.loaded=true}catch(e){}
  try{if(typeof brgLoadPriceMemo==="function"&&!_brg.priceMemo)await brgLoadPriceMemo()}catch(e){}
  var open=(zsData().list||[]).filter(function(z){return z.status==="open"});
  S.rows=open.map(function(z){var d=doneFirst(z,m,b.name);return{z:z,done:d,left:Math.max(0,+z.qty-d),price:priceFor(z.item_name)}});
  var h='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">📦 Работа бригады «'+E(b.name)+'» по заказам на склад · '+E(m.period)+'</div><button class="btn btn-ghost btn-sm" onclick="zsClose()">✕</button></div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Отметьте, что бригада сделала по открытым заказам на склад, и поправьте количество. Строка встанет в расчёт месяца с галочкой «на склад» и номером заказа на склад, цена — из прошлых месяцев бригады (если нет — впишите). Приход на склад ПФ делается позже из заказа на склад, после последнего этапа, поэтому эти строки на старый «Склад полуфабрикатов» не приходуются.</div>';
  h+=open.length?'<div style="overflow:auto;max-height:55vh"><table class="data-table" style="font-size:12px;min-width:700px"><thead><tr><th></th><th>Заказ на склад</th><th>ПФ</th><th style="text-align:right">Заказано</th><th style="text-align:right">Уже сделано (1-й этап)</th><th style="text-align:right">Сделали сейчас</th><th style="text-align:right">Цена, ₸</th></tr></thead><tbody>'+S.rows.map(function(r,i){return'<tr><td><input id="zb-c-'+i+'" type="checkbox" style="width:auto"></td><td><b>'+E(r.z.num)+"</b>"+(r.z.due?'<div style="color:var(--text3)">срок '+E(String(r.z.due).split("-").reverse().join("."))+"</div>":"")+"</td><td>"+E(r.z.item_name)+'</td><td style="text-align:right">'+fq(r.z.qty)+'</td><td style="text-align:right">'+fq(r.done)+'</td><td style="text-align:right"><input id="zb-q-'+i+'" type="text" inputmode="decimal" value="'+(r.left||"")+'" style="width:70px;text-align:right" oninput="var c=document.getElementById(\'zb-c-'+i+'\');if(c)c.checked=true"></td><td style="text-align:right"><input id="zb-p-'+i+'" type="text" inputmode="decimal" value="'+(r.price||"")+'" placeholder="0" style="width:80px;text-align:right"></td></tr>'}).join("")+"</tbody></table></div>":'<div style="color:var(--text3);padding:12px">Открытых заказов на склад нет. Их открывают в «📦 Заказы на склад».</div>';
  h+='<div style="display:flex;gap:8px;margin-top:12px">'+(open.length?'<button class="btn btn-primary" onclick="zsBrgAddSave()">＋ Добавить в расчёт</button>':"")+'<button class="btn btn-ghost" onclick="zsClose()">Отмена</button></div>';
  box.innerHTML=h};
window.zsBrgAddSave=function(){var m=_brg&&_brg.month;if(!m)return;var add=[],over=[];
  S.rows.forEach(function(r,i){var c=document.getElementById("zb-c-"+i);if(!c||!c.checked)return;var q=n((document.getElementById("zb-q-"+i)||{}).value),p=n((document.getElementById("zb-p-"+i)||{}).value);if(!(q>0))return;
    if(r.done+q>+r.z.qty)over.push(r.z.num+": будет "+fq(r.done+q)+" из "+fq(r.z.qty));
    var it=typeof zsCatItem==="function"?zsCatItem(r.z.item_name):null,st=it&&it.stages||[];
    var j={order:"",item:r.z.item_name,qty:q,price:p,stock:true,zs:r.z.num};if(st.length>=2&&(document.getElementById("brg-op-list")||(m.jobs||[]).some(function(x){return x.op})))j.op=st[0];add.push(j)});
  if(!add.length){alert("Отметьте строки и проставьте количество.");return}
  if(over.length&&!confirm("Больше, чем в заказе на склад:\n"+over.join("\n")+"\n\nДобавить всё равно?"))return;
  var noP=add.filter(function(j){return!(j.price>0)}).length;
  (m.jobs||(m.jobs=[])).push.apply(m.jobs,add);
  try{if(typeof brgSyncPool==="function")brgSyncPool()}catch(e){}
  brgMarkDirty();if(typeof zsClose==="function")zsClose();renderBrigades();
  if(typeof brdToast==="function")brdToast("✓ Добавлено строк: "+add.length+(noP?" (без цены: "+noP+" — впишите цену)":""))};
})();
