const assert=require('node:assert/strict');
const {chromium,webkit}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const fs=require("node:fs");
const html=fs.readFileSync(require("node:path").join(__dirname,"..","index.html"),"utf8");
const begin=html.indexOf("function makeMaketaraStartHandoff");
const end=html.indexOf("const maketaraHandoff=",begin);
assert.ok(begin>=0&&end>begin);
const src=html.slice(begin,end);

const origin='https://chameleonjp-lab.github.io',url=origin+'/maketara_omaenoseidakara/';
(async()=>{
 const engine=process.env.BROWSER_ENGINE==='webkit'?webkit:chromium;
 const browser=await(engine===webkit?webkit.launch():chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--no-sandbox']}));
 try {
  const ctx=await browser.newContext();
  await ctx.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8>'}):route.abort());
  const a=await ctx.newPage(), b=await ctx.newPage();
  await Promise.all([a.goto(url),b.goto(url)]);
  const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
  const prefix='maketara-start-handoff:v1:', first=Date.parse('2026-12-09T14:59:59Z');
  await a.evaluate(({prefix,first})=>{
   for(let n=0;n<=31;n++){
    const id='00000000-0000-4000-8000-'+String(n).padStart(12,'0');
    localStorage.setItem(prefix+id,JSON.stringify({id,startedAt:first+n*1000,legacyOwned:true}));
   }
  },{prefix,first});
  await a.addScriptTag({content:src});
  const snap=await a.evaluate(async({rewrite,valid1,valid2,prefix})=>{
   const now=Date.now(); let offset=0; Date.now=()=>now+offset;
   const waits=[],observed=[];
   const rec=()=>{throw Error('unexpected legacy call')};
   rec.durable=async(slug,item)=>{
    observed.push({slug,...item});
    if(item.id===rewrite)return new Promise(resolve=>waits.push(resolve));
    if(item.id===valid1||item.id===valid2)return true;
    if(item.id.endsWith('000000000000'))throw Error('isolated');
    return false;
   };
   const q=makeMaketaraStartHandoff(window,async()=>({PLAY_START_DURABLE_HANDOFF:1,recordPlayStart:rec}));
   window.probe={waits,observed,q,next:()=>offset+=31000};
   await q.pump();
   return observed.length;
  },{prefix,rewrite:id(30),valid1:id(29),valid2:id(31)});
  assert.equal(snap,30);
  await a.evaluate(()=>{probe.next();probe.pending=probe.q.pump();});
  await a.waitForFunction(()=>probe.waits.length===1);
  await b.evaluate(({key})=>{const r=JSON.parse(localStorage.getItem(key));r.startedAt+=60000;localStorage.setItem(key,JSON.stringify(r));},{key:prefix+id(30)});
  await a.waitForFunction(({key,at})=>JSON.parse(localStorage.getItem(key))?.startedAt===at,{key:prefix+id(30),at:first+90000},{polling:50,timeout:5000});
  const r=await a.evaluate(async()=>{probe.waits[0](true);await probe.pending;return probe.observed});
  assert.deepEqual(r.find(x=>x.id===id(31)),{slug:'maketara_omae_no_sei_dakara',id:id(31),startedAt:first+31000,mode:'default',legacyOwned:true});
  const rows=await b.evaluate(({prefix,id29,id30,id31})=>({total:localStorage.length,accepted:localStorage.getItem(prefix+id29),replacement:JSON.parse(localStorage.getItem(prefix+id30)),last:localStorage.getItem(prefix+id31)}),{prefix,id29:id(29),id30:id(30),id31:id(31)});
  assert.equal(rows.total,30); assert.equal(rows.accepted,null); assert.equal(rows.last,null);
  assert.equal(rows.replacement.startedAt,first+90000);
  console.log('PASS real browser two tabs: bounded 30, later receipts across JST midnight, replacement preserved; all network intercepted');

  const c=await browser.newContext();
  await c.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8>'}):route.abort());
  const open=async()=>{
   const p=await c.newPage();await p.goto(url);await p.addScriptTag({content:src});
   await p.evaluate(()=>{
    const host={
     location,navigator,get indexedDB(){if(window.blockFactory)throw new DOMException('fixture denies IndexedDB','SecurityError');return window.indexedDB;},
     get localStorage(){throw new DOMException('fixture denies LocalStorage','SecurityError');},
     addEventListener:addEventListener.bind(window),dispatchEvent:dispatchEvent.bind(window),CustomEvent,
     setTimeout(cb,ms){window.backupWake=cb;(window.backupTimers??=[]).push(ms);return 1;},clearTimeout(){},
    };
    window.track={sent:[],imports:0};
    window.fixture=(kind)=>makeMaketaraStartHandoff(host,async()=>{
      track.imports++;
      if(kind==='failed')throw Error('isolated first import 503');
      if(kind==='late')await new Promise(resolve=>{track.release=resolve;});
      const send=()=>{throw Error('durable receiver required');};
      send.durable=async(slug,row)=>{track.sent.push({slug,...row});return true;};
      return {PLAY_START_DURABLE_HANDOFF:1,recordPlayStart:send};
    });
   });
   return p;
  };
  const original=await open(), receipt=id(40);
  await original.evaluate(async([id,at])=>{const q=fixture('failed');q.record(id,at,true);await q.pump();},[receipt,first]);
  assert.deepEqual(await original.evaluate(()=>({imports:track.imports,sent:track.sent})),{imports:1,sent:[]});
  await original.close();
  const slow=await open(), fast=await open();
  await slow.evaluate(()=>{window.queue=fixture('late');});
  await slow.waitForFunction(()=>typeof track.release==='function');
  assert.deepEqual(await fast.evaluate(async()=>{const q=fixture('fast');await q.pump();return track.sent;}),[
   {slug:'maketara_omae_no_sei_dakara',mode:'default',id:receipt,startedAt:first,legacyOwned:true},
  ]);
  assert.deepEqual(await slow.evaluate(async()=>{track.release();await queue.pump();return track.sent;}),[]);
  const coldReceipt=id(41);
  const coldSeed=await open();
  await coldSeed.evaluate(async([id,at])=>{const q=fixture('failed');q.record(id,at,true);await q.pump();},[coldReceipt,first]);
  await coldSeed.close();
  const cold=await open();
  const state=await cold.evaluate(async()=>{
    let now=Date.now();Date.now=()=>now;
    window.advance=ms=>now+=ms;
    window.blockFactory=true;
    window.q=fixture('fast');
    await q.pump();
    return {loads:track.imports,sent:track.sent,timers:window.backupTimers??[]};
  });
  assert.deepEqual(state,{loads:0,sent:[],timers:[30000]},'unknown IndexedDB is not an empty backup');
  await cold.evaluate(async()=>{advance(29999);await q.pump();});
  assert.deepEqual(await cold.evaluate(()=>backupTimers),[30000],'early rechecks must not delay the existing recovery timer');
  await cold.evaluate(async()=>{advance(1);window.blockFactory=false;window.backupWake();await q.pump();});
  assert.deepEqual(await cold.evaluate(()=>track.sent),[{slug:'maketara_omae_no_sei_dakara',mode:'default',id:coldReceipt,startedAt:first,legacyOwned:true}]);
  await cold.close();
  const postAck=await open();
  assert.deepEqual(await postAck.evaluate(async()=>{
    const q=fixture('fast');await q.pump();
    return {sent:track.sent,imports:track.imports,timers:window.backupTimers??[]};
  }),{sent:[],imports:0,timers:[]},'a completed cold recovery must not repeat after reopening');
  await postAck.close();
  const offline=await c.newPage();await offline.goto(url);await offline.addScriptTag({content:src});
  const restored=await offline.evaluate(async({key,id,at})=>{
    const timers=new Map();let serial=0, local=false, loads=0;
    const host={location,navigator:{onLine:false},
      get localStorage(){if(!local)throw Error('local storage temporarily denied');return window.localStorage;},
      get indexedDB(){throw Error('IndexedDB temporarily denied');},
      addEventListener(){},dispatchEvent(){},CustomEvent,
      setTimeout(fn){timers.set(++serial,fn);return serial;},clearTimeout:n=>timers.delete(n)};
    const q=makeMaketaraStartHandoff(host,async()=>{loads++;throw Error('offline import');});
    q.record(id,at,true);
    await q.pump();
    for(let n=0;n<20&&!timers.size;n++)await Promise.resolve();
    if(timers.size!==1)throw Error('offline recovery timer not armed');
    const first=localStorage.getItem(key);
    local=true;
    for(const [n,fn] of [...timers]){timers.delete(n);fn();}
    await q.pump();
    return {first,saved:JSON.parse(localStorage.getItem(key)),loads};
  },{key:prefix+id(42),id:id(42),at:first});
  assert.deepEqual(restored,{first:null,saved:{id:id(42),startedAt:first,legacyOwned:true},loads:0});
  await offline.close();
  const offlineReopened=await c.newPage();await offlineReopened.goto(url);
  assert.deepEqual(await offlineReopened.evaluate(key=>JSON.parse(localStorage.getItem(key)),prefix+id(42)),restored.saved);
  await offlineReopened.close();
  await c.close();
  console.log('PASS '+(engine===webkit?'WebKit':'Chromium')+': LocalStorage denial and import failure recover the exact IndexedDB start once across two tabs.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
