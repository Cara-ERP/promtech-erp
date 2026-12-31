/* «🔎 Проблемы учёта» — страница главного бухгалтера и директора (этап 1, 31.12.2026).
   Автопроверки (rpc erp_issues_checks, только чтение данных ERP) + журнал проблем (rpc erp_issues_list / erp_issues_save).
   Отметка «оставить как есть» прячет находку проверки, пока её не вернут. Видят только входы director и accountant. Этап 2: ещё 7 проверок, группы, поиск в списке. Этап 3: контроль изменений, пороги, 🆕 новые за 7 дней. */
(function(){
var WHO=["director","accountant"];
var PB={cfg:null,cfgForm:false,q:"",tab:"auto",sel:"",checks:null,list:null,at:0,busy:null,err:"",showKeep:false,fSt:"open",fSrc:"all",form:false};
var TTL=5*60*1000;
var CH=[
 ["#","Контрагенты и деньги"],
 ["dup_cp","Дубли контрагентов","Одна и та же фирма в нескольких карточках"],
 ["buyer_sup","Покупатели в карточке поставщика","От «поставщика» приходят оплаты по заказам"],
 ["money_dup","Возможные дубли строк денег","Тот же счёт, день, сумма и текст; сумма — лишнее"],
 ["neg_cash","Касса или счёт в минусе","Дни с отрицательным остатком; Касса ЗП не ноль"],
 ["no_cp","Деньги без контрагента","Расходы поставщикам, производственные, коммерческие и прочие без карточки"],
 ["other_cat","«Прочие» приходы и расходы","Строки со статьёй «прочее» — разнести по статьям"],
 ["big_exp","Крупные расходы","Расход от порога (3 млн), кроме переводов и ЗП"],
 ["#","Подотчёт и ЭСФ"],
 ["adv_no_rep","Подотчёт без авансового отчёта","Выдано под отчёт, отчёта нет"],
 ["adv_no_cat","Авансовые отчёты: строки без статьи","Расход в отчёте не попал ни в одну статью"],
 ["esf_unpaid","ЭСФ оплачены не полностью","Сумма — неоплаченный остаток ЭСФ"],
 ["sup_no_esf","Оплаты поставщикам без ЭСФ","Оплата не связана ни с одной ЭСФ"],
 ["#","Продажи и заказы"],
 ["inc_no_order","Поступления «по заказу» без заказа","Оплата покупателя не привязана к заказу"],
 ["real_no_order","Реализации без заказа в ERP","Заказа нет или номер не найден (1С нумерует заново каждый год)"],
 ["adv_no_real","Авансы покупателей без реализации","Получено больше, чем отгружено, разница от 500 тыс."],
 ["ord_stuck","Заказы без отгрузки","«Выполнен» без реализации или долго в работе; сумма — оплачено"],
 ["#","Контроль изменений"],
 ["closed_edit","Правки в закрытом периоде","Изменения и удаления документов с датой до закрытия периода"],
 ["deleted_docs","Удалённые документы","Удалённые строки денег и реализации за последние дни"],
 ["late_entry","Внесено задним числом","Деньги внесены позже, чем через N дней после конца месяца"]];
var ST={new:"новая",work:"разбираю",fixed:"исправлено",keep:"оставить как есть"};
var STC={new:"var(--red)",work:"var(--amber)",fixed:"var(--green)",keep:"var(--text3)"};
function E(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function me(){return String(window._currentUser||"").toLowerCase()}
function can(){return WHO.indexOf(me())>=0}
function myName(){try{var u=window._USERS&&window._USERS[me()];return u&&u.name||me()}catch(e){return me()}}
function tg(n){return n==null||n===""||isNaN(+n)?"":Math.round(+n).toLocaleString("ru-RU")}
function mln(n){n=+n||0;return Math.abs(n)>=1e6?(n/1e6).toLocaleString("ru-RU",{minimumFractionDigits:1,maximumFractionDigits:2})+" млн":tg(n)}
function dt(s){s=String(s||"");var m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+"."+m[2]+"."+m[1]:""}
function chName(c){for(var i=0;i<CH.length;i++)if(CH[i][0]===c)return CH[i][1];return c||""}
function CHK(){return CH.filter(function(c){return c[0]!=="#"})}
function rpc(fn,body){var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
  return fetch(SUPABASE_URL+"/rest/v1/rpc/"+fn,{method:"POST",headers:Object.assign({},H,{"Content-Type":"application/json"}),body:JSON.stringify(body||{})})
   .then(function(r){return r.text().then(function(t){var j=null;try{j=t?JSON.parse(t):null}catch(e){}if(!r.ok)throw new Error((j&&j.message)||("ошибка "+r.status));return j})})}
function load(force){
  if(PB.busy&&!force)return PB.busy;
  if(!force&&PB.checks&&Date.now()-PB.at<TTL)return Promise.resolve();
  PB.err="";
  PB.busy=Promise.all([rpc("erp_issues_checks"),rpc("erp_issues_list")]).then(function(a){PB.checks=(a[0]&&a[0].checks)||[];PB.cfg=(a[0]&&a[0].cfg)||null;PB.list=a[1]||[];PB.at=Date.now();PB.busy=null},function(e){PB.err=e.message||String(e);PB.busy=null});
  return PB.busy}
function chk(c){var x=(PB.checks||[]).filter(function(k){return k.c===c})[0];return x||{c:c,n:0,s:0,n_closed:0,items:[]}}
function openCount(){return(PB.list||[]).filter(function(i){return i.source==="manual"&&i.status!=="fixed"&&i.status!=="keep"}).length}
function autoTotal(){var known={};CHK().forEach(function(c){known[c[0]]=1});return(PB.checks||[]).reduce(function(s,k){return s+(known[k.c]?(+k.n||0):0)},0)}

function stSel(cur,attrs,allowEmpty){var h='<select '+attrs+' style="font-size:12px;padding:3px 6px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:'+(STC[cur]||"var(--text)")+'">';
  if(allowEmpty)h+='<option value=""'+(cur?"":" selected")+'>—</option>';
  Object.keys(ST).forEach(function(k){h+='<option value="'+k+'"'+(cur===k?" selected":"")+'>'+ST[k]+'</option>'});return h+"</select>"}

function render(){
  var box=document.getElementById("pb-body");if(!box)return;
  if(!can()){box.innerHTML='<div class="card" style="padding:24px;color:var(--text3)">Проблемы учёта видят директор и главный бухгалтер.</div>';return}
  var h='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px">'
   +'<div class="tabs" style="margin:0"><div class="tab'+(PB.tab==="auto"?" active":"")+'" onclick="pbTab(\'auto\')">🤖 Автопроверки'+(PB.checks?" ("+autoTotal()+")":"")+'</div>'
   +'<div class="tab'+(PB.tab==="log"?" active":"")+'" onclick="pbTab(\'log\')">📒 Журнал'+(PB.list?" ("+openCount()+" открыто)":"")+'</div></div>'
   +'<div style="flex:1"></div><button class="btn btn-primary btn-sm" onclick="pbNew()">＋ Записать проблему</button>'
   +'<button class="btn btn-ghost btn-sm" onclick="pbCfg()">⚙ Пороги</button><button class="btn btn-ghost btn-sm" onclick="pbReload()">🔄 Обновить</button></div>';
  if(PB.form)h+=formHtml();
  if(PB.cfgForm)h+=cfgHtml();
  if(PB.err)h+='<div class="card" style="padding:14px;color:var(--red);margin-bottom:12px">Не удалось загрузить: '+E(PB.err)+'</div>';
  if(!PB.checks&&!PB.err){box.innerHTML=h+'<div style="padding:24px;color:var(--text3)">Проверяю данные ERP…</div>';return}
  if(PB.checks)h+=PB.tab==="auto"?autoHtml():logHtml();
  box.innerHTML=h}

function autoHtml(){
  var h='<div style="font-size:12px;color:var(--text3);margin-bottom:10px">Проверки идут по данным ERP с 01.12.2025 при каждом открытии. Нажмите на карточку — список находок. Отметка «оставить как есть» убирает находку из счёта.</div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px;margin-bottom:14px">';
  CH.forEach(function(c){if(c[0]==="#"){h+='<div style="grid-column:1/-1;font-size:12px;font-weight:700;color:var(--text2);margin-top:4px">'+E(c[1])+'</div>';return}
    var k=chk(c[0]),n=+k.n||0,on=PB.sel===c[0];
    var sum=c[0]==="ord_stuck"?(n?"оплачено "+mln(k.s):""):c[0]==="neg_cash"?(n?"мин. остаток "+mln(Math.min.apply(null,(k.items||[]).filter(function(i){return i.st!=="keep"}).map(function(i){return +i.a||0}).concat([0]))):""):(c[0]==="dup_cp"?"":(n?mln(k.s):""));
    h+='<div class="card" data-pb-card="'+c[0]+'" onclick="pbSel(\''+c[0]+'\')" style="padding:12px 14px;cursor:pointer;'+(on?"outline:2px solid var(--accent);":"")+'">'
     +'<div style="font-size:12px;font-weight:600;margin-bottom:4px">'+E(c[1])+'</div>'
     +'<div style="font-size:22px;font-weight:700;color:'+(n?"var(--red)":"var(--green)")+'">'+(n?n:"✓ 0")+'</div>'
     +'<div style="font-size:12px;color:var(--text2);min-height:16px">'+E(sum)+'</div>'
     +'<div style="font-size:11px;color:var(--text3);margin-top:2px">'+E(c[2])+(k.n_closed?" · оставлено как есть: "+k.n_closed:"")+'</div>'
     +(k.n_new&&n?'<div style="font-size:11px;color:var(--accent);margin-top:2px">🆕 новых за 7 дней: '+k.n_new+'</div>':"")+'</div>'});
  h+='</div>';
  if(PB.sel)h+=itemsHtml(PB.sel);
  return h}

function itemsHtml(c){
  var k=chk(c),all=k.items||[],q=String(PB.q||"").toLowerCase().trim(),rows=all.filter(function(i){return(PB.showKeep||i.st!=="keep")&&(!q||String(i.t||"").toLowerCase().indexOf(q)>=0||tg(i.a).replace(/\s/g,"").indexOf(q.replace(/\s/g,""))>=0)}),LIM=300;
  var h='<div class="card" style="padding:0;overflow:auto"><div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--border)">'
   +'<div style="font-weight:700">'+E(chName(c))+'</div><div style="font-size:12px;color:var(--text3)">'+rows.length+' шт.'+(rows.length>LIM?", показаны первые "+LIM+" по сумме":"")+'</div><input id="pb-q" value="'+E(PB.q)+'" placeholder="поиск по тексту или сумме" oninput="pbQ(this.value)" style="font-size:12px;padding:3px 8px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:var(--text);width:220px"><div style="flex:1"></div>'
   +(k.n_closed?'<label style="font-size:12px;color:var(--text2);display:flex;gap:4px;align-items:center"><input type="checkbox" '+(PB.showKeep?"checked":"")+' onchange="pbKeep(this.checked)">показать «оставить как есть» ('+k.n_closed+')</label>':"")
   +'</div>';
  if(!rows.length)return h+'<div style="padding:16px;color:var(--text3)">Ничего не найдено</div></div>';
  var th='style="text-align:left;font-size:11px;color:var(--text3);font-weight:600;padding:6px 8px;white-space:nowrap"';
  h+='<table style="width:100%;border-collapse:collapse"><thead><tr style="background:var(--bg3)"><th '+th+'>Дата</th><th '+th+'>Что найдено</th><th '+th+' style="text-align:right">Сумма</th><th '+th+'>Статус</th><th '+th+'>Комментарий</th></tr></thead><tbody>';
  rows.slice(0,LIM).forEach(function(i,ix){var key=E(c)+"|"+E(i.k);
    h+='<tr style="border-top:1px solid var(--border)'+(i.st==="keep"?";opacity:.55":"")+'"><td style="font-size:12px;padding:6px 8px;white-space:nowrap">'+dt(i.d)+'</td>'
     +'<td style="font-size:12px;padding:6px 8px">'+(isNew(i)?'<span title="появилось за последние 7 дней">🆕 </span>':"")+E(i.t)+(i.st==="fixed"?' <span style="color:var(--amber);font-size:11px">(отмечено «исправлено», но проверка всё ещё находит)</span>':"")+'</td>'
     +'<td style="font-size:12px;padding:6px 8px;text-align:right;white-space:nowrap">'+tg(i.a)+'</td>'
     +'<td style="padding:6px 8px">'+stSel(i.st||"",'data-pb-k="'+key+'" onchange="pbAutoSet(this)"',true)+'</td>'
     +'<td style="padding:6px 8px"><input data-pb-k="'+key+'" value="'+E(i.cm||"")+'" placeholder="комментарий" onchange="pbAutoCm(this)" style="width:100%;min-width:160px;font-size:12px;padding:3px 6px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:var(--text)"></td></tr>'});
  return h+'</tbody></table></div>'}

function logRows(){return(PB.list||[]).filter(function(i){
  if(PB.fSrc!=="all"&&i.source!==PB.fSrc)return false;
  if(PB.fSt==="open")return i.status!=="fixed"&&i.status!=="keep";
  if(PB.fSt==="all")return true;return i.status===PB.fSt})}
function logHtml(){
  var rows=logRows();
  var h='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;font-size:12px">Статус: <select onchange="pbF(\'fSt\',this.value)" style="font-size:12px;padding:3px 6px">'
   +[["open","открытые"],["new","новые"],["work","разбираю"],["fixed","исправлено"],["keep","оставить как есть"],["all","все"]].map(function(o){return'<option value="'+o[0]+'"'+(PB.fSt===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")
   +'</select> Откуда: <select onchange="pbF(\'fSrc\',this.value)" style="font-size:12px;padding:3px 6px">'
   +[["all","все"],["manual","записаны вручную"],["auto","отметки к проверкам"]].map(function(o){return'<option value="'+o[0]+'"'+(PB.fSrc===o[0]?" selected":"")+'>'+o[1]+'</option>'}).join("")
   +'</select><span style="color:var(--text3)">'+rows.length+' шт.'+(rows.length?", на "+mln(rows.reduce(function(s,i){return s+(+i.amount||0)},0)):"")+'</span></div>';
  if(!rows.length)return h+'<div class="card" style="padding:16px;color:var(--text3)">Записей нет</div>';
  var th='style="text-align:left;font-size:11px;color:var(--text3);font-weight:600;padding:6px 8px;white-space:nowrap"';
  h+='<div class="card" style="padding:0;overflow:auto"><table style="width:100%;border-collapse:collapse"><thead><tr style="background:var(--bg3)"><th '+th+'>Записано</th><th '+th+'>Что найдено</th><th '+th+' style="text-align:right">Сумма</th><th '+th+'>Документ</th><th '+th+'>Кто нашёл</th><th '+th+'>Статус</th><th '+th+'>Комментарий</th></tr></thead><tbody>';
  rows.forEach(function(i){var hist=(i.hist||[]).map(function(x){return dt(x.at)+" "+(x.by||"")+": "+(ST[x.st]||x.st||"")+(x.cm?" — "+x.cm:"")}).join("\n");
    h+='<tr style="border-top:1px solid var(--border)"><td style="font-size:12px;padding:6px 8px;white-space:nowrap" title="'+E(hist)+'">'+dt(i.created_at)+(hist?" 🕘":"")+'</td>'
     +'<td style="font-size:12px;padding:6px 8px">'+(i.source==="auto"?'<span style="font-size:11px;color:var(--text3)">'+E(chName(i.check_code))+':</span> ':"")+E(i.title)+'</td>'
     +'<td style="font-size:12px;padding:6px 8px;text-align:right;white-space:nowrap">'+tg(i.amount)+'</td>'
     +'<td style="font-size:12px;padding:6px 8px">'+E(i.doc_ref||"")+'</td>'
     +'<td style="font-size:12px;padding:6px 8px">'+E(i.found_by||"")+'</td>'
     +'<td style="padding:6px 8px">'+stSel(i.status,'data-pb-id="'+E(i.id)+'" onchange="pbLogSet(this)"',false)+'</td>'
     +'<td style="padding:6px 8px"><input data-pb-id="'+E(i.id)+'" value="'+E(i.comment||"")+'" placeholder="комментарий" onchange="pbLogCm(this)" style="width:100%;min-width:180px;font-size:12px;padding:3px 6px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:var(--text)"></td></tr>'});
  return h+'</tbody></table></div>'}

var CFG=[["big_exp","Крупный расход от, ₸"],["adv_min","Аванс без реализации от, ₸"],["ord_days","Заказ без отгрузки дольше, дней"],["late_days","Задним числом: позже конца месяца на, дней"],["late_from","Задним числом: проверять с даты"],["del_days","Удалённые документы за последние, дней"]];
function cfgHtml(){var c=PB.cfg||{},inp='style="width:100%;font-size:13px;padding:6px 8px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:var(--text)"';
  return'<div class="card" id="pb-cfg" style="padding:14px;margin-bottom:14px"><div style="font-weight:700;margin-bottom:10px">Пороги проверок (общие для директора и бухгалтера)</div><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">'
   +CFG.map(function(f){return'<label style="font-size:12px">'+E(f[1])+'<input id="pb-cfg-'+f[0]+'" '+(f[0]==="late_from"?'type="date"':'type="number" min="0"')+' value="'+E(c[f[0]]==null?"":c[f[0]])+'" '+inp+'></label>'}).join("")
   +'</div><div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end"><button class="btn btn-ghost btn-sm" onclick="pbCfg(false)">Отмена</button><button class="btn btn-primary btn-sm" id="pb-cfg-save" onclick="pbCfgSave()">Сохранить и пересчитать</button></div></div>'}
function formHtml(){var inp='style="width:100%;font-size:13px;padding:6px 8px;border-radius:6px;border:1px solid var(--border);background:var(--bg2);color:var(--text)"';
  return'<div class="card" id="pb-form" style="padding:14px;margin-bottom:14px"><div style="font-weight:700;margin-bottom:10px">Новая запись в журнал</div>'
   +'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">'
   +'<label style="grid-column:1/-1;font-size:12px">Что найдено *<textarea id="pb-f-title" rows="2" '+inp+' placeholder="например: двойная оплата поставщику, непонятный дилер, сумма без документа"></textarea></label>'
   +'<label style="font-size:12px">Сумма, ₸<input id="pb-f-amount" type="number" step="0.01" '+inp+'></label>'
   +'<label style="font-size:12px">Документ или ссылка<input id="pb-f-doc" '+inp+' placeholder="№ заказа, ЭСФ, строка выписки"></label>'
   +'<label style="font-size:12px">Кто нашёл<input id="pb-f-who" value="'+E(myName())+'" '+inp+'></label>'
   +'<label style="font-size:12px">Статус'+stSel("new",'id="pb-f-st"',false)+'</label>'
   +'<label style="grid-column:1/-1;font-size:12px">Комментарий<input id="pb-f-cm" '+inp+'></label></div>'
   +'<div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end"><button class="btn btn-ghost btn-sm" onclick="pbNew(false)">Отмена</button><button class="btn btn-primary btn-sm" id="pb-f-save" onclick="pbSaveNew()">Записать</button></div></div>'}

function findItem(key){var p=String(key).split("|"),c=p[0],k=p.slice(1).join("|");var it=(chk(c).items||[]).filter(function(i){return String(i.k)===k})[0];return{c:c,k:k,it:it}}
function saveAuto(el,patch){var f=findItem(el.getAttribute("data-pb-k"));if(!f.it)return;
  var p=Object.assign({source:"auto",check_code:f.c,item_key:f.k,title:f.it.t,amount:f.it.a,item_date:f.it.d,doc_ref:f.it.ref,found_by:"Автопроверка"},patch);
  if(!p.status)p.status=f.it.st||"new";
  el.disabled=true;
  return rpc("erp_issues_save",{p:p}).then(function(r){f.it.st=r.status;f.it.cm=r.comment;f.it.id=r.id;upsertList(r);recount(f.c);render()},function(e){el.disabled=false;alert("Не записано: "+e.message)})}
function isNew(i){if(!PB.checks||!i)return false;if(!i.fs)return true;return Date.now()-new Date(i.fs).getTime()<7*864e5}
function recount(c){var k=chk(c),v=(k.items||[]).filter(function(i){return i.st!=="keep"});k.n=v.length;k.s=v.reduce(function(s,i){return s+(+i.a||0)},0);k.n_closed=(k.items||[]).length-v.length}
function upsertList(r){PB.list=PB.list||[];var i=PB.list.findIndex(function(x){return String(x.id)===String(r.id)});if(i>=0)PB.list[i]=r;else PB.list.unshift(r)}
function saveLog(el,patch){var id=el.getAttribute("data-pb-id");el.disabled=true;
  return rpc("erp_issues_save",{p:Object.assign({id:id},patch)}).then(function(r){upsertList(r);
    if(r.source==="auto"){var it=(chk(r.check_code).items||[]).filter(function(i){return String(i.k)===String(r.item_key)})[0];if(it){it.st=r.status;it.cm=r.comment;recount(r.check_code)}}
    render()},function(e){el.disabled=false;alert("Не записано: "+e.message)})}

window.pbTab=function(t){PB.tab=t;render()};
window.pbSel=function(c){PB.sel=PB.sel===c?"":c;PB.q="";render()};
window.pbQ=function(v){PB.q=v;render();var e=document.getElementById("pb-q");if(e){e.focus();try{e.setSelectionRange(v.length,v.length)}catch(x){}}};
window.pbKeep=function(v){PB.showKeep=!!v;render()};
window.pbF=function(k,v){PB[k]=v;render()};
window.pbNew=function(v){PB.form=v===false?false:true;render();if(PB.form){var t=document.getElementById("pb-f-title");if(t)t.focus()}};
window.pbCfg=function(v){PB.cfgForm=v===false?false:!PB.cfgForm;render()};
window.pbCfgSave=function(){var p={};CFG.forEach(function(f){var e=document.getElementById("pb-cfg-"+f[0]);if(e&&String(e.value).trim()!=="")p[f[0]]=String(e.value).trim()});
  var b=document.getElementById("pb-cfg-save");if(b)b.disabled=true;
  rpc("erp_issues_cfg_save",{p:p}).then(function(c){PB.cfg=c;PB.cfgForm=false;pbReload()},function(e){if(b)b.disabled=false;alert("Не сохранено: "+e.message)})};
window.pbReload=function(){PB.checks=null;render();load(true).then(render)};
window.pbAutoSet=function(el){if(!el.value)return;saveAuto(el,{status:el.value})};
window.pbAutoCm=function(el){saveAuto(el,{comment:el.value})};
window.pbLogSet=function(el){saveLog(el,{status:el.value})};
window.pbLogCm=function(el){saveLog(el,{comment:el.value})};
window.pbSaveNew=function(){var g=function(i){var e=document.getElementById(i);return e?e.value:""};
  var title=g("pb-f-title").trim();if(!title){alert("Опишите, что найдено");return}
  var b=document.getElementById("pb-f-save");if(b)b.disabled=true;
  rpc("erp_issues_save",{p:{source:"manual",title:title,amount:g("pb-f-amount"),doc_ref:g("pb-f-doc"),found_by:g("pb-f-who"),status:g("pb-f-st")||"new",comment:g("pb-f-cm")}})
   .then(function(r){upsertList(r);PB.form=false;PB.tab="log";render()},function(e){if(b)b.disabled=false;alert("Не записано: "+e.message)})};

/* страница и меню */
var ICON='<svg class="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="11"/><circle cx="11" cy="14" r=".6"/></svg>';
function mount(){
  if(!document.getElementById("page-problemy")){var sv=document.getElementById("page-svodka");if(!sv)return;var p=document.createElement("div");p.className="page";p.id="page-problemy";p.innerHTML='<div id="pb-body"></div>';sv.parentNode.insertBefore(p,sv.nextSibling)}
  var dir=document.getElementById("nav-dir");if(dir&&!dir.querySelector('[data-pb]')){var after=dir.querySelector('[data-kpi]')||dir.querySelector('[data-dir="svodka"]');var n=document.createElement("div");n.className="nav-item";n.setAttribute("data-pb","1");n.title="Проблемы учёта";n.innerHTML=ICON+"<span>Проблемы учёта</span>";n.onclick=function(){pbOpen(n)};if(after&&after.nextSibling)dir.insertBefore(n,after.nextSibling);else dir.appendChild(n)}
  var fin=document.querySelector('#sidebar .nav-item[onclick*="showPage(\'finance\'"]');if(fin&&!document.getElementById("nav-problemy")){var m=document.createElement("div");m.className="nav-item";m.id="nav-problemy";m.innerHTML=ICON+"<span>Проблемы учёта</span>";m.onclick=function(){pbOpen(m)};fin.parentNode.insertBefore(m,fin)}
  var bar=document.querySelector("#page-svodka .svd-bar");if(bar&&!document.getElementById("svd-pb-btn")){var b=document.createElement("button");b.className="btn btn-ghost btn-sm";b.id="svd-pb-btn";b.textContent="🔎 Проблемы учёта";b.title="Подозрительные операции, дубли и то, что не учтено";b.onclick=function(){pbOpen()};var ref=bar.querySelector('[onclick="erpSetOpen()"]');if(ref)bar.insertBefore(b,ref);else bar.appendChild(b)}
  vis()}
function vis(){var on=can();var m=document.getElementById("nav-problemy");if(m)m.style.display=on&&!(me()==="director"&&document.getElementById("nav-dir")&&document.getElementById("nav-dir").style.display!=="none")?"":"none";var b=document.getElementById("svd-pb-btn");if(b)b.style.display=on?"":"none"}
window.pbOpen=function(el){if(typeof showPage!=="function")return;showPage("problemy",el||null);try{if(el)el.classList.add("active");var t=document.getElementById("topbar-title");if(t)t.textContent="Проблемы учёта"}catch(e){}render();if(can())load(false).then(render)};
function init(){mount();if(typeof erpAfterLogin==="function")erpAfterLogin(function(){PB.checks=null;PB.list=null;vis()});setInterval(vis,3000)}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
window._pb=PB;
})();
