/* Деньги → «📊 План-факт по неделям» (31.12.2026).
   План поступлений — правило Ерлана: 50% суммы заказа в неделю заказа, 50% в неделю передачи
   (первая реализация по заказу, иначе дата отгрузки из заказа). Заказы в архиве не берутся.
   План расходов — как Платёжный календарь: средняя неделя за 3 прошлых полных месяца (месяц × 12/52)
   по ЗП, поставщикам, прочим; налоги — средняя за месяц на неделю с 25-м числом.
   Факт — money_tx в тенге без внутренних перемещений (pcfIsInternal). Ничего не пишет в базу. */
(function(){
  var DATA_START="2025-12-01"; // с этого месяца в ERP есть подробные движения денег
  var MN=["январь","февраль","март","апрель","май","июнь","июль","август","сентябрь","октябрь","ноябрь","декабрь"];
  var MS=["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
  var INTERNAL_RE=/(kaspi|каспи|народн\S*\s*банк|halyk|халык)/i;
  var TAX_RE=/(государственн\S*\s*корпорац|правительство для граждан|(^|[^а-яё])угд([^а-яё]|$)|(^|[^а-яё])кгд([^а-яё]|$)|пенсион|налог)/i;
  var SUPPLY=["supplier","material","production","advance_out","construction"];
  var IN_G=[{k:"naz",t:"Назарбаева"},{k:"salon",t:"Другие салоны и офис"},{k:"dealer",t:"Дилеры"}];
  var FIN_G=IN_G.concat([{k:"noorder",t:"Без привязки к заказу"}]);
  var OUT_G=[{k:"zp",t:"ЗП"},{k:"sup",t:"Поставщики и материалы"},{k:"tax",t:"Налоги и взносы"},{k:"other",t:"Прочие"}];
  var cache={}, loading=null, open={};
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function U(iso){var p=String(iso||"").slice(0,10).split("-");return p.length===3?Date.UTC(+p[0],+p[1]-1,+p[2]):NaN}
  function I(t){return new Date(t).toISOString().slice(0,10)}
  function add(iso,d){return I(U(iso)+d*864e5)}
  function mon(iso){var t=U(iso),wd=(new Date(t).getUTCDay()+6)%7;return I(t-wd*864e5)}
  function today(){var n=new Date;return n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")+"-"+String(n.getDate()).padStart(2,"0")}
  function ru(iso){return iso?iso.slice(8,10)+"."+iso.slice(5,7):"—"}
  function ruY(iso){return iso?iso.slice(8,10)+"."+iso.slice(5,7)+"."+iso.slice(0,4):"—"}
  function mln(n){if(n==null||isNaN(n))return"—";var a=Math.abs(n),s=n<0?"−":"";if(a>=1e6)return s+(a/1e6).toFixed(1).replace(".",",");if(a>=1e3)return s+"0,"+String(Math.round(a/1e5));return s+"0"}
  function ex(n){return(n<0?"−":"")+Math.round(Math.abs(n||0)).toLocaleString("ru-RU")+" ₸"}
  function pDate(v){v=String(v||"").trim();if(/^\d{4}-\d{2}-\d{2}/.test(v))return v.slice(0,10);var m=v.match(/^(\d{2})\.(\d{2})\.(\d{4})/);return m?m[3]+"-"+m[2]+"-"+m[1]:""}
  function isoWeekStart(y){return mon(y+"-01-04")}
  function weeksOf(y){var a=isoWeekStart(y),b=isoWeekStart(y+1),out=[];for(var w=a;w<b;w=add(w,7))out.push(w);return out}
  function ymOf(iso){return iso.slice(0,7)}
  function ymAdd(ym,k){var y=+ym.slice(0,4),m=+ym.slice(5,7)-1+k;y+=Math.floor(m/12);m=((m%12)+12)%12;return y+"-"+String(m+1).padStart(2,"0")}
  function grpOf(ch){ch=String(ch||"");return ch==="salon_nazarbayeva"?"naz":(/^dealer/.test(ch)?"dealer":"salon")}
  function isInternal(t){var c=String(t.category||"");if(/^transfer/.test(c)||c==="salary_transfer")return true;if((c==="other_in"||c==="other_out")&&INTERNAL_RE.test((t.counterparty||"")+" "+(t.description||"")))return true;return false}

  function load(y){
    if(cache[y])return Promise.resolve(cache[y]);
    if(loading)return loading;
    var ws=weeksOf(y),from=ymAdd(ymOf(ws[0]),-4)+"-01",to=add(ws[ws.length-1],6);
    if(from<DATA_START)from=DATA_START;
    var o={offset:true};
    loading=Promise.all([
      sbFetchPagesFast("bank_accounts","select=id,name,currency",1e3,o),
      sbFetchPagesFast("money_tx","select=id,acc_date,account_id,flow,category,amount,description,counterparty,order_num&acc_date=gte."+from+"&acc_date=lte."+to+"&order=id.asc",1e3,o),
      sbFetchPagesFast("orders","select=num,channel,acc_date,archived,delivery_date&order=id.asc",1e3,o),
      sbFetchPagesFast("order_items","select=id,order_num,qty,price&order=id.asc",1e3,o),
      sbFetchPagesFast("realizations","select=id,order_num,acc_date&acc_date=not.is.null&order=id.asc",1e3,o),
      sbFetchPagesFast("incoming_invoices","select=id,date,total_with_nds,status&date=gte."+add(ws[0],-30)+"&order=id.asc",1e3,o)
    ]).then(function(r){loading=null;var d={ba:r[0]||[],tx:r[1]||[],ord:r[2]||[],items:r[3]||[],real:r[4]||[],esf:r[5]||[]};cache[y]=calc(y,d);return cache[y]},function(e){loading=null;throw e});
    return loading;
  }

  function calc(y,d){
    var ws=weeksOf(y),wset={},td=today(),R={y:y,weeks:[],nodate:{naz:0,salon:0,dealer:0},naz:[],lastTx:""};
    ws.forEach(function(w,i){wset[w]=i;R.weeks.push({w:w,to:add(w,6),n:i+1,pin:{naz:0,salon:0,dealer:0},fin:{naz:0,salon:0,dealer:0,noorder:0},nonsale:0,pout:{zp:0,sup:0,tax:0,other:0},fout:{zp:0,sup:0,tax:0,other:0},esf:0,prior:[]})});
    var acc={};d.ba.forEach(function(b){acc[b.id]=b});
    var ordBy={};d.ord.forEach(function(o){if(o&&o.num)ordBy[o.num]=o});
    // ---- факт ----
    var monF={};
    d.tx.forEach(function(t){
      var dt=String(t.acc_date||"").slice(0,10);if(!dt)return;
      var a=acc[t.account_id];if(a&&a.currency&&a.currency!=="KZT")return;
      if(isInternal(t))return;
      if(dt>R.lastTx)R.lastTx=dt;
      var amt=+t.amount||0,ym=ymOf(dt),mf=monF[ym]||(monF[ym]={zp:0,sup:0,tax:0,other:0});
      var key,side;
      if(t.flow==="income"){side="in";
        var o=t.order_num?ordBy[String(t.order_num).trim()]:null;
        if(o&&o.channel)key=grpOf(o.channel);
        else if(t.category!=="order_payment")key="nonsale";
        else if(a&&a.name==="Касса Назарбаева")key="naz";
        else key="noorder";
      }else{side="out";var c=String(t.category||"");
        key=c==="salary"?"zp":((c==="tax"||TAX_RE.test((t.counterparty||"")+" "+(t.description||"")))?"tax":(SUPPLY.indexOf(c)>=0?"sup":"other"));
        mf[key]+=amt;
      }
      var i=wset[mon(dt)];if(i==null)return;var W=R.weeks[i];
      if(side==="in"){if(key==="nonsale")W.nonsale+=amt;else W.fin[key]+=amt}else W.fout[key]+=amt;
    });
    // ---- план поступлений ----
    var sum={};d.items.forEach(function(it){var n=String(it.order_num||"").trim();if(!n)return;sum[n]=(sum[n]||0)+(+it.qty||0)*(+it.price||0)});
    var r1={};d.real.forEach(function(r){var n=String(r.order_num||"").trim(),a=String(r.acc_date||"").slice(0,10);if(!n||!a)return;if(!r1[n]||a<r1[n])r1[n]=a});
    var paid={},p1={};d.tx.forEach(function(t){var n=String(t.order_num||"").trim();if(!n||(t.category!=="order_payment"&&t.category!=="cust_return"))return;var v=(t.flow==="income"?1:-1)*(+t.amount||0);paid[n]=(paid[n]||0)+v;var a=String(t.acc_date||"").slice(0,10);if(t.flow==="income"&&(!p1[n]||a<p1[n]))p1[n]=a});
    d.ord.forEach(function(o){
      if(!o||!o.num||o.archived)return;var s=sum[o.num]||0;if(s<=0)return;
      var od=String(o.acc_date||"").slice(0,10);if(!od)return;
      var g=grpOf(o.channel),h=r1[o.num]||pDate(o.delivery_date),hs=r1[o.num]?"реализация":(h?"дата отгрузки":"");
      var w1=mon(od),i1=wset[w1];if(i1!=null)R.weeks[i1].pin[g]+=s/2;
      if(h){var w2=mon(h);if(w2<w1)w2=w1;var i2=wset[w2];if(i2!=null)R.weeks[i2].pin[g]+=s/2}
      else if(i1!=null)R.nodate[g]+=s/2;
      if(g==="naz"&&((h&&wset[mon(h)]!=null)||i1!=null))R.naz.push({num:o.num,od:od,s:s,h:h,hs:hs,paid:paid[o.num]||0,p1:p1[o.num]||""});
    });
    R.naz.sort(function(a,b){return a.od<b.od?-1:a.od>b.od?1:0});
    // ---- план расходов ----
    var firstYm=ymOf(DATA_START);
    function prior(ym){var out=[];for(var k=3;k>=1;k--){var m=ymAdd(ym,-k);if(m>=firstYm&&monF[m])out.push(m)}if(!out.length&&monF[firstYm])out.push(firstYm);return out}
    function avg(pr,k){if(!pr.length)return 0;var s=0;pr.forEach(function(m){s+=monF[m][k]||0});return s/pr.length}
    var taxMonths={};
    R.weeks.forEach(function(W){var ym=ymOf(add(W.w,3)),pr=prior(ym);W.prior=pr;taxMonths[ym]=1;["zp","sup","other"].forEach(function(k){W.pout[k]=avg(pr,k)*12/52})});
    Object.keys(taxMonths).forEach(function(ym){var i=wset[mon(ym+"-25")];if(i!=null)R.weeks[i].pout.tax+=avg(prior(ym),"tax")});
    // ---- ЭСФ со сроком 30 дней (справочно) ----
    d.esf.forEach(function(e){var st=String(e.status||"").toUpperCase();if(/CANCEL|REVOK|DELET/.test(st))return;var dd=String(e.date||"").slice(0,10);if(!dd)return;var i=wset[mon(add(dd,30))];if(i!=null)R.weeks[i].esf+=+e.total_with_nds||0});
    // ---- итоги ----
    var cum=0;
    R.weeks.forEach(function(W){
      W.future=W.w>td;W.partial=!W.future&&(W.to>td||W.to>R.lastTx);
      W.P_in=W.pin.naz+W.pin.salon+W.pin.dealer;W.F_in=W.fin.naz+W.fin.salon+W.fin.dealer+W.fin.noorder;
      W.P_out=W.pout.zp+W.pout.sup+W.pout.tax+W.pout.other;W.F_out=W.fout.zp+W.fout.sup+W.fout.tax+W.fout.other;
      if(W.future){W.D_in=W.D_out=W.D_net=null}else{W.D_in=W.F_in-W.P_in;W.D_out=W.F_out-W.P_out;W.D_net=(W.F_in-W.F_out)-(W.P_in-W.P_out);cum+=W.D_net}
      W.cum=W.future?null:cum;
    });
    return R;
  }
  window._pfnCalc=calc; // для проверки

  function tot(R,f){var s={P_in:0,F_in:0,P_out:0,F_out:0,nonsale:0};R.weeks.forEach(function(W){if(f&&!f(W))return;s.P_in+=W.P_in;s.P_out+=W.P_out;if(!W.future){s.F_in+=W.F_in;s.F_out+=W.F_out;s.nonsale+=W.nonsale}});return s}
  function pct(d,p){return p?Math.round(d/p*100)+"%":""}
  function col(v,good){if(v==null)return"";return v===0?"":((good?v>0:v<0)?"color:var(--green)":"color:var(--red)")}

  function head(R){
    var T=tot(R,function(W){return!W.future});
    var box='flex:1;min-width:170px;background:var(--bg2);border:1px solid var(--border);border-radius:10px;padding:10px 12px';
    function card(t,p,f,good){var d=f-p,pc=p>0?' ('+pct(d,p)+')':'';return'<div style="'+box+'"><div style="font-size:12px;color:var(--text3)">'+t+'</div><div style="font-size:18px;font-weight:600">'+mln(f)+' <span style="font-size:12px;color:var(--text3);font-weight:400">из плана '+mln(p)+' млн</span></div><div style="font-size:12px;'+col(d,good)+'">'+(d>=0?"+":"")+mln(d)+' млн'+pc+'</div></div>'}
    return'<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">'+card("Поступления (продажи), факт",T.P_in,T.F_in,true)+card("Расходы, факт",T.P_out,T.F_out,false)+card("Чистый поток, факт",T.P_in-T.P_out,T.F_in-T.F_out,true)+'</div>';
  }
  function notes(R){
    var nd=R.nodate,ndS=nd.naz+nd.salon+nd.dealer;
    return'<details style="margin:10px 0 14px;font-size:12.5px;color:var(--text2)"><summary style="cursor:pointer;font-weight:600">Как считается и что влияет на точность</summary><div style="line-height:1.55;margin-top:6px">'+
    '• <b>План поступлений</b>: 50% суммы заказа — на неделю заказа, 50% — на неделю передачи (первая реализация по заказу, если её нет — дата отгрузки из заказа). Заказы в архиве не берутся.<br>'+
    '• <b>План расходов</b>: средняя неделя за 3 прошлых полных месяца (месяц × 12/52) по ЗП, поставщикам и материалам, прочим; налоги и взносы — средняя за месяц на неделю с 25-м числом. Подробные движения в ERP есть с 01.12.2025, поэтому январь считается по декабрю 2025, февраль — по декабрю и январю.<br>'+
    '• <b>Факт</b>: движения денег в тенге без внутренних перемещений (переводы между своими счетами, пополнение Кассы ЗП, «прочее» с Kaspi/Халык/Народным — снятие наличных и переводы). Прочие поступления, которые не продажи (депозит, «прочее», возврат поставщика, взнос директора), в факт продаж не входят.<br>'+
    '• Вторые 50% заказов без даты передачи в план не попали: '+ex(ndS)+' (Назарбаева '+mln(nd.naz)+', другие салоны и офис '+mln(nd.salon)+', дилеры '+mln(nd.dealer)+' млн).<br>'+
    '• Наличные салонов Армада и Назарбаева с 10.09.2026 в ERP не внесены (они есть только в отчётах салонов в Google Drive), поэтому факт поступлений с сентября занижен, пока касса салонов не внесена в ERP. Отчёт Назарбаевой заполнен по 12.10.2026, а её оплаты Kaspi и Халык не разнесены по заказам — факт Назарбаевой с сентября почти нулевой.<br>'+
    '• Дилеры чаще платят общими суммами без привязки к заказу — их факт попадает в «без привязки» или занижен.<br>'+
    '• 1С начинает номера заказов заново каждый год, поэтому часть оплат декабря 2025–марта 2026 не связана с заказами ERP: план этих месяцев занижен.<br>'+
    '• Движения внесены по '+ruY(R.lastTx)+'. Нажмите на неделю — откроется разбивка.</div></details>';
  }
  var TH='padding:6px 8px;text-align:right;white-space:nowrap;font-weight:600;font-size:12px;color:var(--text2);border-bottom:1px solid var(--border);position:sticky;top:0;background:var(--bg1,var(--bg))';
  var TD='padding:5px 8px;text-align:right;white-space:nowrap;font-size:13px;border-bottom:1px solid var(--border)';
  function tdv(v,st){return'<td style="'+TD+(st?";"+st:"")+'">'+(v==null?"—":mln(v))+'</td>'}
  function weekTable(R){
    var h='<div style="overflow:auto;max-height:calc(100vh - 330px)"><table style="border-collapse:collapse;width:100%"><thead><tr>'+
      '<th style="'+TH+';text-align:left">Неделя</th><th style="'+TH+'">Поступления план</th><th style="'+TH+'">факт</th><th style="'+TH+'">разница</th>'+
      '<th style="'+TH+'">Расходы план</th><th style="'+TH+'">факт</th><th style="'+TH+'">разница</th><th style="'+TH+'">Поток план</th><th style="'+TH+'">факт</th><th style="'+TH+'">разница</th><th style="'+TH+'">Накопленная разница</th></tr></thead><tbody>';
    var lastYm="";
    R.weeks.forEach(function(W,i){
      var ym=ymOf(W.w>=R.y+"-01-01"?W.w:R.y+"-01-01");
      if(ym!==lastYm){lastYm=ym;var mt=tot(R,function(X){return ymOf(X.w>=R.y+"-01-01"?X.w:R.y+"-01-01")===ym});
        h+='<tr style="background:var(--bg2)"><td style="'+TD+';text-align:left;font-weight:600">'+MN[+ym.slice(5)-1]+'</td>'+tdv(mt.P_in,"font-weight:600")+tdv(mt.F_in,"font-weight:600")+tdv(mt.F_in-mt.P_in,"font-weight:600;"+col(mt.F_in-mt.P_in,true))+tdv(mt.P_out,"font-weight:600")+tdv(mt.F_out,"font-weight:600")+tdv(mt.F_out-mt.P_out,"font-weight:600;"+col(mt.F_out-mt.P_out,false))+tdv(mt.P_in-mt.P_out,"font-weight:600")+tdv(mt.F_in-mt.F_out,"font-weight:600")+tdv((mt.F_in-mt.F_out)-(mt.P_in-mt.P_out),"font-weight:600")+'<td style="'+TD+'"></td></tr>'}
      var mark=W.future?' <span style="color:var(--text3);font-size:11px">впереди</span>':(W.partial?' <span style="color:var(--amber);font-size:11px">неполная</span>':'');
      h+='<tr style="cursor:pointer" onclick="pfnToggle('+i+')"><td style="'+TD+';text-align:left">'+(open[i]?"▾":"▸")+' '+W.n+'. '+ru(W.w)+'–'+ru(W.to)+mark+'</td>'+
        tdv(W.P_in)+tdv(W.future?null:W.F_in)+tdv(W.D_in,col(W.D_in,true))+tdv(W.P_out)+tdv(W.future?null:W.F_out)+tdv(W.D_out,col(W.D_out,false))+tdv(W.P_in-W.P_out)+tdv(W.future?null:W.F_in-W.F_out)+tdv(W.D_net,col(W.D_net,true))+tdv(W.cum,col(W.cum,true))+'</tr>';
      if(open[i])h+='<tr><td colspan="11" style="padding:8px 14px;background:var(--bg2);border-bottom:1px solid var(--border)">'+detail(W)+'</td></tr>';
    });
    var T=tot(R,function(W){return!W.future}),TA=tot(R);
    h+='<tr style="font-weight:700"><td style="'+TD+';text-align:left">Итого (прошедшие недели)</td>'+tdv(T.P_in)+tdv(T.F_in)+tdv(T.F_in-T.P_in,col(T.F_in-T.P_in,true))+tdv(T.P_out)+tdv(T.F_out)+tdv(T.F_out-T.P_out,col(T.F_out-T.P_out,false))+tdv(T.P_in-T.P_out)+tdv(T.F_in-T.F_out)+tdv((T.F_in-T.F_out)-(T.P_in-T.P_out))+'<td style="'+TD+'"></td></tr>';
    return h+'</tbody></table></div><div style="font-size:11.5px;color:var(--text3);margin-top:6px">Суммы в млн ₸. Разница = факт − план: зелёным — больше денег, чем по плану (поступления выше или расходы ниже), красным — меньше.</div>';
  }
  function detail(W){
    function rows(G,p,f,good){return G.map(function(g){var pv=p?p[g.k]:null,fv=W.future?null:f[g.k],dv=(pv==null||fv==null)?null:fv-pv;return'<tr><td style="padding:2px 10px 2px 0">'+g.t+'</td><td style="padding:2px 10px;text-align:right">'+(pv==null?"—":ex(pv))+'</td><td style="padding:2px 10px;text-align:right">'+(fv==null?"—":ex(fv))+'</td><td style="padding:2px 10px;text-align:right;'+col(dv,good)+'">'+(dv==null?"":ex(dv))+'</td></tr>'}).join("")}
    var pinx={naz:W.pin.naz,salon:W.pin.salon,dealer:W.pin.dealer,noorder:null};
    var th='<tr style="color:var(--text3);font-size:11.5px"><td></td><td style="padding:2px 10px;text-align:right">план</td><td style="padding:2px 10px;text-align:right">факт</td><td style="padding:2px 10px;text-align:right">разница</td></tr>';
    return'<div style="display:flex;gap:28px;flex-wrap:wrap;font-size:12.5px"><div><b>Поступления</b><table>'+th+rows(FIN_G,pinx,W.fin,true)+'</table>'+(W.nonsale?'<div style="color:var(--text3);margin-top:4px">Прочие поступления, не продажи: '+ex(W.nonsale)+'</div>':'')+'</div>'+
      '<div><b>Расходы</b><table>'+th+rows(OUT_G,W.pout,W.fout,false)+'</table><div style="color:var(--text3);margin-top:4px">План расходов по месяцам: '+(W.prior.map(function(m){return MS[+m.slice(5)-1]+" "+m.slice(2,4)}).join(", ")||"—")+'. ЭСФ со сроком оплаты на этой неделе (30 дней): '+ex(W.esf)+'</div></div></div>';
  }
  function nazView(R){
    var h='<div style="overflow:auto;max-height:340px;margin-bottom:14px"><table style="border-collapse:collapse;width:100%"><thead><tr><th style="'+TH+';text-align:left">Неделя</th><th style="'+TH+'">План Назарбаева</th><th style="'+TH+'">Факт</th><th style="'+TH+'">Разница</th><th style="'+TH+'">Накопленная разница</th></tr></thead><tbody>';
    var c=0,P=0,F=0;
    R.weeks.forEach(function(W){var f=W.future?null:W.fin.naz,d=f==null?null:f-W.pin.naz;if(d!=null){c+=d;P+=W.pin.naz;F+=f}
      h+='<tr><td style="'+TD+';text-align:left">'+W.n+'. '+ru(W.w)+'–'+ru(W.to)+'</td>'+tdv(W.pin.naz)+tdv(f)+tdv(d,col(d,true))+tdv(f==null?null:c,col(c,true))+'</tr>'});
    h+='<tr style="font-weight:700"><td style="'+TD+';text-align:left">Итого</td>'+tdv(P)+tdv(F)+tdv(F-P,col(F-P,true))+'<td style="'+TD+'"></td></tr></tbody></table></div>';
    h+='<div style="font-weight:600;margin:6px 0">Заказы Назарбаевой ('+R.naz.length+')</div><div style="overflow:auto;max-height:calc(100vh - 560px);min-height:200px"><table style="border-collapse:collapse;width:100%"><thead><tr><th style="'+TH+';text-align:left">Заказ</th><th style="'+TH+'">Дата заказа</th><th style="'+TH+'">Сумма</th><th style="'+TH+'">50% в день заказа</th><th style="'+TH+'">Передача</th><th style="'+TH+'">Оплачено (по заказу)</th><th style="'+TH+'">%</th><th style="'+TH+'">Первая оплата</th><th style="'+TH+'">Дней от заказа</th></tr></thead><tbody>';
    R.naz.forEach(function(o){var dd=o.p1?Math.round((U(o.p1)-U(o.od))/864e5):null;
      h+='<tr><td style="'+TD+';text-align:left"><a href="#" onclick="event.preventDefault();if(typeof openEditOrderModal===\'function\')openEditOrderModal(\''+esc(o.num)+'\')">'+esc(o.num)+'</a></td><td style="'+TD+'">'+ruY(o.od)+'</td><td style="'+TD+'">'+ex(o.s)+'</td><td style="'+TD+'">'+ex(o.s/2)+'</td><td style="'+TD+'" title="'+esc(o.hs)+'">'+(o.h?ruY(o.h):"нет даты")+'</td><td style="'+TD+'">'+ex(o.paid)+'</td><td style="'+TD+'">'+(o.s?Math.round(o.paid/o.s*100)+"%":"")+'</td><td style="'+TD+'">'+(o.p1?ruY(o.p1):"—")+'</td><td style="'+TD+'">'+(dd==null?"":dd)+'</td></tr>'});
    return h+'</tbody></table></div>';
  }
  function monthsView(R){
    var h='<table style="border-collapse:collapse;width:100%"><thead><tr><th style="'+TH+';text-align:left">Месяц</th><th style="'+TH+'">Поступления план</th><th style="'+TH+'">факт</th><th style="'+TH+'">разница</th><th style="'+TH+'">Расходы план</th><th style="'+TH+'">факт</th><th style="'+TH+'">разница</th><th style="'+TH+'">Поток план</th><th style="'+TH+'">факт</th></tr></thead><tbody>';
    for(var m=1;m<=12;m++){var ym=R.y+"-"+String(m).padStart(2,"0");var T=tot(R,function(W){return ymOf(W.w>=R.y+"-01-01"?W.w:R.y+"-01-01")===ym&&!W.future});
      h+='<tr><td style="'+TD+';text-align:left">'+MN[m-1]+'</td>'+tdv(T.P_in)+tdv(T.F_in)+tdv(T.F_in-T.P_in,col(T.F_in-T.P_in,true))+tdv(T.P_out)+tdv(T.F_out)+tdv(T.F_out-T.P_out,col(T.F_out-T.P_out,false))+tdv(T.P_in-T.P_out)+tdv(T.F_in-T.F_out)+'</tr>'}
    return h+'</tbody></table><div style="font-size:11.5px;color:var(--text3);margin-top:6px">Неделя относится к месяцу своего понедельника; первая неделя года — к январю. Будущие недели не входят.</div>';
  }

  window.pfnToggle=function(i){open[i]=!open[i];renderPlanFaktNedeli()};
  window.renderPlanFaktNedeli=function(){
    var body=document.getElementById("pfn-body");if(!body)return;
    var ysel=document.getElementById("pfn-year"),y=+(ysel&&ysel.value)||new Date().getFullYear();
    var view=(document.getElementById("pfn-view")||{}).value||"weeks";
    if(!cache[y]){
      body.innerHTML='<div style="padding:16px;color:var(--text3);text-align:center">Загружаю движения денег, заказы и реализации…</div>';
      load(y).then(function(){renderPlanFaktNedeli()},function(e){body.innerHTML='<div style="padding:16px;color:var(--red)">Не удалось загрузить данные: '+esc(e&&e.message)+'</div>'});
      return;
    }
    var R=cache[y];window._pfnLast=R;
    body.innerHTML=head(R)+notes(R)+(view==="months"?monthsView(R):view==="naz"?nazView(R):weekTable(R));
  };
  window.pfnReload=function(){cache={};open={};renderPlanFaktNedeli()};

  window.exportPlanFaktExcel=function(){
    var R=window._pfnLast;if(!R){alert("Сначала откройте отчёт");return}
    (window.erpLibs?erpLibs(["xlsx"]):Promise.resolve()).then(function(){
      var r=function(v){return v==null?"":Math.round(v)};
      var a=[["План-факт платёжного календаря по неделям "+R.y+", ₸ (данные по "+ruY(R.lastTx)+")"],[],["Неделя","С","По","План поступлений","Факт поступлений (продажи)","Разница","План расходов","Факт расходов","Разница","Поток план","Поток факт","Разница","Накопленная разница","Прочие поступления, не продажи","Примечание"]];
      R.weeks.forEach(function(W){a.push([W.n,ruY(W.w),ruY(W.to),r(W.P_in),W.future?"":r(W.F_in),r(W.D_in),r(W.P_out),W.future?"":r(W.F_out),r(W.D_out),r(W.P_in-W.P_out),W.future?"":r(W.F_in-W.F_out),r(W.D_net),r(W.cum),W.future?"":r(W.nonsale),W.future?"впереди":(W.partial?"неполная":"")])});
      var b=[["Неделя","С"].concat(IN_G.map(function(g){return"План: "+g.t}),FIN_G.map(function(g){return"Факт: "+g.t}),["Прочие поступления, не продажи"])];
      R.weeks.forEach(function(W){b.push([W.n,ruY(W.w)].concat(IN_G.map(function(g){return r(W.pin[g.k])}),FIN_G.map(function(g){return W.future?"":r(W.fin[g.k])}),[W.future?"":r(W.nonsale)]))});
      var c=[["Неделя","С"].concat(OUT_G.map(function(g){return"План: "+g.t}),OUT_G.map(function(g){return"Факт: "+g.t}),["ЭСФ со сроком на неделе (30 дн.)","План по месяцам"])];
      R.weeks.forEach(function(W){c.push([W.n,ruY(W.w)].concat(OUT_G.map(function(g){return r(W.pout[g.k])}),OUT_G.map(function(g){return W.future?"":r(W.fout[g.k])}),[r(W.esf),W.prior.join(", ")]))});
      var n=[["Заказ","Дата заказа","Сумма","50% в день заказа","Дата передачи","Откуда дата передачи","Оплачено по заказу","Первая оплата"]];
      R.naz.forEach(function(o){n.push([o.num,ruY(o.od),r(o.s),r(o.s/2),o.h?ruY(o.h):"нет",o.hs||"",r(o.paid),o.p1?ruY(o.p1):""])});
      var wb=XLSX.utils.book_new();
      [["Итог по неделям",a],["Поступления",b],["Расходы",c],["Назарбаева - заказы",n]].forEach(function(x){var ws=XLSX.utils.aoa_to_sheet(x[1]);ws["!cols"]=x[1][x[1].length>2?2:0].map(function(){return{wch:14}});XLSX.utils.book_append_sheet(wb,ws,x[0])});
      XLSX.writeFile(wb,"План-факт по неделям "+R.y+".xlsx");
    },function(e){alert("Excel не загрузился: "+(e&&e.message))});
  };

  function myDiv(){return document.getElementById("money-tab-planfakt")}
  window.showMoneyPlanFakt=function(el){
    document.querySelectorAll("#page-money .tab").forEach(function(t){t.classList.remove("active")});
    if(el)el.classList.add("active");
    document.querySelectorAll('[id^="money-tab-"]').forEach(function(e){e.style.display="none"});
    var fab=document.getElementById("money-fab");if(fab)fab.style.display="none";
    var me=myDiv();if(!me)return;me.style.display="";
    var ys=document.getElementById("pfn-year");
    if(ys&&!ys.options.length){var cy=new Date().getFullYear();for(var y=Math.max(cy,2026);y>=2026;y--){var op=document.createElement("option");op.value=y;op.textContent=y+" год";ys.appendChild(op)}}
    renderPlanFaktNedeli();
  };
  document.addEventListener("click",function(e){var t=e.target&&e.target.closest&&e.target.closest("#page-money .tab");if(t&&!/showMoneyPlanFakt/.test(t.getAttribute("onclick")||"")){var me=myDiv();if(me)me.style.display="none"}},true);
})();
