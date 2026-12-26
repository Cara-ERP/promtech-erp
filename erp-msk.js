/* msk: «🏬 Склад: приход и выдача» по заявкам на материал + галочка «Кладовщик» у пользователя */
(function(){
var S={reqs:[],orders:[],sel:{},loaded:false,err:"",busy:false,q:"",showIssued:false};
function me(){return String(window._currentUser||"").toLowerCase()}
function U(l){try{return typeof _USERS!=="undefined"?_USERS[l]:null}catch(e){return null}}
function store(){var l=me();try{if(typeof window._mrqMgr==="function"&&window._mrqMgr())return true}catch(e){}var u=U(l);return!!u&&(u.pages||[]).indexOf("mreq_store")>=0}
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function F(n){return(+n||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function dm(s){if(!s)return"";var p=String(s).slice(0,10).split("-");return p[2]+"."+p[1]}
async function get(p){var r=await fetch(SUPABASE_URL+"/rest/v1/"+p,{headers:sbHeaders});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"[]")}
async function rpc(fn,b){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(b||{})});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"null")}
async function load(){try{var r=await Promise.all([get("material_requests?select=*&status=in.(in_purchase,ordered,received,issued)&order=created_at.desc&limit=1500"),get("purch_orders?select=id,num,supplier&limit=1000")]);S.reqs=r[0];S.orders=r[1];S.loaded=true;S.err=""}catch(e){S.err=/issued_to|store_note/.test(String(e.message))?"Склад по заявкам ещё не включён в базе.":String(e.message)}}
function el(){return document.getElementById("purch-extra-store")}
function match(r){if(!S.q)return true;var q=S.q.toLowerCase();return[r.material_name,r.order_num,r.requested_by,r.supplier,r.note,r.issued_to].join(" ").toLowerCase().indexOf(q)>=0}
function po(r){var o=r.po_id&&S.orders.find(function(x){return x.id===r.po_id});return o?o.num:""}
function row(r,chk){return"<tr>"+(chk?'<td><input type="checkbox" '+(S.sel[r.id]?"checked":"")+' onchange="mskSel('+r.id+',this.checked)"></td>':"")+'<td style="font-size:12px">'+dm(r.created_at)+(r.need_by?'<br><span style="color:var(--text2)">к '+dm(r.need_by)+"</span>":"")+'</td><td style="font-weight:500">'+(r.urgent?"🔥 ":"")+E(r.material_name)+(r.note?'<div style="font-size:11px;color:var(--text3);font-weight:400">'+E(r.note)+"</div>":"")+'</td><td style="font-family:monospace;font-size:12px">'+(+r.qty?F(r.qty)+" "+E(r.unit||""):"—")+'</td><td style="font-size:12px">'+E(r.order_num||"")+'</td><td style="font-size:12px">'+E(r.requested_by||"")+'</td><td style="font-size:12px">'+E(r.supplier||"")+(po(r)?" · "+E(po(r)):"")+"</td>"+(r.status==="issued"?'<td style="font-size:12px">'+dm(r.issued_at)+" · "+E(r.issued_to||"")+(r.store_note?'<div style="font-size:11px;color:var(--text3)">'+E(r.store_note)+"</div>":"")+"</td>":"")+"</tr>"}
function table(list,chk,issued){var hd="<tr>"+(chk?"<th></th>":"")+"<th>Подана</th><th>Материал</th><th>Кол-во</th><th>Заказ</th><th>Заявил</th><th>Поставщик</th>"+(issued?"<th>Выдано · кому</th>":"")+"</tr>";return list.length?'<div style="overflow:auto"><table class="data-table" style="margin-bottom:14px"><thead>'+hd+"</thead><tbody>"+list.map(function(r){return row(r,chk)}).join("")+"</tbody></table></div>":'<div style="padding:8px 10px;color:var(--text3);margin-bottom:12px">Нет.</div>'}
function render(){
  var x=el();if(!x)return;
  if(!S.loaded&&!S.err){x.innerHTML='<div style="padding:20px;color:var(--text3)">Загружаю…</div>';return}
  if(S.err){x.innerHTML='<div style="padding:16px;color:var(--amber)">'+E(S.err)+"</div>";return}
  var can=store(),wait=S.reqs.filter(function(r){return(r.status==="ordered"||r.status==="in_purchase")&&match(r)}),here=S.reqs.filter(function(r){return r.status==="received"&&match(r)}),done=S.reqs.filter(function(r){return r.status==="issued"&&match(r)}).slice(0,200);
  var ns=function(list){return list.filter(function(r){return S.sel[r.id]}).length};
  var h='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><input id="msk-q" placeholder="🔍 материал, заказ, кто заявил" style="min-width:240px" value="'+E(S.q)+'" oninput="mskQ(this.value)"><span style="font-size:12px;color:var(--text3)">'+(can?"Отметьте заявки и нажмите кнопку.":"Отмечать приход и выдачу может кладовщик или снабжение.")+"</span></div>";
  h+='<div style="display:flex;gap:8px;align-items:center;margin:4px 0 6px"><b>🚚 Ждём на склад ('+wait.length+")</b>"+(can?'<button class="btn btn-primary btn-sm" onclick="mskAct(\'received\',\'wait\')"'+(ns(wait)?"":" disabled")+'>✅ Пришло на склад ('+ns(wait)+")</button>":"")+"</div>"+table(wait,can);
  h+='<div style="display:flex;gap:8px;align-items:center;margin:4px 0 6px"><b>📦 На складе, выдать ('+here.length+")</b>"+(can?'<button class="btn btn-primary btn-sm" onclick="mskAct(\'issued\',\'here\')"'+(ns(here)?"":" disabled")+'>📤 Выдать ('+ns(here)+")</button>":"")+"</div>"+table(here,can);
  h+='<div style="margin:4px 0 6px"><a href="javascript:void(0)" onclick="mskShowIssued()">'+(S.showIssued?"▾":"▸")+" Выдано ("+done.length+")</a></div>"+(S.showIssued?table(done,false,true):"");
  x.innerHTML=h;var q=document.getElementById("msk-q");if(q&&S._focus){q.focus();q.setSelectionRange(q.value.length,q.value.length)}
}
window.mskOpen=async function(){render();await load();render()};
window.mskSel=function(id,v){S.sel[id]=!!v;render()};
window.mskQ=function(v){S.q=String(v||"").trim();S._focus=true;render();S._focus=false};
window.mskShowIssued=function(){S.showIssued=!S.showIssued;render()};
window.mskAct=async function(act,grp){
  if(S.busy)return;var st=grp==="wait"?["ordered","in_purchase"]:["received"];
  var ids=S.reqs.filter(function(r){return S.sel[r.id]&&st.indexOf(r.status)>=0}).map(function(r){return r.id});if(!ids.length){alert("Отметьте заявки.");return}
  var to=null,note=null;
  if(act==="issued"){var who=S.reqs.filter(function(r){return ids.indexOf(r.id)>=0}).map(function(r){return r.requested_by||""}).filter(function(v,i,a){return v&&a.indexOf(v)===i});to=prompt("Кому выдали? ("+ids.length+" заявок)",who.length===1?who[0]:"");if(to==null)return;to=to.trim();if(!to){alert("Укажите, кому выдали.");return}}
  else{note=prompt("Пришло на склад: "+ids.length+" заявок. Комментарий (необязательно, например номер накладной):","");if(note==null)return}
  S.busy=true;try{var r=await rpc("erp_mr_store_act",{p_ids:ids,p_action:act,p_to:to,p_note:note||null});ids.forEach(function(i){delete S.sel[i]});await load();try{prjToast&&prjToast((act==="issued"?"📤 Выдано: ":"✅ Пришло: ")+r.count)}catch(e){}}catch(e){alert("Не удалось: "+e.message)}S.busy=false;render();
};
// галочка «Кладовщик» в окне пользователя
var bf=window.usrBrgRightsFill;if(typeof bf==="function")window.usrBrgRightsFill=function(login,pages){var out=bf.apply(this,arguments);try{var c=document.getElementById("u-mr-store");if(!c){var ej=document.getElementById("u-ej-rights")||document.getElementById("u-pages-grid");if(ej){var d=document.createElement("div");d.id="u-mr-rights";d.style.cssText="margin-top:12px;padding:8px 10px;border:1px solid var(--border);border-radius:8px";d.innerHTML='<div style="font-weight:600;font-size:13px;margin-bottom:6px">Склад: заявки на материал</div><label style="display:flex;align-items:flex-start;gap:8px;font-size:12px;cursor:pointer"><input type="checkbox" id="u-mr-store" style="width:auto;margin-top:2px"><span><b>Кладовщик</b> <span style="color:var(--text3)">— отмечать «пришло на склад» и «выдано» по заявкам (Закупки → «🏬 Склад: приход и выдача»)</span></span></label>';ej.parentNode.insertBefore(d,ej.nextSibling);c=document.getElementById("u-mr-store")}}if(c)c.checked=(pages||[]).indexOf("mreq_store")>=0}catch(e){}return out};
var bp=window.usrBrgRightsPages;if(typeof bp==="function")window.usrBrgRightsPages=function(login,pages){var out=bp.apply(this,arguments).filter(function(p){return p!=="mreq_store"});try{var c=document.getElementById("u-mr-store");if(c&&c.checked){out.push("mreq_store");if(out.indexOf("purchases")<0)out.push("purchases")}}catch(e){}return out};
})();
