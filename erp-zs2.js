/* zs2: ПФ этап 2 «📚 Каталог ПФ» — одно название на каждый полуфабрикат, синонимы, расценки по синонимам */
(function(){
var C={items:[],map:{},loaded:false,loading:null,err:"",out:null,q:"",ed:null};
var BOSS=["darhan","director"];
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function me(){return String(window._currentUser||"").toLowerCase()}
function isBoss(){return BOSS.indexOf(me())>=0}
/* ключ как в базе (erp_pf_key): строчные, ё=е, кириллица и латиница одного вида совпадают, пробелы схлопнуты */
var TR={"ё":"е","а":"a","в":"b","е":"e","к":"k","м":"m","н":"h","о":"o","р":"p","с":"c","т":"t","у":"y","х":"x"};
function K(t){return String(t||"").toLowerCase().replace(/[ёавекмнорстух]/g,function(c){return TR[c]}).replace(/\s+/g," ").trim()}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function build(){C.map={};C.items.forEach(function(it){C.map[K(it.name)]=it;(it.aliases||[]).forEach(function(a){C.map[K(a)]=it})})}
async function load(force){
  if(C.loaded&&!force)return;if(C.loading&&!force)return C.loading;
  C.loading=(async function(){try{C.items=await sbFetch("erp_pf_items","select=*&order=name")||[];C.err=""}catch(e){C.items=[];C.err=e.message}build();C.loaded=true;C.loading=null})();
  return C.loading}
window.zsCatLoad=load;window.zsCatAll=function(){return C.items};
window.zsCatItem=function(name){return C.map[K(name)]||null};
window.zsCanon=function(name){var it=C.map[K(name)];return it?it.name:String(name==null?"":name).trim()};
/* расценка: если по названию нет — ищем по названию из каталога и по его синонимам */
(function(){var orig=window.prRateAt;if(typeof orig!=="function")return;window.prRateAt=function(op,itemName,category,date){var v=orig.apply(this,arguments);if(v!=null)return v;var it=C.map[K(itemName)];if(!it)return v;var alt=[it.name].concat(it.aliases||[]);for(var i=0;i<alt.length;i++){if(K(alt[i])===K(itemName))continue;var r=orig.call(this,op,alt[i],null,date);if(r!=null)return r}return v}})();
/* названия для подсказки в журнале: сначала каталог */
(function(){var orig=window.srRateNames;if(typeof orig!=="function")return;window.srRateNames=function(){var base=orig.apply(this,arguments)||[];var seen={},out=[];C.items.filter(function(i){return i.active!==false}).map(function(i){return i.name}).concat(base).forEach(function(n){var k=K(n);if(!n||seen[k]||(C.map[k]&&C.map[k].name!==n))return;seen[k]=1;out.push(n)});return out}})();
/* журнал: впечатанное название заменяется названием из каталога */
(function(){var orig=window.ejItemName;if(typeof orig!=="function")return;window.ejItemName=function(i,v){return orig.call(this,i,zsCanon(v))}})();
(function(){var orig=window.brgJobText;if(typeof orig!=="function")return;window.brgJobText=function(i,v){return orig.call(this,i,zsCanon(v))}})();
load();

/* ---------- окно «📚 Каталог ПФ» (внутри окна «Заказы на склад») ---------- */
function head(t){return'<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">'+t+'</div><button class="btn btn-ghost btn-sm" onclick="zsClose()">✕</button></div>'}
function box(){var b=document.getElementById("zs-box");if(b)return b;if(typeof zsOpen==="function"){zsOpen();return null}return null}
function ratesOf(it){var out={};if(typeof _prates==="undefined"||!_prates)return out;var ks={};[it.name].concat(it.aliases||[]).forEach(function(n){ks[typeof prNorm==="function"?prNorm(n):K(n)]=1});_prates.forEach(function(r){if(r.kind==="category")return;var nk=typeof prNorm==="function"?prNorm(r.item_name):K(r.item_name);if(ks[nk]&&out[r.operation]==null)out[r.operation]=+r.rate||0});return out}
window.zsCatOpen=async function(){if(!document.getElementById("zs-box")){if(typeof zsOpen==="function")await zsOpen();}var b=document.getElementById("zs-box");if(!b)return;b.innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';await load(true);if(typeof prLoad==="function"){try{await prLoad()}catch(e){}}C.ed=null;C.out=null;render();outside()};
function render(){var b=document.getElementById("zs-box");if(!b)return;if(C.ed){b.innerHTML=formHtml();return}
  var q=K(C.q),rows=C.items.filter(function(it){return!q||K(it.name+" "+(it.aliases||[]).join(" ")+" "+(it.note||"")).indexOf(q)>=0});
  var h=head("📚 Каталог полуфабрикатов");
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">У каждого ПФ одно название. Другие написания (синонимы) в журналах, бригадах и заказах на склад сами заменяются на название из каталога, и расценка подставляется по любому из них. Ведут каталог начальник производства и директор.</div>';
  h+='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><button class="btn btn-ghost btn-sm" onclick="zsBack()">← Заказы на склад</button><input id="zc-q" type="search" placeholder="🔍 название или синоним" value="'+E(C.q)+'" style="width:220px" oninput="zsCatQ(this.value)">'+(isBoss()?'<button class="btn btn-primary btn-sm" onclick="zsCatEdit()">＋ ПФ в каталог</button>':"")+"</div>";
  if(C.err)h+='<div style="color:var(--red);font-size:12px">Не удалось прочитать каталог: '+E(C.err)+"</div>";
  h+='<div style="overflow:auto;max-height:52vh"><table class="data-table" style="font-size:12px;min-width:760px"><thead><tr><th>Полуфабрикат</th><th>Синонимы</th><th>Ед.</th><th style="text-align:right">На складе</th><th>Расценки (этап: ₸)</th><th>Заметка</th>'+(isBoss()?"<th></th>":"")+"</tr></thead><tbody>";
  h+=rows.length?rows.map(function(it){var rt=ratesOf(it),rk=Object.keys(rt);return"<tr"+(it.active===false?' style="opacity:.5"':"")+"><td><b>"+E(it.name)+"</b>"+((it.stages||[]).length?'<div style="font-size:11px;color:var(--text3)">🔗 '+(it.stages||[]).map(E).join(" → ")+"</div>":"")+"</td><td>"+((it.aliases||[]).map(E).join("<br>")||'<span style="color:var(--text3)">—</span>')+"</td><td>"+E(it.unit||"шт")+"</td>"+(window.zsPfCell?zsPfCell(it):"<td></td>")+"<td>"+(rk.length?rk.map(function(o){return'<div style="white-space:nowrap">'+E(o)+": "+fq(rt[o])+"</div>"}).join(""):'<span style="color:var(--amber,#f5a623)">нет в справочнике</span>')+"</td><td>"+(it.note?'<span style="color:var(--amber,#f5a623)">'+E(it.note)+"</span>":"")+"</td>"+(isBoss()?'<td><button class="btn btn-ghost btn-sm" onclick="zsCatEdit('+it.id+')">✏</button></td>':"")+"</tr>"}).join(""):'<tr><td colspan="6" style="text-align:center;color:var(--text3);padding:14px">Каталог пуст.</td></tr>';
  h+="</tbody></table></div>";
  h+='<div id="zc-out" style="margin-top:12px"></div>';
  b.innerHTML=h;outsideRender()}
var _qT=0;window.zsCatQ=function(v){C.q=v;clearTimeout(_qT);_qT=setTimeout(function(){render();var q=document.getElementById("zc-q");if(q){q.focus();q.setSelectionRange(q.value.length,q.value.length)}},250)};
function formHtml(){var f=C.ed,ed=!!f.id;var h=head(ed?"✏ "+E(f.name):"＋ ПФ в каталог");
  h+='<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;font-size:13px"><label>Название (одно на ПФ)<input id="zc-name" type="text" value="'+E(f.name||"")+'" style="width:100%"></label><label>Ед.<input id="zc-unit" type="text" value="'+E(f.unit||"шт")+'" style="width:100%"></label><label style="grid-column:1/-1">Синонимы — другие написания, каждое с новой строки<textarea id="zc-al" rows="4" style="width:100%">'+E((f.aliases||[]).join("\n"))+'</textarea></label><label style="grid-column:1/-1">Порядок этапов (цепочка), каждый этап с новой строки — как в журнале выработки<textarea id="zc-st" rows="3" style="width:100%">'+E((f.stages||[]).join("\n"))+'</textarea></label><label style="grid-column:1/-1">Заметка<input id="zc-note" type="text" value="'+E(f.note||"")+'" style="width:100%"></label>'+(ed?'<label><input id="zc-act" type="checkbox" style="width:auto"'+(f.active!==false?" checked":"")+"> используется</label>":"")+"</div>";
  h+='<div style="display:flex;gap:8px;margin-top:12px"><button class="btn btn-primary" onclick="zsCatSave()">💾 Сохранить</button><button class="btn btn-ghost" onclick="zsCatOpen()">Отмена</button></div>';return h}
window.zsCatEdit=function(id,preset){if(!isBoss())return;var it=id?C.items.find(function(x){return x.id===id}):null;C.ed=it?Object.assign({},it):Object.assign({unit:"шт",aliases:[]},preset||{});render()};
window.zsCatSave=async function(){var g=function(id){return(document.getElementById(id)||{}).value||""};var f=C.ed;
  var body={name:g("zc-name").trim(),unit:g("zc-unit").trim()||"шт",aliases:g("zc-al").split(/\n|;/).map(function(s){return s.trim()}).filter(Boolean),note:g("zc-note").trim()||null,stages:g("zc-st").split(/\n|;/).map(function(s){return s.trim()}).filter(Boolean)};
  if(f.id){var a=document.getElementById("zc-act");if(a)body.active=a.checked}
  if(!body.name){alert("Впишите название.");return}
  try{if(f.id)await sbPatch("erp_pf_items","id=eq."+f.id,body);else await sbInsert("erp_pf_items",body);C.ed=null;await load(true);render();outside()}
  catch(e){alert("Не удалось сохранить: "+e.message+(/409|23505/.test(e.message)?"\nТакое название или синоним уже есть у другого ПФ в каталоге.":/403|42501/.test(e.message)?"\nКаталог ведут начальник производства и директор.":""))}};
/* «Названия вне каталога»: что писали в журналах без заказа покупателя за 3 месяца */
function periods(){var d=new Date(Date.now()+5*3600e3),out=[];for(var i=0;i<3;i++){var x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-i,1));out.push(x.toISOString().slice(0,7))}return out}
async function outside(){C.out=null;var ps=periods(),f="period=in.("+ps.join(",")+")",rows={};
  try{var ej=await sbFetch("emp_jobs","select=emp_name,operation,jobs&"+f)||[],bm=await sbFetch("brigade_months","select=brigade_id,jobs&"+f)||[];
    var add=function(name,who,qty){name=String(name||"").trim();if(!name||C.map[K(name)])return;var k=K(name),r=rows[k]||(rows[k]={name:name,who:{},qty:0,n:0});r.who[who]=1;r.qty+=+qty||0;r.n++};
    ej.forEach(function(r){(r.jobs||[]).forEach(function(j){if(!j.order)add(j.item,r.emp_name,j.qty)})});
    bm.forEach(function(m){(m.jobs||[]).forEach(function(j){if(!j.order)add(j.item,"бригада "+m.brigade_id,j.qty)})});
    C.out=Object.keys(rows).map(function(k){return rows[k]}).sort(function(a,b){return b.n-a.n||a.name.localeCompare(b.name,"ru")})}catch(e){C.out={err:e.message}}
  outsideRender()}
function outsideRender(){var el=document.getElementById("zc-out");if(!el||C.ed)return;if(!C.out){el.innerHTML='<div style="font-size:12px;color:var(--text3)">Ищу названия вне каталога…</div>';return}
  if(C.out.err){el.innerHTML='<div style="font-size:12px;color:var(--red)">Не удалось прочитать журналы: '+E(C.out.err)+"</div>";return}
  var opts=C.items.map(function(it){return'<option value="'+it.id+'">'+E(it.name)+"</option>"}).join("");
  el.innerHTML='<div style="font-weight:600;margin-bottom:4px">Названия вне каталога ('+C.out.length+')</div><div style="font-size:12px;color:var(--text3);margin-bottom:6px">Строки журналов и бригад за 3 месяца без заказа покупателя, чьё название не нашлось в каталоге. Это либо новый ПФ, либо ещё одно написание того, что уже есть.</div>'+(C.out.length?'<div style="overflow:auto;max-height:30vh"><table class="data-table" style="font-size:12px"><thead><tr><th>Название</th><th>Кто</th><th style="text-align:right">Строк</th><th style="text-align:right">Кол-во</th>'+(isBoss()?"<th>Что сделать</th>":"")+"</tr></thead><tbody>"+C.out.map(function(r,i){return"<tr><td>"+E(r.name)+"</td><td>"+E(Object.keys(r.who).join(", "))+'</td><td style="text-align:right">'+r.n+'</td><td style="text-align:right">'+fq(r.qty)+"</td>"+(isBoss()?'<td style="white-space:nowrap"><select id="zc-to-'+i+'" style="font-size:11px;max-width:200px"><option value="">синоним к…</option>'+opts+'</select> <button class="btn btn-ghost btn-sm" onclick="zsCatAlias('+i+')">＋ синоним</button> <button class="btn btn-ghost btn-sm" onclick="zsCatNewFrom('+i+')">＋ новый ПФ</button></td>':"")+"</tr>"}).join("")+"</tbody></table></div>":'<div style="font-size:12px;color:var(--green)">Все названия есть в каталоге.</div>')}
window.zsCatAlias=async function(i){var r=C.out&&C.out[i];var s=document.getElementById("zc-to-"+i);if(!r||!s||!s.value){alert("Выберите, к какому ПФ это написание.");return}var it=C.items.find(function(x){return String(x.id)===s.value});if(!it)return;
  try{await sbPatch("erp_pf_items","id=eq."+it.id,{aliases:(it.aliases||[]).concat([r.name])});await load(true);render();outside()}catch(e){alert("Не удалось: "+e.message)}};
window.zsCatNewFrom=function(i){var r=C.out&&C.out[i];if(r)zsCatEdit(null,{name:r.name})};
})();
