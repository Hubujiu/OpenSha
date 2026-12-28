// SPDX-License-Identifier: GPL-3.0-only
// Runs the original source modules through upstream Vite in a real browser.
// The only scenario data are synthetic seats/skills and one scripted control choice.
const equal=(a,b,message)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw new Error(message+" actual="+JSON.stringify(a)+" expected="+JSON.stringify(b))};
const check=(x,msg)=>{if(!x)throw new Error(msg)};
const emit=(kind,data)=>{const pre=document.createElement("pre");pre.id="result";pre.textContent=kind+" "+JSON.stringify(data);document.body.replaceChildren(pre)};
try{
 const core=await import("./noname.js");
 const {GameEvent,GameEventManager,ContentCompiler}=await import("./noname/library/element/gameEvent.ts");
 const {Content}=await import("./noname/library/element/content.ts");
 const {Player}=await import("./noname/library/element/player.js");
 await import("./noname/init/polyfill.ts");
 const {lib}=core;
 const replay=globalThis.__nativeReplay??null;
 const mark=(kind,value)=>replay?.mark(kind,value);
 const eventKeys=new WeakMap();let seq=0;
 const key=e=>{if(!e)return null;if(!eventKeys.has(e))eventKeys.set(e,++seq);return eventKeys.get(e);};
 const observed=([current,previous])=>mark('native-event-change',{current:key(current),previous:key(previous),currentName:current?.name??null,previousName:previous?.name??null,parent:key(current?.parent),actor:current?.player?.playerid??null});
 if(replay)lib.announce.subscribe('Noname.Game.Event.Changed',observed);
 lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[]};
 check(lib.element.GameEvent===GameEvent&&lib.element.Player===Player&&lib.element.content===Content,"actual native element identity mismatch");
 check(typeof GameEvent.prototype.trigger==="function"&&typeof Content.arrangeTrigger==="function"&&typeof Content.createTrigger==="function"&&typeof ContentCompiler.compile==="function","native source modules missing");
 const originalChoice=Player.prototype.chooseControl;
 function realPlayer(id,pos,skills){
  const p=new Player();p.buildProperty();p.playerid=id;p.dataset.position=String(pos);p.skills=skills;p.side=true;
  check(p instanceof Player&&p instanceof HTMLDivElement,"not an actual native DOM Player");
  return p;
 }
 async function scenario(name,{phase=true,invalidate=false,cancelIndexed=false,randomChoice=false}={}){
  mark("scenario-input",{name,phase,invalidate,cancelIndexed,randomChoice,seats:["A","B","C"],source:"A"});
  core.setStatus();core.setGame();const {game,_status,get}=core;
  const commits=[],choices=[],costs=[];
  const A=realPlayer("A",0,["aHigh","lastA"]),B=realPlayer("B",1,["firstB","bIndexed"]),C=realPlayer("C",2,["cOne","cTwo"]);
  game.players=[A,B,C];game.dead=[];game.players.forEach((p,i)=>p.nextSeat=game.players[(i+1)%3]);game.me=A;
  _status.gameDrawed=true;_status.currentPhase=phase?C:undefined;
  check(_status.eventManager instanceof GameEventManager,"not native event manager");
  const commit=(skill,extra)=>async(event,trigger,player)=>{
   check(event instanceof GameEvent&&player instanceof Player,"not actual native event/player");
   commits.push({skill,owner:player.playerid,event:event.name,parent:event.parent?.name,indexed:event.indexedData??null});
   mark("skill-commit",{skill,owner:player.playerid,event:key(event),parent:key(event.parent),indexed:event.indexedData??null});
   if(extra)extra(trigger);
  };
  const info=(skill,priority,extra={})=>({trigger:{global:"oracleTrigger"},priority,forced:true,popup:false,content:commit(skill),...extra});
  lib.skill.global=[];
  const specs={
   firstB:info("firstB",-10,{firstDo:true}),lastA:info("lastA",100,{lastDo:true}),
   aHigh:info("aHigh",20),
   cOne:info("cOne",1,{filter:()=>!C.storage.invalid}),
   cTwo:info("cTwo",1,{content:commit("cTwo",()=>{if(invalidate)C.storage.invalid=true;})}),
   bIndexed:info("bIndexed",3,{forced:false,getIndex:()=>2,async cost(event,trigger,player){
    check(event instanceof GameEvent&&player instanceof Player,"not native cost event");
    costs.push({owner:player.playerid,indexed:event.indexedData});mark("cost-input",{owner:player.playerid,event:key(event),indexed:event.indexedData??null,accepted:!cancelIndexed});event.result={bool:!cancelIndexed};
   }})
  };
  for(const [skill,spec] of Object.entries(specs)){lib.skill[skill]=spec;lib.translate[skill]=skill;lib.translate[skill+"_info"]="Synthetic oracle input";}
  lib.hookmap={oracleTrigger:true};lib.hook={globalskill:{}};
  for(const p of game.players)lib.hook[p.playerid+"_global_oracleTrigger"]=p.skills.slice();
  // Intervention is only the choice input; call real Player.chooseControl,
  // keep native choice content/result, forResult, and all native scheduling.
  C.chooseControl=function(...args){
   const event=originalChoice.apply(this,args);check(event instanceof GameEvent,"native choice event absent");
   choices.push({event:event.name,owner:this.playerid,controls:event.controls.slice(),parent:event.parent?.name});
   if(randomChoice){
    const before=lib.status.globalId;const choice=get.rand(0,event.controls.length-1),time=get.utc(),id=get.id();
    mark("choice-input",{owner:this.playerid,event:key(event),controls:event.controls.slice(),index:choice,time,id,globalIdBefore:before,globalIdAfter:lib.status.globalId});event.choice=choice;
   }else{
    const choice=replay?.mutateInput&&name==="phase-before-source"?0:event.controls.indexOf("cTwo");
    mark("choice-input",{owner:this.playerid,event:key(event),controls:event.controls.slice(),index:choice});event.choice=choice;equal(event.choice,1,"actual control menu");
   }
   return event;
  };
  const rootEvent=game.createEvent("oracleRoot",false);rootEvent.source=A;rootEvent.player=B;
  let arranged;
  rootEvent.setContent(async event=>{arranged=event.trigger("oracleTrigger");check(arranged instanceof GameEvent,"missing native arrange");await arranged;});
  await rootEvent.start();
  check(arranged.finished,"native scheduler not finished");equal(_status.eventManager.eventStack.length,0,"native event stack");
  const groups=arranged.doingList.map(g=>({owner:typeof g.player==="string"?g.player:g.player.playerid,done:g.doneList.map(i=>({skill:i.skill,owner:i.player.playerid,indexed:i.indexedData??null})),pending:g.todoList.map(i=>i.skill)}));
  const nativeHistory=_status.globalHistory[0].everything.map(e=>({name:e.name,player:e.player?.playerid??null,parent:e.parent?.name??null,index:e.result?.index??null,result:e.result==="cancelled"?"cancelled":null}));
  const result={name,phase:phase?"C":null,source:"A",groups,choices,commits,costs,nativeHistory};
  mark("scenario-trace",JSON.parse(JSON.stringify(result)));return result;
 }
 async function controlledProbe(){
  core.setStatus();core.setGame();const {game,_status,ui,get}=core;
  game.syncMenu=true;lib.config.brokenFile=[];_status.new_tutorial=true;
  mark("host-probe-input",{name:"native-onfree",buttons:["menu-a","menu-b"],foreground:["foreground",7],cancelled:"cancelled"});
  if(replay?.unsupported)requestAnimationFrame(()=>{throw Error("unexpected RAF delivery")});
  const buttons=[],callbacks=[];const root=game.createEvent("hostProbeRoot",false);
  const before=lib.status.globalId;
  root.setContent(async event=>{
   check(event instanceof GameEvent,"host probe native event missing");
   let done;const result=new Promise(resolve=>{done=resolve;});
   function button(label){
    const b=ui.create.button(label,"tdnodes",document.createDocumentFragment(),true);
    check(b instanceof lib.element.Button&&typeof b.buttonid==="string","native button id missing");
    const item={label,buttonId:b.buttonid,globalId:lib.status.globalId,link:b.link};buttons.push(item);callbacks.push(label);
    mark("native-delayed-button",{...item,ambient:_status.event?.name??null});
   }
   const queue=[()=>button("menu-a"),()=>{button("menu-b");done();}];
   lib.onfree=queue;
   // Original library method schedules its own 500ms first loop and 100ms next loops.
   lib.init.onfree();
   const cancelled=setTimeout(()=>{throw Error("cancelled callback fired");},10,"cancelled");
   clearTimeout(cancelled);
   const foreground=new Promise(resolve=>setTimeout((label,value)=>{
    callbacks.push(label);mark("foreground-native-task",{label,value,ambient:_status.event?.name??null});resolve();
   },50,"foreground",7));
   await foreground;await result;
   // The native onfree code schedules one final no-op loop after the second callback.
   await new Promise(resolve=>setTimeout(()=>resolve(),200));
   equal(queue.length,0,"original onfree queue drained");
   check(!lib.onfree,"original onfree detached");
  });
  await root.start();
  equal(callbacks,["foreground","menu-a","menu-b"],"actual foreground/deferred source callback order");
  equal(lib.status.globalId,before+2,"shared native id advancement");
  check(buttons[0].buttonId!==buttons[1].buttonId,"native distinct button IDs");
  check(root.finished&&_status.eventManager.eventStack.length===0,"native timer root not finished");
  const out={callbacks,buttons,beforeGlobalId:before,afterGlobalId:lib.status.globalId,history:_status.globalHistory[0].everything.map(e=>({name:e.name,parent:e.parent?.name??null,finished:!!e.finished}))};
  mark("host-probe-trace",out);return out;
 }
 async function sourceIntervalProbe(){
  core.setStatus();core.setGame();const {game,_status,get}=core;
  const source=await import("./native-interval-source.mjs");
  const elapsed=[],watch=[],actualArgs=[];
  // Synthetic surrounding UI only: actual DOM nodes and original elapsed/watch callbacks.
  const u={time3:document.createElement("div"),time:document.createElement("div"),roundmenu:document.createElement("div")},st={},l={config:{watchface:"simple"}};
  for(let i=0;i<14;i++)u.roundmenu.appendChild(document.createElement("div"));
  const snapshotWatch=()=>({text:u.time.innerHTML,hour:u.roundmenu.childNodes[13].style.transform,minute:u.roundmenu.childNodes[12].style.transform});
  mark("interval-probe-input",{name:"exact-arena-source-slices",elapsedDelay:1000,watchDelay:30000,watchface:"simple"});
  const root=game.createEvent("intervalProbeRoot",false);
  root.setContent(async event=>{
   check(event instanceof GameEvent,"native interval probe event missing");
   source.startElapsed(u,get);source.startWatch(u,get,st,l);
   const initial=snapshotWatch();watch.push(initial);mark("watch-native-initial",initial);
   const doomed=setTimeout(()=>{throw Error("timeout cancelled through clearInterval fired");},900);
   clearInterval(doomed);
   const argsTimer=setInterval((label,n)=>{
    const value={label,n,occurrence:actualArgs.length+1};actualArgs.push(value);mark("interval-actual-args",value);
   },700,"fixture-interval",7);
   await new Promise(resolve=>{
    setTimeout(()=>{const value=u.time3.innerHTML;elapsed.push(value);mark("elapsed-native-display",{occurrence:1,value});if(replay.earlyIntervalClear)clearTimeout(u.time3.interval);},1100);
    setTimeout(()=>clearInterval(argsTimer),1500);
    setTimeout(()=>{const value=u.time3.innerHTML;elapsed.push(value);mark("elapsed-native-display",{occurrence:2,value});clearTimeout(u.time3.interval);},2100);
    setTimeout(()=>{const value=snapshotWatch();watch.push(value);mark("watch-native-display",{occurrence:1,value});if(replay.earlyBoundary)replay.captureBoundary({kind:"fixture-early-observation",finished:false});},31000);
    setTimeout(()=>{const value=snapshotWatch();watch.push(value);mark("watch-native-display",{occurrence:2,value});if(!replay.leaveIntervalPending)clearInterval(st.timeInterval);resolve();},61000);
   });
  });
  await root.start();
  equal(elapsed,["0:01","0:02"],"original elapsed timer DOM updates");
  equal(actualArgs,[{label:"fixture-interval",n:7,occurrence:1},{label:"fixture-interval",n:7,occurrence:2}],"actual repeated timer arguments");
  check(watch.length===3&&watch.every(x=>x.text&&x.hour&&x.minute),"original watch timer DOM updates missing");
  check(root.finished&&_status.eventManager.eventStack.length===0,"native interval probe event not finished");
  const out={elapsed,watch,actualArgs,elapsedHandle:u.time3.interval,watchHandle:st.timeInterval,history:_status.globalHistory[0].everything.map(e=>({name:e.name,parent:e.parent?.name??null,finished:!!e.finished}))};
  mark("interval-probe-trace",out);
  if(replay.bounded)replay.captureBoundary({kind:"fixture-native-root-finished",event:root.name,finished:root.finished,history:out.history,fullMatch:false});
  return out;
 }
 const plain=await scenario("phase-before-source");
 const changed=await scenario("recheck-and-index-cancel",{invalidate:true,cancelIndexed:true});
 const fallback=await scenario("source-fallback",{phase:false});
 const committed=x=>x.commits.map(e=>e.skill);
 equal(plain.groups.map(g=>g.owner),["firstDo","C","A","B","lastDo"],"phase groups");
 equal(committed(plain),["firstB","cTwo","cOne","aHigh","bIndexed","bIndexed","lastA"],"phase commits");
 equal(plain.choices,[{event:"chooseControl",owner:"C",controls:["cOne","cTwo"],parent:"arrangeTrigger"}],"native choice");
 check(plain.nativeHistory.some(e=>e.name==="chooseControl"&&e.index===1),"native result missing");
 equal(plain.costs.length,2,"actual indexed costs");
 equal(committed(changed),["firstB","cTwo","aHigh","lastA"],"recheck commits");
 equal(changed.costs.length,1,"cancelled indexed first cost");
 equal(changed.groups.find(g=>g.owner==="B").done.filter(x=>x.skill==="bIndexed").length,2,"cancelled remaining index");
 check(changed.nativeHistory.some(e=>e.name==="trigger"&&e.result==="cancelled"),"native cancelled result absent");
 equal(fallback.groups.map(g=>g.owner),["firstDo","A","B","C","lastDo"],"fallback groups");
 equal(committed(fallback),["firstB","aHigh","bIndexed","bIndexed","cTwo","cOne","lastA"],"fallback commits");
 const dynamic=replay?await scenario("native-rng-clock-choice",{randomChoice:true}):null;
 const timerProbe=replay?.controlledTimers?await controlledProbe():null;
 const intervalProbe=replay?.intervals?await sourceIntervalProbe():null;
 if(replay)lib.announce.unsubscribe("Noname.Game.Event.Changed",observed);
 emit("NATIVE_BROWSER_SCHEDULER_OK",{actual:[plain,changed,fallback],...(replay?{dynamic}:{}),...(timerProbe?{timerProbe}:{}),...(intervalProbe?{intervalProbe}:{}),nativeModules:true,nativeDOMPlayers:true,nativeChoiceResult:true,syntheticSkillsAndScriptedControlInput:true,fullApplicationBootstrap:false});
}catch(e){emit("NATIVE_BROWSER_SCHEDULER_FAIL",{error:String(e),stack:String(e.stack)});}
