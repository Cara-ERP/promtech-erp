/* sz: «📅 Задание на смену» — сменное задание участку, самоотметка работника, подтверждение начальником участка */
(function(){
var SZ={date:"",site:"",rows:[],loading:false,err:"",pick:null,busy:false,view:"tasks",iss:[],issByTask:{},issErr:""};
var IK={material:"Нет материала",drawing:"Вопрос по чертежу",defect:"Брак на прошлом этапе",people:"Нет людей",equipment:"Сломано оборудование",wait:"Жду другой участок",other:"Другое"};
var IR={site:"начальнику участка",kto:"в К.Т.О.",snab:"снабжению и начальнику участка"};
var KTO_LOGINS=["tukeni","nurlanov"];window._SZ=SZ;window._szExec=function(c,v,s){return execOptions(c,v,s)};
function escH(){try{return+(_pt.params&&_pt.params.issue_escalate_hours)||2}catch(e){return 2}}
function ageMin(ts){return ts?Math.max(0,Math.round((Date.now()-new Date(ts).getTime())/60000)):0}
function ageTxt(m){return m<60?m+" мин":Math.floor(m/60)+" ч "+(m%60?m%60+" мин":"")}
function overdue(i){return i.status==="open"&&ageMin(i.opened_at)>=escH()*60}
function hasPage(p){try{var r=window._currentRole||(typeof getCurrentRole==="function"?getCurrentRole():null);return!!(r&&Array.isArray(r.pages)&&r.pages.indexOf(p)>=0)}catch(e){return false}}
function canIssue(i){if(["director","darhan","accountant"].indexOf(me())>=0)return true;if(i.route==="kto")return KTO_LOGINS.indexOf(me())>=0;if(i.route==="snab"&&hasPage("purchases")&&mySite()===null&&KTO_LOGINS.indexOf(me())<0)return true;return!!i.site&&mySite()===i.site}
function mineIssue(i){if(i.status==="resolved")return false;if(me()==="darhan"||me()==="director")return overdue(i)||(i.site===SZ.site);return canIssue(i)}
var ST={planned:"не начато",started:"в работе",paused:"пауза",finished:"готово, ждёт проверки",confirmed:"принято",cancelled:"отменено"};
var STC={planned:"var(--text3)",started:"var(--accent)",paused:"var(--amber)",finished:"var(--amber)",confirmed:"var(--green)",cancelled:"var(--text3)"};
var REASONS=["Нет материала","Вопрос по чертежу","Брак на прошлом этапе","Сломано оборудование","Жду другой участок"];
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/"/g,"&quot;")}
function me(){return String(window._currentUser||"")}
function myName(){try{var r=window._currentRole||(typeof getCurrentRole==="function"?getCurrentRole():null);return(r&&r.name)||window._currentUsername||me()}catch(e){return me()}}
function today(){return typeof pwbTodayIso==="function"?pwbTodayIso():new Date().toISOString().slice(0,10)}
function addDays(iso,n){var d=new Date(iso+"T12:00:00");d.setDate(d.getDate()+n);return d.toISOString().slice(0,10)}
function dm(iso){var p=String(iso||"").slice(0,10).split("-");return p.length===3?p[2]+"."+p[1]:""}
function locIso(ts){if(!ts)return"";var d=new Date(ts);if(isNaN(d))return"";return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function hm(ts){if(!ts)return"";var d=new Date(ts);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")}
function key(n){return typeof pwbNameKey==="function"?pwbNameKey(n):String(n||"").toLowerCase().trim()}
function sites(){try{return(_pt.sites||[]).filter(function(s){return/^U\d/.test(s.code)})}catch(e){return[]}}
function siteName(c){var s=sites().find(function(x){return x.code===c});return s?s.name+(s.chief?" · "+s.chief:""):c}
function mySite(){try{return typeof ptMySite==="function"?ptMySite():null}catch(e){return null}}
function canAll(){return["director","darhan","accountant"].indexOf(me())>=0}
function canEdit(site){return canAll()||(!!site&&mySite()===site)}
function myBrigIds(){try{return(typeof pwbMyBrigades==="function"?pwbMyBrigades():[]).map(function(b){return String(b.id)})}catch(e){return[]}}
function canMark(t){if(canEdit(t.site))return true;if(!t.brigade_id&&t.person){try{var pk=String(t.person).trim().toLowerCase();if((typeof pwbMyBrigades==="function"?pwbMyBrigades():[]).some(function(b){return(b.vis||b.members||[]).some(function(n){return String(n).trim().toLowerCase()===pk})}))return true}catch(e){}}return!!t.brigade_id&&myBrigIds().indexOf(String(t.brigade_id))>=0}
window.szCan=function(){return canAll()||!!mySite()||myBrigIds().length>0||KTO_LOGINS.indexOf(me())>=0};
function sameStage(a,b){return String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase()}
function execText(t){return t.brigade_id?"👥 "+(t.brigade_name||"бригада"):"👤 "+(t.person||"")}

async function load(){
  SZ.loading=true;SZ.err="";render();
  try{
    var d=SZ.date,f=SZ.site?"&site=eq."+encodeURIComponent(SZ.site):"";
    var a=await sbFetch("erp_shift_tasks","select=*&task_date=eq."+d+f+"&order=id");
    var b=await sbFetch("erp_shift_tasks","select=*&task_date=lt."+d+"&task_date=gte."+addDays(d,-7)+"&status=in.(planned,started,paused,finished)"+f+"&order=task_date,id");
    SZ.rows=(a||[]).concat((b||[]).map(function(r){r._old=true;return r}));
    await loadIssues();
    try{await loadPf()}catch(e){}
  }catch(e){SZ.rows=[];SZ.err=/404|PGRST205|erp_shift_tasks/i.test(String(e&&e.message||e))?"Сменное задание ещё не включено в базе.":String(e&&e.message||e)}
  SZ.loading=false;render();
}
async function loadIssues(){
  SZ.issErr="";
  try{
    var open=await sbFetch("erp_shift_issues","select=*&status=in.(open,taken)&order=opened_at");
    var ids=SZ.rows.map(function(t){return t.id});
    var byT=ids.length?await sbFetch("erp_shift_issues","select=*&task_id=in.("+ids.join(",")+")&order=id"):[];
    SZ.iss=open||[];SZ.issByTask={};(byT||[]).forEach(function(i){(SZ.issByTask[i.task_id]=SZ.issByTask[i.task_id]||[]).push(i)});
  }catch(e){SZ.iss=[];SZ.issByTask={};SZ.issErr=/404|PGRST205|erp_shift_issues/i.test(String(e&&e.message||e))?"Сигналы «Проблема» ещё не включены в базе.":String(e&&e.message||e)}
  badge();
}
function badge(){
  var b=document.querySelector('[onclick="szOpen()"]');if(!b)return;
  var n=(SZ.iss||[]).filter(mineIssue).length,od=(SZ.iss||[]).filter(function(i){return overdue(i)&&mineIssue(i)}).length;
  b.innerHTML="📅 Задание на смену"+(n?' <span style="background:'+(od?"var(--red)":"var(--amber)")+';color:#fff;border-radius:9px;padding:0 6px;font-size:11px">⚠ '+n+"</span>":"");
}
var _szBadgeAt=0;
window.szBadgeRefresh=async function(){
  if(!window.szCan()||Date.now()-_szBadgeAt<120000)return;_szBadgeAt=Date.now();
  try{SZ.iss=await sbFetch("erp_shift_issues","select=*&status=in.(open,taken)&order=opened_at")||[]}catch(e){SZ.iss=[]}
  badge();
};
(function(){function hook(){var o=window.renderProdWorksheet;if(typeof o==="function"&&!o._szb){var w=function(){var r=o.apply(this,arguments);try{badge();szBadgeRefresh()}catch(e){}return r};w._szb=1;window.renderProdWorksheet=w}}
 hook();if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",hook);})();
function shell(){
  var m=document.getElementById("szModal");if(m)return m;
  m=document.createElement("div");m.className="modal-overlay";m.id="szModal";
  m.innerHTML='<div class="modal" style="max-width:1100px;width:97vw"><div class="modal-header"><div class="modal-title">📅 Задание на смену</div><button class="modal-close" onclick="closeModal(\'szModal\')">✕</button></div><div class="modal-body" id="sz-body" style="max-height:calc(100vh - 140px);overflow:auto"></div></div>';
  document.body.appendChild(m);return m;
}
window.szOpen=async function(){
  if(!window.szCan()){alert("Задание на смену ведут начальник производства, начальники участков, бригадиры и директор.");return}
  shell();SZ.pick=null;if(SZ.user!==me()){SZ.user=me();SZ.site="";SZ.view="tasks";SZ.date="";SZ.rows=[];SZ.iss=[]}if(!SZ.date)SZ.date=today();
  if(KTO_LOGINS.indexOf(me())>=0&&!canAll()&&!mySite())SZ.view="issues";
  if(SZ.site===""&&!canAll())SZ.site=mySite()||"";
  showModal("szModal");render();
  try{if(!_pt.loaded&&typeof ptLoad==="function")await ptLoad()}catch(e){}
  try{if(typeof pwbMakersLoad==="function")await pwbMakersLoad()}catch(e){}
  try{if(typeof _wsLoaded!=="undefined"&&!_wsLoaded&&typeof wsLoadWorkshops==="function")await wsLoadWorkshops()}catch(e){}
  if(SZ.site===""&&!canAll())SZ.site=mySite()||"";
  load();
};
window.szSet=function(k,v){SZ[k]=v;SZ.pick=null;load()};
window.szView=function(v){SZ.view=v;SZ.pick=null;render()};

function head(){
  var opt=(canAll()||!mySite()?'<option value="">Все участки (сводка)</option>':"")+sites().map(function(s){return'<option value="'+E(s.code)+'"'+(s.code===SZ.site?" selected":"")+">"+E(siteName(s.code))+"</option>"}).join("");
  var ed=canEdit(SZ.site);
  var nSel=typeof pwbSelected!=="undefined"&&pwbSelected?pwbSelected.size:0;
  return'<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">'+
    '<input type="date" value="'+E(SZ.date)+'" onchange="szSet(\'date\',this.value)" style="font-size:13px;width:auto">'+
    '<select onchange="szSet(\'site\',this.value)" style="font-size:13px;width:auto">'+opt+"</select>"+
    (SZ.site&&ed?'<button class="btn btn-primary btn-sm" onclick="szPick()">+ Подобрать работу</button>'+(nSel?'<button class="btn btn-ghost btn-sm" onclick="szPick(true)" title="Позиции, отмеченные галочкой в Рабочем листе">+ Из отмеченных ('+nSel+")</button>":"")+'<button class="btn btn-ghost btn-sm" onclick="szAccept()" title="Начальник участка подтверждает, что принял задание на день">✅ Принять задание</button>':"")+
    (SZ.site?'<button class="btn btn-ghost btn-sm" onclick="szPrint()">🖨 Печать</button><button class="btn btn-ghost btn-sm" onclick="szBoard()" title="Табло участка на весь экран: для телевизора в цеху и 5-минутной планёрки">📺 Табло</button>':"")+
    (SZ.view==="metrics"?"":'<button class="btn btn-ghost btn-sm" onclick="szMetrics()" title="Выполнение в срок, простои, проблемы, брак по участкам">📊 Метрики</button>')+
    (SZ.view!=="pf"?'<button class="btn btn-ghost btn-sm" onclick="szPf()" title="Полуфабрикаты между участками: передал на склад ПФ, взял в работу, запас с минимумом">📦 Склад ПФ</button>':"")+
    (SZ.site&&SZ.view!=="skills"?'<button class="btn btn-ghost btn-sm" onclick="szSkills()" title="Кто какие операции участка умеет; узкие места">🎓 Навыки</button>':"")+
    (function(){var n=(SZ.iss||[]).filter(function(i){return SZ.site?i.site===SZ.site||(i.route==="kto"&&KTO_LOGINS.indexOf(me())>=0):true}).length,od=(SZ.iss||[]).filter(overdue).length;
      return SZ.view!=="tasks"?'<button class="btn btn-ghost btn-sm" onclick="szView(\'tasks\')">← К заданию</button>':'<button class="btn btn-ghost btn-sm" onclick="szView(\'issues\')" title="Сигналы о проблемах: кто открыл, кому, сколько ждут">⚠ Проблемы'+(n?' <b style="color:'+(od?"var(--red)":"var(--amber)")+'">'+n+"</b>":"")+"</button>"})()+
    '<button class="btn btn-ghost btn-sm" onclick="szReload()">🔄 Обновить</button>'+
    '<button class="btn btn-ghost btn-sm" style="margin-left:auto" onclick="var h=document.getElementById(\'sz-help\');h.style.display=h.style.display===\'none\'?\'\':\'none\'">❓ Как это работает</button></div>'+
    '<div id="sz-help" style="display:none;font-size:12px;color:var(--text2);background:var(--bg3);border-radius:8px;padding:10px 12px;margin-bottom:10px;line-height:1.5">'+
    "<b>1.</b> Начальник участка выбирает участок и день и нажимает «+ Подобрать работу»: ERP показывает позиции, у которых на этом участке есть незавершённый этап, сначала самые срочные. Отметьте нужные, выберите исполнителя или бригаду и нажмите «Добавить в задание».<br>"+
    "<b>2.</b> «✅ Принять задание» — начальник участка подтверждает, что задание на день принято. Дархан видит это в сводке.<br>"+
    "<b>3.</b> Работник видит задание в Личном кабинете (вход по коду) и сам нажимает «▶ Начал», «⏸ Пауза» (с причиной), «✅ Закончил». У кого нет телефона, за него отмечает бригадир здесь.<br>"+
    "<b>4.</b> Начальник участка проверяет работу и нажимает «✔ Подтвердить»: этап завершается в Рабочем листе как обычно и попадает в журнал выработки или в расчёт бригады. Если работа не принята — «↩ Вернуть» с причиной.<br>"+
    "<b>⚠ Проблема.</b> Пауза (в кабинете или здесь) сама открывает сигнал: нет материала — начальнику участка и снабжению, вопрос по чертежу — в К.Т.О., остальное — начальнику участка. Тот, кто взялся, нажимает «Взял», потом «Решено». Если за "+escH()+" ч никто не взял — сигнал красный и виден Дархану. «Продолжил» или «Закончил» закрывают сигнал сами. Брак можно сразу записать в «Брак и возвраты».<br>"+
    "<b>📺 Табло</b> — задание участка на весь экран (паузы, в работе, не начато, готово, принято и позиции, которые горят по сроку, но не в задании), обновляется каждую минуту. <b>📊 Метрики</b> — по участкам за вчера / 7 / 30 дней: выполнение в срок, часы простоя и причины, проблемы и время ответа, брак, возвраты.<br>"+
    "<b>📦 Склад ПФ</b> — каркасы и другие полуфабрикаты между участками. Когда этапы до склада ПФ закончены, участок-поставщик нажимает «📥 Передал на склад», участок-потребитель — «📤 Взял в работу»; видно, что сколько дней лежит и когда отгрузка. Для частых ПФ (ножки, царги, фасады) Дархан задаёт минимум и максимум запаса: если остаток ниже минимума, участку-поставщику в задании на смену появляется красный сигнал «нужно сделать».<br>"+
    "<b>🎓 Навыки</b> — кто какие операции участка умеет (🟡 учится, 🟢 умеет, ⭐ может учить). Ставит начальник участка, утверждает Дархан. Красный столбец — узкое место: операцию умеет один человек или никто. При подборе работы умеющие стоят первыми.<br>"+
    "Деньги начисляются как раньше: при проведении журнала или закрытии расчёта бригады. Незакрытые задания прошлых дней (за 7 дней) показываются вместе с сегодняшними.</div>";
}
function summary(){
  var by={};sites().forEach(function(s){by[s.code]={n:0,planned:0,started:0,paused:0,finished:0,confirmed:0,acc:0,reasons:[]}});
  SZ.rows.forEach(function(t){if(t.status==="cancelled")return;var b=by[t.site]||(by[t.site]={n:0,planned:0,started:0,paused:0,finished:0,confirmed:0,acc:0,reasons:[]});b.n++;b[t.status]=(b[t.status]||0)+1;if(t.accepted_at)b.acc++;if(t.status==="paused"&&t.pause_reason)b.reasons.push(t.pause_reason)});
  var c='style="text-align:center"';
  return pfLowBanner("")+'<table class="tbl" style="width:100%;font-size:13px"><thead><tr><th>Участок</th><th '+c+'>Заданий</th><th '+c+'>Принято нач. участка</th><th '+c+'>Не начато</th><th '+c+'>В работе</th><th '+c+'>Пауза</th><th '+c+'>Ждёт проверки</th><th '+c+'>Принято</th><th '+c+'>⚠ Проблемы</th></tr></thead><tbody>'+
    Object.keys(by).sort().map(function(code){var b=by[code];return'<tr style="cursor:pointer" onclick="szSet(\'site\',\''+E(code)+'\')"><td><b>'+E(siteName(code))+"</b></td><td "+c+">"+(b.n||"—")+"</td><td "+c+">"+(b.n?(b.acc===b.n?'<span style="color:var(--green)">✓</span>':b.acc+" из "+b.n):"—")+"</td><td "+c+">"+(b.planned||"")+"</td><td "+c+">"+(b.started||"")+"</td><td "+c+' title="'+E(b.reasons.join("; "))+'">'+(b.paused?'<span style="color:var(--amber)">'+b.paused+"</span>"+(b.reasons.length?' <span style="font-size:11px;color:var(--text3)">'+E(b.reasons.slice(0,2).join("; "))+"</span>":""):"")+"</td><td "+c+">"+(b.finished?'<span style="color:var(--amber)">'+b.finished+"</span>":"")+"</td><td "+c+">"+(b.confirmed?'<span style="color:var(--green)">'+b.confirmed+"</span>":"")+"</td><td "+c+">"+(function(){var l=(SZ.iss||[]).filter(function(i){return i.site===code}),od=l.filter(overdue).length;return l.length?'<span style="color:'+(od?"var(--red)":"var(--amber)")+'">'+l.length+(od?" ("+od+" без ответа &gt; "+escH()+" ч)":"")+"</span>":""})()+"</td></tr>"}).join("")+
    '</tbody></table><div style="font-size:12px;color:var(--text3);margin-top:8px">Нажмите на участок, чтобы открыть его задание. <a href="#" onclick="szMetrics(1);return false">📊 Утренняя сводка за вчера</a></div>';
}
function statusCell(t){
  var s='<span style="color:'+(STC[t.status]||"")+';font-weight:600">'+E(ST[t.status]||t.status)+"</span>";
  if(t.status==="paused"&&t.pause_reason)s+='<div style="font-size:11px;color:var(--amber)">'+E(t.pause_reason)+"</div>";
  var tm=[];if(t.started_at)tm.push("начал "+hm(t.started_at));if(t.finished_at)tm.push("закончил "+hm(t.finished_at));if(t.confirmed_at)tm.push("✔ "+E(t.confirmed_by||"")+" "+hm(t.confirmed_at));
  if(tm.length)s+='<div style="font-size:11px;color:var(--text3)">'+tm.join(" · ")+"</div>";
  var li=(SZ.issByTask[t.id]||[]).filter(function(i){return i.status!=="resolved"}).pop();
  if(li)s+='<div style="font-size:11px;color:'+(overdue(li)?"var(--red)":"var(--amber)")+'">⚠ '+(li.status==="taken"?"взял "+E(li.taken_by||""):"сигнал "+E(IR[li.route]||"")+", ждёт "+ageTxt(ageMin(li.opened_at)))+"</div>";
  return s;
}
function actions(t){
  if(!canMark(t))return"";var ed=canEdit(t.site),b=function(k,l,title,st){return'<button class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 8px;'+(st||"")+'" title="'+E(title)+'" onclick="szMark('+t.id+",'"+k+"')\">"+l+"</button>"},h="";
  if(t.status==="planned"){h+=b("start","▶ Начал","Отметить за работника: начал");if(ed)h+=b("cancel","✕","Отменить задание","color:var(--red)")}
  if(t.status==="started"){h+=b("pause","⏸","Пауза (за работника)");h+=b("finish","✅ Готово","Закончил (за работника)")}
  if(t.status==="paused"){h+=b("resume","▶","Продолжил (за работника)");h+=b("finish","✅ Готово","Закончил (за работника)")}
  if(ed&&["started","paused","finished"].indexOf(t.status)>=0)h+='<button class="btn btn-primary btn-sm" style="font-size:11px;padding:3px 8px" title="Проверил: этап завершается в Рабочем листе и идёт в журнал выработки или расчёт бригады" onclick="szConfirm('+t.id+')">✔ Подтвердить</button>';
  if(ed&&t.status==="finished")h+=b("return","↩ Вернуть","Работа не принята: вернуть на доработку с причиной");
  return'<div style="display:flex;gap:4px;flex-wrap:wrap">'+h+"</div>";
}
function table(){
  var list=SZ.rows.filter(function(t){return t.status!=="cancelled"||!t._old});
  if(!list.length)return pfLowBanner(SZ.site)+'<div style="padding:18px;text-align:center;color:var(--text3)">На этот день заданий нет.'+(canEdit(SZ.site)?" Нажмите «+ Подобрать работу».":"")+"</div>";
  var acc=list.filter(function(t){return t.accepted_at&&!t._old}),tot=list.filter(function(t){return!t._old&&t.status!=="cancelled"}).length;
  var top=pfLowBanner(SZ.site)+'<div style="font-size:12px;color:var(--text3);margin-bottom:6px">'+(tot?(acc.length===tot?'<span style="color:var(--green)">✓ Задание принято</span>'+(acc[0]?" · "+E(acc[0].accepted_by||"")+" "+hm(acc[0].accepted_at):""):"Принято начальником участка: "+acc.length+" из "+tot):"")+"</div>";
  return top+'<table class="tbl" style="width:100%;font-size:12px"><thead><tr><th>Заказ · позиция</th><th>Этап</th><th>Исполнитель</th><th>Статус</th><th></th></tr></thead><tbody>'+
    list.map(function(t){return'<tr'+(t.status==="cancelled"?' style="opacity:.5"':"")+'><td><b>'+E(t.order_num)+"</b> · №"+(t.item_idx+1)+" "+E(t.item_name||"")+(t._old?'<div style="font-size:11px;color:var(--amber)">задание с '+dm(t.task_date)+"</div>":"")+(t.plan_note?'<div style="font-size:11px;color:var(--text3)">'+E(t.plan_note)+"</div>":"")+"</td><td>"+E(t.stage)+"</td><td>"+E(execText(t))+"</td><td>"+statusCell(t)+"</td><td>"+actions(t)+"</td></tr>"}).join("")+"</tbody></table>";
}
function render(){
  var box=document.getElementById("sz-body");if(!box)return;
  var h=head();
  if(SZ.err)h+='<div style="padding:16px;color:var(--amber)">'+E(SZ.err)+"</div>";
  else if(SZ.loading)h+='<div style="padding:16px;color:var(--text3)">⏳ Загрузка…</div>';
  else if(SZ.pick)h+=pickView();
  else if(SZ.view==="issues")h+=issuesView();
  else if(SZ.view==="metrics")h+=metricsView();
  else if(SZ.view==="skills")h+=skillsView();
  else if(SZ.view==="pf")h+=pfView();
  else h+=SZ.site?table():summary();
  box.innerHTML=h;
}

/* ---------- 📺 Табло участка и 📊 Метрики (этап 3) ---------- */
function kindOfReason(p){p=String(p||"");if(/материал|клея|краски|фурнитур/i.test(p))return"material";if(/чертеж|чертёж|размер|к\.т\.о/i.test(p))return"drawing";if(/брак/i.test(p))return"defect";if(/оборудован|станок|сломан/i.test(p))return"equipment";if(/людей|человек|не хватает/i.test(p))return"people";if(/жду|ждем|ждём|участок/i.test(p))return"wait";return"other"}
function hrs(ms){var h=ms/3600000;return h<0.05?"0":h<10?h.toFixed(1).replace(".",","):String(Math.round(h))}
var _szBoardT=null;
function hotRows(code,skip){
  var out=[];
  allRows().forEach(function(r){
    if(typeof pwbIsDone==="function"&&pwbIsDone(r))return;
    var so=stagesOf(r),here=so.list.filter(function(s){return stageAtSite(s,code)});if(!here.length)return;
    if(skip[r.orderNum+"|"+r.itemIdx])return;
    var dl=typeof pwbDaysLeft==="function"?pwbDaysLeft(r):null;if(dl==null||dl>2)return;
    out.push({r:r,dl:dl,stage:here[0].stage});
  });
  return out.sort(function(a,b){return a.dl-b.dl});
}
function boardHtml(){
  var code=SZ.site,list=SZ.rows.filter(function(t){return t.status!=="cancelled"});
  var col=function(title,color,items,fn){return'<div style="flex:1;min-width:220px;background:var(--bg2);border:2px solid '+color+';border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px"><div style="font-size:22px;font-weight:700;color:'+color+'">'+title+" · "+items.length+"</div>"+items.map(fn).join("")+"</div>"};
  var card=function(t,extra){return'<div style="background:var(--bg3);border-radius:8px;padding:8px 10px"><div style="font-size:18px;font-weight:700">'+E(t.order_num)+" · №"+(t.item_idx+1)+" "+E(t.item_name||"")+'</div><div style="font-size:16px">'+E(t.stage)+'</div><div style="font-size:15px;color:var(--text2)">'+E(execText(t))+"</div>"+(extra||"")+"</div>"};
  var by=function(st){return list.filter(function(t){return st.indexOf(t.status)>=0})};
  var skip={};list.forEach(function(t){skip[t.order_num+"|"+t.item_idx]=1});
  var hot=hotRows(code,skip).slice(0,8);
  var iss=(SZ.iss||[]).filter(function(i){return i.site===code});
  var now=new Date();
  return'<div style="display:flex;align-items:center;gap:16px;margin-bottom:12px"><div style="font-size:28px;font-weight:800">📺 '+E(siteName(code))+'</div><div style="font-size:22px;color:var(--text2)">'+dm(SZ.date)+" · "+String(now.getHours()).padStart(2,"0")+":"+String(now.getMinutes()).padStart(2,"0")+"</div>"+(iss.length?'<div style="font-size:22px;font-weight:700;color:'+(iss.some(overdue)?"var(--red)":"var(--amber)")+'">⚠ Проблем: '+iss.length+"</div>":"")+'<button class="btn btn-ghost" style="margin-left:auto;font-size:16px" onclick="szBoardClose()">✕ Закрыть</button></div>'+
    '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">'+
    col("⏸ Пауза","var(--red)",by(["paused"]),function(t){var li=(SZ.issByTask[t.id]||[]).filter(function(i){return i.status!=="resolved"}).pop();var since=li?li.opened_at:t.updated_at;return card(t,'<div style="font-size:16px;color:var(--red);font-weight:600">'+E(t.pause_reason||"")+(since?" · "+ageTxt(ageMin(since)):"")+(li&&li.status==="taken"?" · взял "+E(li.taken_by||""):"")+"</div>")})+
    col("▶ В работе","var(--accent)",by(["started"]),function(t){return card(t,t.started_at?'<div style="font-size:14px;color:var(--text3)">с '+hm(t.started_at)+"</div>":"")})+
    col("⏳ Не начато","var(--text3)",by(["planned"]),function(t){return card(t,t._old?'<div style="font-size:14px;color:var(--amber)">с '+dm(t.task_date)+"</div>":"")})+
    col("✅ Готово, ждёт проверки","var(--amber)",by(["finished"]),function(t){return card(t)})+
    col("✔ Принято","var(--green)",by(["confirmed"]),function(t){return card(t)})+
    "</div>"+
    (hot.length?'<div style="margin-top:14px;background:var(--bg2);border:2px solid var(--red);border-radius:12px;padding:10px"><div style="font-size:20px;font-weight:700;color:var(--red)">🔥 Горят по сроку, а в задании их нет</div>'+hot.map(function(h){return'<div style="font-size:16px;padding:3px 0">'+E(h.r.orderNum)+" · №"+(h.r.itemIdx+1)+" "+E(h.r.item.name)+" — "+E(h.stage)+' · <b style="color:var(--red)">'+(h.dl<0?"опоздание "+(-h.dl)+" дн.":h.dl===0?"отгрузка сегодня":"до отгрузки "+h.dl+" дн.")+"</b></div>"}).join("")+"</div>":"")+
    '<div style="font-size:13px;color:var(--text3);margin-top:10px">Обновляется каждую минуту. Разбирайте на планёрке только паузы, «горит» и проблемы.</div>';
}
window.szBoard=function(){
  if(!SZ.site){alert("Выберите участок.");return}
  SZ.date=today();
  var b=document.getElementById("szBoard");
  if(!b){b=document.createElement("div");b.id="szBoard";b.style.cssText="position:fixed;inset:0;z-index:10050;background:var(--bg);color:var(--text);overflow:auto;padding:16px";document.body.appendChild(b);document.addEventListener("keydown",function(e){if(e.key==="Escape"&&document.getElementById("szBoard"))szBoardClose()})}
  b.innerHTML='<div style="font-size:20px;padding:20px">⏳ Загрузка…</div>';
  load().then(function(){var x=document.getElementById("szBoard");if(x)x.innerHTML=boardHtml()});
  clearInterval(_szBoardT);_szBoardT=setInterval(function(){if(!document.getElementById("szBoard")){clearInterval(_szBoardT);return}SZ.date=today();load().then(function(){var x=document.getElementById("szBoard");if(x)x.innerHTML=boardHtml()})},60000);
};
window.szBoardClose=function(){clearInterval(_szBoardT);var b=document.getElementById("szBoard");if(b)b.remove();render()};

/* метрики */
SZ.mDays=SZ.mDays||7;SZ.m=null;
async function loadMetrics(){
  var to=today(),from=SZ.mDays===1?addDays(to,-1):addDays(to,-(SZ.mDays-1)),till=SZ.mDays===1?addDays(to,-1):to;
  SZ.m={loading:true,from:from,till:till};render();
  try{
    var tasks=await sbFetch("erp_shift_tasks","select=*&task_date=gte."+from+"&task_date=lte."+till+"&order=id")||[];
    var ids=tasks.map(function(t){return t.id}),marks=[];
    for(var i=0;i<ids.length;i+=150){var part=await sbFetch("erp_shift_marks","select=task_id,kind,reason,at&task_id=in.("+ids.slice(i,i+150).join(",")+")&order=at")||[];marks=marks.concat(part)}
    var iss=await sbFetch("erp_shift_issues","select=*&opened_at=gte."+from+"T00:00:00%2B05:00&order=opened_at")||[];
    SZ.m={loading:false,from:from,till:till,tasks:tasks,marks:marks,iss:iss};
  }catch(e){SZ.m={loading:false,err:/404|PGRST205/i.test(String(e&&e.message||e))?"Задание на смену ещё не включено в базе.":String(e&&e.message||e)}}
  render();
}
window.szMetrics=function(days){if(days)SZ.mDays=days;SZ.view="metrics";SZ.pick=null;loadMetrics()};
function calcMetrics(){
  var M=SZ.m,td=today(),S={},R={},tot={pause:0};
  var site=function(c){return S[c]||(S[c]={n:0,done:0,due:0,ontime:0,pause:0,ret:0,iss:0,od:0,resp:[],defect:0,reasons:{}})};
  sites().forEach(function(s){site(s.code)});
  var byT={};(M.marks||[]).forEach(function(m){(byT[m.task_id]=byT[m.task_id]||[]).push(m)});
  (M.tasks||[]).forEach(function(t){if(t.status==="cancelled")return;var s=site(t.site);s.n++;
    var done=t.status==="finished"||t.status==="confirmed",fd=locIso(t.finished_at||t.confirmed_at);
    if(done)s.done++;
    if(t.task_date<td||done){s.due++;if(done&&fd&&fd<=t.task_date)s.ontime++}
    var ms=byT[t.id]||[],ps=null,pr="";
    ms.forEach(function(m){if(m.kind==="pause"){ps=new Date(m.at).getTime();pr=m.reason}else if(ps&&["resume","finish","confirm","cancel"].indexOf(m.kind)>=0){var d=new Date(m.at).getTime()-ps;s.pause+=d;var k=kindOfReason(pr);s.reasons[k]=(s.reasons[k]||0)+d;R[k]=(R[k]||0)+d;tot.pause+=d;ps=null}if(m.kind==="return")s.ret++});
    if(ps){var d2=Math.max(0,Date.now()-ps);s.pause+=d2;var k2=kindOfReason(pr);s.reasons[k2]=(s.reasons[k2]||0)+d2;R[k2]=(R[k2]||0)+d2;tot.pause+=d2}
  });
  (M.iss||[]).forEach(function(i){var s=site(i.site);s.iss++;if(i.kind==="defect")s.defect++;var end=i.taken_at||i.resolved_at;if(end)s.resp.push((new Date(end)-new Date(i.opened_at))/60000);if((end?(new Date(end)-new Date(i.opened_at))/60000:ageMin(i.opened_at))>=escH()*60)s.od++});
  return{S:S,R:R,tot:tot};
}
function median(a){if(!a.length)return null;a=a.slice().sort(function(x,y){return x-y});var m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2}
function metricsView(){
  var M=SZ.m;if(!M||M.loading)return'<div style="padding:16px;color:var(--text3)">⏳ Считаю…</div>';
  if(M.err)return'<div style="padding:16px;color:var(--amber)">'+E(M.err)+"</div>";
  var r=calcMetrics(),c='style="text-align:center"';
  var btn=function(d,l){return'<button class="btn btn-'+(SZ.mDays===d?"primary":"ghost")+' btn-sm" onclick="szMetrics('+d+')">'+l+"</button>"};
  var pct=function(a,b){return b?Math.round(a*100/b)+"%":"—"};
  var h='<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><b>📊 Метрики участков</b> '+btn(1,"Вчера")+btn(7,"7 дней")+btn(30,"30 дней")+'<span style="font-size:12px;color:var(--text3);margin-left:8px">'+dm(M.from)+(M.till!==M.from?" – "+dm(M.till):"")+"</span></div>";
  h+='<table class="tbl" style="width:100%;font-size:13px"><thead><tr><th>Участок</th><th '+c+'>Заданий</th><th '+c+'>Сделано</th><th '+c+' title="Закончено в тот же день, на который было задание (из заданий, срок которых прошёл или уже сделанных)">В срок</th><th '+c+'>Простой, ч</th><th>Главная причина простоя</th><th '+c+'>Проблем</th><th '+c+' title="Сколько в среднем ждали, пока кто-то возьмёт проблему">Ответ, мин</th><th '+c+'>Без ответа &gt; '+escH()+' ч</th><th '+c+'>Брак</th><th '+c+'>Возвраты</th></tr></thead><tbody>'+
    Object.keys(r.S).sort().map(function(code){var s=r.S[code],top=Object.keys(s.reasons).sort(function(a,b){return s.reasons[b]-s.reasons[a]})[0],md=median(s.resp);
      return'<tr><td><b>'+E(siteName(code))+"</b></td><td "+c+">"+(s.n||"—")+"</td><td "+c+">"+(s.done||"")+"</td><td "+c+">"+(s.due?'<b style="color:'+(s.ontime/s.due>=0.8?"var(--green)":s.ontime/s.due>=0.5?"var(--amber)":"var(--red)")+'">'+pct(s.ontime,s.due)+"</b>":"—")+"</td><td "+c+">"+(s.pause?hrs(s.pause):"")+"</td><td>"+(top?E(IK[top]||top)+" ("+hrs(s.reasons[top])+" ч)":"")+"</td><td "+c+">"+(s.iss||"")+"</td><td "+c+">"+(md!=null?Math.round(md):"")+"</td><td "+c+">"+(s.od?'<span style="color:var(--red)">'+s.od+"</span>":"")+"</td><td "+c+">"+(s.defect||"")+"</td><td "+c+">"+(s.ret||"")+"</td></tr>"}).join("")+"</tbody></table>";
  var ks=Object.keys(r.R).sort(function(a,b){return r.R[b]-r.R[a]});
  if(ks.length)h+='<div style="margin-top:12px"><b>Причины простоев, все участки</b> · всего '+hrs(r.tot.pause)+' ч'+ks.map(function(k){var w=Math.round(r.R[k]*100/r.tot.pause);return'<div style="display:flex;align-items:center;gap:8px;font-size:13px;margin-top:4px"><span style="width:190px">'+E(IK[k]||k)+'</span><span style="flex:0 0 '+Math.max(2,w*3)+'px;height:12px;background:var(--amber);border-radius:3px"></span><span>'+hrs(r.R[k])+" ч · "+w+"%</span></div>"}).join("")+"</div>";
  h+='<div style="font-size:12px;color:var(--text3);margin-top:10px">Считается по отметкам в задании на смену: простой — время от «Пауза» до «Продолжил» или «Закончил». Пока отметок мало, цифры будут неполными.</div>';
  return h;
}


/* ---------- 🎓 Матрица навыков (этап 4) ---------- */
var LV=["—","учится","умеет","может учить"],LVI=["·","🟡","🟢","⭐"];
SZ.skills=SZ.skills||[];SZ.skErr="";
function opKey(o){return String(o||"").trim().toLowerCase()}
function skillOf(person,op){var k=key(person),o=opKey(op);return(SZ.skills||[]).find(function(s){return s.person_key===k&&opKey(s.operation)===o})||null}
async function loadSkills(){SZ.skErr="";try{SZ.skills=await sbFetch("erp_skills","select=*&order=person")||[]}catch(e){SZ.skills=[];SZ.skErr=/404|PGRST205|erp_skills/i.test(String(e&&e.message||e))?"Матрица навыков ещё не включена в базе.":String(e&&e.message||e)}}
function siteOps(code){var out=[];try{(_pt.stages||[]).forEach(function(s){if(s.site!==code)return;if(typeof ptStageIsWork==="function"&&!ptStageIsWork(s))return;var op=s.erp_operation||s.name;if(op&&out.indexOf(op)<0)out.push(op)})}catch(e){}return out}
function historyCounts(){
  var H={},bm={};((_pwbMk&&_pwbMk.brigades)||[]).forEach(function(b){bm[String(b.id)]=b.members||[]});
  Object.keys(prodProgress||{}).forEach(function(k){((prodProgress[k]||{}).stages||[]).forEach(function(s){if(!s.posted||!s.stage)return;var o=opKey(s.stage);
    var names=(s.assignees||[]).map(function(a){return a.name});if(s.brigade&&bm[String(s.brigade)])names=names.concat(bm[String(s.brigade)]);
    names.forEach(function(n){var kk=key(n)+"|"+o;H[kk]=(H[kk]||0)+1})})});
  return H;
}
function skillPeople(code){var out=peopleOfSite(code).slice();siteBrigades(code).forEach(function(b){(b.members||[]).forEach(function(m){if(!out.some(function(x){return key(x)===key(m)}))out.push(m)})});
  (SZ.skills||[]).filter(function(s){return s.site===code}).forEach(function(s){if(!out.some(function(x){return key(x)===s.person_key}))out.push(s.person)});
  return out.sort(function(a,b){return a.localeCompare(b,"ru")})}
function canApprove(){return["darhan","director"].indexOf(me())>=0}
function skillsView(){
  if(SZ.skErr)return'<div style="padding:16px;color:var(--amber)">'+E(SZ.skErr)+"</div>";
  var code=SZ.site;if(!code)return'<div style="padding:16px;color:var(--text3)">Выберите участок.</div>';
  var ops=siteOps(code),ppl=skillPeople(code),H=historyCounts(),ed=canEdit(code);
  if(!ops.length)return'<div style="padding:16px;color:var(--text3)">У участка нет операций в справочнике технологий.</div>';
  var unap=(SZ.skills||[]).filter(function(s){return s.site===code&&!s.approved_at}).length;
  var hist=0;ppl.forEach(function(p){ops.forEach(function(o){if(!skillOf(p,o)&&(H[key(p)+"|"+opKey(o)]||0)>=3)hist++})});
  var h='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>🎓 Навыки · '+E(siteName(code))+'</b>'+
    (ed&&hist?'<button class="btn btn-ghost btn-sm" onclick="szSkillHistory()" title="Поставить «умеет» тем, кто делал эту операцию 3 раза и больше, если у них ещё нет отметки">📜 Заполнить по истории ('+hist+")</button>":"")+
    (canApprove()&&unap?'<button class="btn btn-primary btn-sm" onclick="szSkillApproveAll()">✔ Утвердить все ('+unap+")</button>":"")+
    '<span style="font-size:12px;color:var(--text3)">Нажмите на клетку, чтобы поменять: — → 🟡 учится → 🟢 умеет → ⭐ может учить. Пунктир — ещё не утверждено начальником производства. Мелкая цифра — сколько раз делал по Рабочему листу.</span></div>';
  h+='<div style="overflow:auto"><table class="tbl" style="font-size:12px;border-collapse:collapse"><thead><tr><th style="position:sticky;left:0;background:var(--bg2)">Работник</th>'+
    ops.map(function(o){var n=ppl.filter(function(p){var s=skillOf(p,o);return s&&s.level>=2}).length;var bn=n<=1;
      return'<th style="text-align:center;min-width:86px;'+(bn?"color:var(--red)":"")+'" title="'+E(bn?"Узкое место: умеет не больше одного человека":"Умеют: "+n)+'">'+E(o)+'<div style="font-weight:400;font-size:11px">'+(bn?"⚠ умеет "+n:"умеют "+n)+"</div></th>"}).join("")+"</tr></thead><tbody>"+
    ppl.map(function(p){return'<tr><td style="position:sticky;left:0;background:var(--bg2);white-space:nowrap">'+E(p)+"</td>"+ops.map(function(o,oi){var s=skillOf(p,o),c=H[key(p)+"|"+opKey(o)]||0,lv=s?s.level:0;
      return'<td style="text-align:center;'+(ed?"cursor:pointer;":"")+(s&&!s.approved_at?"outline:1px dashed var(--amber);outline-offset:-3px;":"")+'" title="'+E(LV[lv]+(s?" · поставил "+(s.set_by||"")+(s.approved_at?" · утвердил "+(s.approved_by||""):" · не утверждено"):"")+(c?" · делал "+c+" раз":""))+'"'+(ed?' onclick="szSkillCycle(\''+E(p).replace(/'/g,"\\'")+'\','+oi+')"':"")+'><span style="font-size:15px">'+LVI[lv]+"</span>"+(c?'<div style="font-size:10px;color:var(--text3)">'+c+"</div>":"")+"</td>"}).join("")+"</tr>"}).join("")+
    "</tbody></table></div>";
  if(!ppl.length)h+='<div style="padding:12px;color:var(--text3)">На участке нет людей: добавьте их в цех в разделе «Цеха и участники» или в бригаду участка.</div>';
  return h;
}
async function saveSkill(person,op,level,source){
  var s=skillOf(person,op),body;
  if(s){var r=await fetch(SUPABASE_URL+"/rest/v1/erp_skills?id=eq."+s.id,{method:"PATCH",headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:JSON.stringify({level:level})});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}var rr=JSON.parse(t||"[]");if(Array.isArray(rr)&&!rr.length)throw new Error("база не приняла изменение");Object.assign(s,rr[0]||{level:level});return}
  var row=await sbInsert("erp_skills",{person:person,operation:op,site:SZ.site,level:level,source:source||"manual"});if(row)SZ.skills.push(row);
}
window.szSkillCycle=async function(person,oi){
  if(SZ.busy)return;var op=siteOps(SZ.site)[oi];if(!op)return;var s=skillOf(person,op),lv=s?(s.level+1)%4:1;
  SZ.busy=true;try{await saveSkill(person,op,lv)}catch(e){alert("Не удалось сохранить: "+e.message)}SZ.busy=false;render();
};
window.szSkillHistory=async function(){
  var code=SZ.site,ops=siteOps(code),H=historyCounts(),todo=[];
  skillPeople(code).forEach(function(p){ops.forEach(function(o){if(!skillOf(p,o)&&(H[key(p)+"|"+opKey(o)]||0)>=3)todo.push([p,o])})});
  if(!todo.length||!confirm("Поставить «умеет» по истории: "+todo.length+" отметок. "+(canApprove()?"Они сразу будут утверждены.":"Их потом утвердит начальник производства.")+" Продолжить?"))return;
  SZ.busy=true;var fail=0;for(var i=0;i<todo.length;i++){try{await saveSkill(todo[i][0],todo[i][1],2,"history")}catch(e){fail++}}SZ.busy=false;
  if(fail)alert("Не сохранилось: "+fail);render();
};
window.szSkillApproveAll=async function(){
  var list=(SZ.skills||[]).filter(function(s){return s.site===SZ.site&&!s.approved_at});if(!list.length)return;
  if(!confirm("Утвердить навыки участка: "+list.length+"?"))return;
  SZ.busy=true;try{var r=await fetch(SUPABASE_URL+"/rest/v1/erp_skills?id=in.("+list.map(function(s){return s.id}).join(",")+")",{method:"PATCH",headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:JSON.stringify({approved_at:new Date().toISOString()})});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}JSON.parse(t||"[]").forEach(function(x){var s=SZ.skills.find(function(y){return y.id===x.id});if(s)Object.assign(s,x)})}catch(e){alert("Не удалось: "+e.message)}SZ.busy=false;render();
};
window.szSkills=async function(){SZ.view="skills";SZ.pick=null;await loadSkills();render()};
function skillTag(person,stage){if(!stage)return"";var s=skillOf(person,stage);return s&&s.level?" · "+(s.level===3?"⭐":s.level===2?"умеет":"учится"):""}


/* ---------- 📦 Склад ПФ: канбан полуфабрикатов (этап 6) ---------- */
SZ.pf={items:[],moves:[],err:"",loaded:false};
async function loadPf(){
  try{var it=await sbFetch("erp_pf_items","select=*&order=name")||[];
    var mv=await sbFetch("erp_pf_moves","select=*&cancelled_at=is.null&order=id")||[];
    var last=await sbFetch("erp_pf_moves","select=*&order=id.desc&limit=60")||[];
    SZ.pf={items:it,moves:mv,last:last,err:"",loaded:true}}
  catch(e){SZ.pf={items:[],moves:[],last:[],loaded:true,err:/404|PGRST205|erp_pf_/i.test(String(e&&e.message||e))?"Склад ПФ ещё не включён в базе.":String(e&&e.message||e)}}
}
function pfSigned(m){return m.kind==="in"?+m.qty:m.kind==="out"?-m.qty:+m.qty}
function pfStock(id){return(SZ.pf.moves||[]).filter(function(m){return String(m.item_id)===String(id)}).reduce(function(t,m){return t+pfSigned(m)},0)}
function pfPosLeft(on,ix){return(SZ.pf.moves||[]).filter(function(m){return!m.item_id&&m.order_num===on&&+m.item_idx===+ix}).reduce(function(t,m){return t+pfSigned(m)},0)}
function pfPosIn(on,ix){return(SZ.pf.moves||[]).filter(function(m){return!m.item_id&&m.kind==="in"&&m.order_num===on&&+m.item_idx===+ix})}
function pfSiteName(c){if(!c)return"—";var s=((_pt&&_pt.sites)||[]).find(function(x){return x.code===c});return s?s.name:c}
function pfRoute(r){
  var t=null;try{t=_pt.ok&&typeof ptRowTech==="function"?ptRowTech(r):null}catch(e){}if(!t)return null;
  var list=(_pt.stages||[]).filter(function(s){return s.tech===t.code}).sort(function(a,b){return(+a.seq||0)-(+b.seq||0)});
  var i=list.findIndex(function(s){return s.site==="PF"});if(i<0)return null;
  var before=list.slice(0,i).filter(function(s){return s.site&&s.site!=="KTO"}),after=list.slice(i+1).filter(function(s){return s.site&&s.site!=="KTO"&&s.site!=="PF"});
  if(!before.length||!after.length)return null;
  var op=function(s){return s.erp_operation||s.name};
  return{tech:t.code,supplier:before[before.length-1].site,consumer:after[0].site,beforeOps:before.map(op),afterOps:after.map(op)};
}
function pfRows(){
  var out={send:[],stock:[]};if(!_pt||!_pt.ok)return out;
  allRows().forEach(function(r){
    var rt=pfRoute(r);if(!rt)return;
    var st=r.progress.stages||[],on=r.orderNum,ix=r.itemIdx;
    var bef=st.filter(function(s){return rt.beforeOps.some(function(o){return sameStage(o,s.stage)})});
    var aft=st.filter(function(s){return rt.afterOps.some(function(o){return sameStage(o,s.stage)})});
    var left=pfPosLeft(on,ix),ins=pfPosIn(on,ix);
    var dl=typeof pwbDaysLeft==="function"?pwbDaysLeft(r):null;
    var base={r:r,rt:rt,left:left,dl:dl};
    if(left>0){var first=ins[0];base.since=first&&first.at;base.age=first?Math.floor((Date.now()-new Date(first.at).getTime())/864e5):0;out.stock.push(base);return}
    if(typeof pwbIsDone==="function"&&pwbIsDone(r))return;
    if(ins.length)return;
    if(bef.length&&bef.every(function(s){return s.posted})&&!aft.some(function(s){return s.started||s.posted}))out.send.push(base);
  });
  var byDl=function(a,b){return(a.dl==null?999:a.dl)-(b.dl==null?999:b.dl)};
  out.send.sort(byDl);out.stock.sort(byDl);
  if(SZ.site){out.send=out.send.filter(function(x){return x.rt.supplier===SZ.site});out.stock=out.stock.filter(function(x){return x.rt.consumer===SZ.site||x.rt.supplier===SZ.site})}
  return out;
}
function pfLow(site){return(SZ.pf.items||[]).filter(function(i){return i.active&&(+i.min_qty>0)&&pfStock(i.id)<+i.min_qty&&(!site||i.supplier_site===site)})}
function pfNeed(i){var s=pfStock(i.id),mx=+i.max_qty||+i.min_qty;return Math.max(0,mx-s)}
function pfLowBanner(site){if(!SZ.pf||!SZ.pf.loaded||SZ.pf.err)return"";var l=pfLow(site);if(!l.length)return"";
  return'<div style="border:1px solid var(--red);border-radius:8px;padding:8px 10px;margin-bottom:8px;font-size:12px"><b style="color:var(--red)">📦 ПФ ниже минимума — нужно сделать:</b> '+
    l.map(function(i){return E(i.name)+" — "+pfNeed(i)+" "+E(i.unit||"шт")+' <span style="color:var(--text3)">(есть '+pfStock(i.id)+", мин. "+i.min_qty+")</span>"}).join("; ")+
    ' <a href="#" onclick="szPf();return false">открыть склад ПФ</a></div>'}
function pfDays(dl){if(dl==null)return'<span style="color:var(--text3)">—</span>';var c=dl<0?"var(--red)":dl<=5?"var(--amber)":"var(--text2)";return'<span style="color:'+c+'">'+(dl<0?"просрочен "+(-dl)+" дн.":"осталось "+dl+" дн.")+"</span>"}
function pfView(){
  var P=SZ.pf;if(!P.loaded)return'<div style="padding:16px;color:var(--text3)">⏳ Загрузка…</div>';
  if(P.err)return'<div style="padding:16px;color:var(--amber)">'+E(P.err)+"</div>";
  var R=pfRows(),boss=canApprove();
  var h='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>📦 Склад ПФ'+(SZ.site?" · "+E(siteName(SZ.site)):"")+"</b>"+
    '<span style="font-size:12px;color:var(--text3)">Поставщик отмечает «📥 Передал на склад», потребитель — «📤 Взял в работу». Позиции по технологии со складом ПФ (Т1–Т5).</span></div>';
  h+=pfLowBanner(SZ.site);
  // 1. к передаче
  h+='<h4 style="margin:10px 0 4px">Готово к передаче на склад ПФ <span style="font-weight:400;color:var(--text3)">('+R.send.length+")</span></h4>";
  h+=R.send.length?'<table class="tbl" style="width:100%;font-size:12px"><thead><tr><th>Заказ · позиция</th><th>Откуда → куда</th><th>Срок</th><th></th></tr></thead><tbody>'+
    R.send.slice(0,80).map(function(x){var r=x.r,k=E(r.orderNum)+"|"+r.itemIdx;return"<tr><td><b>"+E(r.orderNum)+"</b> · №"+(r.itemIdx+1)+" "+E(r.item.name)+" × "+(r.item.qty||1)+"</td><td>"+E(pfSiteName(x.rt.supplier))+" → "+E(pfSiteName(x.rt.consumer))+"</td><td>"+pfDays(x.dl)+"</td><td>"+(canEdit(x.rt.supplier)?'<button class="btn btn-ghost btn-sm" onclick="szPfPos(\''+k+'\',\'in\')">📥 Передал на склад</button>':"")+"</td></tr>"}).join("")+"</tbody></table>"
    :'<div style="font-size:12px;color:var(--text3)">Нет позиций, у которых закончены этапы до склада ПФ.</div>';
  // 2. лежит
  h+='<h4 style="margin:14px 0 4px">Лежит на складе ПФ <span style="font-weight:400;color:var(--text3)">('+R.stock.length+")</span></h4>";
  h+=R.stock.length?'<table class="tbl" style="width:100%;font-size:12px"><thead><tr><th>Заказ · позиция</th><th>Кому</th><th>На складе</th><th>Срок</th><th></th></tr></thead><tbody>'+
    R.stock.map(function(x){var r=x.r,k=E(r.orderNum)+"|"+r.itemIdx;return"<tr><td><b>"+E(r.orderNum)+"</b> · №"+(r.itemIdx+1)+" "+E(r.item.name)+" × "+x.left+"</td><td>"+E(pfSiteName(x.rt.consumer))+"</td><td>"+(x.since?dm(locIso(x.since))+(x.age?' <span style="color:var(--text3)">'+x.age+" дн.</span>":""):"")+"</td><td>"+pfDays(x.dl)+"</td><td>"+(canEdit(x.rt.consumer)?'<button class="btn btn-ghost btn-sm" onclick="szPfPos(\''+k+'\',\'out\')">📤 Взял в работу</button>':"")+"</td></tr>"}).join("")+"</tbody></table>"
    :'<div style="font-size:12px;color:var(--text3)">На складе ПФ сейчас нет позиций заказов.</div>';
  // 3. запас
  var items=(P.items||[]).filter(function(i){return(i.active||boss)&&(!SZ.site||i.supplier_site===SZ.site||i.consumer_site===SZ.site)});
  h+='<h4 style="margin:14px 0 4px">Запас ПФ (канбан) '+(boss?'<button class="btn btn-ghost btn-sm" onclick="szPfItemEdit()">＋ ПФ в перечень</button>':"")+"</h4>";
  h+=items.length?'<table class="tbl" style="width:100%;font-size:12px"><thead><tr><th>ПФ</th><th>Делает → берёт</th><th style="text-align:right">Есть</th><th style="text-align:right">Мин. / макс.</th><th>Сигнал</th><th></th></tr></thead><tbody>'+
    items.map(function(i){var s=pfStock(i.id),low=+i.min_qty>0&&s<+i.min_qty,full=+i.max_qty>0&&s>=+i.max_qty;
      return'<tr'+(i.active?"":' style="opacity:.5"')+"><td><b>"+E(i.name)+"</b>"+(i.note?'<div style="font-size:11px;color:var(--text3)">'+E(i.note)+"</div>":"")+"</td><td>"+E(pfSiteName(i.supplier_site))+" → "+E(pfSiteName(i.consumer_site))+'</td><td style="text-align:right"><b>'+s+"</b> "+E(i.unit||"шт")+'</td><td style="text-align:right">'+(+i.min_qty||"—")+" / "+(+i.max_qty||"—")+"</td><td>"+(low?'<span style="color:var(--red)">сделать '+pfNeed(i)+"</span>":full?'<span style="color:var(--green)">запас полный</span>':"")+"</td><td style=\"white-space:nowrap\">"+
        (i.active&&(canEdit(i.supplier_site)||canAll())?'<button class="btn btn-ghost btn-sm" onclick="szPfItemMove('+i.id+',\'in\')">＋ Передал</button>':"")+
        (i.active&&(canEdit(i.consumer_site)||canAll())?'<button class="btn btn-ghost btn-sm" onclick="szPfItemMove('+i.id+',\'out\')">− Взял</button>':"")+
        (boss?'<button class="btn btn-ghost btn-sm" title="Пересчитали на складе: поставить фактический остаток" onclick="szPfAdjust('+i.id+')">⚖</button><button class="btn btn-ghost btn-sm" onclick="szPfItemEdit('+i.id+')">✎</button>':"")+"</td></tr>"}).join("")+"</tbody></table>"
    :'<div style="font-size:12px;color:var(--text3)">'+(boss?"Перечень пуст. Добавьте частые ПФ (ножки, царги, каркасы, фасады) с минимумом и максимумом запаса: когда остаток ниже минимума, участку-поставщику появится сигнал в задании на смену.":"Перечень запасных ПФ пока пуст: его ведёт начальник производства.")+"</div>";
  // 4. движения
  var last=(P.last||[]).filter(function(m){return!SZ.site||m.site===SZ.site}).slice(0,30);
  if(last.length)h+='<details style="margin-top:14px"><summary style="cursor:pointer;font-size:13px">Последние движения ('+last.length+")</summary>"+'<table class="tbl" style="width:100%;font-size:12px;margin-top:6px"><tbody>'+
    last.map(function(m){var can=!m.cancelled_at&&(boss||(m.by_login===me()&&locIso(m.at)===today()));return'<tr'+(m.cancelled_at?' style="opacity:.5;text-decoration:line-through"':"")+"><td>"+dm(locIso(m.at))+" "+hm(m.at)+"</td><td>"+(m.kind==="in"?"📥 передал":m.kind==="out"?"📤 взял":"⚖ поправка")+"</td><td>"+(m.item_id?E(m.item_name||""):"<b>"+E(m.order_num)+"</b> · №"+((+m.item_idx||0)+1)+" "+E(m.item_name||""))+" × "+m.qty+"</td><td>"+E(m.by_name||"")+"</td><td>"+(can?'<button class="btn btn-ghost btn-sm" onclick="szPfCancel('+m.id+')">Отменить</button>':m.cancelled_at?'<span style="font-size:11px">отменил '+E(m.cancelled_by||"")+"</span>":"")+"</td></tr>"}).join("")+"</tbody></table></details>";
  return h;
}
async function pfInsert(body){var r=await fetch(SUPABASE_URL+"/rest/v1/erp_pf_moves",{method:"POST",headers:Object.assign({},sbHeaders,{Prefer:"return=representation","Content-Type":"application/json"}),body:JSON.stringify(body)});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}return JSON.parse(t||"[]")[0]}
async function pfDone(){await loadPf();render()}
window.szPfPos=async function(k,kind){if(SZ.busy)return;var p=k.split("|"),on=p[0],ix=+p[1];
  var r=allRows().find(function(x){return x.orderNum===on&&+x.itemIdx===ix});if(!r)return;var rt=pfRoute(r);if(!rt)return;
  var q=kind==="in"?(+r.item.qty||1):pfPosLeft(on,ix);if(!(q>0))return;
  if(!confirm((kind==="in"?"Передать на склад ПФ: ":"Взять со склада ПФ в работу: ")+on+" · №"+(ix+1)+" "+r.item.name+" × "+q+"?"))return;
  SZ.busy=true;try{await pfInsert({kind:kind,order_num:on,item_idx:ix,item_name:r.item.name,qty:q,site:kind==="in"?rt.supplier:rt.consumer})}catch(e){alert("Не удалось: "+e.message)}SZ.busy=false;await pfDone()};
window.szPfItemMove=async function(id,kind){if(SZ.busy)return;var i=(SZ.pf.items||[]).find(function(x){return x.id===id});if(!i)return;
  var v=prompt((kind==="in"?"Сколько передали на склад ПФ: ":"Сколько взяли со склада ПФ: ")+i.name+" ("+(i.unit||"шт")+")"+(kind==="out"?" — есть "+pfStock(id):""),"");if(v==null)return;var q=parseFloat(String(v).replace(",","."));if(!(q>0)){alert("Нужно число больше нуля.");return}
  SZ.busy=true;try{await pfInsert({kind:kind,item_id:id,qty:q,site:kind==="in"?i.supplier_site:i.consumer_site})}catch(e){alert("Не удалось: "+e.message)}SZ.busy=false;await pfDone()};
window.szPfAdjust=async function(id){var i=(SZ.pf.items||[]).find(function(x){return x.id===id});if(!i)return;var s=pfStock(id);
  var v=prompt("Пересчитали на складе ПФ «"+i.name+"». Сейчас в программе: "+s+". Сколько есть на самом деле?",String(s));if(v==null)return;var n=parseFloat(String(v).replace(",","."));if(isNaN(n)||n<0){alert("Нужно число 0 или больше.");return}
  if(n===s)return;var note=prompt("Причина поправки (необязательно):","инвентаризация");
  try{await pfInsert({kind:"adjust",item_id:id,qty:n-s,note:note||null})}catch(e){alert("Не удалось: "+e.message)}await pfDone()};
window.szPfCancel=async function(id){if(!confirm("Отменить это движение склада ПФ?"))return;
  try{var r=await fetch(SUPABASE_URL+"/rest/v1/erp_pf_moves?id=eq."+id,{method:"PATCH",headers:Object.assign({},sbHeaders,{Prefer:"return=representation","Content-Type":"application/json"}),body:JSON.stringify({cancelled_at:new Date().toISOString()})});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}}catch(e){alert("Не удалось: "+e.message)}await pfDone()};
window.szPfItemEdit=function(id){var i=id?(SZ.pf.items||[]).find(function(x){return x.id===id}):{name:"",unit:"шт",supplier_site:SZ.site||"",consumer_site:"",min_qty:0,max_qty:0,active:true,note:""};if(!i)return;
  var so=function(v){return'<option value="">—</option>'+sites().map(function(s){return'<option value="'+E(s.code)+'"'+(s.code===v?" selected":"")+">"+E(s.name)+"</option>"}).join("")};
  var ov=document.createElement("div");ov.className="modal-overlay open";ov.id="pfItemModal";ov.style.zIndex=10001;
  ov.innerHTML='<div class="modal" style="max-width:440px"><div class="modal-header"><div class="modal-title">'+(id?"ПФ: изменить":"Новый ПФ в перечень")+'</div></div>'+
    '<label class="label">Название</label><input id="pfi-n" value="'+E(i.name)+'" style="width:100%">'+
    '<div style="display:flex;gap:8px"><div style="flex:1"><label class="label">Ед.</label><input id="pfi-u" value="'+E(i.unit||"шт")+'" style="width:100%"></div><div style="flex:1"><label class="label">Минимум</label><input id="pfi-min" type="number" min="0" value="'+(+i.min_qty||0)+'" style="width:100%"></div><div style="flex:1"><label class="label">Максимум</label><input id="pfi-max" type="number" min="0" value="'+(+i.max_qty||0)+'" style="width:100%"></div></div>'+
    '<label class="label">Делает (участок-поставщик)</label><select id="pfi-s" style="width:100%">'+so(i.supplier_site)+"</select>"+
    '<label class="label">Берёт (участок-потребитель)</label><select id="pfi-c" style="width:100%">'+so(i.consumer_site)+"</select>"+
    '<label class="label">Примечание</label><input id="pfi-note" value="'+E(i.note||"")+'" style="width:100%">'+
    '<label style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:13px"><input id="pfi-a" type="checkbox"'+(i.active?" checked":"")+"> используется</label>"+
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn btn-ghost btn-sm" onclick="document.getElementById(\'pfItemModal\').remove()">Отмена</button><button class="btn btn-primary btn-sm" id="pfi-ok">Сохранить</button></div></div>';
  document.body.appendChild(ov);
  ov.querySelector("#pfi-ok").onclick=async function(){var g=function(x){return ov.querySelector(x).value};
    var body={name:g("#pfi-n").trim(),unit:g("#pfi-u").trim()||"шт",min_qty:+g("#pfi-min")||0,max_qty:+g("#pfi-max")||0,supplier_site:g("#pfi-s")||null,consumer_site:g("#pfi-c")||null,note:g("#pfi-note").trim()||null,active:ov.querySelector("#pfi-a").checked};
    if(!body.name){alert("Напишите название.");return}
    try{var r=await fetch(SUPABASE_URL+"/rest/v1/erp_pf_items"+(id?"?id=eq."+id:""),{method:id?"PATCH":"POST",headers:Object.assign({},sbHeaders,{Prefer:"return=representation","Content-Type":"application/json"}),body:JSON.stringify(body)});var t=await r.text();if(!r.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}if(/duplicate|unique/i.test(m))m="ПФ с таким названием уже есть.";throw new Error(m)}ov.remove();await pfDone()}catch(e){alert("Не удалось сохранить: "+e.message)}};
};
window.szPf=async function(){SZ.view="pf";SZ.pick=null;render();await loadPf();render()};

window.szReload=function(){SZ.pick=null;if(SZ.view==="metrics"){loadMetrics();return}if(SZ.view==="skills"){loadSkills().then(render);return}if(SZ.view==="pf"){szPf();return}load()};

/* ---------- ⚠ Проблемы ---------- */
function issuesView(){
  if(SZ.issErr)return'<div style="padding:16px;color:var(--amber)">'+E(SZ.issErr)+"</div>";
  var list=(SZ.iss||[]).filter(function(i){return!SZ.site||i.site===SZ.site||(i.route==="kto"&&KTO_LOGINS.indexOf(me())>=0)});
  list.sort(function(a,b){var x=overdue(a)?0:a.status==="open"?1:2,y=overdue(b)?0:b.status==="open"?1:2;return x-y||String(a.opened_at).localeCompare(String(b.opened_at))});
  if(!list.length)return'<div style="padding:18px;text-align:center;color:var(--text3)">Открытых проблем нет.</div>';
  return'<div style="font-size:12px;color:var(--text3);margin-bottom:6px">Открытые и взятые сигналы'+(SZ.site?" · "+E(siteName(SZ.site)):" · все участки")+'. Красные ждут ответа дольше '+escH()+' ч.</div><table class="tbl" style="width:100%;font-size:12px"><thead><tr><th>Ждёт</th><th>Что</th><th>Заказ · позиция · этап</th><th>Кто открыл</th><th>Кому / статус</th><th></th></tr></thead><tbody>'+
    list.map(function(i){var od=overdue(i),m=ageMin(i.opened_at),ok=canIssue(i);
      var act="";
      if(ok&&i.status==="open")act+='<button class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 8px" onclick="szIssue('+i.id+',\'take\')">✋ Взял</button>';
      if(ok)act+='<button class="btn btn-primary btn-sm" style="font-size:11px;padding:3px 8px" onclick="szIssue('+i.id+',\'resolve\')">✔ Решено</button>';
      if(ok&&i.kind==="defect"&&!i.defect_id)act+='<button class="btn btn-ghost btn-sm" style="font-size:11px;padding:3px 8px" title="Создать запись в «Брак и возвраты». Решение по ней принимает начальник производства." onclick="szIssueDefect('+i.id+')">⚠ В «Брак и возвраты»</button>';
      if(i.defect_id)act+='<span style="font-size:11px;color:var(--text3)">записано в «Брак и возвраты»</span>';
      return'<tr'+(od?' style="background:rgba(220,38,38,.08)"':"")+'><td style="white-space:nowrap;color:'+(od?"var(--red)":i.status==="open"?"var(--amber)":"var(--text2)")+';font-weight:600">'+ageTxt(m)+'</td><td><b>'+E(IK[i.kind]||i.kind)+"</b>"+(i.note&&i.note!==IK[i.kind]?'<div style="font-size:11px;color:var(--text2)">'+E(i.note)+"</div>":"")+"</td><td>"+E(i.order_num)+" · №"+(i.item_idx+1)+" "+E(i.item_name||"")+'<div style="font-size:11px;color:var(--text3)">'+E(i.stage||"")+" · "+E(siteName(i.site))+"</div></td><td>"+E(i.opened_by||"")+(i.opened_via==="cab"?' <span style="font-size:11px;color:var(--text3)">(кабинет)</span>':"")+'<div style="font-size:11px;color:var(--text3)">'+dm(i.opened_at)+" "+hm(i.opened_at)+"</div></td><td>"+E(IR[i.route]||i.route)+'<div style="font-size:11px">'+(i.status==="taken"?'<span style="color:var(--accent)">взял '+E(i.taken_by||"")+" через "+ageTxt(Math.round((new Date(i.taken_at)-new Date(i.opened_at))/60000))+"</span>":od?'<span style="color:var(--red)">никто не взял · Дархану</span>':'<span style="color:var(--amber)">ждёт</span>')+"</div></td><td>"+'<div style="display:flex;gap:4px;flex-wrap:wrap">'+act+"</div></td></tr>"}).join("")+"</tbody></table>";
}
async function patchIssue(id,body){
  var res=await fetch(SUPABASE_URL+"/rest/v1/erp_shift_issues?id=eq."+id,{method:"PATCH",headers:Object.assign({},sbHeaders,{Prefer:"return=representation"}),body:JSON.stringify(body)});
  var t=await res.text();if(!res.ok){var m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}
  var r=JSON.parse(t||"[]");if(Array.isArray(r)&&!r.length)throw new Error("база не приняла изменение (нет права или сеанс истёк)");return r;
}
window.szIssue=async function(id,act){
  if(SZ.busy)return;var body;
  if(act==="take")body={status:"taken"};
  else{var r=prompt("Чем решено? (например: привезли материал, К.Т.О. дал размер)");if(!r||!r.trim())return;body={status:"resolved",resolution:r.trim()}}
  SZ.busy=true;try{await patchIssue(id,body)}catch(e){alert("Не удалось: "+e.message)}SZ.busy=false;load();
};
window.szIssueDefect=async function(id){
  var i=(SZ.iss||[]).find(function(x){return x.id===id});if(!i||SZ.busy)return;
  var what=prompt("Что случилось? Запись уйдёт в «Брак и возвраты», решение примет начальник производства.",i.note&&i.note!==IK.defect?i.note:"Брак на прошлом этапе");if(!what||!what.trim())return;
  SZ.busy=true;
  try{
    var d=await sbInsert("erp_defects",{order_num:i.order_num,item_idx:i.item_idx,item_key:(typeof itemKeyOf==="function"?itemKeyOf(i.order_num,i.item_idx):i.order_num+"|"+i.item_idx),item_name:i.item_name,kind:"brak",stage:i.stage,what:what.trim()+" (сигнал от "+(i.opened_by||"?")+")",makers:null});
    if(d&&d.id)await patchIssue(id,{defect_id:d.id});
  }catch(e){alert("Не удалось записать: "+e.message)}
  SZ.busy=false;load();
};

/* ---------- подбор работы ---------- */
function allRows(){
  var idx=typeof pwbOrderIndex==="function"?pwbOrderIndex():new Map;
  return(prodWbRows||[]).map(function(r){var o=idx.get(r.orderNum),it=o&&o.items&&o.items[r.itemIdx];return Object.assign({},r,{order:o,item:it,progress:prodProgress[r.itemKey]||{stages:[],materials:[],completed:false}})})
    .filter(function(r){return r.order&&r.item&&(window.bkPass?bkPass(r):!(typeof ozStruck==="function"&&ozStruck(r.item)))});
}
function stagesOf(r){
  var st=r.progress.stages||[];if(st.length)return{list:st,fromTech:false};
  var t=_pt.ok&&typeof ptRowTech==="function"?ptRowTech(r):null;if(!t)return{list:[],fromTech:false};
  try{return{list:ptBuildStages(r.item,t.code).stages,fromTech:true}}catch(e){return{list:[],fromTech:false}}
}
function siteWs(code){var s=sites().find(function(x){return x.code===code});return s&&Array.isArray(s.erp_workshops)?s.erp_workshops:[]}
function stageAtSite(s,code){if(s.posted)return false;if(s.techSite)return s.techSite===code;return!!s.workshop&&siteWs(code).indexOf(s.workshop)>=0}
function siteBrigades(code){var br=(_pwbMk&&_pwbMk.brigades)||[];var ppl={};peopleOfSite(code).forEach(function(n){ppl[key(n)]=1});var s=sites().find(function(x){return x.code===code});var ck=s&&s.chief?key(s.chief):"";
  var chiefLogin=function(l){try{var u=(window._USERS||{})[l];return!!(u&&u.name&&ck&&key(u.name)===ck)}catch(e){return false}};
  return br.filter(function(b){if(b.active===false)return false;if(b.login&&chiefLogin(b.login))return true;return(b.members||[]).some(function(m){return ppl[key(m)]||key(m)===ck})})}
function peopleOfSite(code){var out=[];var meta=typeof _wsMeta!=="undefined"&&_wsMeta?_wsMeta:{};siteWs(code).forEach(function(w){((meta[w]||{}).members||[]).forEach(function(m){if(out.indexOf(m)<0)out.push(m)})});return out}
function execDefault(s){if(s.brigade)return"b:"+s.brigade;if(s.assignees&&s.assignees.length)return"p:"+s.assignees[0].name;return""}
function execOptions(code,cur,stage){
  var br=siteBrigades(code),all=(_pwbMk&&_pwbMk.brigades||[]).filter(function(b){return b.active!==false}),ppl=peopleOfSite(code),pool=typeof pwbPeoplePool==="function"?pwbPeoplePool():[];
  var o=function(v,l){return'<option value="'+E(v)+'"'+(v===cur?" selected":"")+">"+E(l)+"</option>"};
  var h='<option value="">— исполнитель —</option>';
  if(br.length)h+='<optgroup label="Бригады участка">'+br.map(function(b){return o("b:"+b.id,"👥 "+b.name)}).join("")+"</optgroup>";
  if(stage&&SZ.skills&&SZ.skills.length){ppl=ppl.slice().sort(function(a,b){var x=(skillOf(a,stage)||{}).level||0,y=(skillOf(b,stage)||{}).level||0;return y-x});var sk=pool.filter(function(n){var v=skillOf(n,stage);return v&&v.level>=2&&ppl.indexOf(n)<0});if(sk.length)h+='<optgroup label="Умеют этот этап (другие участки)">'+sk.map(function(n){return o("p:"+n,"👤 "+n+skillTag(n,stage))}).join("")+"</optgroup>"}
  if(ppl.length)h+='<optgroup label="Люди участка">'+ppl.map(function(n){return o("p:"+n,"👤 "+n+skillTag(n,stage))}).join("")+"</optgroup>";
  h+='<optgroup label="Все бригады">'+all.filter(function(b){return br.indexOf(b)<0}).map(function(b){return o("b:"+b.id,"👥 "+b.name)}).join("")+"</optgroup>";
  h+='<optgroup label="Все люди">'+pool.filter(function(n){return ppl.indexOf(n)<0}).map(function(n){return o("p:"+n,"👤 "+n)}).join("")+"</optgroup>";
  if(cur&&h.indexOf('value="'+E(cur)+'"')<0)h+=o(cur,cur.slice(2));
  return h;
}
window.szPick=async function(fromSel){
  var code=SZ.site;if(!code)return;if(!SZ.skills||!SZ.skills.length)await loadSkills();
  var keys=fromSel&&typeof pwbSelected!=="undefined"?new Set(pwbSelected):null;
  var have={};SZ.rows.forEach(function(t){if(t.status!=="cancelled"&&t.task_date===SZ.date)have[t.order_num+"|"+t.item_idx+"|"+String(t.stage).toLowerCase()]=1});
  var out=[];
  allRows().forEach(function(r){
    if(keys&&!keys.has(r.itemKey))return;
    if(typeof pwbIsDone==="function"&&pwbIsDone(r))return;
    var so=stagesOf(r),open=so.list.filter(function(s){return!s.posted&&!(typeof pwbStageEmpty==="function"&&pwbStageEmpty(s))}),here=open.filter(function(s){return stageAtSite(s,code)});
    var cand=here.length?here:(keys?open:[]);if(!cand.length)return;
    cand=cand.filter(function(s){return!have[r.orderNum+"|"+r.itemIdx+"|"+String(s.stage).toLowerCase()]});if(!cand.length)return;
    var dl=typeof pwbDaysLeft==="function"?pwbDaysLeft(r):null,adm=!!(_pt.wb&&_pt.wb[r.itemKey]&&_pt.wb[r.itemKey].admittedAt);
    out.push({r:r,stages:cand,other:!here.length,dl:dl,adm:adm,fromTech:so.fromTech});
  });
  out.sort(function(a,b){if(a.adm!==b.adm)return a.adm?-1:1;var x=a.dl==null?9999:a.dl,y=b.dl==null?9999:b.dl;return x-y});
  SZ.pick={list:out,q:"",fromSel:!!fromSel,lim:60};render();
};
window.szPickQ=function(v){SZ.pick.q=v;var b=document.getElementById("sz-pick-rows");if(b)b.innerHTML=pickRows()};
window.szPickMore=function(){SZ.pick.lim+=60;var b=document.getElementById("sz-pick-rows");if(b)b.innerHTML=pickRows()};
function pickFiltered(){var q=(SZ.pick.q||"").toLowerCase().trim();return SZ.pick.list.filter(function(c){return!q||(c.r.orderNum+" "+c.r.item.name).toLowerCase().indexOf(q)>=0})}
function pickRows(){
  var list=pickFiltered(),lim=SZ.pick.lim;
  if(!list.length)return'<tr><td colspan="6" style="text-align:center;padding:16px;color:var(--text3)">'+(SZ.pick.fromSel?"У отмеченных позиций нет незавершённых этапов.":"На этом участке сейчас нет незавершённых этапов (или они уже в задании на этот день).")+"</td></tr>";
  return list.slice(0,lim).map(function(c,i){var r=c.r,gi=SZ.pick.list.indexOf(c);
    var dl=c.dl==null?'<span style="color:var(--text3)">—</span>':c.dl<0?'<span style="color:var(--red)">'+c.dl+" дн.</span>":c.dl<=3?'<span style="color:var(--amber)">'+c.dl+" дн.</span>":c.dl+" дн.";
    var stOpt=c.stages.map(function(s,j){return'<option value="'+j+'">'+E(s.stage+(s.techName&&s.techName!==s.stage?" ("+s.techName+")":""))+"</option>"}).join("");
    return'<tr><td><input type="checkbox" class="sz-pk" data-i="'+gi+'"></td><td><b>'+E(r.orderNum)+"</b> · №"+(r.itemIdx+1)+" "+E(r.item.name)+(c.other?'<div style="font-size:11px;color:var(--amber)">этап другого участка</div>':"")+"</td><td>"+dl+"</td><td>"+(c.adm?'<span style="color:var(--green)">✓</span>':'<span style="color:var(--text3)" title="Позиция ещё не допущена / не взята в работу">⏳</span>')+'</td><td><select class="sz-pk-st" data-i="'+gi+'" style="font-size:12px;max-width:260px" onchange="szPickStage('+gi+',this.value)">'+stOpt+'</select></td><td><select class="sz-pk-ex" data-i="'+gi+'" style="font-size:12px;max-width:240px">'+execOptions(SZ.site,execDefault(c.stages[0]),c.stages[0].stage)+"</select></td></tr>"}).join("")+
    (list.length>lim?'<tr><td colspan="6" style="text-align:center"><button class="btn btn-ghost btn-sm" onclick="szPickMore()">Показать ещё ('+(list.length-lim)+")</button></td></tr>":"");
}
window.szPickStage=function(gi,j){var c=SZ.pick.list[gi],s=c&&c.stages[+j];var sel=document.querySelector('.sz-pk-ex[data-i="'+gi+'"]');if(sel&&s&&!sel.value)sel.innerHTML=execOptions(SZ.site,execDefault(s),s.stage)};
function pickView(){
  return'<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><b>'+E(siteName(SZ.site))+"</b> · "+E(dm(SZ.date))+' · найдено позиций: '+SZ.pick.list.length+
    '<input type="text" placeholder="Поиск: заказ или изделие" oninput="szPickQ(this.value)" style="font-size:12px;width:220px;margin-left:auto">'+
    '<input type="text" id="sz-pick-note" placeholder="Примечание к заданию (необязательно)" style="font-size:12px;width:240px"></div>'+
    '<div style="font-size:12px;color:var(--text3);margin-bottom:6px">Сначала допущенные, потом по сроку отгрузки. Этап и исполнитель подставлены из Рабочего листа, их можно поменять.</div>'+
    '<table class="tbl" style="width:100%;font-size:12px"><thead><tr><th><input type="checkbox" onclick="document.querySelectorAll(\'.sz-pk\').forEach(function(c){c.checked=this.checked}.bind(this))"></th><th>Заказ · позиция</th><th>До отгрузки</th><th>Допуск</th><th>Этап</th><th>Исполнитель</th></tr></thead><tbody id="sz-pick-rows">'+pickRows()+"</tbody></table>"+
    '<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn btn-ghost" onclick="szReload()">Назад</button><button class="btn btn-primary" onclick="szPickSave()">Добавить в задание</button></div>';
}
window.szPickSave=async function(){
  if(SZ.busy)return;var picks=[].slice.call(document.querySelectorAll(".sz-pk:checked"));
  if(!picks.length){alert("Отметьте позиции галочкой.");return}
  var note=(document.getElementById("sz-pick-note")||{}).value||"";
  var todo=[],miss=0;
  picks.forEach(function(cb){var gi=+cb.dataset.i,c=SZ.pick.list[gi];var j=+((document.querySelector('.sz-pk-st[data-i="'+gi+'"]')||{}).value||0);var ex=(document.querySelector('.sz-pk-ex[data-i="'+gi+'"]')||{}).value||"";if(!ex){miss++;return}todo.push({c:c,s:c.stages[j],ex:ex})});
  if(miss&&!confirm("У "+miss+" позиций не выбран исполнитель, они не попадут в задание. Продолжить?"))return;
  if(!todo.length)return;
  SZ.busy=true;var ok=0,fail=[];
  for(var i=0;i<todo.length;i++){var x=todo[i],r=x.c.r,k=r.itemKey;
    try{
      var p=await ensureProgressForItem(k);
      if(!(p.stages||[]).length&&x.c.fromTech){var b=ptBuildStages(r.item,ptRowTech(r).code);p.stages=b.stages}
      var s=(p.stages||[]).find(function(q){return!q.posted&&sameStage(q.stage,x.s.stage)});
      var isB=x.ex.slice(0,2)==="b:",val=x.ex.slice(2),brg=isB?((_pwbMk.brigades||[]).find(function(q){return String(q.id)===val})||{}):null;
      if(s&&!s.brigade&&!(s.assignees||[]).length){if(isB){s.brigade=isNaN(+val)?val:+val;s.brigadeName=brg.name||""}else s.assignees=[{name:val,ktu:1}]}
      await saveProdProgress(k);
      var row={task_date:SZ.date,site:SZ.site,order_num:r.orderNum,item_idx:r.itemIdx,item_key:k,item_name:r.item.name,stage:x.s.stage,plan_note:note||null};
      if(isB){row.brigade_id=+val;row.brigade_name=brg.name||""}else row.person=val;
      await sbInsert("erp_shift_tasks",row);ok++;
    }catch(e){fail.push(r.orderNum+" №"+(r.itemIdx+1)+": "+(/409|duplicate/i.test(e.message)?"уже в задании":e.message))}
  }
  SZ.busy=false;if(fail.length)alert("Добавлено: "+ok+"\nНе добавлено:\n"+fail.join("\n"));
  try{renderProdWorksheet()}catch(e){}
  SZ.pick=null;load();
};

/* ---------- отметки и подтверждение ---------- */
function askReason(title){var a=prompt(title+"\n\n"+REASONS.map(function(r,i){return(i+1)+" — "+r}).join("\n")+"\n\nНапишите номер или свою причину:");if(a==null)return null;a=a.trim();if(/^\d$/.test(a)&&REASONS[+a-1])return REASONS[+a-1];return a||null}
async function mark(id,kind,reason){
  var res=await fetch(SUPABASE_URL+"/rest/v1/erp_shift_marks",{method:"POST",headers:Object.assign({},sbHeaders,{Prefer:"return=minimal"}),body:JSON.stringify({task_id:id,kind:kind,reason:reason||null})});
  if(!res.ok){var t=await res.text(),m=t;try{m=JSON.parse(t).message||t}catch(e){}throw new Error(m)}
}
window.szMark=async function(id,kind){
  if(SZ.busy)return;var t=SZ.rows.find(function(x){return x.id===id});if(!t)return;var reason=null;
  if(kind==="pause"){reason=askReason("Почему пауза?");if(!reason)return}
  if(kind==="return"){reason=prompt("Что не так? Работа вернётся работнику на доработку.");if(!reason||!reason.trim())return}
  if(kind==="cancel"&&!confirm("Отменить задание «"+t.stage+"» ("+t.order_num+" №"+(t.item_idx+1)+")?"))return;
  SZ.busy=true;try{await mark(id,kind,reason)}catch(e){alert("Не удалось: "+e.message)}SZ.busy=false;load();
};
window.szAccept=async function(){
  var list=SZ.rows.filter(function(t){return!t._old&&t.status!=="cancelled"&&!t.accepted_at});
  if(!list.length){alert("Принимать нечего: всё уже принято или заданий нет.");return}
  if(!confirm("Принять задание на "+dm(SZ.date)+": "+list.length+" поз.?"))return;
  SZ.busy=true;var fail=0;for(var i=0;i<list.length;i++){try{await mark(list[i].id,"accept")}catch(e){fail++}}SZ.busy=false;
  if(fail)alert("Не удалось отметить: "+fail);load();
};
window.szConfirm=async function(id){
  if(SZ.busy)return;var t=SZ.rows.find(function(x){return x.id===id});if(!t)return;
  var k=typeof itemKeyOf==="function"?itemKeyOf(t.order_num,t.item_idx):t.order_num+"|"+t.item_idx;
  if(!(prodWbRows||[]).some(function(r){return r.itemKey===k})){alert("Позиции "+t.order_num+" №"+(t.item_idx+1)+" нет в Рабочем листе.");return}
  SZ.busy=true;
  try{
    var p=await ensureProgressForItem(k);
    var idx=(p.stages||[]).findIndex(function(s){return!s.posted&&sameStage(s.stage,t.stage)});
    if(idx<0){
      if((p.stages||[]).some(function(s){return s.posted&&sameStage(s.stage,t.stage)})){if(confirm("Этап «"+t.stage+"» уже завершён в Рабочем листе. Отметить задание принятым?"))await mark(id,"confirm");}
      else alert("У позиции нет этапа «"+t.stage+"». Откройте позицию в Рабочем листе («👷 Задание и этапы») и проверьте этапы.");
      return;
    }
    var s=p.stages[idx];
    if(t.brigade_id){
      if(!s.brigade&&!(s.assignees||[]).length){s.brigade=+t.brigade_id;s.brigadeName=t.brigade_name||""}
      else if(String(s.brigade||"")!==String(t.brigade_id)&&!confirm("В Рабочем листе этот этап у другого исполнителя ("+(s.brigadeName||(s.assignees||[]).map(function(a){return a.name}).join(", "))+"). Завершить как там указано?"))return;
    }else if(s.brigade){
      if(!confirm("В Рабочем листе этот этап поручен бригаде «"+(s.brigadeName||s.brigade)+"». Завершить на бригаду?"))return;
    }else if(!(s.assignees||[]).some(function(a){return key(a.name)===key(t.person)})){
      s.assignees=(s.assignees||[]).concat([{name:t.person,ktu:1}]);
    }
    _pwbCurrentItemKey=k;
    if(!s.started){
      if(typeof pwbAdmitOkToStart==="function"&&!pwbAdmitOkToStart(k))return;
      s.started=true;s.startedDate=locIso(t.started_at)||today();
      await saveProdProgress(k);
      try{if(typeof pwbAutoWriteOffForStage==="function")await pwbAutoWriteOffForStage(s.stage)}catch(e){alert("Не удалось списать полуфабрикат: "+e.message)}
    }else await saveProdProgress(k);
    var fin=locIso(t.finished_at),keep=null,setD=false;
    try{keep=localStorage.getItem("pwbPostDate");if(!keep&&fin&&fin!==today()){localStorage.setItem("pwbPostDate",fin);setD=true}}catch(e){}
    try{await postPwbStage(idx)}finally{if(setD){try{localStorage.removeItem("pwbPostDate")}catch(e){}}}
    if(p.stages[idx]&&p.stages[idx].posted)await mark(id,"confirm");
  }catch(e){alert("Не удалось подтвердить: "+e.message)}
  finally{SZ.busy=false;try{renderProdWorksheet()}catch(e){}load()}
};
window.szPrint=function(){
  var list=SZ.rows.filter(function(t){return t.status!=="cancelled"});
  var w=window.open("","_blank");if(!w)return;
  w.document.write('<html><head><meta charset="utf-8"><title>Задание на смену</title><style>body{font-family:Arial,sans-serif;font-size:13px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #999;padding:6px;text-align:left}th{background:#eee}</style></head><body><h3>Задание на смену · '+E(siteName(SZ.site))+" · "+E(SZ.date.split("-").reverse().join("."))+'</h3><table><tr><th>№</th><th>Заказ · позиция</th><th>Этап</th><th>Исполнитель</th><th>Начал</th><th>Закончил</th><th>Принял</th></tr>'+list.map(function(t,i){return"<tr><td>"+(i+1)+"</td><td>"+E(t.order_num)+" · №"+(t.item_idx+1)+" "+E(t.item_name||"")+(t.plan_note?"<br><i>"+E(t.plan_note)+"</i>":"")+"</td><td>"+E(t.stage)+"</td><td>"+E(execText(t).slice(2))+"</td><td></td><td></td><td></td></tr>"}).join("")+"</table></body></html>");
  w.document.close();w.print();
};
})();
