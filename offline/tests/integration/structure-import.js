async (uploaded,fixture)=>{
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 await SmallFragmentDepictor.ready;
 const ethanol=Lite.parseSmiles('CCO').graph,propyne=Lite.parseSmiles('CC#C').graph;
 const mol=Lite.mol(ethanol,'Same');
 const attachment=mol+'>  <5_PRIME_ATTACHMENT>\n3\n\n';
 const v3000='Second\n  Toolkit 2D\n\n  0  0  0     0  0            999 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 2 1 0 0 0\nM  V30 BEGIN ATOM\nM  V30 1 C 0 0 0 0\nM  V30 2 O 1.5 0 0 0\nM  V30 END ATOM\nM  V30 BEGIN BOND\nM  V30 1 1 1 2\nM  V30 END BOND\nM  V30 END CTAB\nM  END\n';
 const neutral='<CDXML><page><fragment id="6"><n id="5" p="0 0" AS="N" Radical="None"/>'+
  '<n id="7" p="14 0" Element="8" NumHydrogens="1" AS="N"><t><s>OH</s></t></n>'+
  '<b id="8" B="5" E="7" BS="N"/></fragment></page></CDXML>';
 const neutralRow=StructureImport.parse('neutral.cdxml',neutral)[0];
 const source=uploaded||{name:'neutral.cdxml',text:neutral};
 const imported=StructureImport.parse(source.name,source.text)[0];
 check(imported.parsed,imported.error||'CDXML import failed');
 check(neutralRow.properties?.formula==='CH4O','neutral CIP or explicit OH label');
 if(uploaded&&/^pep1\.cdxml$/i.test(uploaded.name)){
  check(/<b\b(?=[^>]*\bid="47")(?=[^>]*\bB="11")(?=[^>]*\bE="12")[^>]*\bOrder="1.5"/.test(uploaded.text),
   'pep1 did not contain the documented aromatic bond');
  check(imported.parsed.graph.normalization.aromatic_representation&&imported.parsed.graph.bonds.some(bond=>bond.s),
   'pep1 did not preserve aromatic normalization and wedge direction');
 }else if(uploaded){
  const {atoms,bonds}=imported.parsed.graph;
  check(imported.source.fragment==='6'&&imported.properties.formula==='C5H10O2'&&
   atoms.map(({e,h})=>e+h).join(' ')==='C3 C2 C2 C2 C0 O1 O0'&&
   bonds.map(({a,b,o,s})=>[a,b,o,s||0].join(':')).join(' ')==='0:1:1:0 1:2:1:0 2:3:1:0 3:4:1:0 4:5:1:0 4:6:2:0',
   'uploaded CDXML connectivity or atom properties');
 }
 for(const [before,after,error] of [
  ['AS="N"','AS="R"','without matching wedge geometry'],
  ['AS="N"','AS="s"','unsupported radical or stereochemical'],
  ['AS="N"','AS="u"','unsupported radical or stereochemical'],
  ['Radical="None"','Radical="Doublet"','unsupported radical or stereochemical'],
  ['AS="N"','AS="N" EnhancedStereoType="And" EnhancedStereoGroupNum="1"','unsupported radical or stereochemical'],
  ['BS="N"','BS="E"','unsupported bond stereochemistry'],
  ['BS="N"','BS="Z"','unsupported bond stereochemistry'],
  ['BS="N"','BS="N" Display="Wavy"','unsupported display'],
  ['<s>OH</s>','<s>Ac</s>','unresolved'],
  ['<s>OH</s>','<s>OH</s></t><fragment/><t>','unresolved']
 ]){
  check(StructureImport.parse('rejected.cdxml',neutral.replace(before,after))[0].error?.includes(error),
   'unexpected acceptance or error for '+after);
 }
 const fragment=(id,x,type='')=>`<fragment id="${id}"><n id="1" p="${x} 10" ${type}/><n id="2" p="${x+14} 10" Element="8"/><b id="3" B="1" E="2"/></fragment>`;
 const xml='<CDXML><page>'+fragment(8,10)+fragment(9,100)+fragment(10,200,'NodeType="Nickname"')+
  '<t p="17 29"><s>Same</s></t><t p="107 29"><s>Other</s></t></page></CDXML>';
 const deck=StructureImport.parse('drawing.cdxml',xml);
 check(deck.length===3&&deck[0].name==='Same'&&deck[1].name==='Other'&&deck[2].error.includes('fragment 10 atom 1'),'CDXML parsing / labels / failure isolation');
 check(deck[0].source.id===StructureImport.parse('drawing.cdxml',xml)[0].source.id,'unstable ID');
 const parsed=StructureImport.parse('batch.sdf',mol+'$$$$\nBad\n$$$$\n'+v3000+'$$$$\n');
 check(parsed.length===3&&parsed[0].parsed&&parsed[1].error&&parsed[2].properties.formula==='CH4O','SDF record isolation or V3000');
 check(StructureImport.parse('untitled.mol',mol.replace(/^Same/,''))[0].parsed,'blank MOL title');
 check(StructureImport.parse('export.cdxml',Lite.cdxml(ethanol))[0].properties.formula==='C2H6O','CDXML roundtrip');
 const alias=Sandbox.aliasMol();
 const expanded=StructureImport.parse('alias.mol',alias)[0];
 check(expanded.parsed.graph.normalization.expansions[0].label==='Ac','explicit alias expansion');
 check(StructureImport.parse('unknown.mol',alias.replace('\nAc\n','\nUnknownResidue\n'))[0].error.includes('source atom 4'),'unknown alias diagnostic');
 const nested='<CDXML><page><fragment id="20"><n id="1" p="0 0" Element="7"/>'+
  '<n id="2" p="14 0" NodeType="Nickname" BondOrdering="3 4"><t><s>Gly</s></t>'+
  '<fragment id="21" ConnectionOrder="11 15"><n id="11" NodeType="ExternalConnectionPoint"/>'+
  '<n id="12" p="12 0"/><n id="13" p="26 0"/><n id="14" p="26 -14" Element="8"/>'+
  '<n id="15" NodeType="ExternalConnectionPoint"/><b B="11" E="12"/><b B="12" E="13"/>'+
  '<b B="13" E="14" Order="2"/><b B="13" E="15"/></fragment></n>'+
  '<n id="5" p="40 0" Element="8"/><b id="3" B="1" E="2"/><b id="4" B="2" E="5"/>'+
  '</fragment></page></CDXML>';
 const expandedPeptide=StructureImport.parse('explicit-gly.cdxml',nested)[0];
 check(expandedPeptide.properties?.formula==='C2H5NO2',expandedPeptide.error||'explicit Gly graph');
 check(expandedPeptide.parsed.graph.bonds.some(({a,b})=>a===2&&b===4),'Gly carbonyl-to-O port mapping');
 check(StructureImport.parse('ambiguous.cdxml',nested.replace(' ConnectionOrder="11 15"',''))[0].error.includes('ambiguous fragment attachments'),'missing port order was guessed');
 check(StructureImport.parse('unknown.cdxml',nested.replace(/<fragment id="21"[\s\S]*?<\/fragment>/,'').replace('Gly','UnknownResidue'))[0].error.includes('UnknownResidue'),'unknown residue was guessed');
 const conflictingLabels=xml.replace('<t p="17 29"><s>Same</s></t>','<t p="17 29"><s>Same</s></t><t p="17 29"><s>Alternative</s></t>');
 check(StructureImport.parse('conflict.cdxml',conflictingLabels)[0].labelWarning,'ambiguous canvas text was assigned');
 const charged=Lite.parseMol(Lite.mol({atoms:[{e:'N',x:0,y:0,q:1}],bonds:[]})).graph;
 check(StructureImport.parse('charged.cdxml',Lite.cdxml(charged))[0].properties.formal_charge===1,'CDXML formal charge');
 const stereochemical=StructureImport.parse('wedge.cdxml','<CDXML><page><fragment><n id="1" p="0 0"/><n id="2" p="14 0" Element="8"/><b B="1" E="2" Display="WedgedHashEnd"/></fragment></page></CDXML>')[0];
 check(stereochemical.parsed.graph.bonds[0].a===1&&stereochemical.parsed.graph.bonds[0].s===6,'CDXML directed wedge');
 const chiral={atoms:[
  {e:'C',x:0,y:0,h:3},{e:'C',x:1.299,y:-0.75,h:1},
  {e:'O',x:2.598,y:0,h:1},{e:'F',x:1.299,y:-2.25,h:0}
 ],bonds:[{a:1,b:0,o:1,s:1},{a:1,b:2,o:1,s:0},{a:1,b:3,o:1,s:0}]};
 const r=Lite.cdxml(chiral).replace('id="11"','id="11" AS="R"');
 const accepted=StructureImport.parse('chiral.cdxml',r)[0];
 check(accepted.parsed?.graph.bonds[0].s===1,accepted.error||'directed chiral wedge was lost');
 check(SmallFragmentDepictor.stereoTags(accepted.parsed.graph).CIP_atoms[0][1]==='(R)','CIP atom assignment changed');
 check(StructureImport.parse('mismatch.cdxml',r.replace('AS="R"','AS="S"'))[0].error?.includes('without matching wedge'),'wrong CIP accepted');
 const molChiral=StructureImport.parse('chiral.mol',Lite.mol(chiral))[0];
 check(molChiral.parsed?.graph.bonds[0].s===1,'V2000 lost wedge');
 const mol3D=Lite.mol(chiral).replace('    0.0000    0.0000    0.0000','    0.0000    0.0000    1.0000');
 check(StructureImport.parse('3d.mol',mol3D)[0].error?.includes('3D coordinates'),'3D coordinates silently discarded');
 const alkene={atoms:[{e:'C',x:-0.75,y:1.299,h:3},{e:'C',x:0,y:0,h:1},
  {e:'C',x:1.5,y:0,h:1},{e:'C',x:2.25,y:-1.299,h:3}],
  bonds:[{a:0,b:1,o:1},{a:1,b:2,o:2},{a:2,b:3,o:1}]};
 const stereoXML=Lite.cdxml(alkene).replace('Order="2"','Order="2" BS="E"');
 check(StructureImport.parse('trans.cdxml',stereoXML)[0].parsed,'correct CDXML E label rejected');
 check(StructureImport.parse('mismatch.cdxml',stereoXML.replace('BS="E"','BS="Z"'))[0].error?.includes('without matching geometry'),'wrong CDXML Z label accepted');
 function ringGraph(elements,doubleBonds,closures=[]){
  const atoms=[...elements].map((e,i)=>({e,x:2*Math.cos(i*2*Math.PI/elements.length),y:2*Math.sin(i*2*Math.PI/elements.length)}));
  const bonds=atoms.map((_,a)=>({a,b:(a+1)%atoms.length,o:doubleBonds.includes(a)?2:1}));
  bonds.push(...closures.map(([a,b])=>({a,b,o:1})));
  return Lite.parseMol(Lite.mol({atoms,bonds})).graph;
 }
 const aromaticCases=[
  ['benzene',ringGraph('CCCCCC',[0,2,4]),'C6H6',6],
  ['pyridine',ringGraph('NCCCCC',[0,2,4]),'C5H5N',6],
  ['naphthalene',ringGraph('CCCCCCCCCC',[0,2,4,6,8],[[3,8]]),'C10H8',11],
  ['furan',ringGraph('OCCCC',[1,3]),'C4H4O',5],
  ['pyrrole',ringGraph('NCCCC',[1,3]),'C4H5N',5]
 ];
 const annotateAromatic=xml=>xml.replace(/<b [^>]+>/g,bond=>bond.replace(/Order="[12]"/,'Order="1.5" BS="N"'));
 for(const [name,graph,formula,ringBonds] of aromaticCases){
  const annotated=annotateAromatic(Lite.cdxml(graph)).replace(/(<b id=")[^"]+(" B="11" E="12")/,(_,prefix,suffix)=>prefix+'47'+suffix);
  const imported=StructureImport.parse(name+'.cdxml',annotated)[0];
  check(imported.properties?.formula===formula&&imported.parsed.graph.bonds.length===ringBonds&&
   imported.parsed.graph.bonds.some(bond=>bond.o===2),name+' aromatic import '+(imported.error||''));
  const normalized=imported.parsed.graph;
  const identity=SmallFragmentDepictor.productIdentity(graph);
  check(identity&&SmallFragmentDepictor.productIdentity(normalized)===identity,name+' aromatic identity changed');
  const signature=g=>JSON.stringify(g.bonds.map(({a,b,o,s})=>[a,b,o,s||0]));
  for(const [ext,data] of [['mol',Lite.mol(normalized)],['sdf',Lite.mol(normalized)+'$$$$\n'],['cdxml',Lite.cdxml(normalized)]]){
   const back=StructureImport.parse(name+'.'+ext,data)[0];
   check(back.properties?.formula===formula&&signature(back.parsed.graph)===signature(normalized),name+' '+ext+' roundtrip');
  }
 }
 const phenyl=structuredClone(aromaticCases[0][1]);
 phenyl.atoms.push({e:'C',x:4,y:0});
 phenyl.bonds.push({a:0,b:6,o:1});
 const aromaticStereo=annotateAromatic(Lite.cdxml(Lite.parseMol(Lite.mol(phenyl)).graph)).replace(/(B="10" E="16") Order="1.5" BS="N"/,'$1 Order="1" Display="WedgedHashEnd"');
 const wedgeAromatic=StructureImport.parse('wedge-aromatic.cdxml',aromaticStereo)[0];
 check(wedgeAromatic.properties?.formula==='C7H8'&&wedgeAromatic.parsed.graph.bonds.some(bond=>bond.a===6&&bond.b===0&&bond.s===6),
  'aromatic normalization lost directed wedge '+(wedgeAromatic.error||''));
 const largeGraph=structuredClone(aromaticCases[0][1]);
 largeGraph.bonds.forEach(bond=>{bond.o=4;});
 for(let i=6;i<=1000;i++){
  largeGraph.atoms.push({e:'C',x:i,y:i%2});
  largeGraph.bonds.push({a:i===6?0:i-1,b:i,o:1});
 }
 const largeAromatic=StructureImport.parse('large-aromatic.mol',Lite.mol(largeGraph))[0];
 check(largeAromatic.parsed?.graph.atoms.length===1001,
  'V3000 aromatic localization '+(largeAromatic.error||''));
 const $=id=>document.getElementById(id);
 const click=id=>$(id).click();
 const button=(host,label)=>[...host.querySelectorAll('button')].find(node=>node.textContent===label);
 const transfer=new DataTransfer();
 $('language').value='en';$('language').dispatchEvent(new Event('change'));
 document.querySelector('[data-page=custom]').click();
 const input=$('customFile');
 check(input.getClientRects().length>0,'Library upload requires opening an editor');
 check(document.querySelectorAll('#custom .structure-drop input').length===1,'duplicate Library file picker');
 check(input?.multiple,'missing Custom Chemistry file picker');
 for(const [name,data] of [['batch.sdf',mol+'$$$$\n'+v3000],['sites.sdf',attachment],['drawing.cdxml',xml],
  [source.name,source.text],['valid.mol',mol.replace(/^Same/,'Third')],['broken.mol','broken']])
  transfer.items.add(new File([data],name));
 const zone=input.closest('.structure-drop');
 const drop=new DragEvent('drop',{dataTransfer:transfer,cancelable:true});
 zone.dispatchEvent(drop);
 check(drop.defaultPrevented,'drop was not handled');
 const panel=input.closest('.structure-import');
 for(let i=0;i<100&&panel.querySelectorAll('.structure-import-row').length!==9;i++)
  await new Promise(resolve=>setTimeout(resolve,20));
 const rows=Array.from(panel.querySelectorAll('.structure-import-row'));
 check(rows.length===9,'mixed upload row count');
 check(rows.filter(row=>!row.querySelector('input[type=checkbox]').disabled).length===7,'mixed upload success/error isolation');
 check(rows.some(row=>row.textContent.includes(source.name)&&!row.querySelector('input[type=checkbox]').disabled),'CDXML missing from mixed preview');
 check(Array.from(panel.querySelectorAll('input[type=text],.structure-import-row input:not([type])')).some(i=>i.value==='Same (2)'),'same name disambiguation');
 const block=rows.find(row=>row.textContent.includes('BuildingBlock'));
 check(block,'directional site was lost');
 const save=button(panel,'Save selected to library');
 await save.onclick();
 check(Product.store.state.records.some(r=>r.name.startsWith('Same')&&r.assembly_supported),'BuildingBlock was not saved: '+panel.querySelector('[role=status]').textContent);
 check(Product.store.state.records.some(r=>r.assembly_supported===false),'ordinary molecule was not saved');
 const stored=Product.store.state.records.length;
 const storedEnvelope=JSON.parse(localStorage.getItem(ChemistryLibrary.KEY));
 check(storedEnvelope.records.every(row=>row.assembly_supported!==false)&&storedEnvelope.reactionReagents.length>0,'reagents break legacy library reads');
 const storedReagent=storedEnvelope.reactionReagents[0];
 check(!Object.hasOwn(Lite.customLibrary,storedReagent.runtime.id)&&Product.store.reagents('user',null,ethanol).some(row=>row.id===storedReagent.id),
  'stored reagent must be available to Coupling only');
 Product.store.load();
 check(Product.store.state.records.length===stored,'library reload failed');
 await save.onclick();
 check(Product.store.state.records.length===stored,'repeat save duplicated records');
 let downloadBlob;
 const originalURL=URL.createObjectURL,originalClick=HTMLAnchorElement.prototype.click;
 async function captureExport(control,metrics){
  downloadBlob=null;
  URL.createObjectURL=blob=>{downloadBlob=blob;return originalURL(blob);};
  HTMLAnchorElement.prototype.click=()=>{};
  const started=performance.now();
  try{await control.onclick();}
  finally{URL.createObjectURL=originalURL;HTMLAnchorElement.prototype.click=originalClick;}
  check(downloadBlob,'ZIP download was not requested');
  if(metrics)Object.assign(metrics,{ms:performance.now()-started,bytes:downloadBlob.size});
  return JSZip.loadAsync(await downloadBlob.arrayBuffer());
 }
 const individual=await captureExport(button(block,'Export'));
 check(Object.keys(individual.files).some(file=>file.endsWith('.cdxml')),'individual Library export missing CDXML');
 const edit=button(block,'Edit attachment sites');edit.click();
 check(!$('chemistryEditor').hidden&&$('fiveOH').value==='2','editor did not retain the directional site');
 click('cancelChemistryEdit');
 if($('chemistryEditGuard').open)button($('chemistryEditGuard'),'Discard').click();
 document.querySelector('[data-page=sequence]').click();
 await SmallFragmentDepictor.ready;
 $('kind').value='sequence';$('input').value='[C6N]rArC';click('builderStart');
 check(!$('builderDraft').hidden&&$('builderReagentSource').value==='upload','Coupling required Add Step or file source selection');
 const coupling=$('builderReagentFile').closest('.structure-import');
 check(coupling.getClientRects().length>0&&!coupling.querySelector('summary'),'Coupling drop zone is collapsed');
 check(document.querySelectorAll('#builderDraft .structure-drop input[type=file]').length===1,'duplicate Coupling file picker');
 const couplingZone=coupling.querySelector('.structure-drop');
 const dropFiles=async entries=>{
  const dataTransfer=new DataTransfer();
  for(const [name,data] of entries)dataTransfer.items.add(new File([data],name));
  const drop=new DragEvent('drop',{dataTransfer,cancelable:true,bubbles:true});
  couplingZone.dispatchEvent(drop);
  check(drop.defaultPrevented,'Coupling drop was not handled');
  for(let i=0;i<100;i++){
   await new Promise(resolve=>setTimeout(resolve,20));
   if(coupling.querySelector('[role=status]').textContent!=='Reading structures…')return;
  }
  throw Error('Coupling import timed out');
 };
 await dropFiles([['linker.mol',fixture.linkerMol]]);
 check(!$('builderPreview').disabled,'single file did not enter normal Coupling');
 click('builderPreview');click('builderApply');click('builderAdd');
 const starting=MoleculeBuilderUI.states.at(-1);
 check(starting.reactiveSites.azide.length===3,'synthetic oligo linker was not coupled');
 // Equivalent azide sites are folded by the normal quick workflow, but require explicit choices when products differ.
 const payloads=['CC#C','CCC#C','OCCC#C','COCCC#C','CCCC#C'].map(s=>Lite.parseSmiles(s).graph);
 const xmlPayloads=payloads.slice(3).map((g,index)=>{
  const content=Lite.cdxml(g).match(/<fragment id="2">.*?<\/fragment>/)[0];
  const offset=150*index;
  const fragment=content.replace('id="2"','id="'+(90+index)+'"').replace(/p="([\d.]+) /g,(_,x)=>'p="'+(Number(x)+offset)+' ');
  const coordinates=[...fragment.matchAll(/p="([\d.]+) ([\d.]+)"/g)];
  const y=Math.max(...coordinates.map(match=>+match[2]))+12;
  return fragment+'<t p="'+coordinates[0][1]+' '+y+'"><s>Canvas '+(index+1)+'</s></t>';
 }).join('');
 const mixed=[['payload.mol',Lite.mol(payloads[0],'Payload A')],
  ['batch.sdf',Lite.mol(payloads[1],'Payload B')+'$$$$\n'+Lite.mol(payloads[2],'Payload C')],
  ['canvas.cdxml','<CDXML><page>'+xmlPayloads+'</page></CDXML>']];
 await dropFiles(mixed);
 const couplingRows=[...coupling.querySelectorAll('.structure-import-row')];
 check(couplingRows.length===5&&couplingRows.every(row=>row.querySelector('.coupling-thumbnail')),'Coupling mixed import missing previews');
 check(couplingRows.slice(-2).every((row,i)=>row.querySelector('input:not([type])').value==='Canvas '+(i+1)),'canvas names missing');
 await dropFiles(mixed);
 check(coupling.querySelectorAll('.structure-import-row').length===5,'repeated file set duplicated rows');
 const before=Sandbox.identity(starting.graph);
 await button(coupling,'Preview selected products').onclick();
 const results=coupling.querySelector('.structure-import-products');
 const choices=[...coupling.querySelectorAll('select[aria-label^="Select reaction sites"]')];
 if(choices.length){
  check(choices.every(select=>select.value===''),'ambiguous site selected silently');
  for(const select of choices){select.selectedIndex=1;select.dispatchEvent(new Event('change'));}
 }
 check(Sandbox.identity(starting.graph)===before&&MoleculeBuilderUI.states.at(-1)===starting,'batch mutated parent state');
 const exportMetrics={default:{},advanced:{}};
 const quoteZIP=await captureExport(button(results,'Export successful products'),exportMetrics.default);
 const productZIP=await captureExport(button(results,'Advanced export (includes MOL)'),exportMetrics.advanced);
 const products=JSON.parse(await productZIP.file('structures.json').async('string'));
 check(products.length===5&&products.every(row=>row.source.reagent.file&&row.properties.exact_mass>starting.exact_mass),'missing batch products or provenance');
 check(Object.keys(productZIP.files).filter(file=>file.endsWith('.mol')||file.endsWith('.cdxml')).length===10,'batch export file count');
 const quoteBook=XLSX.read(await quoteZIP.file('results.xlsx').async('uint8array'),{type:'array'});
 const quoteRows=XLSX.utils.sheet_to_json(quoteBook.Sheets.Results);
 check(quoteRows.length===products.length&&Object.keys(quoteZIP.files).length===products.length+1,'quote ZIP contents');
 for(const entry of products){
  const mol=await productZIP.file(entry.name+'.mol').async('string');
  const imported=StructureImport.parse(entry.name+'.mol',mol)[0];
  check(imported.properties?.formula===entry.properties.formula,'exported product formula differs');
  const filename=entry.name+'.cdxml';
  const quote=quoteRows.find(row=>row.CDXML===filename);
  check(quote?.Status==='success'&&quote.Formula===entry.properties.formula&&quote['OD Status']==='OD_NOT_EVALUATED'&&
   quote['Average MW']===entry.properties.average_mw&&quote['Exact Mass']===entry.properties.exact_mass,'quote workbook values');
  check(await quoteZIP.file(filename).async('string')===await productZIP.file(filename).async('string'),'default CDXML differs from advanced export');
 }
 const oneProduct=await captureExport(button(coupling,'Export'));
 check(Object.keys(oneProduct.files).length===3,'individual coupling export missing a format');
 const batchSizes=[];
 const longPeptide=Lite.parseSmiles('C#CCN'+'CC(=O)N'.repeat(30)+'C').graph;
 for(const n of [1,3,5,10,16]){
  button(coupling,'Clear').click();
  const data=Array.from({length:n},(_,i)=>Lite.mol(n===16&&i===0?longPeptide:payloads[i%5],'Variant '+(i+1))+'$$$$\n').join('');
  await dropFiles([['variants.sdf',data]]);
  check(coupling.querySelectorAll('.coupling-pair').length===n,'row count '+n);
  const all=coupling.querySelector('.row input[type=checkbox]');
  all.click();
  check(!coupling.querySelector('.coupling-pair input[type=checkbox]:checked'),'clear select all '+n);
  all.click();
  check(coupling.querySelectorAll('.coupling-pair input[type=checkbox]:checked').length===n,'select all '+n);
  const started=performance.now();
  await button(coupling,'Preview selected products').onclick();
  for(const select of coupling.querySelectorAll('select[aria-label^="Select reaction sites"]')){
   select.selectedIndex=1;select.dispatchEvent(new Event('change'));
  }
  const list=coupling.querySelector('.coupling-list');
  check(list.querySelectorAll('[data-state=success]').length===n,'preview count '+n+' '+coupling.innerText.slice(0,900));
  check(MoleculeBuilderUI.states.at(-1)===starting,'batch changed starting molecule '+n);
  const elapsed=performance.now()-started;
  const batchExport={default:{},advanced:{}};
  const batchOutput=coupling.querySelector('.structure-import-products');
  const formats=[['default','Export successful products'],['advanced','Advanced export (includes MOL)']];
  if(n%2===0)formats.reverse();
  for(const [key,title] of formats)await captureExport(button(batchOutput,title),batchExport[key]);
  if(n===16){
   list.scrollTop=list.scrollHeight;await new Promise(resolve=>setTimeout(resolve,100));
   check(list.scrollTop>0,'large batch did not scroll');
   const last=list.lastElementChild;
   check(last.querySelector('.coupling-product .coupling-thumbnail svg'),'offscreen thumbnail did not render after scrolling');
   const drawing=last.querySelector('.coupling-product details');
   drawing.open=true;await new Promise(resolve=>setTimeout(resolve,40));
   check(drawing.querySelector('.coupling-large svg'),'expanded diagram missing');
   drawing.open=false;
   coupling.querySelector('.coupling-density input').click();
   check(list.classList.contains('coupling-compact'),'compact list missing');
   coupling.querySelector('.coupling-density input').click();
   list.scrollTop=0;
   coupling.querySelector('.coupling-pair input[type=checkbox]').click();
   check(!coupling.querySelector('.structure-import-products'),'selection change retained stale products');
  }
  batchSizes.push({n,previewMs:elapsed,export:batchExport});
 }
 if(fixture.screenshots){
  coupling.querySelector('.coupling-pair input[type=checkbox]').click();
  await button(coupling,'Preview selected products').onclick();
  return {protocol:location.protocol,screenshotRows:coupling.querySelectorAll('[data-state=success]').length};
 }
 // Two compatible templates must never mix inside one batch.
 $('kind').value='mol';$('input').value=Lite.mol(Lite.parseSmiles('NCCS').graph);click('builderStart');
 await dropFiles([['amine.mol',fixture.linkerMol],['maleimide.mol',Lite.mol(REACTION_REAGENTS.maleimide.graph)]]);
 await button(coupling,'Preview selected products').onclick();
 const common=coupling.querySelector('.structure-import-products select');
 check(common.options.length===3&&common.value===''&&!coupling.querySelector('[data-state=success]'),
  'batch guessed or mixed reaction templates');
 common.selectedIndex=1;await common.onchange();
 check(coupling.querySelectorAll('[data-state=success]').length===1&&coupling.querySelectorAll('[data-state=failed]').length===1,
  'shared template was not enforced');
 const excluded=coupling.querySelector('.coupling-pair:has([data-state=failed]) input[type=checkbox]');
 excluded.click();
 await button(coupling,'Preview selected products').onclick();
 check(coupling.querySelectorAll('[data-state=success]').length===1&&!coupling.querySelector('[data-state=failed]'),
  'partial selection processed the excluded reagent');
 function polyazide(count){
  const graph=Lite.parseSmiles('C'+'C(C)'.repeat(count)+'C').graph;
  for(let i=0;i<count;i++){
   const anchor=2*i+2,first=graph.atoms.length,point=graph.atoms[anchor];
   for(let j=0;j<3;j++)graph.atoms.push({e:'N',q:[0,1,-1][j],h:0,x:point.x+j/2,y:point.y+1.5*(j+1)});
   graph.bonds.push({a:anchor,b:first,o:1,s:0},{a:first,b:first+1,o:2,s:0},{a:first+1,b:first+2,o:2,s:0});
  }
  return Lite.parseMol(Lite.mol(graph)).graph;
 }
 // A separate, asymmetric two-amine oligo must keep the site choice explicit.
 $('kind').value='sequence';$('input').value='[C6N]rArC[C6N]';click('builderStart');
 await dropFiles([['amine-reagent.mol',fixture.linkerMol],['inert.mol',mol]]);
 await button(coupling,'Preview selected products').onclick();
 const ambiguous=coupling.querySelector('.structure-import-products');
 const site=coupling.querySelector('select[aria-label^="Select reaction sites"]');
 check(site?.options.length>2&&site.value==='','ambiguous reactions must wait for confirmation');
 check(button(ambiguous,'Export successful products').disabled,'ambiguous batch exported without confirmation');
 site.selectedIndex=1;site.dispatchEvent(new Event('change'));
 check(!button(ambiguous,'Export successful products').disabled,'confirmed reaction did not generate');
 check(coupling.querySelectorAll('[data-state=failed]').length===1,'incompatible reagent was not isolated');
 site.selectedIndex=0;site.dispatchEvent(new Event('change'));
 check(button(ambiguous,'Export successful products').disabled,'cleared site retained a stale product');
 $('builderOperation').value='branch';$('builderOperation').dispatchEvent(new Event('change'));
 check(coupling.hidden&&!$('builderBranch').hidden,'batch controls leaked into Branch Elongation');
 $('builderOperation').value='reaction';$('builderOperation').dispatchEvent(new Event('change'));
 check(!coupling.hidden&&$('builderBranch').hidden,'Coupling upload did not return after Branch Elongation');
 const chain=polyazide(15);
 let graph=chain;
 const steps=[];
 const started=performance.now();
 for(let i=1;i<=15;i++){
  const scan=Reactions.v2.candidates('Click',[graph,propyne]);
  check(scan.candidates.length===16-i,'candidate count at '+i);
  const result=Reactions.v2.transform('Click',[graph,propyne],scan.candidates[0].candidate_id);
  check(result.product_graph,'CuAAC failed at '+i);
  const mass=Lite.graphProperties(graph).exact_mass+Lite.graphProperties(propyne).exact_mass;
  graph=result.product_graph;
  check(Math.abs(result.properties.exact_mass-mass)<1e-8,'CuAAC mass balance at '+i);
  const rings=StructurePresentation.reactionProducts({graph});
  check(rings.length===i,'mapped triazole count at '+i+' was '+rings.length);
  check(rings.every(r=>r.ring.map(j=>graph.atoms[j].e).join('')==='NNNCC'&&r.bonds.map(j=>graph.bonds[j].o).join('')==='12121'),'triazole topology');
  if([1,2,3,5,10,15].includes(i)){
   for(const [extension,data] of [['mol',Lite.mol(graph)],['cdxml',Lite.cdxml(graph)]]){
    const roundtrip=StructureImport.parse('product.'+extension,data)[0];
    check(roundtrip.parsed&&Sandbox.identity(roundtrip.parsed.graph)===Sandbox.identity(graph)||roundtrip.parsed&&
     JSON.stringify(roundtrip.parsed.graph.bonds.map(({a,b,o,s})=>[a,b,o,s||0]))===JSON.stringify(graph.bonds.map(({a,b,o,s})=>[a,b,o,s||0]))&&
     JSON.stringify(roundtrip.parsed.graph.atoms.map(({e,q,h})=>[e,q||0,h]))===JSON.stringify(graph.atoms.map(({e,q,h})=>[e,q||0,h])),
    extension+' roundtrip at '+i+' '+(roundtrip.error||''));
   }
   steps.push({step:i,rings:rings.length,mass:result.properties.exact_mass});
  }
 }
 const clickProbeMs=performance.now()-started;
 const schematic=StructurePresentation.schematic(Sandbox.record(graph));
 check(schematic.supported&&(schematic.svg.match(/data-reaction-ring="triazole"/g)||[]).length===15,'schematic omitted reaction rings');
 const drawn=Sandbox.C.present(Sandbox.record(graph),false).quality;
 return {protocol:location.protocol,mixedRows:9,uploadedCDXML:uploaded?.name,independentProducts:products.length,libraryRecords:stored,couplingRows:couplingRows.length,siteChoices:choices.length,steps,clickProbeMs,batchSizes,exportMetrics,aromaticCases:aromaticCases.map(row=>row[0]),
  fullDrawing:{atomOverlaps:drawn.atom_overlaps.length,bondCrossings:drawn.bond_crossings.length,labelOverlaps:drawn.label_overlaps.length}};
}
