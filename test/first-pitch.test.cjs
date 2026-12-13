const assert=require('node:assert/strict');
const test=require('node:test');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');

const take=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function setup(extra={},extraSource=''){
 const source=[take("let lineup=[]","function doGroundOut"),take("function doBalk","const REDUCED"),
   take("function startPitch","function renderLineupModal"),
   take("function renderLineupModal","const MAKETARA_DURABLE_START_HANDOFF"),
   take("function recordMaketaraCommittedStart","function prepareLineup"),extraSource,
   'lineup=[{}];globalThis.i={startMatch,onStop,onContinue,onBalk,state:()=>state,replay(){state.mode="over";spinning=false;startMatch()}};'].join('\n');
 let now=0,id=0;
 const timers=new Map(),events={},starts=[];
 const doc={hidden:false,addEventListener:(k,f)=>events[k]=f};
 const noop=()=>{},el={classList:{add:noop,remove:noop,contains:()=>false}};
 const ctx={window:doc,document:doc,performance:{now:()=>now},crypto:require('node:crypto').webcrypto,MAKETARA_DURABLE_START_HANDOFF:false,
   maketaraHandoff:{record:(id,time,v1)=>starts.push({id,time,v1,hidden:doc.hidden})},setTimeout(fn,ms){timers.set(++id,{fn,due:now+ms});return id},clearTimeout:i=>timers.delete(i),
   $:()=>el,dom:new Proxy({},{get:()=>el}),LS_NAME:'name',REDUCED:false,SPIN:{},storageGet:()=>'Ace',sanitizeName:String,
   renderBatter:noop,renderStatus:noop,renderRibbon:noop,hideCall:noop,undim:noop,sizeCanvas:noop,startNico:noop,setButtons:noop,showScreen:noop,showCall:noop,flash:noop,shakeGame:noop,
   requestAnimationFrame:noop,openOverlay:noop,closeOverlay:noop,t:k=>k,gameVisible:()=>true,
   spinning:false,initWheel:()=>ctx.spinning=true,stopWheel:()=>{ctx.spinning=false;return {}},pulseWheel:noop,buildTypeSegs:noop,buildSpeedSegs:noop,buildCourseSegs:noop,...extra};
 require('node:vm').runInNewContext(source,ctx);
 function advance(ms){
   const stop=now+ms;
   while(timers.size){
     const [key,task]=[...timers].sort((a,b)=>a[1].due-b[1].due)[0];if(task.due>stop)break;
     timers.delete(key);now=task.due;task.fn();
   }
   now=stop;
 }
 return {doc,events,starts,timers,advance,i:ctx.i,hide(hidden){doc.hidden=hidden;events.visibilitychange?.()}};
}
test('last 200 ms before the first pitch survive pagehide, hidden and stale callback exactly once',()=>{
 const x=setup();x.i.startMatch();x.advance(3070);
 const stale=[...x.timers.values()][0].fn;
 x.hide(true);x.events.pagehide?.();x.advance(15000);
 assert.equal(x.starts.length,0);
 x.hide(false);x.advance(800);assert.equal(x.starts.length,0);
 x.events.pageshow?.();x.events.pageshow?.();stale();
 x.advance(199);assert.equal(x.starts.length,0);
 x.advance(1);assert.equal(x.i.state().mode,'spinType');
 x.hide(true);x.hide(false);x.advance(9000);
 assert.deepEqual(x.starts.map(s=>[s.hidden,s.v1]),[[false,true]]);
});
test('visibility state changes before event delivery',()=>{
 const x=setup();x.i.startMatch();x.advance(3269);x.doc.hidden=true;x.advance(1);
 assert.equal(x.starts.length,0);x.hide(false);x.advance(0);assert.equal(x.starts.length,1);
});
for(const stops of [1,2,3])test('retire during transition '+stops+' cannot move the next match',()=>{
 const x=setup({resolvePitch:()=>assert.fail('retired pitch reached resolvePitch')});x.i.startMatch();x.advance(3270);
 for(let n=0;n<stops;n++){if(n)x.advance(320);x.i.onStop()}
 assert.equal(x.i.state().mode,stops===3?'resolving':'lock');
 x.i.replay();x.advance(500);assert.equal(x.i.state().mode,'countdown');
 x.advance(2770);assert.equal(x.i.state().mode,'spinType');
 assert.equal(x.starts.length,2);assert.notEqual(x.starts[0].id,x.starts[1].id);
});
