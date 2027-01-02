/* nt: «📬 Уведомления» — журнал уведомлений (начальники участков, снабжение, К.Т.О., Дархан) и ответ в одно нажатие */
(function(){
var NT={user:"",rows:[],late:[],log:[],view:"open",scope:"me",at:0,busy:false,err:"",first:true,tg:null,tgMsg:""};
var ADM=["director","darhan","accountant"];
var KI={confirm:"✅",issue:"⚠",arrive:"📥",defect:"🧩",mreq:"🛒",kto:"🧮",dchat:"💬",prj:"📐",task:"📋"};
function me(){return String(window._currentUser||"").toLowerCase()}
function adm(){return ADM.indexOf(me())>=0}
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function p2(n){return(n<10?"0":"")+n}
function tm(ts){var d=new Date(ts);if(isNaN(d))return"";var t=new Date,s=p2(d.getHours())+":"+p2(d.getMinutes());return d.toDateString()===t.toDateString()?s:p2(d.getDate())+"."+p2(d.getMonth()+1)+" "+s}
function ago(ts){var m=Math.max(0,Math.round((Date.now()-new Date(ts).getTime())/60000));return m<60?m+" мин":Math.floor(m/60)+" ч"}
function uname(l){try{var u=(window._USERS||{})[l];return u&&u.name?u.name:l}catch(e){return l}}
async function q(path){var r=await fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:sbHeaders});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}return JSON.parse(t||"[]")}
async function rpc(fn,body){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(body||{})});if(!r.ok){var t=await r.text(),m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}}
function find(id){return NT.rows.concat(NT.late,NT.log).find(function(n){return n.id===id})}
function seenKey(){return"ntSeen_"+me()}
async function refresh(){
  if(!me()||NT.busy)return;NT.at=Date.now();
  try{
    NT.rows=await q("erp_notify?select=*&to_login=eq."+encodeURIComponent(me())+"&done_at=is.null&order=at.desc&limit=100");
    NT.late=me()==="darhan"?await q("erp_notify?select=*&done_at=is.null&to_login=neq.darhan&at=lt."+new Date(Date.now()-2*3600e3).toISOString()+"&order=at&limit=100"):[];
    NT.err="";
  }catch(e){NT.rows=[];NT.late=[];NT.err=/404|PGRST205|erp_notify/i.test(String(e.message))?"Уведомления ещё не включены в базе.":String(e.message)}
  var seen=+(localStorage.getItem(seenKey())||0),mx=NT.rows.reduce(function(a,n){return Math.max(a,n.id)},0),fresh=NT.rows.filter(function(n){return n.id>seen});
  if(fresh.length&&!NT.first)say(fresh);
  if(mx>seen)try{localStorage.setItem(seenKey(),String(mx))}catch(e){}
  NT.first=false;badge();if(document.getElementById("ntModal")&&document.getElementById("ntModal").classList.contains("open"))render();
}
function say(list){
  var n=list[0],txt=(list.length>1?list.length+" новых. ":"")+n.title+": "+(n.body||"");
  try{if(typeof prjToast==="function")prjToast("📬 "+txt)}catch(e){}
  try{if(window.Notification&&Notification.permission==="granted"&&document.visibilityState!=="visible"){var x=new Notification("ERP · "+n.title,{body:(n.body||"")+(n.order_num?" · "+n.order_num+" №"+(n.item_idx+1):""),tag:"erp-nt"});x.onclick=function(){window.focus();ntOpen();x.close()}}}catch(e){}
}
function badge(){
  var b=document.getElementById("nt-bell"),c=document.getElementById("nt-count");if(!b)return;
  var show=!!me()&&(NT.rows.length||NT.late.length||adm()||(typeof szCan==="function"&&szCan()));
  b.style.display=show?"":"none";var n=NT.rows.length+NT.late.length;
  if(c){c.textContent=n>99?"99+":String(n);c.style.display=n?"":"none";c.style.background=NT.late.length?"var(--red)":"var(--accent)"}
  b.title="Уведомления"+(n?": ждут ответа "+n:"");
}
function shell(){
  var m=document.getElementById("ntModal");if(m)return m;
  m=document.createElement("div");m.className="modal-overlay";m.id="ntModal";
  m.innerHTML='<div class="modal" style="max-width:760px;width:96vw"><div class="modal-header"><div class="modal-title">📬 Уведомления</div><button class="modal-close" onclick="closeModal(\'ntModal\')">✕</button></div><div class="modal-body" id="nt-body" style="max-height:calc(100vh - 140px);overflow:auto"></div></div>';
  document.body.appendChild(m);return m;
}
function btn(lbl,js,pri){return'<button class="btn '+(pri?"btn-primary":"btn-ghost")+' btn-sm" onclick="'+js+'">'+lbl+"</button>"}
function card(n,done,who){
  var where=(n.order_num?"<b>"+E(n.order_num)+"</b> · №"+(n.item_idx+1)+" "+E(n.item_name||""):"")+(n.stage?" · «"+E(n.stage)+"»":"")+(n.site?" · "+E(n.site):"");
  var a="";
  if(!done){
    if(n.kind==="confirm")a=btn("✔ Подтвердить","ntAct("+n.id+",'confirm')",1)+btn("↩ Вернуть","ntAct("+n.id+",'return')");
    else if(n.kind==="issue")a=btn("✋ Беру","ntAct("+n.id+",'take')",1)+btn("✔ Решено","ntAct("+n.id+",'resolve')");
    else if(n.kind==="arrive")a=btn("👤 Дать задание","ntAct("+n.id+",'assign')",1);else if(n.kind==="mreq")a=btn("🛒 Открыть заявку","mrqFromNt("+n.ref_id+")",1);else if(n.kind==="kto")a=btn("🧮 Открыть задание","kqTaskOpen("+n.ref_id+")",1);else if(n.kind==="dchat")a=btn("💬 Открыть переписку","dcOpenFromNt("+n.ref_id+")",1);else if(n.kind==="prj")a=btn("📐 Открыть проект","prjFromNt("+n.ref_id+")",1);else if(n.kind==="issues")a=btn("🔎 Открыть проблемы","pbOpen()",1);else if(n.kind==="task")a=btn("✔ Сделано","ntAct("+n.id+",'done')",1);
    a+=(n.order_num?btn("Открыть","ntAct("+n.id+",'open')"):"")+btn("Скрыть","ntAct("+n.id+",'hide')");
  }
  var st=done?'<div style="font-size:12px;color:var(--green);margin-top:4px">✔ '+E(n.answer||"")+(n.done_by?" · "+E(n.done_by):"")+" · "+tm(n.done_at)+"</div>":"";
  return'<div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;margin-bottom:8px'+(n.read_at||done?"":";border-left:4px solid var(--accent)")+'"><div style="display:flex;justify-content:space-between;gap:8px"><div><b>'+(KI[n.kind]||"•")+" "+E(n.title)+(n.kind==="dchat"&&n.extra&&n.extra.n>1?" · новых: "+(+n.extra.n):"")+'</b></div><div style="font-size:12px;color:var(--text3);white-space:nowrap">'+(who?E(uname(n.to_login))+" · ":"")+tm(n.at)+'</div></div><div style="font-size:13px;margin-top:3px">'+E(n.body||"")+'</div><div style="font-size:12px;color:var(--text2);margin-top:2px">'+where+"</div>"+(a?'<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">'+a+"</div>":"")+st+"</div>";
}
function render(){
  var box=document.getElementById("nt-body");if(!box)return;
  var tab=function(v,l){return'<button class="btn btn-sm '+(NT.view===v?"btn-primary":"btn-ghost")+'" onclick="ntView(\''+v+'\')">'+l+"</button>"};
  var h='<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'+tab("open","Ждут ответа ("+NT.rows.length+")")+tab("log","Журнал за 7 дней");
  if(adm()&&NT.view==="log")h+='<select style="font-size:12px" onchange="ntScope(this.value)"><option value="me"'+(NT.scope==="me"?" selected":"")+'>мои</option><option value="all"'+(NT.scope==="all"?" selected":"")+">все</option></select>";
  if(window.Notification&&Notification.permission==="default")h+=btn("🔔 Сигнал на компьютер","ntAllow()");h+=btn("☀️ Сводка на сегодня","ntDigest()");h+=NT.tg?btn("📱 Telegram: подключён"+(NT.tg.tg_name?" ("+E(NT.tg.tg_name)+")":"")+" · отключить","ntTgOff()"):btn("📱 Подключить Telegram","ntTg()");
  h+="</div>"+(NT.tgMsg?'<div style="font-size:13px;padding:8px 10px;margin-bottom:10px;border:1px solid var(--border);border-radius:8px">'+NT.tgMsg+"</div>":"");
  if(NT.err)h+='<div style="color:var(--amber);padding:10px">'+E(NT.err)+"</div>";
  else if(NT.view==="open"){
    if(NT.late.length)h+='<div style="color:var(--red);font-weight:600;margin:4px 0 6px">⏰ Без ответа больше 2 часов ('+NT.late.length+")</div>"+NT.late.map(function(n){return card(n,false,true)}).join("");
    h+=NT.rows.length?NT.rows.map(function(n){return card(n,false,false)}).join(""):'<div style="padding:16px;color:var(--text3);text-align:center">Новых уведомлений нет.</div>';
  }else h+=NT.log.length?NT.log.map(function(n){return card(n,!!n.done_at,NT.scope==="all")}).join(""):'<div style="padding:16px;color:var(--text3);text-align:center">За 7 дней уведомлений нет.</div>';
  box.innerHTML=h;
}
async function loadLog(){
  var f=NT.scope==="all"&&adm()?"":"&to_login=eq."+encodeURIComponent(me());
  try{NT.log=await q("erp_notify?select=*"+f+"&at=gte."+new Date(Date.now()-7*864e5).toISOString()+"&order=at.desc&limit=300")}catch(e){NT.log=[]}
}
async function tgLoad(){try{var r=await q("erp_tg_links?select=login,tg_name,linked_at&login=eq."+encodeURIComponent(me()));NT.tg=r&&r[0]||null}catch(e){NT.tg=null}}
window.ntOpen=async function(){shell();showModal("ntModal");render();await refresh();await tgLoad();if(NT.view==="log")await loadLog();render();try{await rpc("erp_nt_read")}catch(e){}};
window.ntView=async function(v){NT.view=v;if(v==="log")await loadLog();render()};
window.ntScope=async function(v){NT.scope=v;await loadLog();render()};
async function rpcv(fn){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:"{}"});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}return JSON.parse(t||"null")}
window.ntTg=async function(){
  var w=window.open("","_blank");
  try{
    var code=await rpcv("erp_tg_code");
    var r=await fetch(SUPABASE_URL+"/functions/v1/erp-tg",{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify({op:"info"})});
    var j=await r.json().catch(function(){return{}});
    if(!j.ok){if(w)w.close();NT.tgMsg=j.error==="no_key"?"Бот ещё не подключён: ключ бота TELEGRAM_BOT_TOKEN заводится в Supabase → Edge Functions → Secrets.":"Telegram сейчас не отвечает: "+E(j.error||r.status);render();return}
    var url="https://t.me/"+encodeURIComponent(j.bot)+"?start="+code;
    if(w)w.location.href=url;else window.open(url,"_blank");
    NT.tgMsg='Откроется Telegram с ботом <b>@'+E(j.bot)+'</b>. Нажмите там «Старт» (Start). Ссылка действует 30 минут. Если Telegram не открылся: <a href="'+url+'" target="_blank">открыть бота</a>.';
    NT.tgMsg+='<div style="margin-top:8px">Если бот не ответил «Готово», отправьте ему эту команду:</div><div style="display:flex;gap:6px;align-items:center;margin-top:4px"><code id="nt-tgcmd" style="padding:4px 8px;border:1px solid var(--border,#ccc);border-radius:6px;user-select:all">/start '+code+'</code><button type="button" class="btn btn-ghost btn-sm" onclick="ntTgCopy()">📋 Копировать</button></div>';
    render();setTimeout(async function(){await tgLoad();if(NT.tg)NT.tgMsg="✅ Telegram подключён. Новые уведомления будут приходить туда.";render()},20000);
  }catch(e){if(w)w.close();alert("Не удалось: "+e.message)}
};
window.ntDigest=async function(){try{var t=await rpcv("erp_my_digest");NT.tgMsg='<div style="white-space:pre-wrap;line-height:1.45">'+E(t||"")+"</div>"}catch(e){NT.tgMsg=/erp_my_digest|404|PGRST/.test(e.message)?"Сводка ещё не включена в базе.":"Не удалось: "+E(e.message)}render()};
window.ntTgCopy=function(){var el=document.getElementById("nt-tgcmd");if(!el)return;var t=el.textContent,done=function(){var b=el.nextElementSibling;if(b){b.textContent="✅ Скопировано";setTimeout(function(){b.textContent="📋 Копировать"},2000)}};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,function(){prompt("Скопируйте команду:",t)});else prompt("Скопируйте команду:",t)};
window.ntTgOff=async function(){if(!confirm("Отключить уведомления в Telegram?"))return;try{await rpc("erp_tg_unlink");NT.tg=null;NT.tgMsg="Telegram отключён."}catch(e){alert("Не удалось: "+e.message)}render()};
window.ntAllow=function(){try{Notification.requestPermission().then(render)}catch(e){}};
async function rows(){if((typeof prodWbRows==="undefined"||!prodWbRows.length)&&typeof pwbLoadSheet==="function")await pwbLoadSheet()}
async function prep(){
  try{if(!_pt.loaded&&typeof ptLoad==="function")await ptLoad()}catch(e){}
  try{if(typeof pwbMakersLoad==="function")await pwbMakersLoad()}catch(e){}
  try{if(typeof _wsLoaded!=="undefined"&&!_wsLoaded&&typeof wsLoadWorkshops==="function")await wsLoadWorkshops()}catch(e){}
}
function goItem(n){
  var k=typeof itemKeyOf==="function"?itemKeyOf(n.order_num,n.item_idx):n.order_num+"|"+n.item_idx;
  closeModal("ntModal");window._pwbKeyFilter={id:"nt",label:"Уведомление: "+n.order_num+" №"+(n.item_idx+1),keys:new Set([k])};
  try{showPage("mrp",document.querySelector(".nav-item[onclick*=\"'mrp'\"]"))}catch(e){}
  var tab=[].slice.call(document.querySelectorAll("#page-mrp .tab")).find(function(t){return/showMrpTab\('worksheet'/.test(t.getAttribute("onclick")||"")});
  try{if(tab)showMrpTab("worksheet",tab)}catch(e){}try{renderProdWorksheet()}catch(e){}
}
async function openShift(n){
  if(!window._SZ){alert("Задание на смену не найдено на странице.");return false}
  await rows();var S=window._SZ;S.user=String(window._currentUser||"");S.date=(n.extra&&n.extra.task_date)||S.date;S.site=n.site||S.site;S.view="tasks";S.pick=null;
  closeModal("ntModal");await szOpen();
  for(var i=0;i<60;i++){if(!S.loading&&S.rows.some(function(t){return t.id===n.ref_id}))return true;await new Promise(function(r){setTimeout(r,250)})}
  alert("Задание не найдено: возможно, его уже подтвердили или отменили.");return false;
}
window.ntAct=async function(id,act){
  var n=find(id);if(!n||NT.busy&&act!=="open")return;
  try{
    if(act==="hide"){await rpc("erp_nt_answer",{p_id:id,p_answer:"скрыто"})}
    else if(act==="done"){await rpc("erp_nt_answer",{p_id:id,p_answer:"сделано"})}
    else if(act==="open"){goItem(n);return}
    else if(act==="confirm"||act==="return"){if(await openShift(n)){if(act==="confirm")await szConfirm(n.ref_id);else await szMark(n.ref_id,"return")}}
    else if(act==="take"||act==="resolve"){
      var body={status:"taken"};
      if(act==="resolve"){var r=prompt("Чем решено? (например: привезли материал, К.Т.О. дал размер)");if(!r||!r.trim())return;body={status:"resolved",resolution:r.trim()}}
      var res=await fetch(SUPABASE_URL+"/rest/v1/erp_shift_issues?id=eq."+n.ref_id,{method:"PATCH",headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:JSON.stringify(body)});
      var t=await res.text();if(!res.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}
      if(!JSON.parse(t||"[]").length)throw new Error("база не приняла (нет права или сеанс истёк)");
    }
    else if(act==="assign"){await assignDlg(n);return}
  }catch(e){alert("Не удалось: "+e.message)}
  await refresh();if(NT.view==="log")await loadLog();render();
};
async function assignDlg(n){
  await prep();var opts=typeof window._szExec==="function"?window._szExec(n.site,"",n.stage):"";
  var d=new Date,iso=d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate());
  var box=document.getElementById("nt-body");if(!box)return;
  box.innerHTML='<div style="margin-bottom:10px"><b>👤 Дать задание</b><div style="font-size:13px;margin-top:4px"><b>'+E(n.order_num)+"</b> · №"+(n.item_idx+1)+" "+E(n.item_name||"")+" · «"+E(n.stage)+'»</div></div><label style="font-size:12px">Кто делает</label><br><select id="nt-ex" style="width:100%;max-width:420px;margin:4px 0 10px">'+opts+'</select><br><label style="font-size:12px">День</label><br><input id="nt-d" type="date" value="'+iso+'" style="margin:4px 0 10px"><br><label style="font-size:12px">Заметка (необязательно)</label><br><input id="nt-note" style="width:100%;max-width:420px;margin:4px 0 12px"><div style="display:flex;gap:6px">'+btn("✅ Дать задание","ntAssignSave("+n.id+")",1)+btn("Назад","ntView('open')")+"</div>";
}
window.ntAssignSave=async function(id){
  var n=find(id),ex=(document.getElementById("nt-ex")||{}).value||"",day=(document.getElementById("nt-d")||{}).value,note=(document.getElementById("nt-note")||{}).value||"";
  if(!n)return;if(!ex){alert("Выберите, кто делает.");return}if(NT.busy)return;NT.busy=true;
  try{
    await rows();var k=typeof itemKeyOf==="function"?itemKeyOf(n.order_num,n.item_idx):n.order_num+"|"+n.item_idx;
    var r=(prodWbRows||[]).find(function(x){return x.itemKey===k});if(!r)throw new Error("позиции нет в Рабочем листе");
    var p=await ensureProgressForItem(k);
    if(!(p.stages||[]).length&&typeof ptBuildStages==="function"){var t=ptRowTech(r);if(t)p.stages=ptBuildStages(r.item,t.code).stages}
    var same=function(a,b){return String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase()};
    var s=(p.stages||[]).find(function(x){return!x.posted&&same(x.stage,n.stage)});if(!s)throw new Error("у позиции нет незавершённого этапа «"+n.stage+"»");
    var isB=ex.slice(0,2)==="b:",val=ex.slice(2),brg=isB?(((typeof _pwbMk!=="undefined"&&_pwbMk||{}).brigades||[]).find(function(x){return String(x.id)===val})||{}):null;
    var row={task_date:day,site:n.site,order_num:n.order_num,item_idx:n.item_idx,item_key:k,item_name:r.item.name,stage:s.stage,plan_note:note||null};
    if(isB){row.brigade_id=+val;row.brigade_name=brg.name||""}else row.person=val;
    await sbInsert("erp_shift_tasks",row);
    if(!s.brigade&&!(s.assignees||[]).length){if(isB){s.brigade=isNaN(+val)?val:+val;s.brigadeName=brg.name||""}else s.assignees=[{name:val,ktu:1}];await saveProdProgress(k)}
    try{if(typeof prjToast==="function")prjToast("✅ Задание дано: "+(isB?brg.name:val))}catch(e){}
  }catch(e){alert("Не удалось дать задание: "+(/409|duplicate/i.test(e.message)?"такое задание на этот день уже есть":e.message))}
  NT.busy=false;try{renderProdWorksheet()}catch(e){}await refresh();NT.view="open";render();
};
setInterval(function(){
  var u=me();if(u!==NT.user){NT.user=u;NT.rows=[];NT.late=[];NT.log=[];NT.first=true;NT.tg=null;NT.tgMsg="";badge();if(u){refresh();try{if(/[?&]nt=\d+/.test(location.search)){history.replaceState(null,"",location.pathname);ntOpen()}}catch(e){}}return}
  if(u&&Date.now()-NT.at>(document.visibilityState==="visible"?60e3:180e3))refresh();
},3000);
/* «🔗 Приглашение в Telegram» в Персонал → Пользователи (director, hr, accountant) */
var INV=["director","hr","accountant"];
async function rpcb(fn,body){var r=await fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify(body||{})});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}return JSON.parse(t||"null")}
var _botName="";
async function botName(){if(_botName)return _botName;var r=await fetch(SUPABASE_URL+"/functions/v1/erp-tg",{method:"POST",headers:Object.assign({},sbHeaders,{"Content-Type":"application/json"}),body:JSON.stringify({op:"info"})});var j=await r.json().catch(function(){return{}});if(!j.ok)throw new Error(j.error==="no_key"?"бот ещё не подключён":"Telegram сейчас не отвечает");_botName=j.bot;return _botName}
async function invDecorate(){
  if(INV.indexOf(me())<0)return;var tb=document.getElementById("users-tbody"),rows=window._usrRows||[];if(!tb||!rows.length)return;
  var linked={};try{var l=await q("erp_tg_links?select=login,tg_name");(l||[]).forEach(function(x){linked[String(x.login).toLowerCase()]=x.tg_name||"подключён"})}catch(e){}
  [].forEach.call(tb.querySelectorAll("tr"),function(tr,i){var r=rows[i];if(!r||tr.querySelector(".nt-inv"))return;var td=tr.lastElementChild;if(!td)return;
    var b=document.createElement("button");b.className="btn btn-ghost btn-sm nt-inv";b.title=linked[r.login]?"Telegram подключён: "+linked[r.login]+". Новое приглашение перепривяжет вход":"Приглашение в Telegram";
    b.textContent=linked[r.login]?"📱✅":"🔗 TG";b.onclick=function(){ntTgInvite(r.login,r.name)};td.appendChild(b)});
}
window.ntTgInvite=async function(login,name){
  var c,bot;try{c=await rpcb("erp_tg_invite",{p_login:login});bot=await botName()}catch(e){alert("Не удалось: "+e.message);return}
  var url="https://t.me/"+encodeURIComponent(bot)+"?start="+c;
  var first=String(name||"").split(/\s+/)[1]||String(name||"").split(/\s+/)[0]||"";
  var txt="Здравствуйте"+(first?", "+first:"")+"! Подключите уведомления PromTech ERP в Telegram: откройте ссылку "+url+" и нажмите «Старт». Если бот не ответил «Готово», отправьте ему: /start "+c+"\nСсылка действует 24 часа и только для вас.";
  var o=document.getElementById("nt-inv-ov");if(o)o.remove();o=document.createElement("div");o.id="nt-inv-ov";
  o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:10050;display:flex;align-items:center;justify-content:center;padding:12px";
  o.innerHTML='<div style="background:var(--surface,#fff);color:var(--text,#111);border-radius:12px;max-width:520px;width:100%;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.3)">'
   +'<div style="font-weight:700;margin-bottom:6px">🔗 Приглашение в Telegram: '+E(name||login)+' <span style="font-family:monospace;color:var(--text3)">('+E(login)+')</span></div>'
   +'<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Перешлите этот текст именно этому человеку (Telegram, WhatsApp). Ссылка привязывает Telegram к входу '+E(login)+', одноразовая, 24 часа. Входить в ERP ему не нужно.</div>'
   +'<textarea id="nt-inv-txt" readonly style="width:100%;min-height:110px;font-size:13px;padding:8px;border:1px solid var(--border,#ccc);border-radius:8px;box-sizing:border-box">'+E(txt)+'</textarea>'
   +'<div style="display:flex;gap:6px;justify-content:flex-end;margin-top:8px"><button class="btn btn-primary btn-sm" id="nt-inv-cp">📋 Копировать текст</button><button class="btn btn-ghost btn-sm" id="nt-inv-x">Закрыть</button></div></div>';
  document.body.appendChild(o);
  o.addEventListener("click",function(e){if(e.target===o)o.remove()});document.getElementById("nt-inv-x").onclick=function(){o.remove()};
  document.getElementById("nt-inv-cp").onclick=function(){var b=this,t=document.getElementById("nt-inv-txt");var ok=function(){b.textContent="✅ Скопировано"};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t.value).then(ok,function(){t.select();try{document.execCommand("copy");ok()}catch(e){}});else{t.select();try{document.execCommand("copy");ok()}catch(e){}}};
};
function invHook(){if(typeof window.renderUsersTable!=="function"||window.renderUsersTable._nt)return;var o=window.renderUsersTable;window.renderUsersTable=async function(){var r=await o.apply(this,arguments);try{await invDecorate()}catch(e){}return r};window.renderUsersTable._nt=1}
invHook();window.addEventListener("load",invHook);setTimeout(invHook,3000);
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="visible"&&me()&&Date.now()-NT.at>20e3)refresh()});
})();
