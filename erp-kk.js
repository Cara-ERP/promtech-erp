/* kk: конструкторы КТО — только Тукен, Нурланов, Дархан (по слову Ерлана 23.12.2026) */
(function(){
var KTO_DESIGNERS=["Тукен Ильяс Ануарбекулы","Нурланов Ельдос Куралбаевич","Колка Дархан"];
window.KTO_DESIGNERS=KTO_DESIGNERS;
function install(){var o=window.tpPeopleList;if(typeof o!=="function"||o._kk)return;var w=function(){var s=new Set(KTO_DESIGNERS);try{(TP.cards||[]).forEach(function(c){if(c&&c.designer)s.add(c.designer)})}catch(e){}return Array.from(s)};w._kk=1;window.tpPeopleList=w}
install();if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",install);
})();
