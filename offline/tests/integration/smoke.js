async ()=>{
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 const markers=[['','PO'],['*','PS'],['**','PS2'],['^','Me-P'],['!','PN(dmi)'],['#','MsPA']];
 const capCases=[];
 for(const [marker,code] of markers)for(const n of [2,3]){
  const cap='('+'p'.repeat(n)+')';
  for(const seq of [cap+marker+'rC','rC'+marker+cap,cap+marker+'rCrA'+marker+cap]){
   const x=MoleculeBuilder.start(seq);
   const view=StructurePresentation.schematic(MoleculeBuilder.record(x));
   check(view.supported&&view.svg.includes('P'+n+(code==='PO'?'':' '+code)),seq+' schematic terminal label');
   Reactions.validate(x.graph);
   check(Lite.calculate(seq).canonical_sequence===seq,seq+' canonical');
   capCases.push(seq);
  }
 }
 const ag=Lite.toAssemblyGraph('(pp)*rC');
 const term=ag.terminations.find(t=>t.kind==='linkage');
 term.linkages[1]='PS2';
 let unsupported;
 try{Lite.expandAssemblyGraph(ag);}catch(e){unsupported=e.reasonCode;}
 check(unsupported==='UNDEFINED_MODIFIED_POLYPHOSPHATE','distal modification diagnosis');
 const missing=Lite.calculateSafe('(pp)*[C6N]rC');
 check(missing.errors[0]?.reasonCode==='MISSING_ATTACHMENT_SITE','missing terminal alcohol diagnosis');
 document.querySelector('#input').value='(pp)*rC';
 document.querySelector('#run').click();
 check(document.querySelector('#viewer svg'),'sequence workspace did not render');
 const invariant=SandboxValidation.run();
 check(invariant.pass,JSON.stringify(invariant.rows.filter(r=>r.status==='FAIL')));
 const byId=id=>document.getElementById(id);
 function attach(id,file){
  const transfer=new DataTransfer();
  transfer.items.add(file);
  byId(id).files=transfer.files;
  return byId(id).onchange({target:byId(id)});
 }
 async function verifyQuoteZIP(id,expected){
  const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click;
  let blob;
  URL.createObjectURL=data=>{blob=data;return create.call(URL,data);};
  HTMLAnchorElement.prototype.click=()=>{};
  try{await byId(id).onclick();}
  finally{URL.createObjectURL=create;HTMLAnchorElement.prototype.click=click;}
  check(blob,id+' did not download a ZIP');
  const zip=await JSZip.loadAsync(await blob.arrayBuffer());
  const names=Object.keys(zip.files).sort();
  check(JSON.stringify(names)===JSON.stringify([...expected,'results.xlsx'].sort()),id+' has unexpected files: '+names);
  const book=XLSX.read(await zip.file('results.xlsx').async('uint8array'),{type:'array'});
  const rows=XLSX.utils.sheet_to_json(book.Sheets.Results);
  check(rows.length===1&&typeof (rows[0].epsilon260??rows[0]['ε₂₆₀ (L·mol⁻¹·cm⁻¹)'])==='number',id+' lost numeric optical values');
  check(rows[0]['OD Status']&&rows[0]['Exact Mass']>0,id+' lost quotation values');
  return names;
 }
 const csv=new File(['ID,Sequence\nQuote,rCrA\n'],'quote.csv',{type:'text/csv'});
 byId('language').value='en';
 byId('language').dispatchEvent(new Event('change'));
 document.querySelector('[data-page=batch]').click();
 await attach('batchfile',csv);
 await byId('batchpreview').onclick();
 const originalDrawing=LocalViewers.chemicalDrawing;
 let quoteBeforeDrawing=false;
 LocalViewers.chemicalDrawing=(...args)=>{
  const quote=byId('batchtable').querySelector('tr:nth-child(2)');
  quoteBeforeDrawing=Boolean(quote?.textContent.includes('Quote')&&quote.cells.length===10);
  return originalDrawing(...args);
 };
 try{await byId('batchstructures').onclick();}
 finally{LocalViewers.chemicalDrawing=originalDrawing;}
 check(quoteBeforeDrawing,'quotation row was unavailable before drawing');
 const postDefault=await verifyQuoteZIP('batchzip',['Quote.cdxml']);
 const sequenceBook=XLSX.utils.book_new();
 XLSX.utils.book_append_sheet(sequenceBook,XLSX.utils.aoa_to_sheet([
  ['Sequence No.','Compound ID','Sequence'],[1,'Quote','rCrA']
 ]),'Sequences');
 await attach('sequenceBatchFile',new File([XLSX.write(sequenceBook,{type:'array',bookType:'xlsx'})],'quote.xlsx'));
 await byId('sequenceBatchPreview').onclick();
 await byId('sequenceBatchRun').onclick();
 const sequenceDefault=await verifyQuoteZIP('sequenceBatchStructures',['Quote.cdxml']);
 byId('sequenceBatchSchematic').checked=true;
 await byId('sequenceBatchRun').onclick();
 const sequenceAdvanced=await verifyQuoteZIP('sequenceBatchStructures',['Quote.cdxml','Quote.svg']);
 return {capCases,unsupported,missing:missing.errors[0].reasonCode,invariant,quoteBeforeDrawing,postDefault,sequenceDefault,sequenceAdvanced};
}
