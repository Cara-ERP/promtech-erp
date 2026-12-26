/* mkto: «🛒 Заявка на материалы» из карты КТО — любые материалы: плиты листами, стекло/зеркала по размерам, кромка, фурнитура, свои строки */
(function(){
var K={lines:[],prev:[],mats:[],card:null,need:"",urgent:false,note:"",busy:false,err:""};
var STL={requested:"подана",in_purchase:"взято в закупку",ordered:"заказано",received:"пришло",issued:"выдано",cancelled:"отменена"};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function F(n,d){return(+n||0).toLocaleString("ru-RU",{maximumFractionDigits:d==null?2:d})}
function key(p){return String(p||"").toLowerCase().replace(/ё/g,"е").replace(/[«»"']/g,"").replace(/(\d)\s*[xх×*]\s*(\d)/g,"$1x$2").replace(/(\d),(\d)/g,"$1.$2").replace(/(\d) (мм|см|м2|м|кг|шт|л)(?![0-9a-zа-я])/g,"$1$2").replace(/\s+/g," ").trim()}
var GLASS=/стекл|зеркал|glass|mirror/i;
async function get(p){var r=await fetch(SUPABASE_URL+"/rest/v1/"+p,{headers:sbHeaders});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"[]")}
async function rpc(fn,b){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(b||{})});var t=await r.text();if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return JSON.parse(t||"null")}
function build(){
  var c=TP.cur,P=c.params||{},r=tpCalc(),L=[],glass={},noMat=0;
  tpItems().forEach(function(it){var q=+it.qty||1;TP.parts.filter(function(p){return p.item_idx===it.idx&&p.kind!=="hw"}).forEach(function(p){var m=String(p.material||"").trim();if(!m){noMat+=(+p.qty||0)*q;return}if(!GLASS.test(m))return;var sz=F(p.len,0)+"×"+F(p.wid,0),k=m+"|"+sz;glass[k]=glass[k]||{name:m+" "+sz,qty:0,unit:"шт",note:"размер "+sz+" мм"+(p.thk?", толщина "+F(p.thk,1):""),src:"glass",items:{}};glass[k].qty+=(+p.qty||0)*q;glass[k].items[it.name||"Изделие"]=1})});
  r.matRows.forEach(function(x){if(x.m==="Без материала"||GLASS.test(x.m))return;L.push({name:x.m,qty:x.sheets,unit:"лист",note:F(x.area,2)+" м², запас "+F(P.waste,0)+"%",src:"sheet"})});
  Object.keys(glass).sort().forEach(function(k){var g=glass[k];g.note+=" · "+Object.keys(g.items).join(", ");delete g.items;L.push(g)});
  r.edgeRows.forEach(function(x){L.push({name:x.m,qty:Math.ceil(x.len*10)/10,unit:"м",note:"кромка, запас 10%",src:"edge"})});
  r.hwRows.forEach(function(x){L.push({name:x.n,qty:x.qty,unit:x.u||"шт",note:"",src:"hw"})});
  L.forEach(function(l){l.on=+l.qty>0});K.noMat=noMat;return L;
}
function prevOf(l){var k=key(l.name);return K.prev.filter(function(p){return key(p.material_name)===k&&p.status!=="cancelled"})}
function matId(n){var k=key(n),m=K.mats.find(function(x){return key(x.name)===k});return m?m.id:null}
function modal(){var m=document.getElementById("mkto-modal");if(m)return m;m=document.createElement("div");m.id="mkto-modal";m.className="modal-overlay";m.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:3000;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 10px";m.innerHTML='<div class="modal" style="max-width:980px;width:100%;background:var(--bg,#fff);border-radius:10px;padding:16px 18px"><div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b id="mkto-title" style="font-size:15px"></b><span style="flex:1"></span><button class="btn btn-ghost btn-sm" onclick="mktoClose()">✕</button></div><div id="mkto-body"></div></div>';document.body.appendChild(m);return m}
function render(){
  var b=document.getElementById("mkto-body");if(!b)return;var c=K.card;
  if(K.err){b.innerHTML='<div style="padding:14px;color:var(--amber)">'+E(K.err)+"</div>";return}
  var dl='<datalist id="mkto-mats">'+K.mats.map(function(m){return'<option value="'+E(m.name)+'">'}).join("")+"</datalist>";
  var n=K.lines.filter(function(l){return l.on}).length;
  var h='<div style="font-size:12px;color:var(--text2);margin-bottom:8px">Строки посчитаны по деталям карты: плиты в листах, стекло и зеркала по размерам, кромка и фурнитура. Добавьте любые другие материалы строкой ниже. Количество можно поправить.'+(K.noMat?' <span style="color:var(--amber)">Деталей без материала: '+F(K.noMat,0)+" — они не попали в заявку.</span>":"")+"</div>"+dl
   +'<div style="overflow:auto"><table class="data-table" style="font-size:12px"><thead><tr><th></th><th>Материал</th><th>Кол-во</th><th>Ед.</th><th>Примечание</th><th>Уже заявлено по карте</th><th></th></tr></thead><tbody>'
   +K.lines.map(function(l,i){var pv=prevOf(l);return'<tr'+(l.on?"":' style="opacity:.55"')+'><td><input type="checkbox" '+(l.on?"checked":"")+' onchange="mktoSet('+i+',\'on\',this.checked)"></td><td><input list="mkto-mats" style="width:230px;font-size:12px" value="'+E(l.name)+'" onchange="mktoSet('+i+',\'name\',this.value)"></td><td><input type="number" step="any" min="0" style="width:70px;font-size:12px" value="'+E(l.qty)+'" onchange="mktoSet('+i+',\'qty\',this.value)"></td><td><input style="width:50px;font-size:12px" value="'+E(l.unit)+'" onchange="mktoSet('+i+',\'unit\',this.value)"></td><td><input style="width:220px;font-size:12px" value="'+E(l.note)+'" onchange="mktoSet('+i+',\'note\',this.value)"></td><td style="font-size:11px;color:var(--amber)">'+pv.map(function(p){return F(p.qty,3)+" "+E(p.unit||"")+" · "+(STL[p.status]||E(p.status))}).join("<br>")+"</td><td>"+(l.src==="own"?'<button class="btn btn-ghost btn-sm" style="font-size:11px" onclick="mktoDel('+i+')">✕</button>':"")+"</td></tr>"}).join("")
   +'</tbody></table></div><button class="btn btn-ghost btn-sm" style="margin:6px 0 12px" onclick="mktoAdd()">＋ Другой материал</button>'
   +'<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:13px"><label>Нужно к <input type="date" value="'+E(K.need)+'" onchange="mktoK(\'need\',this.value)"></label><label style="display:flex;gap:4px;align-items:center"><input type="checkbox" '+(K.urgent?"checked":"")+' onchange="mktoK(\'urgent\',this.checked)"> 🔥 срочно</label><input style="flex:1;min-width:200px" placeholder="комментарий для снабжения" value="'+E(K.note)+'" onchange="mktoK(\'note\',this.value)"></div>'
   +'<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn btn-ghost" onclick="mktoClose()">Отмена</button><button class="btn btn-primary" onclick="mktoSend()"'+(n?"":" disabled")+'>🛒 Отправить в снабжение ('+n+")</button></div>";
  b.innerHTML=h;
}
window.mktoOpen=async function(){
  var c=TP&&TP.cur;if(!c)return;if(!c.id){alert("Сначала сохраните карту КТО.");return}
  if(TP.dirty&&!confirm("Карта не сохранена. Заявка возьмёт детали, которые сейчас на экране. Продолжить?"))return;
  K.card=c;K.err="";K.need="";K.urgent=false;K.note="";K.lines=build();K.prev=[];
  var m=modal();m.style.display="flex";document.getElementById("mkto-title").textContent="🛒 Заявка на материалы · "+(c.num||"")+(c.order_num?" · "+c.order_num:"");
  document.getElementById("mkto-body").innerHTML='<div style="padding:14px;color:var(--text3)">Загружаю…</div>';
  try{var r=await Promise.all([get("material_requests?select=id,material_name,qty,unit,status&tp_card_id=eq."+c.id),get("erp_materials?select=id,name,unit&active=eq.true&order=name&limit=5000")]);K.prev=r[0];K.mats=r[1]}
  catch(e){K.err=/tp_card_id/.test(String(e.message))?"Заявка из КТО ещё не включена в базе.":String(e.message)}
  K.lines.forEach(function(l){if(prevOf(l).length)l.on=false});
  if(!K.lines.length)K.lines.push({name:"",qty:1,unit:"шт",note:"",src:"own",on:true});
  render();
};
window.mktoClose=function(){var m=document.getElementById("mkto-modal");if(m)m.style.display="none"};
window.mktoSet=function(i,k,v){var l=K.lines[i];if(!l)return;if(k==="on")l.on=!!v;else if(k==="qty")l.qty=parseFloat(String(v).replace(",","."))||0;else l[k]=String(v||"").trim();render()};
window.mktoK=function(k,v){K[k]=v};
window.mktoAdd=function(){K.lines.push({name:"",qty:1,unit:"шт",note:"",src:"own",on:true});render()};
window.mktoDel=function(i){K.lines.splice(i,1);render()};
window.mktoSend=async function(){
  if(K.busy)return;var L=K.lines.filter(function(l){return l.on});
  if(!L.length){alert("Отметьте строки для заявки.");return}
  if(L.some(function(l){return!l.name})){alert("В каждой отмеченной строке нужен материал.");return}
  if(L.some(function(l){return!(l.qty>0)})&&!confirm("В некоторых строках количество 0. Отправить так, чтобы снабжение уточнило?"))return;
  K.busy=true;try{var r=await rpc("erp_mr_kto",{p_card:K.card.id,p_lines:L.map(function(l){return{name:l.name,qty:l.qty,unit:l.unit||null,note:l.note||null,material_id:matId(l.name)}}),p_need_by:K.need||null,p_urgent:!!K.urgent,p_note:K.note||null});
    mktoClose();alert("Заявка отправлена в снабжение: "+r.count+" строк. Её видно в Закупках → «Заявки на материал».");try{if(typeof loadMaterialRequests==="function")loadMaterialRequests()}catch(e){}}
  catch(e){alert("Не удалось отправить: "+e.message)}K.busy=false;
};
})();
