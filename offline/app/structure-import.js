'use strict';
const StructureImport=(()=>{
 const direct=(node,tag)=>Array.from(node.children).filter(child=>child.localName===tag);
 const elements=new Map(Object.entries(REFERENCE.atomicNumber).map(([symbol,n])=>[String(n),symbol]));
 const point=value=>{
  const values=(value||'').trim().split(/\s+/).map(Number);
  return value&&values.length>=2&&values.every(Number.isFinite)?values:null;
 };
 const xmlText=node=>Array.from(node.querySelectorAll('s'),s=>s.textContent).join('').trim()||node.textContent.trim();
 function xmlRecords(text){
  const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.documentElement.localName!=='CDXML'||doc.querySelector('parsererror'))throw Error('Invalid CDXML');
  const fragments=Array.from(doc.querySelectorAll('fragment')).filter(n=>!n.parentElement.closest('fragment'));
  if(!fragments.length)throw Error('CDXML contains no molecular fragments');
  const labels=Array.from(doc.querySelectorAll('t')).filter(n=>!n.closest('fragment')).flatMap(node=>{
   const box=point(node.getAttribute('BoundingBox')), p=box||point(node.getAttribute('p')), text=xmlText(node);
   return p&&text?[{page:node.closest('page'),p,text}]:[];
  });
  const records=fragments.map(node=>{
   const coordinates=direct(node,'n').map(n=>point(n.getAttribute('p'))?.slice(0,2)).filter(Boolean);
   const xs=coordinates.map(p=>p[0]),ys=coordinates.map(p=>p[1]);
   const bounds=xs.length?[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]:null;
   return {node,bounds,coordinates,fragment:node.getAttribute('id'),raw:new XMLSerializer().serializeToString(node)};
  });
  const pairs=[];
  records.forEach((record,index)=>{
   if(!record.bounds)return;
   const [left,top,right,bottom]=record.bounds;
   labels.forEach((label,i)=>{
    if(label.page!==record.node.closest('page'))return;
    const [x,y,end]=label.p;
    const center=Number.isFinite(end)?(x+end)/2:x;
    const gap=y-bottom;
    const lateral=Math.max(left-center,center-right,0);
    if(gap<0||gap>Math.max(50,(bottom-top)*0.6)||lateral>20)return;
    pairs.push({index,i,score:gap+lateral*2+Math.abs((left+right)/2-center)*0.05});
   });
  });
  const bestByLabel=new Map(),bestByRecord=new Map();
  const ordered=pairs.sort((a,b)=>a.score-b.score);
  for(const pair of ordered){
   if(!bestByLabel.has(pair.i))bestByLabel.set(pair.i,pair);
   if(!bestByRecord.has(pair.index))bestByRecord.set(pair.index,pair);
  }
  const ambiguous=new Set(),ambiguousLabels=new Set();
  for(const pair of ordered){
   const labelBest=bestByLabel.get(pair.i),recordBest=bestByRecord.get(pair.index);
   if(labelBest!==pair&&pair.score-labelBest.score<2){
    ambiguous.add(pair.index);ambiguous.add(labelBest.index);ambiguousLabels.add(pair.i);
   }
   if(recordBest!==pair&&pair.score-recordBest.score<2)ambiguous.add(pair.index);
  }
  const used=new Set();
  for(const {index,i} of ordered){
   if(ambiguous.has(index)){records[index].labelWarning=true;continue;}
   if(used.has(i)||ambiguousLabels.has(i)||records[index].label)continue;
   records[index].label=labels[i].text;
   records[index].labelCoordinates=labels[i].p;
   used.add(i);
  }
  return records;
 }
 function xmlGraph(record){
  const atoms=[],bonds=[],stereoAtoms=[],stereoBonds=[];
  const attr=(node,key)=>node.getAttribute(key);
  const tokens=(node,key)=>(attr(node,key)||'').trim().split(/\s+/).filter(Boolean);
  const nodeType=node=>attr(node,'NodeType')||'Element';
  const atomLabel=node=>'CDXML fragment '+(attr(node.closest('fragment'),'id')||'?')+' atom '+(attr(node,'id')||'?');
  const unsupportedAtom=(node,configurations=[])=>['Radical','AS','EnhancedStereoType','EnhancedStereoGroupNum'].some(key=>
   node.hasAttribute(key)&&!['None','Unspecified','U'].includes(attr(node,key))&&!(key==='AS'&&['N',...configurations].includes(attr(node,key))));
  function readAtom(node){
   const type=nodeType(node),at=atomLabel(node);
   const element=node.getAttribute('Element'),e=elements.get(element||'6');
   const h=node.hasAttribute('NumHydrogens')?Number(node.getAttribute('NumHydrogens')):null;
   const labels=direct(node,'t'),label=labels.length===1?xmlText(labels[0]):null;
   const hydrogenLabel=h>0?e+'H'+(h===1?'':h):null;
   // ChemDraw can repeat explicit element and hydrogen properties in display text.
   const redundantLabel=element&&e&&(label===e||e==='H'&&({D:'2',T:'3'})[label]===node.getAttribute('Isotope')||label===hydrogenLabel&&hydrogenLabel!==null);
   if(!['Element','Unspecified'].includes(type)||node.querySelector('fragment')||node.hasAttribute('ElementList')||
      (node.querySelector('t')&&!redundantLabel))
    throw Error(at+' has unresolved '+type+' '+xmlText(node));
   // N is ChemDraw's symmetric CIP value for atoms and bonds.
   if(unsupportedAtom(node,['R','S']))
    throw Error(at+' contains unsupported radical or stereochemical metadata');
   const p=point(node.getAttribute('p'));
   if(node.hasAttribute('xyz'))throw Error(at+' has unsupported 3D coordinates');
   const config=attr(node,'AS');
   if(['R','S'].includes(config))stereoAtoms.push({index:atoms.length,config,at});
   const q=Number(node.getAttribute('Charge')),iso=Number(node.getAttribute('Isotope'));
   if(!e||!p||!Number.isInteger(q)||!Number.isInteger(iso)||iso<0||
      (h!==null&&(!Number.isInteger(h)||h<0)))throw Error(at+' has invalid element, coordinates or atom properties');
   return {e,x:p[0],y:p[1],q,iso,h};
  }
  function readBond(node,a,b){
   const order=Number(node.getAttribute('Order')||1),display=node.getAttribute('Display')||'Solid';
   // CTfile type 4 carries aromaticity to the shared Kekulé normalization path.
   const o=order===1.5?4:order;
   let s=0;
   if(['WedgeBegin','WedgeEnd'].includes(display))s=1;
   else if(['WedgedHashBegin','WedgedHashEnd'].includes(display))s=6;
   else if(display!=='Solid')throw Error('CDXML bond '+node.getAttribute('id')+' uses unsupported display '+display);
   if(display.endsWith('End'))[a,b]=[b,a];
   if(node.hasAttribute('BS')&&!['N','U','Unspecified','E','Z'].includes(node.getAttribute('BS')))
    throw Error('CDXML bond '+node.getAttribute('id')+' uses unsupported bond stereochemistry');
   if(a===undefined||b===undefined||a===b||![1,2,3,4].includes(o)||o===4&&order!==1.5||(s&&o!==1))
    throw Error('CDXML bond '+node.getAttribute('id')+' has invalid endpoints, order or stereo');
   return {a,b,o,s};
  }
  function flatten(fragment,depth=0){
   if(depth>30)throw Error('CDXML nesting exceeds 30 levels');
   if(['Racemic','Relative'].some(key=>fragment.hasAttribute(key)&&!['no','false','0'].includes(attr(fragment,key).toLowerCase())))
    throw Error('CDXML fragment '+(attr(fragment,'id')||'?')+' has unsupported relative or racemic stereochemistry');
   const nodes=new Map(),edges=direct(fragment,'b'),incidence=new Map(),endpoints=new Map();
   for(const node of direct(fragment,'n')){
    const id=attr(node,'id');
    if(!id||nodes.has(id))throw Error(atomLabel(node)+' has a missing or duplicate ID');
    nodes.set(id,node);incidence.set(id,[]);
   }
   for(const edge of edges){
    const a=attr(edge,'B'),b=attr(edge,'E');
    if(a===b||!nodes.has(a)||!nodes.has(b))throw Error('CDXML bond '+attr(edge,'id')+' has invalid endpoints');
    incidence.get(a).push(edge);incidence.get(b).push(edge);
   }
   const explicitPorts=new Map();
   function stereoSensitive(id){
    return incidence.get(id).some(edge=>{
     const bond=readBond(edge,0,1);
     const other=attr(edge,'B')===id?attr(edge,'E'):attr(edge,'B');
     return bond.s||bond.o===2&&incidence.get(other).length>1;
    });
   }
   for(const [id,node] of nodes){
    const type=nodeType(node),children=direct(node,'fragment'),external=incidence.get(id);
    const fail=message=>{throw Error(atomLabel(node)+' '+message);};
    if(type==='ExternalConnectionPoint'){
     if(!depth||children.length||unsupportedAtom(node)||external.length!==1)fail('has unsupported external connection point');
     continue;
    }
    if(!children.length){
     const index=atoms.push(readAtom(node))-1;
     endpoints.set(id,()=>index);
     continue;
    }
    if(children.length!==1||!['Fragment','Nickname'].includes(type)||unsupportedAtom(node))
     fail('has unresolved '+type+' '+xmlText(node));
    const child=children[0],ports=flatten(child,depth+1);
    if(!external.length||external.length!==ports.size)fail('has a mismatched number of fragment connection points');
    const portOrder=external.length===1?[...ports.keys()]:tokens(child,'ConnectionOrder');
    const bondOrder=external.length===1?[attr(external[0],'id')]:tokens(node,'BondOrdering');
    if(portOrder.length!==ports.size||new Set(portOrder).size!==ports.size||portOrder.some(port=>!ports.has(port))||
       bondOrder.length!==external.length||new Set(bondOrder).size!==external.length||
       external.some(edge=>!attr(edge,'id')||!bondOrder.includes(attr(edge,'id'))))
     fail('has ambiguous fragment attachments; explicit BondOrdering and ConnectionOrder are required');
    for(const edge of external){
     const bond=readBond(edge,0,1);
     if(bond.o!==1||bond.s||['E','Z'].includes(attr(edge,'BS')))fail('has an unsupported stereochemical or multiple fragment connection');
     const outside=attr(edge,'B')===id?attr(edge,'E'):attr(edge,'B');
     if(stereoSensitive(outside))fail('has stereo-sensitive geometry next to a fragment connection');
    }
    endpoints.set(id,edge=>ports.get(portOrder[bondOrder.indexOf(attr(edge,'id'))]));
   }
   for(const edge of edges){
    const a=attr(edge,'B'),b=attr(edge,'E'),start=endpoints.get(a),end=endpoints.get(b);
    if(start&&end){
     const bond=readBond(edge,start(edge),end(edge)),config=attr(edge,'BS');
     if(['E','Z'].includes(config))stereoBonds.push({bond,config,id:attr(edge,'id')});
     bonds.push(bond);continue;
    }
    if(!start&&!end)throw Error('CDXML bond '+attr(edge,'id')+' connects two external connection points');
    const bond=readBond(edge,0,1);
    if(bond.o!==1||bond.s||['E','Z'].includes(attr(edge,'BS')))throw Error('CDXML bond '+attr(edge,'id')+' has unsupported fragment connection stereo or order');
    const anchor=(start||end)(edge);
    explicitPorts.set(start?b:a,anchor);
   }
   return explicitPorts;
  }
  flatten(record.node);
  if(!atoms.length)throw Error('CDXML fragment has no atoms');
  return {atoms,bonds,stereoAtoms,stereoBonds};
 }
 // CDXML can specify an aromatic heteroatom's protonation explicitly.
 // Supply those hydrogens only to the Kekulé solver and keep original atom indices.
 function aromaticHydrogenContext(graph,name){
  const ringAtoms=new Set(graph.bonds.filter(bond=>bond.o===4).flatMap(({a,b})=>[a,b]));
  const atoms=graph.atoms.slice(),bonds=graph.bonds.slice();
  for(const i of ringAtoms){
   const {e,h,x,y}=graph.atoms[i];
   if(e==='C'||!h)continue;
   // An aromatic atom can carry at most two explicit hydrogens under supported valences.
   if(h>2)throw Error('CDXML aromatic atom has an invalid explicit hydrogen count');
   for(let j=0;j<h;j++){
    bonds.push({a:i,b:atoms.length,o:1,s:0});
    atoms.push({e:'H',x:x+.3+j*.3,y:y+.3});
   }
  }
  return atoms.length===graph.atoms.length?null:Lite.mol({atoms,bonds},name);
 }
 function validateStereo(source,graph){
  if(!source.stereoAtoms.length&&!source.stereoBonds.length)return;
  const tags=SmallFragmentDepictor.stereoTags(graph);
  for(const {index,config,at} of source.stereoAtoms){
   if(!tags?.CIP_atoms.some(([atom,tag])=>atom===index&&tag==='('+config+')'))
    throw Error(at+' contains stereochemical metadata '+config+' without matching wedge geometry');
  }
  for(const {bond:{a,b},config,id} of source.stereoBonds){
   if(!tags?.CIP_bonds.some(([begin,end,tag])=>((begin===a&&end===b)||(begin===b&&end===a))&&tag==='('+config+')'))
    throw Error('CDXML bond '+id+' uses unsupported bond stereochemistry '+config+' without matching geometry');
  }
 }
 function ctRecords(text){
  // Split only record terminators and retain blank MOL title/program/comment lines.
  return (text.match(/^[ \t]*\$\$\$\$[ \t]*\r?$/m)?text.split(/^[ \t]*\$\$\$\$[ \t]*\r?\n?/m):[text])
   .filter(raw=>raw.trim()).map(raw=>({raw,label:raw.split(/\r?\n/,1)[0].trim()}));
 }
 function fingerprint(text){
  let hash=2166136261;
  for(let i=0;i<text.length;i++)hash=Math.imul(hash^text.charCodeAt(i),16777619);
  return (hash>>>0).toString(16).padStart(8,'0');
 }
 function parse(name,text){
  text=text.replace(/^\uFEFF/,'');
  const xml=/^\s*(?:<\?xml\b|<!DOCTYPE\s+CDXML\b|<CDXML\b)/i.test(text);
  const ct=/^.{0,120}V(?:2000|3000)[ \t]*\r?$/m.test(text);
  const format=xml?'CDXML':ct||/\.(mol|sdf)$/i.test(name)?
   (/^[ \t]*\$\$\$\$[ \t]*\r?$/m.test(text)||/\.sdf$/i.test(name)?'SDF':'MOL'):
   /\.cdxml$/i.test(name)?'CDXML':null;
  try{
   if(!format)throw Error('Expected MOL, SDF or CDXML');
   const records=format==='CDXML'?xmlRecords(text):ctRecords(text);
   if(!records.length)throw Error('Empty structure file');
   const fileId=fingerprint(name+'\0'+text);
   return records.map((record,i)=>{
    const source={kind:'structure-import',file:name,format,index:i+1,id:fileId+'-'+(i+1),
     label:record.label||null,fragment:record.fragment,bounds:record.bounds,coordinates:record.coordinates,labelCoordinates:record.labelCoordinates,raw:record.raw};
    const row={source,name:record.label||name.replace(/\.[^.]+$/,'')+' '+(i+1)};
    try{
     const fromXML=format==='CDXML'?xmlGraph(record):null;
     const mol=fromXML?Lite.mol(fromXML,row.name):record.raw;
     if(!/^M  END\s*$/m.test(mol))throw Error('Missing M  END');
     let parsed;
     try{parsed=Lite.parseMol(mol);}
     catch(error){
      if(!fromXML&&!/芳香键请导出 Kekulé|Invalid V3000 bond/.test(error.message))throw error;
      if(fromXML&&!fromXML.bonds.some(bond=>bond.o===4))throw error;
      const localized=SmallFragmentDepictor.localizeAromaticBonds(mol,fromXML&&aromaticHydrogenContext(fromXML,row.name));
      if(!localized){
       if(fromXML)throw Error('CDXML aromatic bonds could not be localized with the supplied atom and bond properties');
       throw error;
      }
      parsed=Lite.parseMol(localized);
      parsed.graph.normalization.aromatic_representation={source_ctfile:mol};
     }
     if(fromXML&&fromXML.atoms.some((a,i)=>a.h!==null&&a.h!==parsed.graph.atoms[i].h))
      throw Error('CDXML explicit hydrogen count disagrees with Toolkit valence');
     if(fromXML)validateStereo(fromXML,parsed.graph);
     parsed.graph.source=source;
     return {...row,parsed,mol,labelWarning:record.labelWarning,properties:Lite.graphProperties(parsed.graph)};
    }catch(error){return {...row,error:error.message};}
   });
  }catch(error){return [{name,source:{file:name,format,index:0,id:fingerprint(name+'\0'+text)},error:error.message}];}
 }
 return {parse};
})();
