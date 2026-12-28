/* 💲 Пересчёт скидки при ручной правке цены в окне «Редактировать заказ» (28.12.2026).
   Раньше: в строке со скидкой (Цена по прайсу → −60% … = итог) новое число в «Цена/ед»
   сохранялось как итоговая цена, а расчёт оставался старым.
   Теперь: если в строке есть расчёт скидок/наценок и цену меняют руками, введённое число
   считается новой ценой по прайсу, и все шаги расчёта применяются к нему заново.
   Под строкой появляется ссылка «оставить N итоговой ценой» — тогда расчёт снимается. */
(function(){
  const fmt=n=>Math.round(n).toLocaleString("ru-RU");
  function ecsNote(row){
    if(row.dataset.adjReset)return "";
    if(row.dataset.adjNote)return String(row.dataset.adjNote);
    try{const pn=JSON.parse(row.dataset.attrs||"{}")["Цена по прайсу"];if(pn&&/→/.test(pn))return String(pn)}catch(e){}
    return "";
  }
  /* Тот же расчёт, другая база: меняем число в первой части и в «(база)», убираем хвост «= ₸…». */
  function ecsRebase(note,base){
    let s=String(note||"").replace(/Итого по заказу[\s\S]*$/,"").replace(/[\s\u00a0]+/g," ").trim();
    const parts=s.split(" → ").map(x=>x.trim()).filter(Boolean);
    if(parts.length<2)return null;
    const num=/\d[\d\s.,]*\d|\d/;
    parts[0]=fmt(base)+" ₸";
    if(/\(база\)/.test(parts[1]))parts[1]=parts[1].replace(num,fmt(base));
    const last=parts.length-1;
    if(last>=1)parts[last]=parts[last].replace(/\s*=\s*₸?\s*[\d\s.,]+\s*$/,"").trim();
    return parts.join(" → ");
  }
  function ecsHint(row,html){
    let h=row.querySelector(".ecs-hint");
    if(!html){if(h)h.remove();return}
    if(!h){h=document.createElement("div");h.className="ecs-hint";h.style.cssText="font-size:12px;margin:0 0 8px;color:var(--text3)";const n=row.querySelector(".eoi-adjnote");if(n&&n.parentNode)n.parentNode.insertBefore(h,n.nextSibling);else row.appendChild(h)}
    h.innerHTML=html;
  }
  function ecsRecalc(inp){
    const row=inp.closest(".item-card");
    if(!row||!row.closest("#eo-items")||inp.readOnly)return;
    const typed=parseFloat(inp.value)||0;
    if(!(typed>0)){ecsHint(row,"");return}
    const note=ecsNote(row);if(!note)return;
    if(typeof oixParseAdj!=="function")return;
    const qty=parseFloat((row.querySelector(".eoi-qty")||{}).value)||1;
    const nn=ecsRebase(note,typed);if(!nn)return;
    const adj=oixParseAdj(nn,qty);
    if(!adj||!adj.steps.some(s=>!s.raw))return;
    const fin=Math.max(0,Math.round(adj.computed*100)/100);
    row.dataset.ecsTyped=typed;
    row.dataset.base=typed;
    row.dataset.adjNote=nn;
    delete row.dataset.adjReset;
    inp.value=fin;
    const box=document.getElementById("eadj-"+row.id);if(box)box.style.display="none";
    if(typeof editAdjNote==="function")editAdjNote(row.id);
    if(typeof updateEditOrderTotal==="function")updateEditOrderTotal();
    ecsHint(row,"Скидки пересчитаны от новой цены по прайсу ₸"+fmt(typed)+" → итог ₸"+fmt(fin)+'. <a href="#" onclick="ecsKeepTyped(\''+row.id+'\');return false">Оставить ₸'+fmt(typed)+" итоговой ценой, без скидок</a>");
  }
  window.ecsKeepTyped=function(rowId){
    const row=document.getElementById(rowId);if(!row)return;
    const typed=parseFloat(row.dataset.ecsTyped)||0;if(!(typed>0))return;
    const inp=row.querySelector(".eoi-price");if(inp)inp.value=typed;
    row.dataset.base=typed;delete row.dataset.adjNote;row.dataset.adjReset="1";
    if(typeof editAdjNote==="function")editAdjNote(rowId);
    if(typeof updateEditOrderTotal==="function")updateEditOrderTotal();
    ecsHint(row,"Цена ₸"+fmt(typed)+" оставлена итоговой, расчёт скидок снят.");
  };
  window.ecsRebase=ecsRebase;
  document.addEventListener("change",e=>{const t=e.target;if(t&&t.classList&&t.classList.contains("eoi-price"))ecsRecalc(t)},true);
})();
