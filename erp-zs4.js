/* zs4: «🔗 Цепочка по заказам» — проверка этапов по позициям заказов покупателей, все участки */
(function(){
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function n(v){v=parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(v)?v:0}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function lk(t){return String(t||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
var R={q:"",open:true,site:"",data:null};
/* операции, которые не сравниваем со штуками: общая работа бригады и работы в м² */
function skipOp(op){var k=lk(op);return!k||k==="работа бригады"||/шпон|м2|м²|кв\.?\s?м/.test(k)}
function struck(it){return typeof ozStruck==="function"?ozStruck(it):!!(it&&it.attributes&&it.attributes._strike)}
function ord(num){return(ordersData||[]).find(function(o){return o.num===num})}
function done(o){return!o||o.archived||/done|shipped|cancel|отгруж|выполн|отмен/i.test(String(o.status||""))}
async function load(){
  if(typeof loadOrdersFromDB==="function"&&!(ordersData||[]).length){try{await loadOrdersFromDB()}catch(e){}}
  var ej=[],bm=[],pp=[],err="";
  try{ej=await sbFetchAllPages("emp_jobs","select=emp_name,operation,period,status,jobs")||[]}catch(e){err+=" журналы: "+e.message}
  try{bm=await sbFetchAllPages("brigade_months","select=brigade_id,period,status,jobs")||[]}catch(e){err+=" бригады: "+e.message}
  try{pp=await sbFetchAllPages("production_progress","select=item_key,order_num,item_idx,stages")||[]}catch(e){err+=" рабочий лист: "+e.message}
  var bn={};try{(await sbFetch("brigades","select=id,name")||[]).forEach(function(b){bn[b.id]=b.name})}catch(e){}
  /* A: этап записан на больше штук, чем в позиции */
  var g={};
  var add=function(num,idx,op,qty,who,per){if(!num||idx==null||skipOp(op)||!(n(qty)>0))return;var k=num+"|"+idx+"|"+lk(op);var r=g[k]||(g[k]={num:num,idx:+idx,op:op,q:0,who:{},per:{}});r.q+=n(qty);r.who[who]=(r.who[who]||0)+n(qty);r.per[per]=1};
  ej.forEach(function(r){(r.jobs||[]).forEach(function(j){if(j.order&&j.itemIdx!=null)add(j.order,j.itemIdx,j.op||r.operation,j.qty,r.emp_name,r.period)})});
  bm.forEach(function(m){(m.jobs||[]).forEach(function(j){if(j.order&&j.itemIdx!=null)add(j.order,j.itemIdx,j.op,j.qty,"👥 "+(bn[m.brigade_id]||"бригада "+m.brigade_id),m.period)})});
  var over=[];Object.keys(g).forEach(function(k){var r=g[k],o=ord(r.num),it=o&&o.items?o.items[r.idx]:null;if(!it||struck(it))return;var iq=n(it.qty)||1;if(r.q>iq)over.push({num:r.num,idx:r.idx,item:it.name,op:r.op,q:r.q,iq:iq,who:r.who,per:Object.keys(r.per).sort(),o:o})});
  /* B: этап отмечен, а предыдущий по маршруту — нет */
  var seq=[];pp.forEach(function(p){var st=(p.stages||[]).filter(function(s){return s&&String(s.stage||"").trim()});var o=ord(p.order_num),it=o&&o.items?o.items[p.item_idx]:null;if(!it||struck(it))return;
    for(var i=1;i<st.length;i++){if(!st[i].posted)continue;var miss=st.slice(0,i).filter(function(s){return!s.posted}).map(function(s){return s.stage});if(miss.length){seq.push({num:p.order_num,idx:p.item_idx,item:it.name,stage:st[i].stage,site:st[i].techSite||"",miss:miss,o:o});break}}});
  R.data={over:over.sort(function(a,b){return(b.q-b.iq)-(a.q-a.iq)}),seq:seq,err:err};
}
function siteName(c){try{var s=(_pt&&_pt.sites||[]).find(function(x){return x.code===c});return s?s.name:c}catch(e){return c}}
function ov(){var o=document.getElementById("zs-ov");if(o)return o;o=document.createElement("div");o.id="zs-ov";o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:9000;display:flex;align-items:flex-start;justify-content:center;padding:24px 8px;overflow:auto";o.innerHTML='<div id="zs-box" style="background:var(--surface,#fff);color:var(--text);border-radius:12px;max-width:1100px;width:100%;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.3)"></div>';o.addEventListener("click",function(e){if(e.target===o&&typeof zsClose==="function")zsClose()});document.body.appendChild(o);return o}
window.zsOrdChainOpen=async function(){ov();var b=document.getElementById("zs-box");b.innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';await load();render()};
window.zsOrdSet=function(k,v){R[k]=v;render()};
function render(){var b=document.getElementById("zs-box");if(!b||!R.data)return;var D=R.data,q=lk(R.q);
  var keep=function(x){if(R.open&&done(x.o))return false;if(R.site&&x.site!==undefined&&x.site!==R.site)return false;return!q||lk(x.num+" "+x.item+" "+(x.op||x.stage||"")+" "+Object.keys(x.who||{}).join(" ")).indexOf(q)>=0};
  var A=D.over.filter(function(x){return keep(x)&&!R.site}),B=D.seq.filter(keep);
  var sites={};D.seq.forEach(function(x){if(x.site)sites[x.site]=1});
  var h='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">🔗 Цепочка по заказам покупателей</div><button class="btn btn-ghost btn-sm" onclick="zsClose()">✕</button></div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Две проверки по позициям заказов, все участки. 1) Этап записан в журналах и бригадах на большее число штук, чем в позиции: часто двое записали себе полное количество, а не свою часть. 2) Этап отмечен в Рабочем листе, а этап раньше по маршруту — нет. Общие строки «Работа бригады» и работы в м² (шпон) со штуками не сравниваются. Зачёркнутые позиции не в счёт.</div>';
  h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><input type="search" placeholder="🔍 заказ, товар, этап, работник" value="'+E(R.q)+'" style="width:240px" onchange="zsOrdSet(\'q\',this.value)"><label style="font-size:12px;display:inline-flex;gap:4px;align-items:center"><input type="checkbox" style="width:auto;margin:0"'+(R.open?" checked":"")+' onchange="zsOrdSet(\'open\',this.checked)"> только незавершённые заказы</label><select style="width:auto;font-size:12px" onchange="zsOrdSet(\'site\',this.value)"><option value="">все участки</option>'+Object.keys(sites).sort().map(function(s){return'<option value="'+E(s)+'"'+(s===R.site?" selected":"")+">"+E(siteName(s))+"</option>"}).join("")+'</select><button class="btn btn-ghost btn-sm" onclick="zsOrdChainOpen()">🔄 Обновить</button></div>';
  if(D.err)h+='<div style="color:var(--red);font-size:12px">Не всё прочиталось:'+E(D.err)+"</div>";
  h+='<div style="font-weight:600;margin:8px 0 4px">1. Этап записан больше, чем штук в позиции ('+A.length+")"+(R.site?' <span style="font-weight:400;color:var(--text3)">— по участкам этот список не делится</span>':"")+"</div>";
  h+='<div style="overflow:auto;max-height:38vh"><table class="data-table" style="font-size:12px;min-width:760px"><thead><tr><th>Заказ · позиция</th><th>Этап</th><th style="text-align:right">Записано</th><th style="text-align:right">В позиции</th><th>Кто и сколько</th><th>Месяц</th></tr></thead><tbody>'+(A.length?A.map(function(x){return'<tr><td><b>'+E(x.num)+"</b> · №"+(x.idx+1)+" "+E(x.item)+"</td><td>"+E(x.op)+'</td><td style="text-align:right;color:var(--red);font-weight:600">'+fq(x.q)+'</td><td style="text-align:right">'+fq(x.iq)+"</td><td>"+Object.keys(x.who).map(function(w){return E(w)+": "+fq(x.who[w])}).join("<br>")+"</td><td>"+E(x.per.join(", "))+"</td></tr>"}).join(""):'<tr><td colspan="6" style="text-align:center;color:var(--green);padding:10px">Нет.</td></tr>')+"</tbody></table></div>";
  h+='<div style="font-weight:600;margin:12px 0 4px">2. Этап отмечен без предыдущего по маршруту ('+B.length+")</div>";
  h+='<div style="overflow:auto;max-height:30vh"><table class="data-table" style="font-size:12px;min-width:700px"><thead><tr><th>Заказ · позиция</th><th>Отмечен этап</th><th>Участок</th><th>Не отмечены раньше</th></tr></thead><tbody>'+(B.length?B.map(function(x){return"<tr><td><b>"+E(x.num)+"</b> · №"+(x.idx+1)+" "+E(x.item)+"</td><td>"+E(x.stage)+"</td><td>"+E(siteName(x.site))+'</td><td style="color:var(--amber,#f5a623)">'+x.miss.map(E).join(", ")+"</td></tr>"}).join(""):'<tr><td colspan="4" style="text-align:center;color:var(--green);padding:10px">Нет.</td></tr>')+"</tbody></table></div>";
  b.innerHTML=h}
})();
