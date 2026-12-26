/* mcat: «📚 Справочник материалов» — наше название и названия у каждого поставщика (Закупки) */
(function(){
var C={mats:[],names:[],esf:[],view:"mats",q:"",cat:"",sup:"",lim:100,loaded:false,busy:false,err:"",open:null,sug:null};
function me(){return String(window._currentUser||"").toLowerCase()}
function mgr(){try{return typeof window._mrqMgr==="function"?window._mrqMgr():["director","accountant","darhan"].indexOf(me())>=0}catch(e){return false}}
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function num(n){return(Math.round(+n||0)).toLocaleString("ru-RU")}
function dm(s){if(!s)return"";var p=String(s).slice(0,10).split("-");return p[2]+"."+p[1]+"."+p[0].slice(2)}
/* тот же ключ, что erp_mat_key в базе */
function key(p){var t=String(p||"").toLowerCase().replace(/ё/g,"е").replace(/[«»"']/g,"");t=t.replace(/(\d)\s*[xх×*]\s*(\d)/g,"$1x$2").replace(/(\d),(\d)/g,"$1.$2").replace(/[^0-9a-zа-яәіңғүұқөһ.x\/+-]+/g," ").replace(/(\d) (мм|см|м2|м3|кг|гр|шт|м|л|г)(?![0-9a-zа-я])/g,"$1$2").replace(/\s+/g," ").trim();return t}
function supShort(s){return String(s||"").replace(/^(ТОО|ИП|АО|TOO)\s*/i,"").replace(/["«»]/g,"").replace(/\s+/g," ").trim().slice(0,28)||"—"}
async function api(m,path,body){var r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{method:m,headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:body?JSON.stringify(body):undefined});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"[]")}
async function all(path){var out=[],off=0;for(;;){var r=await fetch(SUPABASE_URL+"/rest/v1/"+path+"&limit=1000&offset="+off,{headers:sbHeaders});if(!r.ok){var t=await r.text();var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}var a=await r.json();out=out.concat(a);if(a.length<1000)break;off+=1000}return out}
async function load(){
  try{var r=await Promise.all([all("erp_materials?select=*&order=name"),all("erp_mat_names?select=*&order=id"),all("v_mat_esf_names?select=sup_key,supplier_cp_id,supplier_name,their_key,their_name,lines,amount_2026,last_price,last_date,material_id,skip&order=amount_2026.desc.nullslast")]);
    C.mats=r[0];C.names=r[1];C.esf=r[2];C.loaded=true;C.err="";C.sug=null;window._mcatMats=C.mats}
  catch(e){C.err=/404|PGRST205|erp_materials|v_mat_esf/i.test(String(e.message))?"Справочник ещё не включён в базе.":String(e.message)}
}
function mat(id){return C.mats.find(function(m){return m.id===id})}
function esfOf(n){return C.esf.find(function(e){return e.sup_key===n.sup_key&&e.their_key===n.their_key})}
/* подсказка: слова и числа названия ЭСФ против нашего названия и его прежних названий */
function toks(s){return key(s).split(" ").filter(function(w){return w.length>1||/\d/.test(w)})}
function sim(a,b){if(!a.length||!b.length)return 0;var B={},hit=0,w=0;b.forEach(function(x){B[x]=1});a.forEach(function(x){var k=/\d/.test(x)?2:1;w+=k;if(B[x])hit+=k});var wb=b.reduce(function(s,x){return s+(/\d/.test(x)?2:1)},0);return 2*hit/(w+wb)}
function buildSug(){
  if(C.sug)return;C.sug={};var idx=C.mats.filter(function(m){return m.active!==false}).map(function(m){return{m:m,t:[toks(m.name)].concat(C.names.filter(function(n){return n.material_id===m.id}).map(function(n){return toks(n.their_name)}))}});
  C.esf.forEach(function(e){if(e.material_id||e.skip)return;var t=toks(e.their_name),best=null,bs=0;idx.forEach(function(x){x.t.forEach(function(tt){var s=sim(t,tt);if(s>bs){bs=s;best=x.m}})});if(best&&bs>=0.5)C.sug[e.sup_key+"|"+e.their_key]={m:best,s:bs}});
}
function shell(){var el=document.getElementById("purch-extra-catalog");return el}
function head(){
  var un=C.esf.filter(function(e){return!e.material_id&&!e.skip}).length;
  var tab=function(v,l){return'<button class="btn btn-sm '+(C.view===v?"btn-primary":"btn-ghost")+'" onclick="mcatView(\''+v+'\')">'+l+"</button>"};
  var h='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px">'+tab("mats","Наши материалы ("+C.mats.length+")")+tab("esf","Названия поставщиков без привязки ("+un+")");
  h+='<input type="search" id="mcat-q" placeholder="🔍 название" style="font-size:12px;width:180px" value="'+E(C.q)+'" oninput="mcatQ(this.value)">';
  if(C.view==="mats"){var cats=[...new Set(C.mats.map(function(m){return m.category||""}).filter(Boolean))].sort();h+='<select style="font-size:12px" onchange="mcatCat(this.value)"><option value="">все категории</option>'+cats.map(function(c){return'<option'+(c===C.cat?" selected":"")+">"+E(c)+"</option>"}).join("")+"</select>";if(mgr())h+='<button class="btn btn-primary btn-sm" onclick="mcatEditMat(0)">＋ Новый материал</button>'}
  else{var sups={};C.esf.forEach(function(e){if(!e.material_id&&!e.skip){sups[e.sup_key]=sups[e.sup_key]||{n:e.supplier_name,c:0};sups[e.sup_key].c++}});h+='<select style="font-size:12px;max-width:240px" onchange="mcatSup(this.value)"><option value="">все поставщики</option>'+Object.keys(sups).sort(function(a,b){return sups[b].c-sups[a].c}).map(function(k){return'<option value="'+E(k)+'"'+(k===C.sup?" selected":"")+">"+E(supShort(sups[k].n))+" ("+sups[k].c+")</option>"}).join("")+"</select>"}
  h+='<button class="btn btn-ghost btn-sm" onclick="mcatReload()">🔄</button></div>';
  return h;
}
function chip(n){
  var e=esfOf(n),old=n.source==="old"&&!n.checked;
  return'<span style="display:inline-flex;gap:4px;align-items:center;border:1px solid var(--border);border-radius:6px;padding:2px 6px;margin:2px 4px 2px 0;font-size:12px'+(old?";border-style:dashed":"")+'"><span style="color:var(--text3)">'+E(n.supplier_name?supShort(n.supplier_name):(old?"старая пара":"—"))+":</span> "+E(n.their_name)+(n.their_unit?" · "+E(n.their_unit):"")+(+n.coeff!==1?" · ×"+E(n.coeff):"")+(e&&e.last_price?' <span style="color:var(--text2)">· '+num(e.last_price)+" ₸ "+dm(e.last_date)+"</span>":"")+(old?' <span style="color:var(--amber)">проверить</span>':"")
   +(mgr()?(old?'<button class="btn btn-ghost btn-sm" style="padding:0 4px;font-size:11px" title="Это то же самое" onclick="mcatCheck('+n.id+')">✔</button>':"")+'<button class="btn btn-ghost btn-sm" style="padding:0 4px;font-size:11px" title="Убрать название" onclick="mcatDelName('+n.id+')">✕</button>':"")+"</span>";
}
function matsView(){
  var q=key(C.q),a=C.mats.filter(function(m){if(C.cat&&m.category!==C.cat)return false;if(!q)return true;if(m.name_key&&m.name_key.indexOf(q)>=0)return true;return C.names.some(function(n){return n.material_id===m.id&&n.their_key&&n.their_key.indexOf(q)>=0})});
  if(!a.length)return'<div style="padding:16px;color:var(--text3);text-align:center">Материалов не найдено.</div>';
  return'<table class="data-table"><thead><tr><th>Наше название</th><th>Категория</th><th>Ед.</th><th>Названия у поставщиков</th><th></th></tr></thead><tbody>'+a.slice(0,C.lim).map(function(m){
    var ns=C.names.filter(function(n){return n.material_id===m.id&&!n.skip});
    return'<tr'+(m.active===false?' style="opacity:.5"':"")+'><td style="font-weight:600">'+E(m.name)+(m.note?'<div style="font-size:11px;color:var(--text3);font-weight:400">'+E(m.note)+"</div>":"")+'</td><td style="font-size:12px">'+E(m.category||"—")+'</td><td style="font-size:12px">'+E(m.unit||"")+'</td><td>'+(ns.length?ns.map(chip).join(""):'<span style="font-size:12px;color:var(--text3)">нет</span>')+'</td><td style="white-space:nowrap">'+(mgr()?'<button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mcatAddName('+m.id+')">＋ название</button><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mcatEditMat('+m.id+')">✏</button>':"")+"</td></tr>"}).join("")+"</tbody></table>"+(a.length>C.lim?'<div style="text-align:center;margin:8px"><button class="btn btn-ghost btn-sm" onclick="mcatMore()">Показать ещё ('+(a.length-C.lim)+")</button></div>":"");
}
function esfView(){
  buildSug();var q=key(C.q);
  var a=C.esf.filter(function(e){return!e.material_id&&!e.skip&&(!C.sup||e.sup_key===C.sup)&&(!q||e.their_key.indexOf(q)>=0)});
  if(!a.length)return'<div style="padding:16px;color:var(--text3);text-align:center">Все названия привязаны.</div>';
  var dl='<datalist id="mcat-mats">'+C.mats.filter(function(m){return m.active!==false}).map(function(m){return'<option value="'+E(m.name)+'">'}).join("")+"</datalist>";
  return dl+'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Сначала самые крупные покупки 2026 года. «✔» — привязать к подсказке, или выберите наше название в поле; «＋ Новый» — сделать нашим названием; «🚫» — не материал или общее название (доставка, «шпон»).</div><table class="data-table"><thead><tr><th>Поставщик</th><th>Название у поставщика</th><th style="text-align:right">Куплено в 2026</th><th>Последняя цена</th><th>Наш материал</th></tr></thead><tbody>'+a.slice(0,C.lim).map(function(e,i){
    var s=C.sug[e.sup_key+"|"+e.their_key],id="mcat-in-"+i;
    return'<tr><td style="font-size:12px">'+E(supShort(e.supplier_name))+'</td><td style="font-weight:500">'+E(e.their_name)+'<div style="font-size:11px;color:var(--text3);font-weight:400">строк: '+e.lines+'</div></td><td style="text-align:right;font-family:monospace;font-size:12px">'+(e.amount_2026?num(e.amount_2026):"—")+'</td><td style="font-size:12px;white-space:nowrap">'+(e.last_price?num(e.last_price)+" ₸":"")+'<div style="color:var(--text3)">'+dm(e.last_date)+"</div></td><td>"
     +(mgr()?(s?'<div style="margin-bottom:4px"><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mcatLink('+i+','+s.m.id+')">✔ '+E(s.m.name)+'</button> <span style="font-size:11px;color:var(--text3)">'+Math.round(s.s*100)+"%</span></div>":"")+'<div style="display:flex;gap:4px;flex-wrap:wrap"><input id="'+id+'" list="mcat-mats" placeholder="наше название" style="font-size:12px;width:170px"><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mcatLinkIn('+i+')">Привязать</button><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mcatNewFrom('+i+')">＋ Новый</button><button class="btn btn-ghost btn-sm" style="font-size:11px" title="Не материал / общее название" onclick="mcatSkip('+i+')">🚫</button></div>':(s?'<span style="font-size:12px;color:var(--text3)">похоже: '+E(s.m.name)+"</span>":""))+"</td></tr>"}).join("")+"</tbody></table>"+(a.length>C.lim?'<div style="text-align:center;margin:8px"><button class="btn btn-ghost btn-sm" onclick="mcatMore()">Показать ещё ('+(a.length-C.lim)+")</button></div>":"");
}
var cur=[];
function render(){
  var el=shell();if(!el)return;
  if(!C.loaded&&!C.err){el.innerHTML='<div style="padding:20px;color:var(--text3)">Загружаю справочник…</div>';return}
  if(C.err){el.innerHTML='<div style="padding:16px;color:var(--amber)">'+E(C.err)+"</div>";return}
  var h=head();
  if(C.view==="mats")h+=matsView();else{buildSug();var q=key(C.q);cur=C.esf.filter(function(e){return!e.material_id&&!e.skip&&(!C.sup||e.sup_key===C.sup)&&(!q||e.their_key.indexOf(q)>=0)});h+=esfView()}
  el.innerHTML=h;
}
function keepFocus(){var i=document.getElementById("mcat-q");if(i&&C.q){i.focus();i.setSelectionRange(i.value.length,i.value.length)}}
window.mcatOpen=async function(){render();if(!C.loaded)await load();render()};
window.mcatReload=async function(){C.loaded=false;render();await load();render()};
window.mcatView=function(v){C.view=v;C.lim=100;C.q="";render()};
window.mcatQ=function(v){C.q=v||"";C.lim=100;render();keepFocus()};
window.mcatCat=function(v){C.cat=v;render()};
window.mcatSup=function(v){C.sup=v;C.lim=100;render()};
window.mcatMore=function(){C.lim+=100;render()};
async function run(fn){if(C.busy)return;C.busy=true;try{await fn();await load()}catch(e){alert("Не удалось: "+e.message)}C.busy=false;render()}
async function addName(e,mid){return api("POST","erp_mat_names",{material_id:mid,supplier_cp_id:e.supplier_cp_id||null,supplier_name:e.supplier_name||null,their_name:e.their_name,source:"esf",checked:true})}
window.mcatLink=function(i,mid){var e=cur[i];if(e)run(function(){return addName(e,mid)})};
window.mcatLinkIn=function(i){var e=cur[i],v=(document.getElementById("mcat-in-"+i)||{}).value||"";var m=C.mats.find(function(x){return x.name_key===key(v)});if(!e)return;if(!m){alert("Такого нашего названия нет. Выберите из списка или нажмите «＋ Новый».");return}run(function(){return addName(e,m.id)})};
window.mcatNewFrom=function(i){var e=cur[i];if(!e)return;var nm=prompt("Наше название материала (как его называют у нас):",e.their_name);if(!nm||!nm.trim())return;var ex=C.mats.find(function(x){return x.name_key===key(nm)});
  run(async function(){var m=ex||(await api("POST","erp_materials",{name:nm.trim()}))[0];await addName(e,m.id)})};
window.mcatSkip=function(i){var e=cur[i];if(!e)return;if(!confirm("«"+e.their_name+"» — не материал или слишком общее название? Строка уйдёт из списка «без привязки»."))return;run(function(){return api("POST","erp_mat_names",{supplier_cp_id:e.supplier_cp_id||null,supplier_name:e.supplier_name||null,their_name:e.their_name,source:"esf",skip:true,checked:true})})};
window.mcatCheck=function(id){run(function(){return api("PATCH","erp_mat_names?id=eq."+id,{checked:true})})};
window.mcatDelName=function(id){var n=C.names.find(function(x){return x.id===id});if(!n||!confirm("Убрать название «"+n.their_name+"» из справочника?"))return;run(function(){return api("DELETE","erp_mat_names?id=eq."+id)})};
function dlg(title,body,save){
  var m=document.getElementById("mcatModal");if(!m){m=document.createElement("div");m.className="modal-overlay";m.id="mcatModal";document.body.appendChild(m)}
  m.innerHTML='<div class="modal" style="max-width:520px;width:96vw"><div class="modal-header"><div class="modal-title">'+E(title)+'</div><button class="modal-close" onclick="closeModal(\'mcatModal\')">✕</button></div><div class="modal-body">'+body+'<div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn btn-ghost" onclick="closeModal(\'mcatModal\')">Отмена</button><button class="btn btn-primary" onclick="'+save+'">💾 Сохранить</button></div></div></div>';showModal("mcatModal");
}
function fld(id,l,v,ph,list){return'<label style="font-size:12px">'+l+'</label><input id="'+id+'" '+(list?'list="'+list+'" ':"")+'style="width:100%;margin:2px 0 8px" value="'+E(v||"")+'" placeholder="'+E(ph||"")+'">'}
function g(id){var e=document.getElementById(id);return e?String(e.value||"").trim():""}
window.mcatEditMat=function(id){var m=id?mat(id):{};if(id&&!m)return;var cats=[...new Set(C.mats.map(function(x){return x.category}).filter(Boolean))];
  dlg(id?"Материал":"Новый материал",fld("mcat-n","Наше название *",m.name,"как его называют у нас")+fld("mcat-c","Категория",m.category,"",'mcat-cats')+'<datalist id="mcat-cats">'+cats.map(function(c){return'<option value="'+E(c)+'">'}).join("")+"</datalist>"+fld("mcat-u","Единица",m.unit,"шт, лист, м², п.м, кг…")+fld("mcat-o","Заметка",m.note,"")+(id?'<label style="font-size:13px"><input type="checkbox" id="mcat-a"'+(m.active===false?"":" checked")+"> используется</label>":""),"mcatSaveMat("+(id||0)+")")};
window.mcatSaveMat=function(id){var b={name:g("mcat-n"),category:g("mcat-c")||null,unit:g("mcat-u")||null,note:g("mcat-o")||null};if(!b.name){alert("Укажите наше название.");return}if(id)b.active=!!(document.getElementById("mcat-a")||{}).checked;
  closeModal("mcatModal");run(function(){return id?api("PATCH","erp_materials?id=eq."+id,b):api("POST","erp_materials",b)})};
window.mcatAddName=function(id){var m=mat(id);if(!m)return;var sups=[...new Set(C.esf.map(function(e){return e.supplier_name}).filter(Boolean))].sort();
  dlg("Название у поставщика: "+m.name,fld("mcat-s","Поставщик",""," ",'mcat-sups')+'<datalist id="mcat-sups">'+sups.map(function(s){return'<option value="'+E(s)+'">'}).join("")+"</datalist>"+fld("mcat-t","Как называет поставщик *","","как в его счёте или ЭСФ")+fld("mcat-tu","Его единица","","лист, упак, рулон…")+fld("mcat-k","Сколько наших единиц в одной его","1","например, 1 упаковка = 10 шт → 10"),"mcatSaveName("+id+")")};
window.mcatSaveName=function(id){var s=g("mcat-s"),t=g("mcat-t"),k=parseFloat(g("mcat-k").replace(",","."))||1;if(!t){alert("Укажите, как называет поставщик.");return}
  var e=C.esf.find(function(x){return x.supplier_name===s});closeModal("mcatModal");
  run(function(){return api("POST","erp_mat_names",{material_id:id,supplier_cp_id:e?e.supplier_cp_id:null,supplier_name:s||null,their_name:t,their_unit:g("mcat-tu")||null,coeff:k,source:"manual",checked:true})})};
})();
