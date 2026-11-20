async fixture=>{
 const mol=Lite.parseMol(fixture.linkerMol).graph;
 const graphs=[mol,...fixture.payloads.map(s=>Lite.parseSmiles(s).graph)];
 const registry=new Map(graphs.map((graph,i)=>['synthetic-'+i,{graph,stableId:String(i)}]));
 const operations=graphs.map((_,i)=>({step:i+1,action:'add',reagentId:JSON.stringify(['upload',String(i)])}));
 const sequence=fixture.initial+fixture.repeat.repeat(3);
 const rows=Array.from({length:fixture.batchRows},(_,i)=>({ID:'four-'+i,Sequence:sequence,operations}));
 await SmallFragmentDepictor.ready;
 const samples=[];
 for(let i=0;i<3;i++){
  let last=performance.now(),maxYieldGapMs=0,heap=performance.memory?.usedJSHeapSize??0;
  const sample=()=>{const now=performance.now();maxYieldGapMs=Math.max(maxYieldGapMs,now-last);last=now;heap=Math.max(heap,performance.memory?.usedJSHeapSize??0);};
  const timer=setInterval(sample,10);
  try{
   const output=await Batch.run(rows,{structures:registry,formats:['cdxml','svg']});
   const results=output.rows.map(r=>[r['Workflow Status'],r['Last Successful Step'],r['Structure Status'],r.Formula,r['Exact Mass']]);
   if(results.length!==rows.length||results.some(r=>r[0]!=='PASS'||r[1]!==4||r[2]!=='OK'))throw Error(JSON.stringify(output.rows));
   samples.push({ms:output.elapsedMs,maxYieldGapMs,sampledHeapBytes:heap,results});
  }finally{clearInterval(timer);}
 }
 const failed=await Batch.run([{...rows[0],operations:[operations[0],{...operations[0],step:2}]}],{structures:registry});
 const row=failed.rows[0];
 if(row['Workflow Status']!=='FAILED'||row['Last Successful Step']!==1||!failed.diagnostics.has(0))throw Error('invalid failure checkpoint');
 let done=0;
 const cancelled=await Batch.run(rows,{structures:registry,progress:p=>{done=p.done;},cancelled:()=>done>=1});
 if(!cancelled.cancelled||cancelled.rows.length!==1)throw Error('unexpected cancellation behavior');
 return {samples,failure:row['Error/Warning'],cancelledAfter:cancelled.rows.length};
}
