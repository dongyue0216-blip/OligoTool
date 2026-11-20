async fixture=>{
 await SmallFragmentDepictor.ready;
 const graphs=[Lite.parseMol(fixture.azidoEsterMol).graph,
  ...['NCCC#C','NCCCC#C','NCCCCC#C'].map(smiles=>Lite.parseSmiles(smiles).graph)];
 const structures=new Map(graphs.map((graph,i)=>[String(i),{graph,stableId:String(i)}]));
 if(fixture.distinct){
  const rdkit=await initRDKitModule({instantiateWasm:(imports,done)=>{
   WebAssembly.instantiate(window.RDKIT_BYTES,imports).then(x=>done(x.instance,x.module));
   return {};
  }});
  for(let i=0;i<50;i++){
   const spacer='C'.repeat(1+i%10)+'O'+'C'.repeat(1+Math.floor(i/10));
   for(const [kind,smiles] of [['ester','O=C(ON1C(=O)CCC1=O)'+spacer+'N=[N+]=[N-]'],['alkyne','N'+spacer+'C#C']]){
    const mol=rdkit.get_mol(smiles);
    try{
     const id=kind+i;
     structures.set(id,{graph:Lite.parseMol(mol.get_molblock()).graph,stableId:id});
    }finally{mol.delete();}
   }
  }
 }
 const samples=[];
 const timed=(owner,key,measure)=>{
  const original=owner[key];
  owner[key]=function(...args){
   const start=performance.now();
   try{return original.apply(this,args);}
   finally{measure(performance.now()-start);}
  };
  return ()=>{owner[key]=original;};
 };
 const cases=[[20,4],[20,8],[20,15],[50,4],[50,8],[50,15]];
 if(fixture.batchCase)cases.push([1,1],[10,12]);
 for(const [count,steps] of cases){
  if(fixture.batchCase&&fixture.batchCase!==count+'x'+steps)continue;
  const rows=Array.from({length:count},(_,i)=>({
   ID:'R'+i,Sequence:fixture.initial+fixture.repeat.repeat(5+5*(i%3)),
   operations:Array.from({length:steps},(_,j)=>({step:j+1,action:'add',
    reagentId:JSON.stringify(['upload',fixture.distinct&&j===steps-1?(j%2===0?'ester':'alkyne')+i:
     String(j%2===0?0:j===steps-1?1+i%3:1)])}))
  }));
  const instruments={
   start:[MoleculeBuilder,'start'],apply:[BatchWorkflow,'apply'],
   drawing:[LocalViewers,'chemicalDrawing'],serialization:[LocalViewers,'serializeStructure']
  };
  if(fixture.profileLayout)Object.assign(instruments,{
   record:[MoleculeBuilder,'record'],composition:[BranchLayout,'coordinates'],placement:[Presentation,'layout'],rings:[SandboxValidation,'ring']
  });
  const phases={},calls={};
  const restore=Object.entries(instruments).map(([phase,[owner,key]])=>{
   phases[phase]=calls[phase]=0;
   return timed(owner,key,ms=>{phases[phase]+=ms;calls[phase]++;});
  });
  let last=performance.now(),maxTimerGapMs=0,sampledHeapBytes=0,firstResultMs;
  const begin=last;
  console.info('oligo-bench','start',count,steps);
  const timer=setInterval(()=>{
   const now=performance.now();
   maxTimerGapMs=Math.max(maxTimerGapMs,now-last);
   last=now;
   sampledHeapBytes=Math.max(sampledHeapBytes,performance.memory?.usedJSHeapSize??0);
  },10);
  try{
   const result=await Batch.run(rows,{structures,formats:['cdxml'],
    onResult:(_,row)=>{firstResultMs??=performance.now()-begin;console.info('oligo-bench','computed',row.ID);}});
   console.info('oligo-bench','batch complete',result.elapsedMs);
   if(result.rows.length!==count||result.rows.some(row=>row['Workflow Status']!=='PASS'||row['Structure Status']!=='OK')){
    throw Error(JSON.stringify(result.rows.find(row=>row['Workflow Status']!=='PASS'||row['Structure Status']!=='OK')));
   }
   const zipStart=performance.now();
   const bytes=await result.zip.generateAsync({type:'uint8array'});
   const zipMs=performance.now()-zipStart;
   const parity=JSON.stringify(result.rows.map(row=>[row.Formula,row['Average MW'],row['Exact Mass'],row['OD Status'],row.epsilon260,row['nmol/OD260'],row['ug/OD260'],row['Output Name']]));
   const data=new TextEncoder().encode(parity+Object.values(result.zip.files).map(file=>file._data).join(''));
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),byte=>byte.toString(16).padStart(2,'0')).join('');
   samples.push({count,steps,firstResultMs,ms:result.elapsedMs,zipMs,zipBytes:bytes.length,maxTimerGapMs,sampledHeapBytes,phases,calls,digest});
  }finally{
   clearInterval(timer);
   restore.forEach(fn=>fn());
  }
 }
 if(!samples.length)throw Error('Unknown benchmark case: '+fixture.batchCase);
 return {protocol:location.protocol,browser:navigator.userAgent,distinctProducts:Boolean(fixture.distinct),samples};
}
