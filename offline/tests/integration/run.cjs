const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {pathToFileURL} = require('node:url');
const {spawn,spawnSync} = require('node:child_process');
const {setTimeout: sleep} = require('node:timers/promises');
const assert = require('node:assert/strict');
async function browserMemory(port){
 if(process.platform!=='win32')return {error:'Windows process measurements unavailable on this host'};
 const info=await (await fetch('http://127.0.0.1:'+port+'/json/version')).json();
 const socket=new WebSocket(info.webSocketDebuggerUrl);
 try{
  const result=await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>reject(Error('Process information request timed out')),5000);
   socket.onopen=()=>socket.send(JSON.stringify({id:1,method:'SystemInfo.getProcessInfo'}));
   socket.onerror=()=>{clearTimeout(timeout);reject(Error('Browser process information unavailable'));};
   socket.onmessage=({data})=>{
    const message=JSON.parse(data);
    if(message.id!==1)return;
    clearTimeout(timeout);
    if(message.error)reject(Error(message.error.message));
    else resolve(message.result.processInfo);
   };
  });
  const ids=result.map(process=>process.id).filter(Number.isSafeInteger);
  const query=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
   'Get-Process -Id '+ids.join(',')+' -ErrorAction SilentlyContinue | Select-Object Id,PeakWorkingSet64 | ConvertTo-Json -Compress'],
  {encoding:'utf8',timeout:5000,windowsHide:true});
  if(!query.stdout?.trim())throw Error(query.error?.message||'No Windows process counters returned');
  const peaks=new Map([JSON.parse(query.stdout)].flat().map(row=>[row.Id,row.PeakWorkingSet64]));
  return {processes:result.map(({id,type})=>({id,type,peakWorkingSetBytes:peaks.get(id)??null}))};
 }finally{socket.close();}
}
(async () => {
 assert.ok(process.argv[3], 'Pass the extracted application directory as the second argument');
 const root = path.resolve(process.argv[3]);
 assert.ok(process.argv[2], 'Pass an Edge or Chrome executable as the first argument');
 const url = pathToFileURL(path.join(root,'Start.html')).href;
 const launched=performance.now();
 const profile = fs.mkdtempSync(path.join(os.tmpdir(),'toolkit-integration-'));
 const browser = spawn(process.argv[2], ['--headless=new','--disable-gpu','--enable-precise-memory-info','--no-first-run','--remote-debugging-port=0','--user-data-dir='+profile,url], {windowsHide:true,stdio:'ignore'});
 let ws;
 try {
  let port;
  for (let i=0;i<150 && !port;i++) {
   try {port=Number(fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0]);} catch {}
   if (!port) await sleep(100);
  }
  assert.ok(port,'browser debugging port missing');
  const runtimeURL=pathToFileURL(path.join(root,'offline','Start.html')).href;
  let target;
  for(let i=0;i<40&&!target;i++){
   const tabs=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
   target=tabs.find(tab=>tab.url===url||tab.url===runtimeURL);
   if(!target)await sleep(100);
  }
  assert.ok(target,'Start.html did not open');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail;});
  const pending=new Map(), errors=[];
  ws.onclose=()=>{for(const cb of pending.values())cb.reject(Error('Browser debugging connection closed'));pending.clear();};
  let id=0;
  ws.onmessage=({data})=>{
   const msg=JSON.parse(data);
   if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
   if(process.env.OLIGO_BENCH_TRACE&&msg.method==='Runtime.consoleAPICalled'&&msg.params.args[0]?.value==='oligo-bench'){
    console.error(...msg.params.args.slice(1).map(arg=>arg.value));
   }
   if(msg.id&&pending.has(msg.id)) { const cb=pending.get(msg.id);pending.delete(msg.id);if(msg.error)cb.reject(msg.error);else cb.resolve(msg.result);}
  };
  const send=(method,params)=>new Promise((resolve,reject)=>{pending.set(++id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  await send('Runtime.enable');
  async function evaluate(expression){
   const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(result.exceptionDetails) throw Error(JSON.stringify(result.exceptionDetails));
   return result.result.value;
  }
  const ready="typeof MoleculeBuilderUI !== 'undefined' && !!document.querySelector('#adaptiveGrid')";
  for(let i=0;i<150;i++){if(await evaluate(ready).catch(()=>false))break;await sleep(100);}
  assert.ok(await evaluate(ready).catch(()=>false),JSON.stringify(errors));
  const ui=await evaluate("({title:document.title,header:document.querySelector('header').innerText,sidebar:document.querySelector('.side-note').innerText,url:location.href})");


  const readyMs=performance.now()-launched;
  const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'synthetic.json'),'utf8'));
  fixture.linkerMol=fs.readFileSync(path.join(__dirname,'synthetic-linker.mol'),'utf8');
  const run=fs.readFileSync(path.join(__dirname,'browser.js'),'utf8');
  const mode=process.argv[4];
  if(mode==='--lengths'){fixture.lengths=[80,100,200];fixture.batchRows=3;fixture.repeats=1;}
  if(mode==='--batch-extended'){
   fixture.azidoEsterMol=fs.readFileSync(path.join(__dirname,'synthetic-azido-ester.mol'),'utf8');
   fixture.batchCase=process.argv.slice(5).find(arg=>!arg.startsWith('--'));
   fixture.distinct=process.argv.includes('--distinct');
   fixture.profileLayout=process.argv.includes('--profile-layout');
  }
  const batchScripts={'--batch-four':'batch-four.js','--batch-extended':'batch-extended.js'};
  const cdxmlPath=process.argv[5];
  const cdxml=mode==='--structure-import'&&cdxmlPath?
   {name:path.basename(cdxmlPath),text:fs.readFileSync(cdxmlPath,'utf8')}:null;
  fixture.matrixOnly=mode==='--matrix';
  fixture.screenshots=mode==='--coupling-screenshots';
  const value=mode==='--cold'?{domReadyMs:await evaluate("performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd")}:
   mode==='--smoke'?await evaluate('('+fs.readFileSync(path.join(__dirname,'smoke.js'),'utf8')+')()'):
   (mode==='--structure-import'||fixture.screenshots)?await evaluate('('+fs.readFileSync(path.join(__dirname,'structure-import.js'),'utf8')+')('+JSON.stringify(cdxml)+','+JSON.stringify(fixture)+')'):
   await evaluate('('+(batchScripts[mode]?fs.readFileSync(path.join(__dirname,batchScripts[mode]),'utf8'):run)+')('+JSON.stringify(fixture)+')');
  value.url=ui.url;
  if(mode==='--batch-extended'){
   value.host={os:os.release(),cpu:os.cpus()[0]?.model,node:process.version};
   value.browserMemory=await browserMemory(port).catch(error=>({error:error.message}));
  }
  if(fixture.screenshots){
   assert.equal(value.screenshotRows,16);
   assert.ok(cdxmlPath,'Pass a screenshot output directory as the next argument');
   fs.mkdirSync(cdxmlPath,{recursive:true});
   value.viewports=[];
   for(const [name,width,height] of [['desktop',1440,1000],['narrow',480,960]]){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await evaluate("document.querySelector('#builderDraft').scrollIntoView({block:'start'}); true");
    await sleep(250);
    const layout=await evaluate(`(()=>{
     const list=document.querySelector('.coupling-list'),pair=list.firstElementChild;
     const [reagent,product]=[...pair.children].map(node=>node.getBoundingClientRect());
     return {sideBySide:Math.abs(reagent.y-product.y)<2,overflow:document.documentElement.scrollWidth>innerWidth,
      batchBeforeStarting:list.getBoundingClientRect().top<document.querySelector('#builderStarting').getBoundingClientRect().top,
      scrollable:list.scrollHeight>list.clientHeight,thumbnails:list.querySelectorAll('.coupling-thumbnail svg').length};
    })()`);
    assert.equal(layout.sideBySide,name==='desktop');
    assert.equal(layout.overflow,false);
    if(name==='narrow')assert.ok(layout.batchBeforeStarting,'Batch preview moved below the starting molecule on narrow screens');
    assert.ok(layout.scrollable&&layout.thumbnails>0);
    value.viewports.push({name,width,height,...layout});
    const picture=await send('Page.captureScreenshot',{format:'png'});
    fs.writeFileSync(path.join(cdxmlPath,'coupling-'+name+'.png'),Buffer.from(picture.data,'base64'));
   }
  }
  value.processToReadyMs=readyMs;
  value.ui = { title: ui.title, header: ui.header, sidebar: ui.sidebar };
  value.runtimeErrors=errors;
  console.log(JSON.stringify(value,null,2));
  assert.deepEqual(errors,[]);
  if(mode==='--assert'||mode==='--matrix')assert(value.matrix.every(row=>!row.error),'terminal matrix failure');
  if(mode==='--assert'||mode==='--lengths'){
   assert(value.samples.every(run=>run.lengths.every(row=>!row.error&&row.steps.length===4)),'four-step coupling failure');
   assert(value.batch.every(run=>run.rows.length===fixture.batchRows&&run.rows.every(row=>row[0]==='PASS'&&row[1]==='OK')),'batch failure');
  }
 } finally {ws?.close();browser.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
