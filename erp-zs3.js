/* zs3: ПФ этап 3 «🔗 Цепочка этапов» — следующий этап ПФ не больше предыдущего */
(function(){
function E(t){return String(t==null?"":t).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")}
function n(v){v=parseFloat(String(v==null?"":v).replace(/\s/g,"").replace(",","."));return isFinite(v)?v:0}
function fq(v){return(+v||0).toLocaleString("ru-RU",{maximumFractionDigits:3})}
function lk(t){return String(t||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
function item(name){return typeof zsCatItem==="function"?zsCatItem(name):null}
/* номер этапа в цепочке ПФ; строка бригады без этапа = первый этап */
function stIdx(it,op,brig){var st=(it&&it.stages)||[];if(st.length<2)return-1;var k=lk(op);for(var i=0;i<st.length;i++)if(lk(st[i])===k)return i;if(brig&&(!op||k==="работа бригады"))return 0;return-1}
window.zsChainIdx=stIdx;
/* по сумме количеств на этапах — где следующий больше предыдущего */
function bad(it,q){var st=it.stages,out=[];for(var i=1;i<st.length;i++){if((q[i]||0)>(q[i-1]||0))out.push(i)}return out}
window.zsChainBad=bad;
function chainHtml(it,q){var b=bad(it,q);return it.stages.map(function(s,i){var r=b.indexOf(i)>=0;return'<span style="white-space:nowrap'+(r?";color:var(--red);font-weight:600":"")+'">'+E(s)+": "+fq(q[i]||0)+(r?" ⚠":"")+"</span>"}).join(" → ")}

/* карточка заказа на склад: цепочка по этому ЗС */
window.zsChainNote=function(z){var it=item(z.item_name);if(!it||!(it.stages||[]).length||it.stages.length<2)return"";var D=typeof zsData==="function"?zsData():null;var q={};((D&&D.prog[z.num])||[]).forEach(function(p){var i=stIdx(it,p.op,p.src==="b");if(i>=0)q[i]=(q[i]||0)+(+p.qty||0)});var b=bad(it,q);
  return'<div style="font-size:12px;margin:-2px 0 8px;padding:6px 8px;border-radius:6px;background:'+(b.length?"rgba(229,72,77,.08)":"var(--surface2,rgba(127,127,127,.06))")+'">🔗 Цепочка: '+chainHtml(it,q)+(b.length?'<div style="color:var(--red);margin-top:2px">На этапе дальше по цепочке больше, чем сделано на предыдущем. Проверьте журналы.</div>':"")+"</div>"};

/* проведение журнала: строки с заказом на склад — следующий этап не больше предыдущего (по этому ЗС) */
(function(){var orig=window.ejPost;if(typeof orig!=="function")return;window.ejPost=async function(){var r=_ej.rec;if(r&&r.status!=="posted"&&typeof zsData==="function"){
  var D=zsData(),msg=[],seen={};
  (r.jobs||[]).forEach(function(j){if(!j.zs)return;var z=(D.list||[]).find(function(x){return x.num===j.zs});if(!z)return;var it=item(z.item_name);var op=ejOp(r,j),k=stIdx(it,op,false);if(k<1||seen[j.zs+"|"+k])return;seen[j.zs+"|"+k]=1;
    var q={};(D.prog[j.zs]||[]).forEach(function(p){if(p.src==="j"&&p.who===r.emp_name&&p.period===r.period)return;var i=stIdx(it,p.op,p.src==="b");if(i>=0)q[i]=(q[i]||0)+(+p.qty||0)});
    r.jobs.forEach(function(x){if(x.zs!==j.zs)return;var i=stIdx(it,ejOp(r,x),false);if(i>=0)q[i]=(q[i]||0)+n(x.qty)});
    if((q[k]||0)>(q[k-1]||0))msg.push(j.zs+" "+z.item_name+": «"+it.stages[k]+"» "+fq(q[k])+", а «"+it.stages[k-1]+"» только "+fq(q[k-1]||0))});
  if(msg.length&&!confirm("Этап дальше по цепочке больше предыдущего:\n"+msg.join("\n")+"\n\nПровести всё равно?"))return}
  return orig.apply(this,arguments)}})();

/* ---------- отчёт «🔗 Цепочка ПФ» за период ---------- */
function months(from,to){var out=[],a=from.split("-").map(Number),b=to.split("-").map(Number),y=a[0],m=a[1];if(!(y&&m&&b[0]&&b[1]))return out;for(var i=0;i<24;i++){var s=y+"-"+("0"+m).slice(-2);out.push(s);if(s>=to)break;m++;if(m>12){m=1;y++}}return out}
function curM(off){var d=new Date(Date.now()+5*3600e3);var x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-(off||0),1));return x.toISOString().slice(0,7)}
var CH={from:"",to:""};
window.zsChainOpen=async function(from,to){if(!document.getElementById("zs-box")&&typeof zsOpen==="function")await zsOpen();var b=document.getElementById("zs-box");if(!b)return;
  CH.from=from||CH.from||curM(1);CH.to=to||CH.to||curM(0);if(CH.from>CH.to){var t=CH.from;CH.from=CH.to;CH.to=t}
  b.innerHTML='<div style="padding:14px;color:var(--text3)">Загрузка…</div>';if(typeof zsCatLoad==="function")await zsCatLoad(true);
  var ps=months(CH.from,CH.to),f="period=in.("+ps.join(",")+")",rows={},err="";
  try{var ej=await sbFetch("emp_jobs","select=emp_name,operation,jobs,status&"+f)||[],bm=await sbFetch("brigade_months","select=brigade_id,jobs,status&"+f)||[];
    var add=function(name,op,qty,who,brig){if(!(n(qty)>0))return;var it=item(name);if(!it)return;var k=stIdx(it,op,brig);if(k<0)return;var r=rows[it.name]||(rows[it.name]={it:it,q:{},who:{}});r.q[k]=(r.q[k]||0)+n(qty);(r.who[k]||(r.who[k]={}))[who]=1};
    ej.forEach(function(r){(r.jobs||[]).forEach(function(j){if(!j.order)add(j.item,j.op||r.operation,j.qty,r.emp_name,false)})});
    bm.forEach(function(m){(m.jobs||[]).forEach(function(j){if(!j.order)add(j.item,j.op,j.qty,"бригада "+m.brigade_id,true)})})}catch(e){err=e.message}
  var list=Object.keys(rows).map(function(k){return rows[k]}).sort(function(a,c){return bad(c.it,c.q).length-bad(a.it,a.q).length||a.it.name.localeCompare(c.it.name,"ru")});
  var nb=list.filter(function(r){return bad(r.it,r.q).length}).length;
  var h='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><div style="font-weight:700;font-size:16px;flex:1">🔗 Цепочка этапов ПФ</div><button class="btn btn-ghost btn-sm" onclick="zsClose()">✕</button></div>';
  h+='<div style="font-size:12px;color:var(--text3);margin-bottom:8px">Работа без заказа покупателя за выбранные месяцы, по ПФ из каталога, у которых задан порядок этапов. Если на этапе дальше по цепочке больше, чем на предыдущем, строка красная: значит, где-то записали лишнее или ПФ взяли с прошлого месяца. Берите период пошире (2–3 месяца), чтобы переход с месяца на месяц не давал ложных сигналов.</div>';
  h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><button class="btn btn-ghost btn-sm" onclick="zsBack()">← Заказы на склад</button>с <input id="zch-f" type="month" value="'+E(CH.from)+'" style="width:auto"> по <input id="zch-t" type="month" value="'+E(CH.to)+'" style="width:auto"><button class="btn btn-ghost btn-sm" onclick="zsChainOpen(document.getElementById(\'zch-f\').value,document.getElementById(\'zch-t\').value)">Показать</button></div>';
  if(err)h+='<div style="color:var(--red);font-size:12px">Не всё прочиталось: '+E(err)+"</div>";
  h+='<div style="font-size:13px;margin-bottom:6px">ПФ с цепочкой: <b>'+list.length+'</b>, с расхождением: <b style="color:'+(nb?"var(--red)":"var(--green)")+'">'+nb+"</b></div>";
  h+='<div style="overflow:auto;max-height:60vh"><table class="data-table" style="font-size:12px;min-width:720px"><thead><tr><th>Полуфабрикат</th><th>Этапы по цепочке</th><th>Кто</th></tr></thead><tbody>'+(list.length?list.map(function(r){var bb=bad(r.it,r.q).length;return"<tr"+(bb?' style="background:rgba(229,72,77,.06)"':"")+"><td><b>"+E(r.it.name)+"</b>"+(r.it.note?'<div style="color:var(--amber,#f5a623)">'+E(r.it.note)+"</div>":"")+"</td><td>"+chainHtml(r.it,r.q)+'</td><td style="font-size:11px">'+r.it.stages.map(function(s,i){return r.who[i]?E(s)+": "+E(Object.keys(r.who[i]).join(", ")):""}).filter(Boolean).join("<br>")+"</td></tr>"}).join(""):'<tr><td colspan="3" style="text-align:center;color:var(--text3);padding:14px">За эти месяцы нет работы по ПФ с цепочкой.</td></tr>')+"</tbody></table></div>";
  b.innerHTML=h};
})();
