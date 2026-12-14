const assert=require('node:assert/strict');
const test=require('node:test');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'..','index.html'),'utf8');

const take=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
function setup(extra={},extraSource=''){
 const source=[take("let lineup=[]","function doGroundOut"),take("function doBalk","const REDUCED"),
   take("function sizeCanvas","function runnerStr"),take("function endGame(result)","function renderResult(r,bestUpdated)"),
   take("function startPitch","function renderLineupModal"),
   take("function renderLineupModal","const MAKETARA_DURABLE_START_HANDOFF"),
   take("function recordMaketaraCommittedStart","function prepareLineup"),extraSource,
   'lineup=[{}];globalThis.i={startMatch,onStop,onContinue,onBalk,state:()=>state,endGame,loop,rot:()=>rot,spun:()=>spunDeg,isSpinning:()=>spinning,replay(){state.mode="over";spinning=false;startMatch()}};'].join('\n');
 let now=0,id=0;
 const timers=new Map(),events={},starts=[];
 const doc={hidden:false,addEventListener:(k,f)=>events[k]=f};
 const noop=()=>{},el={classList:{add:noop,remove:noop,contains:()=>false}};
 // Real wheel layer, draw and loop; fake geometry, context, RAF queue and ranking sink.
 const layout={w:100,h:100,x:20,y:20,covered:false,fault:false,lost:false},paints=[],queue=[],scores=[];
 const paint=new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
   get isContextLost(){return layout.noAPI?undefined:()=>layout.lost},drawImage(layer){
     if(layout.fault)throw Error('paint failure');
     if(layout.loseOnCopy)layout.layerLost=true;
     assert.ok(layer.width>0&&layer.height>0);paints.push([ctx.i.rot(),ctx.i.spun()]);
   }},{get:(obj,k)=>k in obj?obj[k]:noop});
 const rect=()=>({left:layout.x,top:layout.y,right:layout.x+layout.w,bottom:layout.y+layout.h,width:layout.w,height:layout.h});
 const cv={getBoundingClientRect:rect,get clientWidth(){return layout.w},get clientHeight(){return layout.h}};
 const wrap={getBoundingClientRect:rect,contains:n=>n===cv};
 const layerPaint=new Proxy({get isContextLost(){return layout.noAPI?undefined:()=>!!layout.layerLost}},{get:(o,k)=>k in o?o[k]:paint[k]});
 doc.createElement=()=>({getContext:()=>layout.noLayer?null:layerPaint});
 doc.elementFromPoint=(x,y)=>layout.covered||x<0||x>=320||y<0||y>=160?null:cv;
 const segs=()=>[{key:'one',label:'A',size:100,color:'#abcdef'}];
 const ctx={window:doc,document:doc,performance:{now:()=>now},crypto:require('node:crypto').webcrypto,MAKETARA_DURABLE_START_HANDOFF:false,
   maketaraHandoff:{record:(id,time,v1)=>starts.push({id,time,v1,hidden:doc.hidden})},setTimeout(fn,ms){timers.set(++id,{fn,due:now+ms});return id},clearTimeout:i=>timers.delete(i),
   $:()=>el,dom:new Proxy({wheelWrap:wrap},{get:(obj,k)=>obj[k]??el}),LS_NAME:'name',REDUCED:false,SPIN:{type:1107,speed:1152,course:1197},BALK_DEG:5400,storageGet:()=>'Ace',sanitizeName:String,
   renderBatter:noop,renderStatus:noop,renderRibbon:noop,hideCall:noop,undim:noop,sizeCanvas:noop,startNico:noop,setButtons:noop,showScreen:noop,showCall:noop,flash:noop,shakeGame:noop,
   requestAnimationFrame:fn=>queue.push(fn),sizeGameBg:noop,updateNico:noop,openOverlay:noop,closeOverlay:noop,t:k=>k,gameVisible:()=>true,
   spinning:false,rot:0,spinSpeed:0,spunDeg:0,lastT:0,wheelSegs:[],dpr:1,R:0,cx:0,cy:0,cv,ctx:paint,
   innerWidth:320,innerHeight:160,getComputedStyle:()=>({visibility:'visible',opacity:'1'}),
   clamp:(n,a,b)=>Math.max(a,Math.min(n,b)),rand:(a,b)=>(a+b)/2,shuffle:a=>a,
   pulseWheel:noop,buildTypeSegs:segs,buildSpeedSegs:segs,buildCourseSegs:segs,
   stopNico:noop,updateLocalBest:noop,renderResult:noop,prepareResultImage:noop,runnerStr:noop,
   loadResultRanking:noop,submitScoreOnce:s=>scores.push(s),...extra};
 require('node:vm').runInNewContext(source,ctx);
 function advance(ms){
   const stop=now+ms;
   while(timers.size){
     const [key,task]=[...timers].sort((a,b)=>a[1].due-b[1].due)[0];if(task.due>stop)break;
     timers.delete(key);now=task.due;task.fn();
   }
   now=stop;
 }
 queue.push(ctx.i.loop);
 function frame(){now+=16;const batch=queue.splice(0);for(const fn of batch)fn(now)}
 function ready(){frame();frame();assert.equal(ctx.i.state().mode,'spinType');assert.equal(queue.length,1)}
 return {doc,events,starts,timers,advance,i:ctx.i,frame,ready,layout,paints,queue,scores,hide(hidden){doc.hidden=hidden;events.visibilitychange?.()}};
}
test('last 200 ms before the first pitch survive pagehide, hidden and stale callback exactly once',()=>{
 const x=setup();x.i.startMatch();x.advance(3070);
 const stale=[...x.timers.values()][0].fn;
 x.hide(true);x.events.pagehide?.();x.advance(15000);
 assert.equal(x.starts.length,0);
 x.hide(false);x.advance(800);assert.equal(x.starts.length,0);
 x.events.pageshow?.();x.events.pageshow?.();stale();
 x.advance(199);assert.equal(x.starts.length,0);
 x.advance(1);assert.equal(x.starts.length,0);x.ready();
 x.hide(true);x.hide(false);x.advance(9000);
 assert.deepEqual(x.starts.map(s=>[s.hidden,s.v1]),[[false,true]]);
});
test('visibility state changes before event delivery',()=>{
 const x=setup();x.i.startMatch();x.advance(3269);x.doc.hidden=true;x.advance(1);
 assert.equal(x.starts.length,0);x.hide(false);x.advance(0);x.ready();assert.equal(x.starts.length,1);
});
for(const stops of [1,2,3])test('retire during transition '+stops+' cannot move the next match',()=>{
 const x=setup({resolvePitch:()=>assert.fail('retired pitch reached resolvePitch')});x.i.startMatch();x.advance(3270);x.ready();
 for(let n=0;n<stops;n++){if(n)x.advance(320);x.i.onStop()}
 assert.equal(x.i.state().mode,stops===3?'resolving':'lock');
 x.i.replay();x.advance(500);assert.equal(x.i.state().mode,'countdown');
 x.advance(2770);x.ready();
 assert.equal(x.starts.length,2);assert.notEqual(x.starts[0].id,x.starts[1].id);
});

test('a missing layer and an invisible circle cannot open a pitch',()=>{
 const x=setup();x.i.startMatch();x.frame();x.frame();x.advance(3270);x.frame();
 x.layout.x=315;x.layout.y=155; // only a transparent corner overlaps the viewport
 x.frame();assert.equal(x.starts.length,0);
 x.layout.x=20;x.layout.y=20;x.layout.noLayer=true;x.frame();assert.equal(x.starts.length,0);
 x.layout.noLayer=false;x.frame();assert.equal(x.starts.length,1);assert.equal(x.paints.length,1);
});
test('first paint owns the start and the first 5s absence costs no angle',()=>{
 const x=setup();x.i.startMatch();x.frame();x.frame();x.advance(3270);
 const initial=x.i.rot();
 x.i.onStop();assert.equal(x.starts.length,0);assert.equal(x.paints.length,0);
 assert.equal(x.i.isSpinning(),false);x.frame();
 x.events.pagehide();x.hide(true);x.advance(5000);x.hide(false);x.frame();
 assert.equal(x.starts.length,0);x.events.pageshow();x.frame();
 assert.equal(x.starts.length,0,'frame requested before pageshow cannot open the pitch');
 for(const [key,value] of [['w',0],['h',0],['covered',true],['lost',true],['x',321],['fault',true]]){
   const previous=x.layout[key];x.layout[key]=value;x.frame();x.i.onStop();
   assert.equal(x.queue.length,1);assert.equal(x.starts.length,0,key);
   assert.equal(x.i.isSpinning(),false);assert.equal(x.i.rot(),initial);assert.equal(x.i.spun(),0);
   x.layout[key]=previous;
 }
 x.layout.x=300;x.frame(); // only 20 px visible
 assert.deepEqual(x.paints,[[initial,0]]);assert.equal(x.starts.length,1);
 assert.equal(x.i.isSpinning(),true);x.frame();assert.ok(x.i.spun()>0&&x.i.spun()<20);
 x.i.onStop();assert.equal(x.i.state().mode,'lock');
 x.advance(320);x.i.onStop();x.advance(320);x.i.onStop();assert.equal(x.i.state().mode,'resolving');
});
test('an unpainted match cannot start its successor; second pitch and result keep the original start',()=>{
 const x=setup({resolvePitch:()=>({log:'',call:'',paEnded:false}),pitchStr:()=>''});
 x.i.startMatch();x.frame();x.frame();x.advance(3270);x.frame();
 x.i.endGame('retire');assert.equal(x.scores.length,0);x.i.replay();x.advance(3270);
 x.frame();assert.equal(x.starts.length,0);x.frame();assert.equal(x.starts.length,1);
 for(const ms of [0,320,320]){x.advance(ms);x.i.onStop()}
 x.advance(460);assert.equal(x.i.state().mode,'result');x.i.onContinue();
 assert.equal(x.i.state().mode,'spinType');assert.equal(x.i.isSpinning(),true);
 x.frame();assert.equal(x.starts.length,1);x.i.endGame('win');
 assert.equal(x.scores.length,1);assert.equal(x.scores[0].displayName,'Ace');
 assert.equal(x.scores[0].score,6900);
});

for(const fault of ['layerLost','loseOnCopy'])test('replay waits for a usable wheel layer: '+fault,()=>{
 const x=setup();
 x.i.startMatch();x.frame();x.frame();x.advance(3270);x.ready();
 x.i.endGame('retire');x.i.replay();x.frame();x.frame();x.advance(3270);
 const angle=x.i.rot(), paints=x.paints.length;
 // Front context stays healthy. A lost source need not make drawImage throw.
 x.layout[fault]=true;x.frame();x.frame();x.i.onStop();
 assert.equal(x.starts.length,1,'front context alone must not certify the replay');
 assert.equal(x.paints.length,paints+Number(fault==='loseOnCopy'));
 assert.equal(x.i.state().mode,'opening');assert.equal(x.i.isSpinning(),false);assert.equal(x.i.rot(),angle);
 x.layout.layerLost=false;x.layout.loseOnCopy=false;
 x.layout.covered=true;x.frame();assert.equal(x.starts.length,1);
 x.layout.covered=false;x.frame();
 assert.equal(x.starts.length,2);assert.notEqual(x.starts[0].id,x.starts[1].id);
 assert.equal(x.i.state().mode,'spinType');assert.equal(x.i.spun(),0);
 x.frame();x.frame();assert.equal(x.starts.length,2);
 x.i.onStop();assert.equal(x.i.state().mode,'lock');
});

test('a successful paint without the optional context-loss API still starts once per match',()=>{
 const x=setup();x.layout.noAPI=true;
 x.i.startMatch();x.frame();x.frame();x.advance(3270);x.ready();x.frame();assert.equal(x.starts.length,1);
 x.i.endGame('retire');x.i.replay();x.frame();x.frame();x.advance(3270);x.ready();x.frame();
 assert.equal(x.starts.length,2);assert.notEqual(x.starts[0].id,x.starts[1].id);
 x.i.onStop();assert.equal(x.i.state().mode,'lock');
});
