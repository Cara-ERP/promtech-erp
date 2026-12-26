/* Этап 3 разделения ERP (26.12.2026): разделы, которые грузятся при первом обращении.
   Для каждой вынесенной функции здесь стоит заглушка: первый вызов загружает файл раздела,
   после загрузки настоящие функции заменяют заглушки, и вызов выполняется. Дальше всё как раньше.
   Список функций строит сборка (build3.js); руками не править. */
(function(){
  var SECTIONS={"sklad":{"file":"erp-sklad.js?v=957d6e16","fns":["showEsfTab","esfReconLog","initEsfRecon","esfReconLinked","esfReconRemaining","esfReconSourceLinked","esfReconSourceAmount","esfReconIsLegalCounterparty","esfReconRefreshLinks","esfReconSyncSelectedFromLinks","esfReconRenderAll","esfReconSetSourceTab","esfReconGetPaymentRows","esfReconRenderPayments","esfReconToggleChecked","esfReconRecomputeActiveSource","esfReconUpdatePoolBar","esfReconClearPool","esfReconGetEsfCandidates","esfReconRenderEsfCandidates","esfReconSelectedSum","esfReconUpdateSumInfo","esfReconOnToggleEsf","esfReconClearSelection","esfReconPostLink","esfReconSavePoolLinks","esfReconSaveLinks","esfReconAutoMatch","esfReconAuditAdvanceLinks","esfReconDeleteAuditLink","esfReconAutoDistribute","filterEsfUnreconciled","abbreviateLegalForm","xmlFindText","xmlFindContainer","xmlNum","ddmmyyyyToIso","parseEsfXmlText","handleEsfXmlFiles","renderEsfXmlImportPreview","confirmEsfXmlImport","exportEsfGoodsToExcel","setEsfType","openEsfDetail","esfNormSupplier","esfLinkedReceipts","esfConfirmNotLinked","esfReceiptDoc","esfRenderLinkBar","esfLinkReceipt","acceptEsfMatched","createExpenseFromEsf","updateEsfExpSubcat","saveEsfExpense","acceptItemToWarehouse","showAccrualHistory","recalcSalaries","openMergeSuppliersModal","findCounterpartySpellingGroups","openSpellingGroupsModal","renderSpellingGroups","mergeSpellingGroup","openOrphanSuppliersModal","renderOrphanSuppliers","createSupplierFromOrphan","importSuppliersFromEsf","showSupTab","renderSupCategories","renderSupRating","renderSupHistory","populateSupCardExpCat","updateSupCardExpSubcat","openSupplierCard","saveSupplierCard","fixLegalFormsInDb","renameSupplierInMoneyTx","deleteSupplier","saveSupplier","filterSuppliers","onPurPeriodChange","openSupplierReconciliation","filterPurDebts","exportPurDebtsXlsx","renderPurchases","renderPurchKanban","renderPurchKPIs","purDebt","openPurchaseModal","exportPurchasesToExcel","apSetTerm","apEsc","apFmtDate","renderAP","apFilteredRows","apFilterChanged","renderAPKpi","apOverdueCell","renderAPTable","apToggleDet","renderAPAging","renderAPBySupplier","exportAPtoExcel","openPaymentModal","renderPaymentHistory","savePayment","exportARtoExcel","getWhIdByCategory","getStockByWh","getStockByWs","whEsc","whNum","whToday","whFmtDate","whWhName","whWsName","whNextNum","whDocToRow","whInvDiff","whDocTotal","whSourceDocs","whSourceDone","whEsfItemDoc","findAliasByName","resolveAlias","loadAliasesFromDB","renderAliases","deleteAlias","openAliasModalFor","saveAlias","updateAliasPreview","promptAliasFind","confirmAliasFind","showWhTab","renderWhWarehouses","filterWhByPhysical","renderWhStocks","filterWhByCat","filterWhByWh","renderWhWorkshops","whDocDirection","renderWhDocs","viewWhDoc","whConfirmStock","whAfterChange","whPostDoc","whUnpostDoc","whDeleteDraft","whEditDraft","openWhDoc","toggleWhDocOrder","addWhDocItem","renderWhDocItems","whDocItemMat","updateWhDocTotal","saveWhDoc","whInvLoadDraft","whInvSet","whInvTotals","renderWhInventory","startInventory","saveInventoryDraft","applyInventory","renderWhJournal","deleteWarehouseRow","openAddMaterialModal","selectMatCategory","addMatBackToStep1","saveNewMaterial","grRebuildFromDocs","grNewKey","initPurchasesExtra","showPurchExtraTab","setMreqView","saveMaterialRequestManual","renderPlanFact","whItem_unit","renderNormsGrid","openNormsModal","addNormRow","updateNormRow","removeNormRow","renderNormsRows","saveNorms","renderGoodsReceipts","openNewGoodsReceiptModal","grSetPostBtn","openGoodsReceiptModal","findAliasFor","addGrItemRow","removeGrItemRow","updateGrItemField","renderGrItemsTable","saveGoodsReceipt","grPostToStock"]}};
  var P={};
  window.erpSection=function(name){
    var s=SECTIONS[name];if(!s)return Promise.reject(new Error(name));
    if(s.done)return Promise.resolve();
    if(P[name])return P[name];
    P[name]=new Promise(function(res,rej){var el=document.createElement("script");el.src=s.file;el.async=false;
      el.onload=function(){s.done=true;try{if(window.erpLazyWrap)window.erpLazyWrap()}catch(e){}res()};
      el.onerror=function(){P[name]=null;el.remove();rej(new Error(name))};document.head.appendChild(el)});
    return P[name];
  };
  Object.keys(SECTIONS).forEach(function(sec){
    SECTIONS[sec].fns.forEach(function(n){
      if(typeof window[n]==="function")return;
      var stub=function(){var self=this,args=arguments;
        return window.erpSection(sec).then(function(){var f=window[n];
          if(typeof f!=="function"||f===stub)throw new Error("нет функции "+n);return f.apply(self,args)},
          function(e){alert("Не удалось загрузить раздел программы. Проверьте интернет и обновите страницу.");throw e})};
      stub.__erpStub=sec;window[n]=stub;
    });
  });
})();
