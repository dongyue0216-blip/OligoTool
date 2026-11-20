'use strict';
const SmallFragmentDepictor=(()=>{
 let engine=null,status='initializing';
 const ready=initRDKitModule({instantiateWasm:(imports,done)=>{WebAssembly.instantiate(window.RDKIT_BYTES,imports).then(x=>done(x.instance,x.module));return {};}}).then(r=>{engine=r;status='RDKit '+r.version();return status;}).catch(e=>{status='Not yet integrated: '+String(e);return status;});
 const signature=g=>JSON.stringify({a:g.atoms.map(a=>[a.e,a.h,a.q||0,a.s||0,a.iso||0]),b:g.bonds.map(b=>[b.a,b.b,b.o,b.s||0])});
 function coordinates(record){const g=record.graph;
  // Whole oligos and reaction products carrying an oligo are never passed to generic layout.
  if(record.assemblyGraph||g.photometry||g.atoms.length>250)return {graph:g,status:'semantic bamboo / provenance composition; generic oligo redraw prohibited'};
  if(!engine)return {graph:g,status:status};
  if(g.atoms.some(a=>a.s)||g.bonds.some(b=>b.s))return {graph:g,status:'stereo gate: retained source geometry'};
  let mol;try{mol=engine.get_mol(Lite.mol(g));if(!mol)throw Error('RDKit parse rejected');if(JSON.parse(mol.get_stereo_tags()).CIP_bonds.length)return {graph:g,status:'stereo gate: retained source geometry'};mol.set_new_coords(false);const back=Lite.parseMol(mol.get_molblock(),{manualMarkers:true}).graph;if(signature(g)!==signature(back))throw Error('identity/index/stereo gate rejected');const drawing=Sandbox.clone(g);drawing.atoms.forEach((a,i)=>{a.x=back.atoms[i].x;a.y=back.atoms[i].y;});return {graph:drawing,status:status+' default · coordinates only · identity gate PASS'};}catch(e){return {graph:g,status:'source geometry fallback: '+e.message};}finally{mol?.delete();}}
 function stereoTags(graph){
  let molecule;
  try{
   molecule=engine?.get_mol(Lite.mol(graph),JSON.stringify({removeHs:false}));
   return molecule?JSON.parse(molecule.get_stereo_tags()):null;
  }catch{return null;}finally{molecule?.delete();}
 }
 function productIdentity(graph){
  if(!engine||graph.atoms.some(atom=>atom.s))return null;
  let molecule,identity=null;
  try{
   molecule=engine.get_mol(Lite.mol(graph),JSON.stringify({removeHs:false}));
   identity=molecule?.get_smiles()||null;
  }catch{
   return null;
  }finally{
   // Keep unresolved candidates available if the optional WASM identity
   // provider cannot finish or release a large product.
   try{molecule?.delete();}catch{identity=null;}
  }
  return identity;
 }
 // Localize aromatic orders only. Keep original coordinates, identifiers,
 // stereo flags, atom properties, SGroups and SDF data in the input record.
 function aromaticTable(lines){
  if(lines[3]?.includes('V3000')){
   const section=name=>{
    const start=lines.indexOf('M  V30 BEGIN '+name),end=lines.indexOf('M  V30 END '+name);
    if(start<0||end<=start)return [];
    return lines.slice(start+1,end).map((line,i)=>({line,index:start+1+i,fields:line.trim().split(/\s+/).slice(2)}));
   };
   const atoms=section('ATOM'),ids=new Map(atoms.map(({fields},i)=>[fields[0],i]));
   return {
    elements:atoms.map(({fields})=>fields[1]),
    bonds:section('BOND').map(({index,fields})=>({index,o:Number(fields[1]),a:ids.get(fields[2]),b:ids.get(fields[3])})),
    replace:(line,o)=>line.replace(/^(M  V30\s+\d+\s+)4(?=\s)/,(_,prefix)=>prefix+o)
   };
  }
  if(!lines[3]?.includes('V2000'))return null;
  const atoms=Number(lines[3].slice(0,3)),bonds=Number(lines[3].slice(3,6)),start=4+atoms;
  return {
   elements:lines.slice(4,start).map(line=>line.slice(31,34).trim()),
   bonds:lines.slice(start,start+bonds).map((line,i)=>({
    index:start+i,a:Number(line.slice(0,3))-1,b:Number(line.slice(3,6))-1,o:Number(line.slice(6,9))
   })),
   replace:(line,o)=>line.slice(0,6)+String(o).padStart(3)+line.slice(9)
  };
 }
 function localizeAromaticBonds(text,withExplicitHydrogens=null){
  if(!engine)return null;
  const lines=text.replace(/\r/g,'').split('\n');
  const original=aromaticTable(lines),end=lines.findIndex(line=>line.startsWith('M  END'));
  if(!original?.bonds.some(bond=>bond.o===4)||end<=original.bonds.at(-1).index)return null;
  let molecule;
  try{
   molecule=engine.get_mol(withExplicitHydrogens||lines.slice(0,end+1).join('\n')+'\n',JSON.stringify({removeHs:false}));
   if(!molecule)return null;
   const localized=aromaticTable(molecule.get_molblock().split('\n'));
   const atomCount=original.elements.length;
   if(!localized||localized.elements.length<atomCount||
      original.elements.some((symbol,i)=>symbol!==localized.elements[i]))return null;
   const extraAtoms=localized.elements.slice(atomCount);
   if(extraAtoms.some(symbol=>symbol!=='H')||extraAtoms.length&&!withExplicitHydrogens)return null;
   const endpoints=({a,b})=>a<b?a+':'+b:b+':'+a;
   const heavyBonds=localized.bonds.filter(({a,b})=>a<atomCount&&b<atomCount);
   const orders=new Map(heavyBonds.map(bond=>[endpoints(bond),bond.o]));
   if(heavyBonds.length!==original.bonds.length||orders.size!==original.bonds.length)return null;
   for(const bond of original.bonds){
    if(bond.a===undefined||bond.b===undefined)return null;
    const order=orders.get(endpoints(bond));
    if(bond.o===4){
     if(order!==1&&order!==2)return null;
     const updated=original.replace(lines[bond.index],order);
     if(updated===lines[bond.index])return null;
     lines[bond.index]=updated;
    }else if(bond.o!==order)return null;
   }
   return lines.join('\n');
  }catch{return null;}finally{molecule?.delete();}
 }
 return {ready,coordinates,stereoTags,productIdentity,localizeAromaticBonds,get status(){return status;}};
})();
