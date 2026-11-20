'use strict';
const Product=(()=>{
 const $=id=>document.getElementById(id);let imported=null,entries=[];const store=ChemistryLibrary.create({getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)});const refreshEntries=()=>{entries=store.state.records.filter(r=>r.assembly_supported!==false).map(r=>({id:r.id,name:r.symbol,imported:{graph:r.runtime,attachments:{5:r.runtime.attachments.upstream?.atom,3:r.runtime.attachments.downstream?.atom},optical:r.runtime.optical,extinction:r.runtime.extinction}}));};
 const words={customnav:['化学库','Chemistry Library'],reactionnav:['修饰反应','Modifications'],examples:['示例','Examples'],custom:['化学库','Chemistry Library'],customnote:['选择羟基连接位点并保存。可在序列中用 [符号] 引用构建块。','Select OH attachment sites and save the building block. Use its [symbol] in a sequence.'],importcustom:['导入并选择位点','Import & select sites'],savecustom:['保存','Save'],savenew:['保存并新建','Save & New'],secondary:['第二反应物','Secondary reagent']};
 function localize(){const en=$('language').value==='en';for(const [k,v]of Object.entries(words))document.querySelectorAll('[data-i18n="'+k+'"]').forEach(e=>e.textContent=v[+en]);}
 const branchList=document.createElement('div');
 branchList.id='branchSelectors';
 $('customStatus').before(branchList);
 const addBranch=document.createElement('button');
 addBranch.type='button';addBranch.id='addBranchAttachment';
 addBranch.dataset.ui='add.branch.attachment.site';branchList.before(addBranch);
 function editorSites(){
  return [['5′',$('fiveOH').value],['3′',$('threeOH').value],
   ...branches().map((value,i)=>[UILanguage.text('branch')+(i+1),value])].filter(([,value])=>value!=='');
 }
 function addBranchSelector(atom=''){
  const row=document.createElement('div'),label=document.createElement('label');
  const number=document.createElement('span');
  const select=$('fiveOH').cloneNode(true);
  select.removeAttribute('id');select.dataset.branchAtom='';select.value=String(atom);
  select.addEventListener('change',displayCustom);
  label.append(number,select);
  const remove=document.createElement('button');
  remove.type='button';remove.textContent='×';remove.dataset.uiAria='remove';
  remove.onclick=()=>{row.remove();updateBranchLabels();displayCustom();};
  row.append(label,remove);branchList.append(row);updateBranchLabels();
 }
 function updateBranchLabels(){
  [...branchList.children].forEach((row,i)=>{row.querySelector('span').textContent=UILanguage.text('branch')+(i+1)+' ';});
 }
 addBranch.onclick=()=>addBranchSelector();
 function displayCustom(){
  if(!imported){$('customViewer').replaceChildren();return;}
  const candidates=Array.from($('fiveOH').options).filter(o=>o.value!=='').map(o=>Number(o.value));
  const sites=editorSites();
  LocalViewers.mount('customViewer',Sandbox.record(imported.graph),{
   title:$('customName').value||UILanguage.text('custom.chemistry'),candidates,
   selectedSite:{atoms:Object.fromEntries(sites.map(([k,v])=>[k,Number(v)])),labels:Object.fromEntries(sites.map(([k])=>[k,k]))},
   onAtom:i=>{
    const target=$('attachmentTarget');
    $(target.value).value=String(i);
    $('customStatus').textContent=target.selectedOptions[0].textContent+' → '+UILanguage.text('atom')+(i+1);
    displayCustom();
   }
  });
 }
 let libraryUI;
 function library(){libraryUI?.render();}
 let editing=null, baseline=null;
 const branches=()=>Array.from(document.querySelectorAll('[data-branch-atom]'),e=>e.value);
 const attachments=()=>[$('fiveOH').value,$('threeOH').value,...branches()];
 const fingerprint=()=>JSON.stringify([$('customInput').value,$('customName').value,$('customDisplayName').value,attachments()]);
 function resetEditor(){
  imported=null;editing=null;baseline=null;addBranch.disabled=true;
  $('attachmentTarget').value='fiveOH';
  for(const id of ['customInput','customName','customDisplayName','customFile'])$(id).value='';
  for(const id of ['fiveOH','threeOH','branchSelectors'])$(id)?.replaceChildren();
  LocalViewers.instances.get($('customViewer'))?.dispose();
  $('customViewer').replaceChildren();
  UILanguage.write($('customStatus'),()=>'');
 }
 function editEntry(r){
  resetEditor();editing=r;
  if(r){
   $('customName').value=r.symbol;
   $('customDisplayName').value=r.name;
   $('customInput').value=Lite.mol(r.runtime);
   loadGraph({graph:structuredClone(r.runtime),formula:Lite.graphProperties(r.runtime).formula});
   $('fiveOH').value=String(r.runtime.attachments.upstream?.atom??'');
   $('threeOH').value=String(r.runtime.attachments.downstream?.atom??'');
   for(const site of Object.values(r.runtime.attachments).filter(s=>s.direction==='branch'))addBranchSelector(site.atom);
   displayCustom();
  }
  baseline={fingerprint:fingerprint(),graph:imported,sites:JSON.stringify(attachments())};
 }
 function importMol(){
  if(editing&&baseline?.graph&&$('customInput').value===Lite.mol(editing.runtime)&&imported===baseline.graph)return imported;
  return loadGraph(Lite.parseMol($('customInput').value,{manualMarkers:true}));
 }
 function loadGraph(graph){imported=graph;addBranch.disabled=false;const candidates=imported.graph.atoms.flatMap((a,i)=>{try{Lite.selectAttachments(imported,i,null);return [i];}catch{return [];}});for(const id of ['fiveOH','threeOH']){$(id).replaceChildren();const none=document.createElement('option');none.value='';none.textContent='—';$(id).append(none);for(const i of candidates){const o=document.createElement('option');o.value=i;o.textContent='O · '+UILanguage.text("atom")+(i+1);$(id).append(o);}}document.getElementById('branchSelectors')?.replaceChildren();displayCustom();UILanguage.write($('customStatus'),()=>imported.formula+' · '+candidates.length+' '+UILanguage.text("oh.sites"));return imported;}
 function save(){
  if(!imported)throw Error('Import MOL/SDF first');
  const symbol=$('customName').value.trim(),name=$('customDisplayName').value.trim()||symbol;
  const preserveGraph=Boolean(editing&&imported===baseline.graph);
  const changed=!preserveGraph||baseline.sites!==JSON.stringify(attachments());
  let selected;
  if(changed){
   selected=Lite.selectAttachments(imported,$('fiveOH').value,$('threeOH').value);
   selected.branchSites=branches().filter(Boolean).map(Number);
   if(!editing&&name!==symbol)selected.graph.metadata={...selected.graph.metadata,displayName:name};
  }
  const row=editing?store.update(editing.id,name,symbol,selected,preserveGraph):store.add(symbol,selected);
  refreshConsumers();
  return row;
 }
 function attempt(fn){try{return fn();}catch(e){UILanguage.errorInto($('customStatus'),e);}}
 $('reagentInput').oninput=()=>{try{$('reaction').dispatchEvent(new Event('change'));}catch(e){UILanguage.errorInto($('error'),e);}};
 $('customInput').addEventListener('input',()=>{imported=null;addBranch.disabled=true;LocalViewers.instances.get($('customViewer'))?.dispose();$('customViewer').replaceChildren();UILanguage.write($('customStatus'),()=>UILanguage.text("input.changed.import.it.again.before.saving"));});
 for(const id of ['fiveOH','threeOH'])$(id).addEventListener('change',displayCustom);
 $('importCustom').onclick=()=>attempt(importMol);
 function importSymbol(row,symbols){
  const base='Import'+row.source.id.replaceAll('-','').slice(0,13);
  let symbol=base;
  for(let n=2;symbols.has(symbol.toLowerCase());n++)symbol=base+n;
  symbols.add(symbol.toLowerCase());
  return symbol;
 }
 const structureImporter=StructureImportUI.mount($('customFile'),{
  autoOpen:()=>libraryUI.isEditing(),
  open(row){
   return libraryUI.openStructure(()=>{
    $('customInput').value=row.mol;
    if(!editing){
     $('customDisplayName').value=row.name;
     const symbols=new Set(store.state.records.map(r=>r.symbol.toLowerCase()));
     $('customName').value=importSymbol(row,symbols);
    }
    loadGraph(structuredClone(row.parsed));
    $('fiveOH').value=String(row.parsed.attachments[5]??'');
    $('threeOH').value=String(row.parsed.attachments[3]??'');
    displayCustom();
   });
  },
  save(rows){
   const symbols=new Set(store.state.records.map(r=>r.symbol.toLowerCase()));
   const inputs=rows.map(row=>{
    const input=structuredClone(row.parsed);
    input.graph.metadata={...input.graph.metadata,displayName:row.name};
    return {name:row.name,symbol:importSymbol(row,symbols),input};
   });
   const {saved,skipped,issues}=store.addImported(inputs);
   if(saved){refreshConsumers();library();}
   const en=$('language').value==='en';
   return [(en?'Saved ':'已保存 ')+saved,(en?'Duplicates skipped ':'跳过重复 ')+skipped,...issues].join(' · ');
  }
 });
 store.load();refreshEntries();library();UILanguage.write($('customStatus'),()=>UILanguage.status(store.status));
 function refreshConsumers(){
  refreshEntries();
  window.refreshBatchReagents?.();
  document.dispatchEvent(new Event('editable-chemistry-changed'));
 }
 libraryUI=ChemistryLibraryUI.mount(store,{
  refresh:refreshConsumers,edit:editEntry,reset:resetEditor,save,
  upload:structureImporter.panel,dirty:()=>baseline?.fingerprint!==fingerprint()
 });
 const refreshReagents=()=>{if(!$('customWorkspace')?.hidden)library();};
 document.addEventListener('builtin-reagents-changed',refreshReagents);
 window.addEventListener('storage',event=>{if(event.key===ChemistryLibrary.REAGENT_KEY)refreshReagents();});
 $('language').addEventListener('change',()=>{localize();library();updateBranchLabels();if(imported)displayCustom();});localize();
 // Invalidate a reagent preview as soon as the reagent is edited; A still validates every site.
 $('input').addEventListener('input',()=>{UILanguage.write($('error'),()=>UILanguage.text('input.changed'));});

 return {importMol,save,store,leaveEditor:next=>libraryUI.leave(next),get entries(){return entries;}};
})();

