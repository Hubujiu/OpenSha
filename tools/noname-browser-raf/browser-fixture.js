// SPDX-License-Identifier: GPL-3.0-only
// Real Chromium tasks / native WAAPI. Synthetic DOM and observation spies.
globalThis.__runRafFixture=async function({replaying,expected,variant='normal'}){
 const entries=[],restores=[];
 let cursor=0,firstFault=null,current='setup',raf=null;
 const nativeDelay=globalThis.setTimeout.bind(globalThis),nativeClear=globalThis.clearTimeout.bind(globalThis);
 let rejectFault;
 const faultSignal=new Promise((_,reject)=>{rejectFault=reject;});
 function fail(message,detail){
  if(!firstFault)firstFault={message,ordinal:cursor+1};
  rejectFault(Error(firstFault.message));throw Error(firstFault.message);
 }
 function check(value,message){if(!value)fail(message);}
 function mark(kind,value){
  const row={kind,value};
  if(replaying){
   const next=expected[cursor];
   if(JSON.stringify(next)!==JSON.stringify(row))fail('tape mismatch '+kind);
  }
  entries.push(row);cursor++;
 }
 const patch=(obj,key,value)=>{const old=obj[key];obj[key]=value;restores.push(()=>{obj[key]=old;});};
 const sourceFrames=()=>{
  return String(new Error().stack).split('\n').slice(2).flatMap(line=>{
   const m=line.match(/(noname-raf-source\/(?:game\/index|player)\.js|opensha-raf-fixture\.js):(\d+):(\d+)/);
   return m?[m[1]+':'+m[2]+':'+m[3]]:[];
  }).slice(0,8);
 };
 let timeout;
 try{
  raf=__installHostRaf({replaying,peek:()=>expected?.[cursor],mark,fail,active:()=>true,fault:()=>firstFault,sourceFrames,captureContext:()=>({fixture:current}),patch});
  async function run(){
   if(variant==='unknown-cancel'){current=variant;cancelAnimationFrame(999999999);fail('unknown handle unexpectedly accepted');}
   if(variant==='pending-finish'){current=variant;requestAnimationFrame(()=>{fail('unfinished callback unexpectedly delivered');});raf.finish();fail('pending finish unexpectedly accepted');}
   current='throw-guard';
   const yes=__throwGuard({config:{card_animation_info:true}},[{}],false,true,{cards:[{}]});
   const no=[
    __throwGuard({config:{card_animation_info:false}},[{}],false,true,{cards:[{}]}),
    __throwGuard({config:{card_animation_info:true}},[],false,true,{cards:[{}]}),
    __throwGuard({config:{card_animation_info:true}},[{}],true,true,{cards:[{}]}),
    __throwGuard({config:{card_animation_info:true}},[{}],false,true,{cards:[]}),
   ];
   check(yes===true&&no.every(x=>x===false),'actual source guard differs');
   mark('fixture-throw-guard',{yes,no,helperProductionReachability:'hold'});
   current='direct-source-frame-wait';
   let helperSettled=false;
   mark('fixture-source-wait-start',{frames:2,directHelperOnly:true});
   const wait=__frameWait(2).then(()=>{helperSettled=true;mark('fixture-source-wait-settled',{frames:2});});
   check(!helperSettled,'source Promise settled synchronously');
   await wait;check(helperSettled,'actual source frame wait did not settle');
   current='concurrent-native-callbacks';
   let called=[];
   await new Promise(resolve=>{
    const done=label=>{called.push(label);if(called.length===3)resolve();};
    requestAnimationFrame(function first(ts){
     mark('fixture-raf-callback',{label:'A',timestamp:ts,windowReceiver:this===globalThis});
     Promise.resolve().then(()=>mark('fixture-raf-microtask',{after:'A'}));
     requestAnimationFrame(function nested(t){
      mark('fixture-raf-callback',{label:'D',timestamp:t,windowReceiver:this===globalThis});done('D');
     });
     done('A');
    });
    const canceled=requestAnimationFrame(function neverDeliver(){fail('cancelled RAF callback ran');});
    requestAnimationFrame(function second(ts){
     mark('fixture-raf-callback',{label:'C',timestamp:ts,windowReceiver:this===globalThis});done('C');
    });
    cancelAnimationFrame(canceled);
    cancelAnimationFrame(canceled); // repeated known handle is legitimate no-op
   });
   check(JSON.stringify(called)===JSON.stringify(['A','C','D']),'actual native callback order differs');
   mark('fixture-callback-order',{called});
   function dom(sameGeometry=false){
    globalThis.game=new __ActualGame();game.documentZoom=1;
    document.body.innerHTML='<div id="from" style="position:absolute;left:20px;top:20px;width:80px;height:80px;overflow:visible"><div id="moving-card" style="width:24px;height:30px;background:rgb(170,70,60)"></div></div>'+
     '<div id="to" style="position:absolute;left:'+(sameGeometry?'20':'180')+'px;top:20px;width:80px;height:80px;overflow:visible"></div>';
    return {card:document.getElementById('moving-card'),from:document.getElementById('from'),to:document.getElementById('to')};
   }
   async function animationCase(kind){
    current='source-element-goto-'+kind;
    const {card,to}=dom(),rawAnimate=Element.prototype.animate;
    let readyResolve,ended=null,settled=false;
    const ready=new Promise(resolve=>{readyResolve=resolve;});
    Element.prototype.animate=function(...args){
     const animation=Reflect.apply(rawAnimate,this,args);
     if(this===card){
      mark('fixture-native-animation-created',{kind});
      for(const type of ['finish','cancel'])animation.addEventListener(type,()=>{
       if(!ended){ended=type;mark('fixture-native-animation-event',{kind,type});}
      });
      readyResolve(animation);
     }
     return animation;
    };
    try{
     const p=game.$elementGoto(card,to,'last',kind==='finish'?100:5000,'linear').then(()=>{
      settled=true;mark('fixture-native-source-promise-settled',{kind});
     });
     const animation=await ready;
     check(!settled&&card.parentElement===to&&game.$elementGotoAnimData.invertingAnimations.get(card)===animation,'source settlement was not waiting on native animation');
     if(kind==='cancel'){mark('fixture-request-native-animation-cancel',{kind});animation.cancel();}
     await p;
     check(settled&&ended===kind&&card.parentElement===to&&!game.$elementGotoAnimData.animationResolver.has(card)&&!game.$elementGotoAnimData.invertingAnimations.has(card),'actual source animation promise or cleanup differs');
     mark('fixture-native-animation-result',{kind,ended,settled,parentMoved:true,sourceResolvers:game.$elementGotoAnimData.animationResolver.size});
    }finally{Element.prototype.animate=rawAnimate;}
   }
   await animationCase('finish');
   await animationCase('cancel');
   current='source-element-goto-zero-duration';
   {
    const {card,to}=dom();
    const before=entries.filter(e=>e.kind==='host-raf-schedule').length;
    await game.$elementGoto(card,to,'last',0,'linear');
    check(card.parentElement===to&&entries.filter(e=>e.kind==='host-raf-schedule').length===before,'actual zero-duration branch emitted RAF');
    mark('fixture-source-early-return',{kind:'zero-duration',rafScheduled:0,parentMoved:true});
   }
   current='source-element-goto-no-move';
   {
    const {card,from}=dom();
    const before=entries.filter(e=>e.kind==='host-raf-schedule').length;
    await game.$elementGoto(card,from,'last',100,'linear');
    check(card.parentElement===from&&entries.filter(e=>e.kind==='host-raf-schedule').length===before,'actual no-move branch emitted RAF');
    mark('fixture-source-early-return',{kind:'no-move',rafScheduled:0,parentMoved:false});
   }
   current='source-element-goto-no-geometry';
   {
    const {card,to}=dom(true);let settled=false;
    // Source method may decline to create an animation for unchanged
    // geometry. Observe bounded real frame passage, never resolve its Promise.
    game.$elementGoto(card,to,'last',100,'linear').then(()=>{settled=true;mark('fixture-no-geometry-unexpected-settlement',{});});
    await new Promise(resolve=>nativeDelay(resolve,160));
    check(!settled&&card.parentElement===to&&game.$elementGotoAnimData.animationResolver.has(card)&&!game.$elementGotoAnimData.invertingAnimations.has(card)&&raf.snapshot().length===0,'no-geometry source branch did not remain held after actual RAF');
    mark('fixture-source-promise-hold',{kind:'no-geometry',settled:false,resolverStillPending:true,rafPending:0});
   }
   current='finish';
   const stats=raf.finish();
   if(replaying)check(cursor===expected.length,'unconsumed RAF tape entries');
   return {ok:true,entries,stats,browser:navigator.userAgent,sourcePromiseHold:true,sourceHelperProductionReachability:'hold',fullGameAccepted:false};
  }
  return await Promise.race([run(),faultSignal,new Promise((_,reject)=>{timeout=nativeDelay(()=>reject(Error('bounded fixture timeout')),12000);})]);
 }catch(e){
  return {ok:false,fault:firstFault??{message:String(e?.message??e),ordinal:cursor+1},entriesConsumed:cursor,fullGameAccepted:false};
 }finally{
  if(timeout)nativeClear(timeout);
  raf?.dispose();
  for(const restore of restores.reverse())restore();
 }
};
