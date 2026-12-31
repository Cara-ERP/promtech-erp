/* «🧾 Нормы материалов» (этап 3 «Себестоимости до заказа», 31.12.2026): что и сколько уходит на 1 изделие модели.
   Открывается из Техподготовки (кнопка в шапке) и из калькулятора «🧮 Себестоимость до заказа».
   Цена строки: своя цена, иначе последняя цена из ЭСФ по справочнику материалов (цена поставщика / коэффициент единицы).
   Черновик для моделей SKY/ANY/AIR/NEO со спецификацией фасадов КТО: МДФ рамы, МДФ филёнки, стекло — по тем же формулам,
   что «📐 Просчёт КР» (планки, филёнки, отход 10%). Корпус (крышка, дно, задняя стенка, ящики, ножки, фурнитура) дописывается вручную.
   Запись только функцией erp_mm_save (КТО — раздел «Техподготовка», Дархан, директор, гл. бухгалтер). */
(function(){
  var D=null,loading=null,M=null; // M — открытое окно
  var SHEET_M2=2.8*2.07;
  var FD_CFG={shoulder:{SKY:40,ANY:30,AIR:40,NEO:40},verAdd:10,filGap:1,waste:{frame:10,mdf:10,glass:0}};
  function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
  function tg(n){return n==null||!isFinite(n)?"—":Math.round(n).toLocaleString("ru-RU")}
  function q2(n){return n==null||!isFinite(n)?"":String(Math.round(n*1000)/1000).replace(".",",")}
  function norm(x){return String(x||"").toLowerCase().replace(/ё/g,"е").replace(/\s+/g," ").trim()}
  function num(v){var t=String(v==null?"":v).replace(/[\s\u00a0\u202f]/g,"").replace(",",".");var x=parseFloat(t);return isNaN(x)?0:x}
  function dt(d){return d?String(d).slice(0,10).split("-").reverse().join("."):""}
  function canEdit(){try{var l=String(window._currentUser||"").toLowerCase();if(["director","accountant","darhan"].indexOf(l)>=0)return true;
    var r=(typeof getCurrentRole==="function"&&getCurrentRole())||{};var p=r.pages||[];return Array.isArray(p)&&p.indexOf("tekhprep")>=0}catch(e){return false}}

  function load(force){
    if(D&&!force)return Promise.resolve(D);if(loading&&!force)return loading;
    var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    function get(path){return fetch(SUPABASE_URL+"/rest/v1/"+path,{headers:H}).then(function(r){if(!r.ok)throw new Error("ошибка "+r.status);return r.json()})}
    function pages(t,p){if(typeof sbFetchPagesFast==="function")return sbFetchPagesFast(t,p,1000,{offset:true});
      var acc=[];function step(o){return get(t+"?"+p+"&limit=1000&offset="+o).then(function(a){acc=acc.concat(a);return a.length===1000?step(o+1000):acc})}return step(0)}
    var soft=function(p){return p.catch(function(){return[]})};
    loading=Promise.all([
      pages("products","select=id,name,category,price_retail&active=eq.true&order=name.asc"),
      soft(get("erp_materials?select=id,name,unit,category,active&order=name.asc")),
      soft(pages("erp_mat_names","select=material_id,sup_key,their_key,their_unit,coeff,skip&order=id.asc")),
      soft(pages("v_mat_esf_names","select=sup_key,their_key,their_name,supplier_name,last_price,last_date,material_id&order=their_key.asc")),
      soft(pages("erp_model_materials","select=product_id,line_no,material_id,name,qty,unit,price_hand,note,src,updated_by,updated_at&order=product_id.asc,line_no.asc")),
      soft(get("app_settings?select=key,value&key=like.facade_*"))
    ]).then(function(a){
      var mats={};(a[1]||[]).forEach(function(m){mats[m.id]=m});
      var coef={};(a[2]||[]).forEach(function(n){if(n.material_id!=null)coef[n.sup_key+"|"+n.their_key]={k:+n.coeff||1,skip:n.skip}});
      var price={};(a[3]||[]).forEach(function(e){var m=e.material_id;if(m==null||!(+e.last_price>0))return;var c=coef[e.sup_key+"|"+e.their_key]||{k:1};if(c.skip)return;
        var p={price:+e.last_price/(c.k||1),date:e.last_date,sup:e.supplier_name,their:e.their_name};var o=price[m];if(!o||String(p.date)>String(o.date))price[m]=p});
      var mm={};(a[4]||[]).forEach(function(r){(mm[r.product_id]=mm[r.product_id]||[]).push(r)});
      var specs={},cfg=JSON.parse(JSON.stringify(FD_CFG));(a[5]||[]).forEach(function(r){if(r.key==="facade_cfg"&&r.value){var v=r.value;if(v.shoulder)Object.assign(cfg.shoulder,v.shoulder);["verAdd","filGap"].forEach(function(k){if(v[k]!=null&&v[k]!=="")cfg[k]=+v[k]});if(v.waste)Object.assign(cfg.waste,v.waste)}
        else if(String(r.key).indexOf("facade_spec:")===0&&r.value&&r.value.code)specs[r.value.code]=r.value});
      D={prod:a[0]||[],mats:mats,matList:(a[1]||[]).filter(function(m){return m.active!==false}),price:price,mm:mm,specs:specs,cfg:cfg};loading=null;return D;
    },function(e){loading=null;throw e});
    return loading}

  function linePrice(l){if(l.price_hand!=null&&l.price_hand!=="")return{price:+l.price_hand,src:"своя цена"};
    var p=l.material_id!=null&&D.price[l.material_id];return p?{price:p.price,src:"ЭСФ "+dt(p.date)+(p.sup?", "+p.sup:"")}:{price:null,src:"нет цены"}}
  function calcLines(lines){var tot=0,miss=0;var out=(lines||[]).map(function(l){var p=linePrice(l),s=p.price!=null?num(l.qty)*p.price:null;if(s!=null)tot+=s;else miss++;
      return{name:l.name,qty:+l.qty,unit:l.unit,material_id:l.material_id,price:p.price,psrc:p.src,sum:s,src:l.src}});return{lines:out,total:tot,missing:miss}}

  // для калькулятора
  window.erpNormsReady=function(force){return load(force)};
  window.erpNormsGet=function(pid){if(!D||!pid||!D.mm[pid]||!D.mm[pid].length)return null;var r=calcLines(D.mm[pid]);r.updated_by=D.mm[pid][0].updated_by;r.updated_at=D.mm[pid][0].updated_at;return r};
  window.erpNormsCanEdit=canEdit;

  // код модели и спецификация КТО
  function fdCodeOf(name){if(typeof window.fdCode==="function")return window.fdCode(name);var s=String(name||"").toUpperCase().replace(/СКАЙ/g,"SKY").replace(/ЭНИ/g,"ANY").replace(/ЭЙР/g,"AIR").replace(/НЕО/g,"NEO");
    var m=s.match(/(?:^|[^A-Z])(SKY|ANY|AIR|NEO)(?:\s+BENT)?[\s\-]*(KS|KN|VN|SN|K|V|S)[\s\-]*(\d{1,2})([FP])?(?![0-9])/);return m?m[1]+" "+m[2]+m[3]+(m[4]||""):""}
  function specOf(p){var c=fdCodeOf(p&&p.name);return c&&D.specs[c]?D.specs[c]:null}
  function pieces(p,coll,cfg){var out=[],q=+p.qty||0;
    if(p.formula!==false){var P=+p.plank||0,X=+p.x||0,Y=+p.y||0,sh=p.shoulder!=null&&p.shoulder!==""?+p.shoulder:+cfg.shoulder[coll]||0;var ver=X+(+cfg.verAdd||0),gor=Y-2*P+sh;
      out.push({mat:"frame",thk:p.frame||"",len:ver,wid:P,qty:2*q});out.push({mat:"frame",thk:p.frame||"",len:gor,wid:P,qty:2*q});
      if(p.fill==="mdf"||p.fill==="glass")out.push({mat:p.fill,thk:p.fillThk||"",len:X-2*P+sh,wid:gor-(+cfg.filGap||0),qty:q})}
    (p.extras||[]).forEach(function(e){var thk=e.thk==="shelf"?(+e.len>900||+e.wid>900?8:6):e.thk;out.push({mat:e.mat||"frame",thk:thk||"",len:+e.len||0,wid:+e.wid||0,qty:+e.qty||0})});
    return out.filter(function(x){return x.len>0&&x.wid>0&&x.qty>0})}
  function matByThk(thk){var t=String(thk).replace(/\D/g,"");if(!t)return null;var best=null;
    D.matList.forEach(function(m){var n=norm(m.name);if(!/мдф/.test(n)||/ламин/.test(n))return;var ok=new RegExp("(^|[^0-9])0?"+t+"(?![0-9])").test(n.replace(/2[,.]?8|2[,.]?07|2800|2070/g," "));if(!ok)return;
      var p=D.price[m.id];if(!best||(p&&(!D.price[best.id]||String(p.date)>String(D.price[best.id].date))))best=m});return best}
  function draftFromSpec(prod){var sp=specOf(prod);if(!sp)return null;var coll=String(sp.code).split(" ")[0],cfg=D.cfg,agg={};
    (sp.parts||[]).forEach(function(p){pieces(p,coll,cfg).forEach(function(x){var k=x.mat+"|"+x.thk;var a=agg[k]||(agg[k]={mat:x.mat,thk:x.thk,m2:0});a.m2+=x.len*x.wid*x.qty/1e6})});
    return Object.keys(agg).sort().map(function(k){var a=agg[k],w=1+(+cfg.waste[a.mat]||0)/100,m2=a.m2*w;
      if(a.mat==="glass")return{name:"Стекло "+(a.thk?a.thk+" мм":"")+" (фасады)",qty:Math.round(m2*1000)/1000,unit:"м²",material_id:null,price_hand:null,src:"kto",note:"по спецификации КТО "+sp.code+", отход "+(cfg.waste.glass||0)+"%"};
      var mt=matByThk(a.thk),lbl=a.mat==="frame"?"МДФ рамы":"МДФ филёнки";
      return{name:mt?mt.name:lbl+" "+a.thk+" мм",qty:Math.round(m2/SHEET_M2*1000)/1000,unit:"лист",material_id:mt?mt.id:null,price_hand:null,src:"kto",note:lbl+" "+a.thk+" мм: "+q2(m2)+" м² с отходом "+(cfg.waste[a.mat]||0)+"%, лист 2,8×2,07; спецификация КТО "+sp.code}})}
  window.erpNormsDraft=function(pid){if(!D)return null;var p=D.prod.filter(function(x){return x.id===pid})[0];return p?draftFromSpec(p):null};

  // окно
  function ov(){var o=document.getElementById("mm-ov");if(!o){o=document.createElement("div");o.id="mm-ov";o.style.cssText="position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:1200;display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:30px 10px";
      o.addEventListener("mousedown",function(e){if(e.target===o)window.mmClose()});document.body.appendChild(o)}return o}
  window.mmClose=function(){if(M&&M.dirty&&!confirm("Нормы не сохранены. Закрыть без сохранения?"))return;var o=document.getElementById("mm-ov");if(o)o.remove();var cb=M&&M.onClose;M=null;if(cb)cb()};
  window.erpNormsOpen=function(pid,onClose){var o=ov();o.innerHTML='<div class="card" style="width:900px;max-width:96vw;padding:16px;text-align:center;color:var(--text3)">Загрузка норм и цен из ЭСФ…</div>';
    load(true).then(function(){M={pid:pid||null,lines:null,dirty:false,q:"",onClose:onClose||null,busy:false};if(pid)pick(pid);render()},function(e){o.innerHTML='<div class="card" style="padding:16px;color:var(--red)">Не удалось загрузить: '+esc(e.message)+' <button class="btn btn-ghost btn-sm" onclick="mmClose()">Закрыть</button></div>'})};
  function pick(pid){M.pid=pid;M.lines=(D.mm[pid]||[]).map(function(r){return{name:r.name,qty:+r.qty,unit:r.unit||"",material_id:r.material_id,price_hand:r.price_hand,note:r.note||"",src:r.src||"hand"}});M.dirty=false}
  function prodOf(pid){return D.prod.filter(function(x){return x.id===pid})[0]||null}
  function render(){var o=ov();if(!M)return;var ed=canEdit(),p=M.pid?prodOf(M.pid):null,h='<div class="card" style="width:960px;max-width:96vw;padding:14px 16px">';
    h+='<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:15px">🧾 Нормы материалов на 1 изделие</b><span style="flex:1"></span>'+(p?'<button class="btn btn-ghost btn-sm" onclick="mmBack()">← Все модели</button>':'')+'<button class="btn btn-ghost btn-sm" onclick="mmClose()">✕</button></div>';
    if(!p){var w=norm(M.q).split(" ").filter(Boolean),withN=Object.keys(D.mm).length;
      h+='<div style="font-size:12px;color:var(--text3);margin-bottom:6px">Нормы заведены у '+withN+' моделей. Спецификации фасадов КТО есть у '+Object.keys(D.specs).length+' моделей — для них можно сделать черновик.</div>';
      h+='<input class="form-input" id="mm-q" style="width:100%" placeholder="Найдите модель каталога" value="'+esc(M.q)+'" oninput="mmQ(this.value)" autocomplete="off">';
      var list=D.prod.filter(function(x){var n=norm(x.name);return w.length?w.every(function(t){return n.indexOf(t)>=0}):(D.mm[x.id]||specOf(x))}).slice(0,60);
      h+='<div style="max-height:60vh;overflow:auto;margin-top:6px">'+(list.length?list.map(function(x){var g=window.erpNormsGet(x.id);return'<div style="display:flex;gap:10px;padding:6px 4px;border-top:1px solid var(--border);cursor:pointer;font-size:12.5px" onclick="mmPick(\''+x.id+'\')"><span style="flex:1">'+esc(x.name)+'</span><span style="color:var(--text3)">'+(g?'строк: '+g.lines.length+' · '+tg(g.total)+' ₸'+(g.missing?' · без цены '+g.missing:''):specOf(x)?'есть спецификация КТО':'норм нет')+'</span></div>'}).join(""):'<div style="color:var(--text3);padding:8px">Ничего не найдено</div>')+'</div>';
      h+='</div>';o.innerHTML=h;var qi=document.getElementById("mm-q");if(qi&&document.activeElement!==qi){qi.focus();qi.setSelectionRange(qi.value.length,qi.value.length)}return}
    var sp=specOf(p),r=calcLines(M.lines);
    h+='<div style="font-size:13px;margin-bottom:6px"><b>'+esc(p.name)+'</b> <span style="color:var(--text3)">· розница '+tg(p.price_retail)+' ₸ · '+esc(p.category||"")+'</span></div>';
    if(!ed)h+='<div style="font-size:12px;color:var(--text3);margin-bottom:6px">Только просмотр: нормы меняют КТО, Дархан, директор и гл. бухгалтер.</div>';
    h+='<datalist id="mm-ml">'+D.matList.map(function(m){var pr=D.price[m.id];return'<option value="'+esc(m.name)+'">'+(pr?tg(pr.price)+' ₸':'')+'</option>'}).join("")+'</datalist>';
    h+='<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:12.5px"><thead><tr style="color:var(--text3);font-size:11px;text-align:left"><th style="padding:4px">Материал</th><th style="padding:4px">Кол-во</th><th style="padding:4px">Ед.</th><th style="padding:4px">Цена за ед., ₸</th><th style="padding:4px;text-align:right">Сумма, ₸</th><th></th></tr></thead><tbody>';
    var dis=ed?"":" disabled";
    M.lines.forEach(function(l,i){var c=r.lines[i];
      h+='<tr style="border-top:1px solid var(--border)"><td style="padding:4px;min-width:260px"><input class="form-input" list="mm-ml" style="width:100%" value="'+esc(l.name)+'" onchange="mmSet('+i+',\'name\',this.value)"'+dis+'><div style="font-size:10.5px;color:var(--text3)">'+(l.material_id!=null?'справочник':'не из справочника')+(l.src==="kto"?' · черновик КТО':'')+(l.note?' · '+esc(l.note):'')+'</div></td>'
        +'<td style="padding:4px"><input class="form-input" style="width:80px" value="'+q2(l.qty)+'" oninput="mmSet('+i+',\'qty\',this.value)"'+dis+'></td>'
        +'<td style="padding:4px"><input class="form-input" style="width:60px" value="'+esc(l.unit||"")+'" oninput="mmSet('+i+',\'unit\',this.value)"'+dis+'></td>'
        +'<td style="padding:4px"><input class="form-input" style="width:100px" value="'+(l.price_hand!=null&&l.price_hand!==""?tg(l.price_hand):"")+'" placeholder="'+(c.price!=null&&l.price_hand==null?tg(c.price):'цена')+'" oninput="mmSet('+i+',\'price_hand\',this.value)"'+dis+'><div style="font-size:10.5px;color:var(--text3)" id="mm-ps'+i+'">'+esc(c.psrc)+'</div></td>'
        +'<td style="padding:4px;text-align:right;font-family:monospace" id="mm-s'+i+'">'+(c.sum!=null?tg(c.sum):'—')+'</td>'
        +'<td>'+(ed?'<a href="#" onclick="mmDel('+i+');return false">✕</a>':'')+'</td></tr>'});
    if(!M.lines.length)h+='<tr><td colspan="6" style="padding:8px;color:var(--text3)">Норм пока нет.'+(sp?' Можно начать с черновика по спецификации фасадов КТО.':' Добавьте строки: материал из справочника (цена подставится из ЭСФ) или своё название и цену.')+'</td></tr>';
    h+='</tbody></table></div>';
    h+='<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><b id="mm-tot">Итого на 1 изделие: '+tg(r.total)+' ₸'+(r.missing?' (без цены: '+r.missing+')':'')+'</b><span style="flex:1"></span>'
      +(ed?'<button class="btn btn-ghost btn-sm" onclick="mmAdd()">+ Строка</button>'+(sp?'<button class="btn btn-ghost btn-sm" onclick="mmDraft()" title="Фасады и боковины по спецификации КТО '+esc(sp.code)+'">📐 Черновик из спецификации КТО</button>':'')+'<button class="btn btn-primary btn-sm" onclick="mmSave()"'+(M.busy?' disabled':'')+'>💾 Сохранить</button>':'')+'</div>';
    h+='<div style="font-size:11px;color:var(--text3);margin-top:8px;line-height:1.6">Количество — на одно изделие в размере каталога. Цена: если вписана своя — берётся она, иначе последняя цена из ЭСФ по справочнику материалов (раздел Закупки → «📚 Справочник материалов»). Черновик КТО считает только фасады и боковины (рамы, филёнки, стекло, отход 10%) — крышку, дно, заднюю стенку, ящики, ножки, фурнитуру, лак и краску допишите сами.'+(p&&D.mm[p.id]&&D.mm[p.id][0]?' Сохранено: '+esc(D.mm[p.id][0].updated_by||"")+', '+dt(D.mm[p.id][0].updated_at)+'.':'')+'</div>';
    h+='</div>';o.innerHTML=h}
  function refresh(){var r=calcLines(M.lines);r.lines.forEach(function(c,i){var e=document.getElementById("mm-s"+i);if(e)e.textContent=c.sum!=null?tg(c.sum):"—";var f=document.getElementById("mm-ps"+i);if(f)f.textContent=c.psrc});
    var t=document.getElementById("mm-tot");if(t)t.textContent="Итого на 1 изделие: "+tg(r.total)+" ₸"+(r.missing?" (без цены: "+r.missing+")":"")}
  window.mmQ=function(v){M.q=v;render()};
  window.mmPick=function(pid){pick(pid);render()};
  window.mmBack=function(){if(M.dirty&&!confirm("Нормы не сохранены. Вернуться к списку без сохранения?"))return;M.pid=null;M.dirty=false;render()};
  window.mmAdd=function(){M.lines.push({name:"",qty:1,unit:"",material_id:null,price_hand:null,note:"",src:"hand"});M.dirty=true;render()};
  window.mmDel=function(i){M.lines.splice(i,1);M.dirty=true;render()};
  window.mmSet=function(i,k,v){var l=M.lines[i];if(!l)return;M.dirty=true;
    if(k==="name"){l.name=String(v||"").trim();var hit=D.matList.filter(function(m){return norm(m.name)===norm(v)})[0];l.material_id=hit?hit.id:null;if(hit&&!l.unit)l.unit=hit.unit||"";render();return}
    if(k==="qty")l.qty=num(v);else if(k==="unit")l.unit=v;else if(k==="price_hand")l.price_hand=String(v).trim()===""?null:num(v);refresh()};
  window.mmDraft=function(){var p=prodOf(M.pid),d=p&&draftFromSpec(p);if(!d)return;
    if(M.lines.some(function(l){return l.src==="kto"})&&!confirm("Строки прошлого черновика КТО заменятся новыми. Продолжить?"))return;
    M.lines=M.lines.filter(function(l){return l.src!=="kto"}).concat(d);M.dirty=true;render()};
  window.mmSave=function(){if(!M||M.busy)return;var bad=M.lines.filter(function(l){return!l.name||!(num(l.qty)>0)});if(bad.length){alert("У каждой строки должно быть название и количество больше нуля.");return}
    M.busy=true;render();var H=typeof sbHeaders!=="undefined"?sbHeaders:{};
    fetch(SUPABASE_URL+"/rest/v1/rpc/erp_mm_save",{method:"POST",headers:Object.assign({},H,{"Content-Type":"application/json"}),body:JSON.stringify({p_product:M.pid,p_lines:M.lines.map(function(l){return{name:l.name,qty:num(l.qty),unit:l.unit||null,material_id:l.material_id,price_hand:l.price_hand,note:l.note||null,src:l.src}})})})
      .then(function(r){return r.text().then(function(t){if(!r.ok){var x=t;try{x=JSON.parse(t).message||t}catch(e){}throw new Error(x)}return t})})
      .then(function(){return load(true)}).then(function(){M.busy=false;var pid=M.pid;pick(pid);render();if(typeof toast==="function")toast("Нормы сохранены")},function(e){M.busy=false;render();alert("Не сохранилось: "+e.message)})};
})();
