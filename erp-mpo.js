/* mpo: «📦 Заказы поставщикам» — заказ из заявок в названиях поставщика, закрытие по ЭСФ */
(function(){
var P={reqs:[],orders:[],sups:[],mats:[],names:[],esf:[],sel:{},form:null,esfFor:null,esfList:[],loaded:false,err:"",busy:false,show:"sent",q:""};
var ST={sent:"🟣 Заказано",received:"✅ Пришло",cancelled:"✕ Отменён",draft:"Черновик"};
function me(){return String(window._currentUser||"").toLowerCase()}
function mgr(){try{return typeof window._mrqMgr==="function"?window._mrqMgr():["director","accountant","darhan"].indexOf(me())>=0}catch(e){return false}}
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function num(n,d){var v=Math.round((+n||0)*(d?1000:1))/(d?1000:1);return v.toLocaleString("ru-RU")}
function dm(s){if(!s)return"";var p=String(s).slice(0,10).split("-");return p[2]+"."+p[1]}
function key(p){var t=String(p||"").toLowerCase().replace(/ё/g,"е").replace(/[«»"']/g,"");t=t.replace(/(\d)\s*[xх×*]\s*(\d)/g,"$1x$2").replace(/(\d),(\d)/g,"$1.$2").replace(/[^0-9a-zа-яәіңғүұқөһ.x\/+-]+/g," ").replace(/(\d) (мм|см|м2|м3|кг|гр|шт|м|л|г)(?![0-9a-zа-я])/g,"$1$2").replace(/\s+/g," ").trim();return t}
async function get(path){var r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:sbHeaders});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"[]")}
async function rpc(fn,b){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(b||{})});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"null")}
async function load(){
  try{var r=await Promise.all([get("material_requests?select=*&order=created_at.desc&limit=1000"),get("purch_orders?select=*&order=created_at.desc&limit=300"),get("counterparties?select=id,name&kind=eq.supplier&order=name&limit=2000"),get("erp_materials?select=id,name,unit&limit=5000"),get("erp_mat_names?select=*&skip=eq.false&limit=5000"),get("v_mat_esf_names?select=sup_key,their_key,last_price,last_date&limit=5000")]);
    P.reqs=r[0];P.orders=r[1];P.sups=r[2];P.mats=r[3];P.names=r[4];P.esf=r[5];P.loaded=true;P.err="";try{materialRequestsData=P.reqs}catch(e){}}
  catch(e){P.err=/po_id|purch_orders_num|erp_po|column/i.test(String(e.message))?"Заказы поставщикам ещё не включены в базе.":String(e.message)}
}
function el(){return document.getElementById("purch-extra-orders")}
function open_(r){return(r.status==="requested"||r.status==="in_purchase")&&!r.po_id}
function supId(name){var k=key(name),s=P.sups.find(function(x){return key(x.name)===k});return s?s.id:null}
function matOf(r){if(r.material_id)return P.mats.find(function(m){return m.id===r.material_id})||null;var k=key(r.material_name);return P.mats.find(function(m){return key(m.name)===k})||null}
function namesFor(mid,cp){return P.names.filter(function(n){return n.material_id===mid}).sort(function(a,b){return((b.supplier_cp_id===cp)?1:0)-((a.supplier_cp_id===cp)?1:0)})}
function priceFor(cp,their){if(cp==null)return null;var k=key(their),e=P.esf.find(function(x){return x.sup_key===String(cp)&&x.their_key===k});return e?e.last_price:null}
function suggest(line,cp){
  if(line.mid){var ns=namesFor(line.mid,cp),own=ns.find(function(n){return n.supplier_cp_id===cp&&cp!=null});if(own){line.their=own.their_name;line.unit=own.their_unit||line.ourUnit;line.coeff=+own.coeff||1}else if(!line.touched){line.their=line.our;line.unit=line.ourUnit;line.coeff=1}}
  else if(!line.touched){line.their=line.our;line.unit=line.ourUnit;line.coeff=1}
  line.qty=Math.round(line.need/(line.coeff||1)*1000)/1000;var p=priceFor(cp,line.their);if(p!=null&&!line.priceTouched)line.price=p;
}
function newForm(){
  var ids=Object.keys(P.sel).filter(function(k){return P.sel[k]}).map(Number),rs=P.reqs.filter(function(r){return ids.indexOf(r.id)>=0&&open_(r)});
  if(!rs.length){alert("Отметьте заявки, из которых собрать заказ.");return}
  var g={};rs.forEach(function(r){var m=matOf(r),k=m?"m"+m.id:"n"+key(r.material_name)+"|"+key(r.unit);g[k]=g[k]||{mid:m?m.id:null,our:m?m.name:r.material_name,ourUnit:r.unit||(m&&m.unit)||"",need:0,reqs:[],notes:[]};g[k].need+=(+r.qty||0);g[k].reqs.push(r.id);if(r.note)g[k].notes.push(r.note)});
  P.form={supplier:"",cp:null,lines:Object.keys(g).map(function(k){var l=g[k];l.coeff=1;l.unit=l.ourUnit;l.their=l.our;l.qty=l.need;l.price=null;return l}),comment:"",remember:true,saved:null};
}
function orderText(o){var it=o.items||[];return"Здравствуйте! Заказ "+(o.num||"")+":\n"+it.map(function(x,i){return(i+1)+". "+x.their_name+" — "+num(x.qty,1)+" "+(x.their_unit||"")}).join("\n")+(o.comment?"\n"+o.comment:"")+"\nСпасибо!"}
function reqRow(r){return'<tr><td><input type="checkbox" '+(P.sel[r.id]?"checked":"")+' onchange="mpoSel('+r.id+',this.checked)"></td><td style="font-size:12px">'+dm(r.created_at)+(r.need_by?'<br><span style="color:var(--text2)">к '+dm(r.need_by)+"</span>":"")+'</td><td style="font-weight:500">'+(r.urgent?"🔥 ":"")+E(r.material_name)+(r.note?'<div style="font-size:11px;color:var(--text3);font-weight:400">'+E(r.note)+"</div>":"")+'</td><td style="font-family:monospace;font-size:12px">'+(+r.qty?num(r.qty,1)+" "+E(r.unit||""):"—")+'</td><td style="font-size:12px">'+E(r.order_num||"")+'</td><td style="font-size:12px">'+E(r.requested_by||"")+"</td></tr>"}
function formView(){
  var f=P.form,dl='<datalist id="mpo-sups">'+P.sups.map(function(s){return'<option value="'+E(s.name)+'">'}).join("")+"</datalist>";
  var h='<div class="card" style="padding:12px 14px;margin-bottom:14px"><div style="font-weight:600;margin-bottom:8px">📦 Новый заказ поставщику</div>'+dl+'<label style="font-size:12px">Поставщик *</label><input id="mpo-sup" list="mpo-sups" style="width:100%;max-width:420px;margin:2px 0 10px" value="'+E(f.supplier)+'" onchange="mpoSup(this.value)" placeholder="начните вводить название">'
   +'<table class="data-table"><thead><tr><th>Наше название / нужно</th><th>Как называет поставщик</th><th>Его ед.</th><th>Наших в его ед.</th><th>Заказать</th><th>Цена</th><th style="text-align:right">Сумма</th></tr></thead><tbody>'
   +f.lines.map(function(l,i){var ns=l.mid?namesFor(l.mid,f.cp):[];return'<tr><td style="font-weight:500">'+E(l.our)+'<div style="font-size:11px;color:var(--text3);font-weight:400">нужно '+num(l.need,1)+" "+E(l.ourUnit)+" · заявок: "+l.reqs.length+(l.notes.length?" · "+E(l.notes.join("; ").slice(0,120)):"")+'</div></td><td><input list="mpo-n'+i+'" style="width:200px;font-size:12px" value="'+E(l.their)+'" onchange="mpoLine('+i+',\'their\',this.value)"><datalist id="mpo-n'+i+'">'+ns.map(function(n){return'<option value="'+E(n.their_name)+'">'+E(n.supplier_name||"")+"</option>"}).join("")+'</datalist></td><td><input style="width:60px;font-size:12px" value="'+E(l.unit)+'" onchange="mpoLine('+i+',\'unit\',this.value)"></td><td><input type="number" step="any" min="0" style="width:70px;font-size:12px" value="'+E(l.coeff)+'" onchange="mpoLine('+i+',\'coeff\',this.value)"></td><td><input type="number" step="any" min="0" style="width:80px;font-size:12px" value="'+E(l.qty)+'" onchange="mpoLine('+i+',\'qty\',this.value)"></td><td><input type="number" step="any" min="0" style="width:90px;font-size:12px" value="'+(l.price!=null?E(l.price):"")+'" onchange="mpoLine('+i+',\'price\',this.value)"></td><td style="text-align:right;font-family:monospace;font-size:12px">'+(l.price?num(l.qty*l.price):"—")+"</td></tr>"}).join("")
   +'</tbody></table><div style="text-align:right;font-weight:600;margin:6px 0">Итого: '+num(f.lines.reduce(function(s,l){return s+(l.price?l.qty*l.price:0)},0))+' ₸</div><label style="font-size:12px">Комментарий для поставщика</label><input id="mpo-com" style="width:100%;margin:2px 0 8px" value="'+E(f.comment)+'" onchange="mpoCom(this.value)" placeholder="например: доставка до пятницы, резка по размерам"><label style="font-size:13px;display:flex;gap:6px;align-items:center"><input type="checkbox" '+(f.remember?"checked":"")+' onchange="mpoRem(this.checked)"> запомнить названия поставщика в справочнике</label>'
   +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn btn-ghost" onclick="mpoCancelForm()">Отмена</button><button class="btn btn-ghost" onclick="mpoCopy()">📋 Скопировать текст</button><button class="btn btn-primary" onclick="mpoSave()">💾 Сохранить заказ</button></div></div>';
  return h;
}
function esfView(o){
  if(P.esfFor!==o.id)return"";if(!P.esfList.length)return'<div style="font-size:12px;color:var(--text3);margin-top:6px">ЭСФ этого поставщика с даты заказа не найдено.</div>';
  return'<div style="margin-top:6px">'+P.esfList.map(function(c){return'<div style="font-size:12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:3px 0">ЭСФ '+E(c.num)+" от "+dm(c.date)+" · "+num(c.total)+" ₸ · совпало строк "+c.matched+" из "+c.need+(c.used?' <span style="color:var(--amber)">уже закрывал другой заказ</span>':"")+' <button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mpoRecv(\''+o.id+'\',\''+c.id+'\')">✅ Закрыть по этому ЭСФ</button></div>'}).join("")+"</div>";
}
function orderCard(o){
  var rs=P.reqs.filter(function(r){return r.po_id===o.id}),it=o.items||[];
  var a=mgr()&&o.status==="sent"?'<button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mpoFind(\''+o.id+'\')">🔍 Найти ЭСФ</button><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mpoRecv(\''+o.id+'\',null)">✅ Пришло без ЭСФ</button><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mpoCancel(\''+o.id+'\')">✕ Отменить</button>':"";
  return'<div style="border:1px solid var(--border);border-radius:8px;padding:9px 12px;margin-bottom:8px"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><div><b>'+E(o.num||"")+"</b> · "+E(o.supplier||"")+'</div><div style="font-size:12px">'+(ST[o.status]||E(o.status))+' <span style="color:var(--text3)">· '+dm(o.date)+(o.status_by?" · "+E(o.status_by):"")+"</span></div></div>"
   +'<div style="font-size:12px;margin-top:4px">'+it.map(function(x){return E(x.their_name)+" — "+num(x.qty,1)+" "+E(x.their_unit||"")+(x.price?" × "+num(x.price):"")}).join("<br>")+"</div>"
   +'<div style="font-size:12px;color:var(--text2);margin-top:3px">'+(o.amount?"Сумма "+num(o.amount)+" ₸ · ":"")+"заявок: "+rs.length+(o.comment?" · "+E(o.comment):"")+(o.cancel_reason?" · причина: "+E(o.cancel_reason):"")+'</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mpoCopyO(\''+o.id+'\')">📋 Текст</button>'+a+"</div>"+esfView(o)+"</div>";
}
function render(){
  var x=el();if(!x)return;
  if(!P.loaded&&!P.err){x.innerHTML='<div style="padding:20px;color:var(--text3)">Загружаю…</div>';return}
  if(P.err){x.innerHTML='<div style="padding:16px;color:var(--amber)">'+E(P.err)+"</div>";return}
  var h="";
  if(P.form)h+=formView();
  else if(mgr()){var op=P.reqs.filter(open_),n=Object.keys(P.sel).filter(function(k){return P.sel[k]}).length;
    h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>Заявки без заказа ('+op.length+')</b><button class="btn btn-primary btn-sm" onclick="mpoNew()"'+(n?"":" disabled")+'>📦 Собрать заказ из отмеченных ('+n+")</button></div>"
     +(op.length?'<table class="data-table" style="margin-bottom:16px"><thead><tr><th></th><th>Подана</th><th>Материал</th><th>Кол-во</th><th>Заказ</th><th>Заявил</th></tr></thead><tbody>'+op.map(reqRow).join("")+"</tbody></table>":'<div style="padding:10px;color:var(--text3)">Все заявки уже в заказах.</div>');}
  var tab=function(v,l){return'<button class="btn btn-sm '+(P.show===v?"btn-primary":"btn-ghost")+'" onclick="mpoShow(\''+v+'\')">'+l+"</button>"};
  var os=P.orders.filter(function(o){return P.show==="all"||o.status===P.show});
  h+='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin:6px 0 10px"><b>Заказы поставщикам</b>'+tab("sent","Заказано ("+P.orders.filter(function(o){return o.status==="sent"}).length+")")+tab("received","Пришло")+tab("all","Все")+"</div>";
  h+=os.length?os.map(orderCard).join(""):'<div style="padding:10px;color:var(--text3)">Заказов нет.</div>';
  x.innerHTML=h;
}
async function act(fn){if(P.busy)return;P.busy=true;try{await fn();await load()}catch(e){alert("Не удалось: "+e.message)}P.busy=false;render();try{if(typeof renderMaterialRequests==="function")renderMaterialRequests()}catch(e){}}
function copy(t){try{navigator.clipboard.writeText(t).then(function(){try{prjToast&&prjToast("📋 Текст скопирован")}catch(e){}},function(){prompt("Скопируйте текст:",t)})}catch(e){prompt("Скопируйте текст:",t)}}
window.mpoOpen=async function(){render();if(!P.loaded)await load();render()};
window.mpoSel=function(id,v){P.sel[id]=!!v;render()};
window.mpoShow=function(v){P.show=v;render()};
window.mpoNew=function(){newForm();render()};
window.mpoCancelForm=function(){P.form=null;render()};
window.mpoSup=function(v){var f=P.form;f.supplier=String(v||"").trim();f.cp=supId(f.supplier);f.lines.forEach(function(l){suggest(l,f.cp)});render()};
window.mpoLine=function(i,k,v){var l=P.form.lines[i];if(!l)return;if(k==="their"){l.their=String(v||"").trim();l.touched=true;var n=l.mid?P.names.find(function(x){return x.material_id===l.mid&&key(x.their_name)===key(l.their)}):null;if(n){l.unit=n.their_unit||l.unit;l.coeff=+n.coeff||1;l.qty=Math.round(l.need/l.coeff*1000)/1000}var p=priceFor(P.form.cp,l.their);if(p!=null&&!l.priceTouched)l.price=p}
  else if(k==="unit")l.unit=String(v||"").trim();
  else if(k==="coeff"){l.coeff=parseFloat(String(v).replace(",","."))||1;l.qty=Math.round(l.need/l.coeff*1000)/1000}
  else if(k==="qty")l.qty=parseFloat(String(v).replace(",","."))||0;
  else if(k==="price"){l.price=v===""?null:(parseFloat(String(v).replace(",","."))||0);l.priceTouched=true}
  render()};
window.mpoCom=function(v){P.form.comment=String(v||"")};
window.mpoRem=function(v){P.form.remember=!!v};
function items(){return P.form.lines.map(function(l){return{material_id:l.mid,our_name:l.our,their_name:l.their,their_unit:l.unit||null,coeff:l.coeff||1,qty:l.qty,price:l.price,requests:l.reqs}})}
window.mpoCopy=function(){copy(orderText({num:"",items:items(),comment:P.form.comment}))};
window.mpoSave=function(){var f=P.form;if(!f.supplier){alert("Укажите поставщика.");return}if(f.lines.some(function(l){return!l.their||!(l.qty>0)})){alert("В каждой строке нужны название у поставщика и количество.");return}
  var its=items();act(async function(){var r=await rpc("erp_po_create",{p_supplier:f.supplier,p_cp:f.cp,p_items:its,p_requests:[].concat.apply([],f.lines.map(function(l){return l.reqs})),p_comment:f.comment||null,p_remember:f.remember});
    P.form=null;P.sel={};P.show="sent";var t=orderText({num:r.num,items:its,comment:f.comment});setTimeout(function(){if(confirm("Заказ "+r.num+" сохранён, заявки отмечены «заказано». Скопировать текст для поставщика?"))copy(t)},50)})};
window.mpoCopyO=function(id){var o=P.orders.find(function(x){return x.id===id});if(o)copy(orderText(o))};
window.mpoFind=function(id){act(async function(){P.esfList=await rpc("erp_po_esf_match",{p_id:id})||[];P.esfFor=id})};
window.mpoRecv=function(id,esf){var o=P.orders.find(function(x){return x.id===id});if(!o)return;if(!confirm("Заказ "+o.num+": отметить «пришло»"+(esf?" по выбранному ЭСФ":" без ЭСФ")+"? Заявки этого заказа станут «пришло на склад»."))return;act(async function(){await rpc("erp_po_status",{p_id:id,p_status:"received",p_esf:esf});P.esfFor=null})};
window.mpoCancel=function(id){var o=P.orders.find(function(x){return x.id===id});if(!o)return;var r=prompt("Почему отменяете заказ "+o.num+"? Заявки вернутся в «взято в закупку».");if(!r||!r.trim())return;act(function(){return rpc("erp_po_status",{p_id:id,p_status:"cancelled",p_reason:r.trim()})})};
})();
