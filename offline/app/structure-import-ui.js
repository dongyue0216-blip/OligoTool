'use strict';
const StructureImportUI=(()=>{
 const $=id=>document.getElementById(id);
 const tr=(zh,en)=>$('language').value==='en'?en:zh;
 function button(text,click){
  const node=document.createElement('button');
  node.type='button';node.textContent=text;node.onclick=click;return node;
 }
 function exportGraph(zip,graph,name,used,includeMol){
  const base=name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[ .]+$/,'').slice(0,120)||'molecule';
  let stem=base,n=2;
  while(used.has(stem.toLowerCase()))stem=base+' ('+(n++)+')';
  used.add(stem.toLowerCase());
  if(includeMol)zip.file(stem+'.mol',Lite.mol(graph,name));
  const filename=stem+'.cdxml';
  zip.file(filename,Lite.cdxml(graph));
  return filename;
 }
 async function download(entries,name,{quoteRows}={}){
  const zip=new JSZip(),used=new Set();
  const files=entries.map(entry=>exportGraph(zip,entry.graph,entry.name,used,!quoteRows));
  if(quoteRows){
   const workbook=XLSX.utils.book_new();
   const sheet=XLSX.utils.aoa_to_sheet(quoteRows(files));
   XLSX.utils.book_append_sheet(workbook,sheet,'Results');
   zip.file('results.xlsx',XLSX.write(workbook,{type:'array',bookType:'xlsx',compression:true}));
  }else{
   zip.file('structures.json',JSON.stringify(entries.map(({name,source,properties,graph})=>({
    name,source,properties:properties||Lite.graphProperties(graph)
   })),null,2));
  }
  const a=document.createElement('a');
  a.href=URL.createObjectURL(await zip.generateAsync({type:'blob'}));
  a.download=name+'.zip';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }
 function mount(input,{open,save,batch,autoOpen=()=>Boolean(batch),clearSelection}={}){
  const rows=[];
  const panel=document.createElement('div'),zone=document.createElement('label'),list=document.createElement('div');
  const hint=document.createElement('span'),actions=document.createElement('div'),status=document.createElement('p');
  const results=document.createElement('div');
  let batchSummary,selectAll;
  const compact=element('label','coupling-density');
  const density=element('input');density.type='checkbox';
  density.onchange=()=>list.classList.toggle('coupling-compact',density.checked);
  const columnLabels=element('div','coupling-columns');
  panel.className='structure-import';zone.className='structure-drop';actions.className='row';
  if(batch)panel.setAttribute('aria-label',tr('批量偶联','Batch coupling'));
  status.setAttribute('role','status');input.multiple=true;input.accept='.mol,.sdf,.cdxml';
  input.before(panel);zone.append(hint,input);panel.append(zone,actions,status,list,results);
  const checked=()=>rows.filter(row=>row.parsed&&row.selected&&row.name.trim());
  const clearResults=()=>{
   results.replaceChildren();
   for(const row of rows)if(row.batchCell)row.batchCell.textContent=row.parsed&&row.selected?tr('等待预览','Awaiting preview'):tr('未纳入批次','Excluded');
   if(batchSummary){
    const eligible=rows.filter(row=>row.parsed).length,count=checked().length;
    batchSummary.textContent=tr('已选 ','Selected ')+count+'/'+eligible+(eligible<rows.length?' · '+tr('导入失败 ','Import errors ')+(rows.length-eligible):'');
    selectAll.checked=eligible>0&&count===eligible;selectAll.indeterminate=count>0&&count<eligible;
   }
  };
  let generation=0,queue=Promise.resolve();
  function enqueue(files){
   const ticket=generation;
   queue=queue.then(()=>add(files,ticket)).catch(error=>{status.textContent=error.message;});
   return queue;
  }
  async function add(files,ticket){
   if(!files.length||ticket!==generation)return;
   status.textContent=tr('正在读取结构…','Reading structures…');
   await SmallFragmentDepictor.ready;
   const entries=await Promise.all(Array.from(files,async file=>{
    try{return StructureImport.parse(file.name,await file.text());}
    catch(error){return [{name:file.name,error:error.message,source:{file:file.name,index:0}}];}
   }));
   if(ticket!==generation)return;
   const added=[];
   const names=new Set(rows.map(row=>row.name.toLowerCase()));
   const ids=new Set(rows.map(row=>row.source.id).filter(Boolean));
   for(const row of entries.flat()){
    if(row.source.id&&ids.has(row.source.id))continue;
    if(row.source.id)ids.add(row.source.id);
    const base=row.name.slice(0,500);row.name=base;let n=2;
    while(names.has(row.name.toLowerCase())){
     const suffix=' ('+(n++)+')';
     row.name=base.slice(0,500-suffix.length)+suffix;
    }
    names.add(row.name.toLowerCase());row.selected=Boolean(row.parsed&&!row.labelWarning);rows.push(row);added.push(row);
   }
   if(added.length)panel.classList.remove('coupling-single');
   clearResults();render();
   status.textContent=added.length?'':tr('文件已在列表中','Files already in the list');
   if(autoOpen()&&files.length===1&&entries[0].length===1){
    const row=rows.find(row=>row.source.id===entries[0][0].source.id);
    if(row?.parsed&&!row.labelWarning){panel.classList.add('coupling-single');open(row);}
   }
  }
  input.onchange=()=>{const files=Array.from(input.files);input.value='';return enqueue(files);};
  zone.ondragover=event=>event.preventDefault();
  zone.ondrop=event=>{
   event.preventDefault();
   if(!input.disabled)return enqueue(Array.from(event.dataTransfer.files));
  };
  function action(text,fn){
   return button(text,async()=>{
    try{status.textContent=(await fn())||'';}
    catch(error){status.textContent=error.message;}
   });
  }
  function render(){
   hint.textContent=tr('拖入或选择 MOL、SDF、CDXML 文件','Drop or choose MOL, SDF and CDXML files');
   list.replaceChildren();actions.replaceChildren();
   if(batch){renderCoupling();return;}
   if(!rows.length)return;
   if(save)actions.append(action(tr('保存所选到化学库','Save selected to library'),()=>save(checked())));
   actions.append(action(tr('导出所选 MOL 和 CDXML','Export selected MOL and CDXML'),()=>{
    const entries=checked().map(row=>({name:row.name,graph:row.parsed.graph,source:row.source,properties:row.properties}));
    if(!entries.length)throw Error(tr('请选择可导出的结构','Select structures to export'));
    return download(entries,'structures');
   }));
   actions.append(button(tr('清空列表','Clear list'),()=>{reset();clearSelection?.();}));
   for(const row of rows){
    const card=document.createElement('div'),name=document.createElement('input'),pick=document.createElement('input'),description=document.createElement('p');
    card.className='structure-import-row';pick.type='checkbox';pick.checked=row.selected;pick.disabled=!row.parsed;
    pick.setAttribute('aria-label',tr('纳入批量操作','Include in batch actions'));pick.onchange=()=>{row.selected=pick.checked;clearResults();};
    name.value=row.name;name.maxLength=500;name.setAttribute('aria-label',tr('化合物名称','Compound name'));
    name.onchange=()=>{const value=name.value.trim();
     if(!value||rows.some(other=>other!==row&&other.name.toLowerCase()===value.toLowerCase())){
      name.value=row.name;status.textContent=tr('名称不能为空或重复','Names must be nonempty and unique');return;
     }
     row.name=value;clearResults();status.textContent='';};card.append(pick,name);
    description.textContent=[row.source.file+' #'+row.source.index,row.error||[
     row.parsed.assembly_supported?'BuildingBlock':tr('普通分子','Molecule'),row.properties.formula,
     'MW '+row.properties.average_mw.toFixed(2)
    ].join(' · ')].join(' · ');
    card.append(description);
    if(row.labelWarning){
     const warning=document.createElement('p');
     warning.textContent=tr('画布名称有歧义。请核对名称后勾选此条目。','Canvas label is ambiguous. Check the name and select this row.');
     card.append(warning);
    }
    const changes=row.parsed?.graph.normalization?.expansions||[];
    if(changes.length){
     const note=document.createElement('p');
     note.textContent=tr('已展开','Expanded')+' · '+changes.map(change=>change.label+' @ '+change.sourceAtom).join(', ');
     card.append(note);
    }
    if(row.parsed){
     const depiction=document.createElement('div');
     depiction.className='structure-thumbnail';depiction.innerHTML=Lite.svg(row.parsed.graph);
     const controls=document.createElement('div');controls.className='row';
     controls.append(action(tr('编辑连接位点','Edit attachment sites'),()=>open(row)),
      action(tr('导出','Export'),()=>download([{name:row.name,graph:row.parsed.graph,source:row.source}],'structure')));
     card.append(depiction,controls);
    }
    list.append(card);
   }
  }
  function renderCoupling(){
   panel.classList.add('coupling-import');
   list.className='coupling-list'+(density.checked?' coupling-compact':'');
   list.hidden=results.hidden=!rows.length;
   if(!rows.length){batchSummary=null;columnLabels.remove();return;}
   batchSummary=element('span','coupling-summary');
   selectAll=element('input');selectAll.type='checkbox';
   selectAll.disabled=!rows.some(row=>row.parsed);
   const all=element('label');all.append(selectAll,tr('全选','Select all'));
   selectAll.onchange=()=>{
    for(const row of rows)row.selected=Boolean(row.parsed&&selectAll.checked);
    renderCouplingRows();
   };
   compact.replaceChildren(density,tr('紧凑','Compact'));
   const run=action(tr('批量预览产物','Preview selected products'),async()=>{
    panel.classList.remove('coupling-single');
    clearResults();run.disabled=true;
    try{await batch(checked(),results);}
    finally{if(run.isConnected)run.disabled=false;}
   });
   run.classList.add('coupling-primary');
   actions.append(run,all,batchSummary,compact,button(tr('清空','Clear'),()=>{reset();clearSelection?.();}));
   columnLabels.replaceChildren(element('strong',null,tr('第二反应物','Second reactant')),
    element('strong',null,tr('独立产物预览','Independent product previews')));
   list.before(results,columnLabels);
   renderCouplingRows();
  }
  function renderCouplingRows(){
   list.replaceChildren();
   for(const row of rows){
    const card=element('div','structure-import-row coupling-pair');
    const reagent=element('div','coupling-reagent'),head=element('div','coupling-reagent-head');
    const pick=element('input'),name=element('input');
    pick.type='checkbox';pick.checked=row.selected;pick.disabled=!row.parsed;
    pick.setAttribute('aria-label',tr('纳入批量操作','Include in batch actions')+' · '+row.name);
    pick.onchange=()=>{row.selected=pick.checked;clearResults();};
    name.value=row.name;name.maxLength=500;name.setAttribute('aria-label',tr('化合物名称','Compound name'));
    name.onchange=()=>{
     const value=name.value.trim();
     if(!value||rows.some(other=>other!==row&&other.name.toLowerCase()===value.toLowerCase())){
      name.value=row.name;status.textContent=tr('名称不能为空或重复','Names must be nonempty and unique');return;
     }
     row.name=value;clearResults();status.textContent='';
    };
    head.append(pick,name);
    reagent.append(element('strong','coupling-mobile-label',tr('第二反应物','Second reactant')),head,element('p','coupling-source',row.source.file+' #'+row.source.index+' · '+
     (row.error||row.properties.formula+' · MW '+row.properties.average_mw.toFixed(2))));
    if(row.labelWarning)reagent.append(element('p','coupling-source',tr('请核对名称后勾选','Check the ambiguous name, then select')));
    if(row.parsed)reagent.append(drawing(row.parsed.graph,list),button(tr('单独编辑','Edit individually'),()=>{
     panel.classList.add('coupling-single');open(row);
    }));
    const product=element('div','coupling-product');
    row.batchCell=element('div','coupling-product-content');
    product.append(element('strong','coupling-mobile-label',tr('独立产物预览','Independent product preview')),row.batchCell);
    card.append(reagent,product);list.append(card);
   }
   clearResults();
  }
  function reset(){
   generation++;rows.length=0;panel.classList.remove('coupling-single');status.textContent='';clearResults();render();
  }
  $('language').addEventListener('change',render);
  render();
  return {panel,reset,clearResults};
 }
 function element(tag,className,text){
  const node=document.createElement(tag);
  if(className)node.className=className;
  if(text)node.textContent=text;
  return node;
 }
 const thumbnailObservers=new WeakMap();
 function drawing(graph,list){
  const card=element('div','coupling-drawing');
  const view=element('details');
  view.append(element('summary',null,tr('结构图','Structure')));
  const thumbnail=element('div','coupling-thumbnail');
  card.append(thumbnail,view);
  let svg;
  const render=()=>{if(!svg)svg=Lite.svg(graph);return svg;};
  let tracker=thumbnailObservers.get(list);
  if(!tracker){
   const pending=new Map();
   const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
     if(!isIntersecting)continue;
     observer.unobserve(target);
     const draw=pending.get(target);pending.delete(target);
     if(target.isConnected)draw?.();
    }
   },{root:list});
   new MutationObserver(()=>{
    for(const target of pending.keys())if(!target.isConnected){observer.unobserve(target);pending.delete(target);}
   }).observe(list,{childList:true,subtree:true});
   tracker={observer,pending};thumbnailObservers.set(list,tracker);
  }
  tracker.pending.set(thumbnail,()=>{thumbnail.innerHTML=render();});
  tracker.observer.observe(thumbnail);
  view.addEventListener('toggle',()=>{
   if(view.open&&!view.querySelector('.coupling-large')){
    const large=element('div','coupling-large');large.innerHTML=render();view.append(large);
   }
  });
  return card;
 }
 async function planBatch(rows,host,starting,family,current){
  if(!starting||!rows.length)throw Error(tr('需要起始结构和至少一个试剂','Select a starting structure and at least one reagent'));
  const output=element('div','structure-import-products');
  host.replaceChildren(output);
  const products=new Map(),templates=new Map();
  const template=element('select');
  template.setAttribute('aria-label',tr('统一反应模板','Shared reaction template'));
  const summary=element('span');
  let exporting=false;
  async function exportBatch(advanced){
   if(exporting||!products.size)return;
   exporting=true;
   updateSummary();
   const entries=[...products.values()];
   const snapshot=plans.map(({row,state})=>({name:row.name,state,product:products.get(row)}));
   try{
    await download(entries,'coupling-products',advanced?undefined:{quoteRows:files=>{
     const filenames=new Map(entries.map((product,index)=>[product,files[index]]));
     return [['Reagent','Status','Formula','Average MW','Exact Mass','OD Status','CDXML'],
      ...snapshot.map(({name,state,product})=>[name,state,product?.properties.formula,
       product?.properties.average_mw,product?.properties.exact_mass,
       product?'OD_NOT_EVALUATED':'',filenames.get(product)])];
    }});
   }catch(error){summary.textContent=error.message;}
   finally{exporting=false;updateExportControls();}
  }
  const exportProducts=button(tr('导出成功产物','Export successful products'),()=>exportBatch(false));
  const exportAdvanced=button(tr('高级导出（含 MOL）','Advanced export (includes MOL)'),()=>exportBatch(true));
  function updateExportControls(){exportProducts.disabled=exportAdvanced.disabled=exporting||!products.size;}
  updateExportControls();
  const templateName=element('strong','coupling-template');
  output.append(templateName,template,summary,exportProducts,exportAdvanced);
  summary.textContent=tr('正在匹配反应模板…','Matching reaction templates…');
  summary.setAttribute('role','status');
  const live=()=>current()&&output.isConnected;
  const plans=[];
  const yieldToBrowser=()=>new Promise(resolve=>setTimeout(resolve,0));
  for(const row of rows){
   if(!live())return;
   const inputs=[starting,row.parsed.graph];
   let candidates=[],reason;
   try{
    const scan=family?Reactions.v2.candidates(family,inputs):Reactions.v2.findCompatibleReactionPlans(...inputs);
    candidates=MoleculeBuilder.distinctProducts((scan.candidates||scan.plans).filter(c=>c.materialization_eligible),...inputs);
    reason=scan.reason;
    for(const c of candidates)templates.set(c.definition_id,ReactionLabels.name(c));
   }catch(error){reason=error.message;}
   plans.push({row,inputs,candidates,reason});
   await yieldToBrowser();
  }
  template.add(new Option(tr('选择统一反应模板','Choose shared reaction template'),''));
  for(const [id,label] of templates)template.add(new Option(label,id));
  template.hidden=templates.size<2;
  template.value=templates.size===1?templates.keys().next().value:'';
  if(templates.size===1)templateName.textContent=templates.get(template.value);
  function updateSummary(){
   const failed=plans.filter(plan=>plan.state==='failed').length;
   const waiting=plans.filter(plan=>plan.state==='waiting').length;
   summary.textContent=tr('成功 ','Succeeded ')+products.size+'/'+rows.length+' · '+tr('失败 ','Failed ')+failed+' · '+tr('待确认 ','Pending ')+waiting;
   updateExportControls();
  }
  function show(plan,state,message){
   plan.state=state;
   const status=element('p','coupling-row-status',message);
   status.dataset.state=state;
   plan.row.batchCell.replaceChildren(status);
  }
  function preview(plan,candidate){
   const {row,inputs}=plan;
   products.delete(row);
   try{
    const result=Reactions.v2.transform(candidate.family,inputs,candidate.candidate_id);
    if(!result.product_graph)throw Error(result.detail||result.reason||result.status);
    const {formula,average_mw,exact_mass}=result.properties;
    const product={name:row.name+' product',graph:result.product_graph,properties:result.properties,
     source:{reagent:row.source,transformation:candidate.transformation_id,sites:result.selected_atom_ids}};
    products.set(row,product);
    show(plan,'success',tr('预览成功','Preview ready')+' · '+formula+' · MW '+average_mw.toFixed(2)+' · '+tr('精确质量 ','Exact mass ')+exact_mass.toFixed(5)+' Da');
    row.batchCell.append(drawing(product.graph,row.batchCell.closest('.coupling-list')),
     button(tr('导出','Export'),async()=>{
      try{await download([product],'coupling-product');}
      catch(error){summary.textContent=error.message;}
     }));
   }catch(error){show(plan,'failed',tr('生成失败','Failed')+' · '+error.message);}
  }
  async function generate(){
   template.disabled=true;
   products.clear();
   updateExportControls();
   for(const plan of plans)show(plan,'waiting',tr('正在生成预览…','Generating previews…'));
   const choicesWaiting=[];
   for(const plan of plans){
    if(!live())return;
    const available=plan.candidates.filter(c=>c.definition_id===template.value);
    if(!plan.candidates.length){
     show(plan,'failed',tr('无相容反应','No compatible reaction')+(plan.reason?' · '+plan.reason:''));
    }else if(template.value&&!available.length){
     show(plan,'failed',tr('与所选模板不相容','Incompatible with selected template'));
    }else if(!template.value){
     show(plan,'waiting',tr('请选择统一反应模板','Choose a shared reaction template'));
    }else if(available.length===1){
     preview(plan,available[0]);
    }else{
     show(plan,'waiting',tr('等待确认位点','Site confirmation required'));
     const choice=element('select');
     choice.setAttribute('aria-label',tr('选择反应位点','Select reaction sites')+' · '+plan.row.name);
     choice.add(new Option(tr('确认位点及区域异构体','Confirm sites and regioisomer'),''));
     for(const c of available)choice.add(new Option(c.transformation_id+' · '+c.sites.map(site=>
      Object.entries(site.atoms).map(([role,i])=>role+' '+(i+1)).join(', ')).join(' / '),c.candidate_id));
     choice.disabled=true;
     choicesWaiting.push(choice);
     choice.onchange=()=>{
      const candidate=available.find(c=>c.candidate_id===choice.value);
      if(!live())return;
      if(candidate)preview(plan,candidate);
      else{
       products.delete(plan.row);
       show(plan,'waiting',tr('等待确认位点','Site confirmation required'));
      }
      plan.row.batchCell.append(choice);
      updateSummary();
     };
     plan.row.batchCell.append(choice);
    }
    await yieldToBrowser();
   }
   for(const choice of choicesWaiting)choice.disabled=false;
   template.disabled=false;
   updateSummary();
  }
  template.onchange=generate;
  await generate();
 }
 return {mount,planBatch};
})();
