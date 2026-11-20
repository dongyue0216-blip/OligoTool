async fixture=>{
 const check=(ok,message)=>{if(!ok)throw Error(message);};
 const time=fn=>{const start=performance.now(),value=fn();return [value,performance.now()-start];};
 const heap=()=>performance.memory?.usedJSHeapSize??null;
 const sequence=n=>fixture.initial+fixture.repeat.repeat(n/4);
 const hash=async value=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),x=>x.toString(16).padStart(2,'0')).join('');
 await SmallFragmentDepictor.ready;
 const probe=[];
 for(const side of ['five','three']) for(const count of [2,3]) for(const [symbol,code,delta] of [
  ['','PO',0],['*','PS',15.977156554],['**','PS2',31.954313108],['^','Me-P',-1.979264555],
  ['!','PN(dmi)',95.084732684],['#','MsPA',76.993534895]
 ]){
  const cap='('+'p'.repeat(count)+')',input=side==='five'?cap+symbol+'rC#rA':'rA#rC'+symbol+cap;
  const row={input,code};
  try{
   const calc=Lite.calculate(input),graph=calc.graph;
   const original=Lite.calculate(side==='five'?cap+'rC#rA':'rA#rC'+cap);
   const mono=Lite.calculate(input.replace(cap,'(p)'));
   const monoPO=Lite.calculate((side==='five'?cap+'rC#rA':'rA#rC'+cap).replace(cap,'(p)'));
   Reactions.validate(graph);
   check(calc.formula_validation.equal&&calc.chemistry.formula===Lite.graphProperties(graph).formula,input+' formula agreement');
   check(Math.abs(calc.chemistry.exact_mass-original.chemistry.exact_mass-mono.chemistry.exact_mass+monoPO.chemistry.exact_mass)<1e-8,input+' mass delta');
   check(Math.abs(calc.chemistry.exact_mass-original.chemistry.exact_mass-delta)<1e-5,input+' reference mass delta');
   const term=calc.assembly_graph.terminations.find(t=>t.kind==='linkage');
   const site=side==='five'?'upstream':'downstream',node=side==='five'?'b1':'b2';
   check(term.at.site===site&&term.at.node===node&&term.linkages.join() === [code,...Array(count-1).fill('PO')].join(), input+' termination path');
   const atoms=graph.provenance.atoms;
   const anchorIndex=calc.assembly_graph.nodes.find(n=>n.id===node).block.sites[site].atom;
   let previous=atoms.findIndex(p=>p.kind==='building-block'&&p.node===node&&p.local_atom===anchorIndex);
   const linked=(a,b)=>graph.bonds.some(x=>x.o===1&&((x.a===a&&x.b===b)||(x.a===b&&x.b===a)));
   for(let step=1;step<=count;step++){
    const center=atoms.findIndex((p,i)=>p.termination===term.id&&p.step===step&&graph.atoms[i].e==='P');
    check(center>=0&&linked(previous,center)&&graph.atoms[previous].h===0,input+' cap anchor/bridge');
    previous=atoms.findLastIndex(p=>p.termination===term.id&&p.step===step);
    check(graph.atoms[previous].e==='O'&&linked(center,previous)&&graph.atoms[previous].h===Number(step===count),input+' distal oxygen');
   }
   check(JSON.stringify(Lite.calculate(calc.canonical_sequence).graph)===JSON.stringify(graph),input+' roundtrip');
   check(calc.linkages.join()==='MsPA',input+' internal linkage ownership');
   row.formula=calc.chemistry.formula;
   row.mass=calc.chemistry.exact_mass;
  }catch(e){row.error=e.reasonCode||e.message;}
  probe.push(row);
 }
 if(fixture.matrixOnly)return {protocol:location.protocol,matrix:probe};
 const linker=Lite.parseMol(fixture.linkerMol).graph;
 const payloads=fixture.payloads.map(s=>Lite.parseSmiles(s).graph);
 let latest=null;
 const samples=[];
 for(let repeat=0;repeat<(fixture.repeats??3);repeat++){
  const record={heapBefore:heap(),lengths:[]};
  for(const n of fixture.lengths){
   const item={n,steps:[]};
   let stage='start';
   try{
    let [state,startMs]=time(()=>MoleculeBuilder.start(sequence(n)));
    item.startMs=startMs;
    for(const [i,secondary] of [linker,...payloads].entries()){
     stage='candidate discovery '+(i+1);
     const [result,discoveryMs]=time(()=>MoleculeBuilder.quick(state,secondary));
     const candidate=result.candidates.find(p=>p.transformation_id===(i?'cuaac-1,4/2':'acyl-substitution/2'));
     check(candidate,'No candidate at step '+(i+1)+' ('+result.candidates.map(c=>c.transformation_id).join()+')');
     stage='reaction commit '+(i+1);
     const [next,commitMs]=time(()=>MoleculeBuilder.react(state,{family:candidate.family,secondary,candidateId:candidate.candidate_id}));
     check(next.history.length===i+1&&next.parentStateId===state.id,'checkpoint lineage');
     state=next;
     const azides=state.reactiveSites.azide.length;
     check(azides===3-i,'unexpected remaining azide count '+azides);
     stage='drawing '+(i+1);
     const [view,viewMs]=time(()=>Sandbox.C.present(MoleculeBuilder.record(state),false));
     check(Sandbox.identity(view.drawing)===Sandbox.identity(state.graph),'viewer changed graph');
     item.steps.push({discoveryMs,commitMs,viewMs,azides,candidates:result.candidates.length,heap:heap()});
     await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(repeat===0){
     stage='serialization and checkpoint replay';
     const record=MoleculeBuilder.record(state);
     const [cdxml,cdxmlMs]=time(()=>LocalViewers.serializeStructure(record,'cdxml',{name:'synthetic'}));
     const [svg,svgMs]=time(()=>LocalViewers.serializeStructure(record,'svg'));
     const [json,checkpointMs]=time(()=>JSON.stringify(state));
     const [restored,restoreMs]=time(()=>MoleculeBuilder.restore(json));
     check(Sandbox.identity(restored.graph)===Sandbox.identity(state.graph),'checkpoint graph changed');
     check(cdxml.includes('<CDXML')&&svg.includes('<svg'),'missing exports');
     const ids=new Map();
     const normalized=json.replace(/[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}/gi,id=>{if(!ids.has(id))ids.set(id,ids.size);return 'UUID'+ids.get(id);});
     Object.assign(item,{cdxmlMs,svgMs,checkpointMs,restoreMs,checkpointChars:json.length,checkpointHash:await hash(normalized),cdxmlHash:await hash(cdxml),svgHash:await hash(svg)});
    }
    item.formula=state.formula;
    item.exactMass=state.exact_mass;
    latest=state;
   }catch(e){item.error=e.stack;item.errorStage=stage;}
   record.lengths.push(item);
  }
  record.heapAfter=heap();
  samples.push(record);
 }
 const registry=new Map([['synthetic-linker',{graph:linker,stableId:'linker'}]]);
 const rows=Array.from({length:fixture.batchRows},(_,i)=>({ID:'R'+i,Sequence:sequence(fixture.lengths[i%fixture.lengths.length]),operations:[{step:1,action:'add',reagentId:JSON.stringify(['upload','linker'])}]}));
 const batch=[];
 for(let repeat=0;repeat<(fixture.repeats??3);repeat++){
  let last=performance.now(),maxYieldGapMs=0;
  const timer=setInterval(()=>{const now=performance.now();maxYieldGapMs=Math.max(maxYieldGapMs,now-last);last=now;},10);
  try{
   const result=await Batch.run(rows,{structures:registry,formats:['cdxml','svg']});
   batch.push({ms:result.elapsedMs,maxYieldGapMs,heap:heap(),rows:result.rows.map(r=>[r['Workflow Status'],r['Structure Status'],r.Formula,r['Error/Warning']])});
  }finally{clearInterval(timer);}
 }
 const nav=performance.getEntriesByType('navigation')[0];
 return {protocol:location.protocol,browser:navigator.userAgent,domReadyMs:nav.domContentLoadedEventEnd,matrix:probe,samples,batch,finalGraph:latest&&{atoms:latest.graph.atoms.length,bonds:latest.graph.bonds.length}};
}
