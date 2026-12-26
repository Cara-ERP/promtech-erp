/* zr: «🖨 Задания работника» — все задания, выданные работнику за день, с данными по товарам, и печать листа А4 */
(function(){
var Z={date:"",all:true,loading:false,err:"",tasks:[],people:[],sel:"",q:""};
var ADMINS=["director","darhan","accountant"];
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function me(){return String(window._currentUser||"")}
function isAdmin(){return ADMINS.indexOf(me())>=0}
function key(n){return typeof pwbNameKey==="function"?pwbNameKey(n):String(n||"").toLowerCase().trim()}
function today(){return typeof pwbTodayIso==="function"?pwbTodayIso():new Date().toISOString().slice(0,10)}
function dmy(iso){var p=String(iso||"").slice(0,10).split("-");return p.length===3?p[2]+"."+p[1]+"."+p[0]:""}
function locIso(ts){if(!ts)return"";var d=new Date(ts);if(isNaN(d))return"";return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function hm(ts){if(!ts)return"";var d=new Date(ts);if(isNaN(d))return"";return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}
function norm(t){return typeof pwbNormSt==="function"?pwbNormSt(t):String(t||"").toLowerCase().trim()}
function userName(l){try{var u=(typeof _USERS!=="undefined"&&_USERS[String(l||"").toLowerCase()])||null;if(u&&u.name)return u.name}catch(e){}if(l==="director")return"Директор";return l||"?"}
function brigades(){try{return(_pwbMk&&_pwbMk.brigades)||[]}catch(e){return[]}}
function brigade(id){return brigades().find(function(b){return String(b.id)===String(id)})||null}
function rowOf(k){
  var p=k.split("|"),num=p[0],idx=+p[1];
  var o=null;try{o=pwbOrderIndex().get(num)||null}catch(e){o=(ordersData||[]).find(function(x){return x.num===num})||null}
  var it=o&&o.items?o.items[idx]:null;
  var pr=(typeof prodProgress!=="undefined"&&prodProgress[k])||{stages:[],materials:[],completed:false};
  return{orderNum:num,itemIdx:idx,itemKey:k,order:o,item:it,progress:pr};
}
function stageIdx(r,name){var n=norm(name);return(r.progress.stages||[]).findIndex(function(s){return norm(s.stage)===n})}
function hasPerson(s,k){return(s.assignees||[]).some(function(a){return a&&key(a.name)===k})}
/* имена из строки ленты действий */
function namesOf(t){return String(t||"").split(",").map(function(x){return x.trim()}).filter(Boolean)}

async function load(){
  Z.loading=true;Z.err="";render();
  var D=Z.date,a=new Date(D+"T00:00:00"),b=new Date(a.getTime()+864e5),errs=[];
  try{if(typeof pwbMakersLoad==="function")await pwbMakersLoad()}catch(e){}
  var res=await Promise.all([
    sbFetch("erp_item_makers","select=*&set_at=gte."+encodeURIComponent(a.toISOString())+"&set_at=lt."+encodeURIComponent(b.toISOString())+"&order=set_at").catch(function(e){errs.push("«Кто делал»: "+e.message);return[]}),
    sbFetch("erp_prod_log","select=id,at,login,order_num,item_idx,kind,stage,detail&kind=in.(assign,stage_add)&at=gte."+encodeURIComponent(a.toISOString())+"&at=lt."+encodeURIComponent(b.toISOString())+"&order=at").catch(function(e){errs.push("исполнители этапов: "+e.message);return[]}),
    sbFetch("erp_shift_tasks","select=*&task_date=eq."+D+"&status=neq.cancelled&order=id").catch(function(e){errs.push("задание на смену: "+e.message);return[]})
  ]);
  if(Z.date!==D)return;
  var T=[];
  /* 1) «👷 Кто делал» */
  (res[0]||[]).forEach(function(m){
    var br=brigade(m.brigade_id),ppl=m.whole_brigade?((br&&br.members)||m.people||[]):(m.people||[]);
    ppl.forEach(function(n){if(n)T.push({src:"mk",person:n,k:m.order_num+"|"+m.item_idx,brigade_id:m.brigade_id,brigade:m.brigade_name||"",whole:!!m.whole_brigade,by:m.set_by||"",at:m.set_at,note:m.note||""})});
  });
  /* 2) исполнители этапов («👷 Задание и этапы»), по ленте действий; остаются только те, кто и сейчас стоит на этапе */
  (res[1]||[]).forEach(function(l){
    var k=l.order_num+"|"+l.item_idx,pairs=[];
    if(l.kind==="assign")pairs.push([l.stage,namesOf(l.detail)]);
    else if(l.stage)pairs.push([l.stage,namesOf(String(l.detail||"").split(";")[0])]);
    else{var body=String(l.detail||"").replace(/^\d+\s+этап\S*:\s*/,""),re=/([^,(][^(]*?)\s*\(([^)]*)\)/g,m;while((m=re.exec(body)))pairs.push([m[1].replace(/^[,\s]+/,""),namesOf(m[2].split(";")[0])])}
    var r=rowOf(k);
    pairs.forEach(function(p){p[1].forEach(function(n){
      var i=stageIdx(r,p[0]);if(i<0)return;var s=r.progress.stages[i];if(!hasPerson(s,key(n)))return;
      T.push({src:"st",person:n,k:k,stage:s.stage,site:s.techSite||"",by:l.login||"",at:l.at})})});
  });
  /* 3) «📅 Задание на смену» */
  (res[2]||[]).forEach(function(t){
    var k=t.order_num+"|"+t.item_idx;
    if(t.person)T.push({src:"sz",person:t.person,k:k,stage:t.stage,site:t.site||"",by:t.created_by||"",at:t.created_at,note:t.plan_note||"",status:t.status});
    else if(t.brigade_id){var br=brigade(t.brigade_id);((br&&br.members)||[]).forEach(function(n){T.push({src:"sz",person:n,k:k,stage:t.stage,site:t.site||"",by:t.created_by||"",at:t.created_at,note:t.plan_note||"",status:t.status,brigade:t.brigade_name||""})})}
  });
  /* одна запись на человека+позицию+этап, остаётся последняя */
  var seen={};T.sort(function(x,y){return String(y.at).localeCompare(String(x.at))});
  T=T.filter(function(t){var u=key(t.person)+"#"+t.k+"#"+t.src+"#"+norm(t.stage||"");if(seen[u])return false;seen[u]=1;return true});
  Z.tasks=T;Z.err=errs.join("; ");Z.loading=false;rebuild();render();
}
/* свои люди: члены моих бригад и работники цехов моего участка */
function mySite(){try{return typeof ptMySite==="function"?ptMySite():null}catch(e){return null}}
function scope(){
  var ks={},site=mySite();
  try{(typeof pwbMyBrigades==="function"?pwbMyBrigades():[]).forEach(function(b){(b.vis||b.members||[]).forEach(function(n){if(n)ks[key(n)]=1})})}catch(e){}
  if(site){try{var s=(_pt.sites||[]).find(function(x){return x.code===site}),ws=(s&&s.erp_workshops)||[];
    (typeof PIECE_WORKSHOPS!=="undefined"?PIECE_WORKSHOPS:[]).forEach(function(w){if(ws.indexOf(w.id)>=0)(w.members||[]).forEach(function(x){var v=typeof x==="string"?x:x&&x.name;if(v)ks[key(v)]=1})})}catch(e){}}
  return{ks:ks,site:site};
}
function visible(){
  var m=me();if(isAdmin())return Z.tasks.filter(function(t){return Z.all||t.by===m});
  var sc=scope();return Z.tasks.filter(function(t){return t.by===m||sc.ks[key(t.person)]||(sc.site&&t.site===sc.site)});
}
function rebuild(){
  var map={};visible().forEach(function(t){var k=key(t.person);if(!map[k])map[k]={k:k,name:t.person,keys:{}};if(String(t.person).length>map[k].name.length)map[k].name=t.person;map[k].keys[t.k]=1});
  Z.people=Object.keys(map).map(function(k){var p=map[k];p.n=Object.keys(p.keys).length;return p}).sort(function(a,b){return a.name.localeCompare(b.name,"ru")});
  if(Z.sel&&!Z.people.some(function(p){return p.k===Z.sel}))Z.sel="";
  if(!Z.sel&&Z.people.length===1)Z.sel=Z.people[0].k;
}
function itemsFor(pk){
  var by={};visible().filter(function(t){return key(t.person)===pk}).forEach(function(t){(by[t.k]=by[t.k]||[]).push(t)});
  var list=Object.keys(by).map(function(k){var r=rowOf(k);r._t=by[k];return r});
  list.sort(function(a,b){var x=(typeof pwbShipIso==="function"&&a.order?pwbShipIso(a):"")||"9999",y=(typeof pwbShipIso==="function"&&b.order?pwbShipIso(b):"")||"9999";return x.localeCompare(y)||a.orderNum.localeCompare(b.orderNum)||a.itemIdx-b.itemIdx});
  return list;
}
function attrsText(it){
  var out=[];Object.keys(it.attributes||{}).forEach(function(k){var v=it.attributes[k];if(!v||k[0]==="_"||typeof v==="object")return;if(/цен|₸|скидк|наценк|сумм|оплат/i.test(k+" "+v))return;out.push("<b>"+E(k)+":</b> "+E(v))});
  if(it.note)out.push("<b>Примечание:</b> "+E(it.note));return out;
}
function stageState(s){return s.posted?"✔ сделано "+dmy(s.postedDate):s.started?"в работе":"не начато"}
function planFor(r,stage){try{var g=typeof pwbGraph==="function"?pwbGraph(r):null;if(!g)return"";var n=norm(stage),x=g.list.find(function(z){return norm(z.op)===n||norm(z.name)===n});return x&&x.end?"до "+dmy(x.end).slice(0,5):""}catch(e){return""}}
function workCell(r){
  var h=[],done={};
  r._t.forEach(function(t){
    if(t.src==="mk")return;var nm=norm(t.stage);if(done[nm])return;done[nm]=1;
    var i=stageIdx(r,t.stage),s=i>=0?r.progress.stages[i]:null,pl=planFor(r,t.stage);
    var st=t.src==="sz"?({planned:"не начато",started:"в работе",paused:"пауза",finished:"готово, ждёт проверки",confirmed:"принято"}[t.status]||""):s?stageState(s):"";
    h.push('<div class="st">▸ <b>'+E(t.stage)+"</b>"+(s&&s.qty?" · "+E(s.qty)+" шт":"")+(pl?' · <span class="pl">'+E(pl)+"</span>":"")+(st?' · <i>'+E(st)+"</i>":"")+(t.src==="sz"?' <span class="mut">(задание на смену)</span>':"")+(t.brigade?' <span class="mut">('+E(t.brigade)+")</span>":"")+"</div>");
    if(t.note)h.push('<div class="mut">'+E(t.note)+"</div>");
  });
  r._t.filter(function(t){return t.src==="mk"}).forEach(function(t){
    var bs=(r.progress.stages||[]).filter(function(s){return String(s.brigade||"")===String(t.brigade_id)&&!s.posted});
    h.push('<div class="st">👷 '+E(t.brigade||"бригада")+(t.whole?" — вся бригада":"")+"</div>");
    bs.forEach(function(s){var pl=planFor(r,s.stage);h.push('<div class="st">▸ <b>'+E(s.stage)+"</b>"+(pl?' · <span class="pl">'+E(pl)+"</span>":"")+" · <i>"+E(stageState(s))+"</i></div>")});
    if(!bs.length)h.push('<div class="mut">делает товар в составе бригады</div>');
    if(t.note)h.push('<div class="mut">'+E(t.note)+"</div>");
  });
  return h.join("")||'<span class="mut">—</span>';
}
function sheetHtml(p){
  var list=itemsFor(p.k),byS={};
  list.forEach(function(r){r._t.forEach(function(t){byS[t.by]=1})});
  var issuers=Object.keys(byS).map(userName).join(", ");
  var rows=list.map(function(r,i){
    var it=r.item,o=r.order;
    if(!o||!it)return'<tr><td class="c">'+(i+1)+"</td><td><b>"+E(r.orderNum)+'</b></td><td colspan="4" class="mut">позиция '+(r.itemIdx+1)+" не найдена в заказах</td><td></td></tr>";
    var struck=typeof ozStruck==="function"&&ozStruck(it);
    var sh=typeof pwbShipInfo==="function"?pwbShipInfo(r):null,left="";
    if(sh){var dd=Math.round((Date.parse(sh.iso+"T00:00:00Z")-Date.parse(today()+"T00:00:00Z"))/864e5);left=dd<0?"просрочено "+(-dd)+" дн.":dd===0?"сегодня":"осталось "+dd+" дн."}
    var tech=null;try{var t=typeof ptRowTech==="function"&&_pt&&_pt.ok?ptRowTech(r):null;if(t){var ti=ptTech(t.code);tech=t.code.replace("T","Т")+(ti?" "+ti.name:"")}}catch(e){}
    var kto="";try{var c=typeof pwbKtoCard==="function"?pwbKtoCard(r):null;if(c){var cs=(typeof TP_ST!=="undefined"&&TP_ST[c.status])||c.status||"";kto="Карта К.Т.О. "+(c.num||"")+(cs?" · "+cs:"")+(c.designer?" · конструктор "+c.designer:"")}}catch(e){}
    var mats=(r.progress.materials||[]).map(function(m){return E(m.name||"?")+(m.qty?" — "+E(m.qty)+" "+E(m.unit||""):"")});
    var at=attrsText(it);
    return'<tr><td class="c">'+(i+1)+"</td>"+
      "<td><b>"+E(r.orderNum)+"</b>"+(sh?'<div class="nw">'+(sh.kind==="delivery"?"отгрузка ":"срок ")+E(dmy(sh.iso))+'</div><div class="mut">'+E(left)+"</div>":'<div class="mut">дата отгрузки не указана</div>')+"</td>"+
      "<td><b>поз. "+(r.itemIdx+1)+". "+E(it.name)+"</b>"+(struck?' <b style="color:#c00">(снята из заказа)</b>':"")+'<div class="mut">'+E(it.category||"")+(tech?" · "+E(tech):"")+"</div>"+(kto?'<div class="mut">'+E(kto)+"</div>":"")+"</td>"+
      '<td class="c big">'+E(it.qty||"")+"</td>"+
      "<td>"+(at.length?at.join("<br>"):'<span class="mut">—</span>')+(mats.length?'<div class="mats"><b>Материалы:</b> '+mats.join("; ")+"</div>":"")+"</td>"+
      "<td>"+workCell(r)+"</td><td></td></tr>";
  }).join("");
  return'<div class="sheet"><div class="hd"><div><div class="ttl">Задание на работу</div><div class="who">'+E(p.name)+'</div></div><div class="rt">'+E(dmy(Z.date))+'<div class="mut">выдал: '+E(issuers||"—")+"</div></div></div>"+
    '<table><thead><tr><th>№</th><th>Заказ · срок</th><th>Изделие</th><th>Кол-во</th><th>Характеристики</th><th>Что сделать</th><th style="width:16mm">Отметка</th></tr></thead><tbody>'+(rows||'<tr><td colspan="7" class="mut">заданий нет</td></tr>')+"</tbody></table>"+
    '<div class="sig"><span>Позиций: '+list.length+'</span><span>Выдал: ____________________</span><span>Получил: ____________________</span></div></div>';
}
var CSS='.sheet{color:#000;font:11px/1.35 Arial,sans-serif}.hd{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #000;padding-bottom:4px;margin-bottom:6px}.ttl{font-size:12px;text-transform:uppercase;letter-spacing:.5px;color:#333}.who{font-size:17px;font-weight:700}.rt{text-align:right;font-size:14px;font-weight:700}.sheet table{border-collapse:collapse;width:100%}.sheet th,.sheet td{border:1px solid #555;padding:3px 5px;vertical-align:top;text-align:left}.sheet th{background:#eee}.sheet thead{display:table-header-group}.sheet tr{page-break-inside:avoid}.sheet .c{text-align:center}.sheet .big{font-size:14px;font-weight:700}.sheet .nw{white-space:nowrap}.sheet .mut{color:#555;font-size:10px;font-weight:400}.sheet .st{margin-bottom:2px}.sheet .pl{color:#b00;font-weight:700}.sheet .mats{margin-top:3px;font-size:10px}.sig{display:flex;justify-content:space-between;gap:10px;margin-top:14px;font-size:12px}';
function printPeople(ps){
  if(!ps.length){alert("Нет заданий для печати.");return}
  var html='<!doctype html><html><head><meta charset="utf-8"><title>Задание на работу '+E(dmy(Z.date))+"</title><style>@page{size:A4 portrait;margin:10mm}body{margin:0}"+CSS+".pb{page-break-after:always}.pb:last-child{page-break-after:auto}</style></head><body>"+ps.map(function(p){return'<div class="pb">'+sheetHtml(p)+"</div>"}).join("")+"</body></html>";
  var fr=document.getElementById("zr-print-frame");if(fr)fr.remove();fr=document.createElement("iframe");fr.id="zr-print-frame";fr.style.cssText="position:fixed;right:0;bottom:0;width:0;height:0;border:0";document.body.appendChild(fr);
  fr.contentDocument.open();fr.contentDocument.write(html);fr.contentDocument.close();
  setTimeout(function(){try{fr.contentWindow.focus();fr.contentWindow.print()}catch(e){alert("Не удалось открыть печать: "+e.message)}},300);
}
function render(){
  var ov=document.getElementById("zr-modal");if(!ov)return;
  var q=key(Z.q),ppl=Z.people.filter(function(p){return!q||p.k.indexOf(q)>=0||p.name.toLowerCase().indexOf(Z.q.toLowerCase())>=0});
  var sel=Z.people.find(function(p){return p.k===Z.sel});
  var bar='<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">'+
    '<label style="font-size:12px">День <input type="date" id="zr-date" value="'+E(Z.date)+'" style="font-size:13px;width:auto"></label>'+
    (isAdmin()?'<label style="font-size:12px">Кто выдал <select id="zr-all" style="font-size:12px;width:auto"><option value="0"'+(Z.all?"":" selected")+'>выдал я</option><option value="1"'+(Z.all?" selected":"")+">все</option></select></label>":'<span style="font-size:11px;color:var(--text3)">видны люди ваших бригад и участка, кто бы ни выдал, и те, кому выдали вы</span>')+
    '<button class="btn btn-ghost btn-sm" id="zr-reload" title="Перечитать из базы">⟳</button>'+
    '<span style="margin-left:auto;display:inline-flex;gap:6px"><button class="btn btn-ghost btn-sm" id="zr-print-all"'+(Z.people.length?"":" disabled")+' title="Каждый работник на своём листе">🖨 Всем ('+Z.people.length+')</button>'+
    '<button class="btn btn-sm" style="background:var(--accent);color:#fff" id="zr-print"'+(sel?"":" disabled")+">🖨 Печать</button>"+
    '<button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'zr-modal\').remove()">✕</button></span></div>';
  var left='<div style="width:230px;flex:none;display:flex;flex-direction:column;gap:4px">'+
    '<input id="zr-q" type="search" placeholder="🔍 Фамилия…" value="'+E(Z.q)+'" style="font-size:12px">'+
    (Z.loading?'<div style="font-size:12px;color:var(--text3)">⏳ Загрузка…</div>':ppl.map(function(p){return'<button class="btn btn-ghost btn-sm zr-p" data-k="'+E(p.k)+'" style="text-align:left;justify-content:space-between;display:flex;gap:6px'+(p.k===Z.sel?";background:var(--accent);color:#fff":"")+'"><span>'+E(p.name)+"</span><b>"+p.n+"</b></button>"}).join("")||'<div style="font-size:12px;color:var(--text3);line-height:1.45">За этот день заданий нет.<br>Задание — это отметка «👷 Кто делал», исполнитель на этапе («👷 Задание и этапы») или «📅 Задание на смену».</div>')+
    "</div>";
  var right='<div style="flex:1;min-width:0;overflow:auto;background:#fff;border:1px solid var(--border);border-radius:6px;padding:10px">'+(sel?sheetHtml(sel):'<div style="color:#666;font-size:12px">Выберите работника слева.</div>')+"</div>";
  var box=ov.querySelector("#zr-box");
  box.innerHTML='<div style="font-weight:700;margin-bottom:6px">🖨 Задания работника за день</div>'+bar+(Z.err?'<div style="font-size:12px;color:var(--red,#e5484d);margin-bottom:6px">Не всё прочиталось: '+E(Z.err)+"</div>":"")+'<div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">'+left+right+"</div>";
  box.querySelector("#zr-date").onchange=function(){Z.date=this.value||today();Z.sel="";load()};
  var a=box.querySelector("#zr-all");if(a)a.onchange=function(){Z.all=this.value==="1";rebuild();render()};
  box.querySelector("#zr-reload").onclick=function(){load()};
  var qi=box.querySelector("#zr-q");qi.oninput=function(){Z.q=this.value;var pos=this.selectionStart;render();var n=document.getElementById("zr-q");if(n){n.focus();try{n.setSelectionRange(pos,pos)}catch(e){}}};
  box.querySelectorAll(".zr-p").forEach(function(b){b.onclick=function(){Z.sel=this.dataset.k;render()}});
  box.querySelector("#zr-print").onclick=function(){if(sel)printPeople([sel])};
  box.querySelector("#zr-print-all").onclick=function(){printPeople(Z.people)};
}
window.zrOpen=function(){
  var old=document.getElementById("zr-modal");if(old)old.remove();
  if(!Z.date)Z.date=today();
  var ov=document.createElement("div");ov.id="zr-modal";
  ov.style.cssText="position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:12px";
  ov.innerHTML='<style>#zr-modal '+CSS.replace(/}(?=.)/g,"}#zr-modal ")+'</style><div id="zr-box" style="background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:14px;width:1180px;max-width:100%;max-height:92vh;overflow:auto;box-shadow:0 10px 30px rgba(0,0,0,.35)"></div>';
  document.body.appendChild(ov);ov.addEventListener("click",function(e){if(e.target===ov)ov.remove()});
  load();
};
window._zrTest={Z:Z,load:load,sheetHtml:sheetHtml,itemsFor:itemsFor,rebuild:rebuild};
})();
