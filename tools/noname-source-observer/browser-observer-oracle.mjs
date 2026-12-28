// SPDX-License-Identifier: GPL-3.0-only
// Runs the original source modules through upstream Vite in a real browser.
// The only scenario data are synthetic seats/skills and one scripted control choice.
import {observeNative,validateTrace,viewTrace} from "./native-trace-observer.mjs";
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
 lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[]};
 check(lib.element.GameEvent===GameEvent&&lib.element.Player===Player&&lib.element.content===Content,"actual native element identity mismatch");
 check(typeof GameEvent.prototype.trigger==="function"&&typeof Content.arrangeTrigger==="function"&&typeof Content.createTrigger==="function"&&typeof ContentCompiler.compile==="function","native source modules missing");
 const originalChoice=Player.prototype.chooseControl;
 function realPlayer(id,pos,skills){
  const p=new Player();p.buildProperty();p.playerid=id;p.dataset.position=String(pos);p.skills=skills;p.side=true;
  check(p instanceof Player&&p instanceof HTMLDivElement,"not an actual native DOM Player");
  return p;
 }
 async function scenario(name,{phase=true,invalidate=false,cancelIndexed=false,observe=false}={}){
  core.setStatus();core.setGame();const {game,_status,get}=core;
  const commits=[],choices=[],costs=[];
  const A=realPlayer("A",0,["aHigh","lastA"]),B=realPlayer("B",1,["firstB","bIndexed"]),C=realPlayer("C",2,["cOne","cTwo"]);
  game.players=[A,B,C];game.dead=[];game.players.forEach((p,i)=>p.nextSeat=game.players[(i+1)%3]);game.me=A;
  _status.gameDrawed=true;_status.currentPhase=phase?C:undefined;
  check(_status.eventManager instanceof GameEventManager,"not native event manager");
  const commit=(skill,extra)=>async(event,trigger,player)=>{
   check(event instanceof GameEvent&&player instanceof Player,"not actual native event/player");
   commits.push({skill,owner:player.playerid,event:event.name,parent:event.parent?.name,indexed:event.indexedData??null});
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
    costs.push({owner:player.playerid,indexed:event.indexedData});event.result={bool:!cancelIndexed};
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
   event.choice=event.controls.indexOf("cTwo");equal(event.choice,1,"actual control menu");
   return event;
  };
  const observer=observe?observeNative({match:"fixture-"+name,seats:3,announce:lib.announce,historyRead:()=>game.getGlobalHistory("everything"),seatOf:p=>game.players.indexOf(p),isEvent:e=>e instanceof GameEvent}):null;
  const rootEvent=game.createEvent("oracleRoot",false);rootEvent.source=A;rootEvent.player=B;
  let arranged;
  rootEvent.setContent(async event=>{arranged=event.trigger("oracleTrigger");check(arranged instanceof GameEvent,"missing native arrange");await arranged;});
  await rootEvent.start();
  check(arranged.finished,"native scheduler not finished");equal(_status.eventManager.eventStack.length,0,"native event stack");
  const groups=arranged.doingList.map(g=>({owner:typeof g.player==="string"?g.player:g.player.playerid,done:g.doneList.map(i=>({skill:i.skill,owner:i.player.playerid,indexed:i.indexedData??null})),pending:g.todoList.map(i=>i.skill)}));
  const nativeHistory=_status.globalHistory[0].everything.map(e=>({name:e.name,player:e.player?.playerid??null,parent:e.parent?.name??null,index:e.result?.index??null,result:e.result==="cancelled"?"cancelled":null}));
  const actual={name,phase:phase?"C":null,source:"A",groups,choices,commits,costs,nativeHistory};
  return observe?{actual,trace:observer.finish()}:actual;
 }
 const names=["phase-before-source","recheck-and-index-cancel","source-fallback"];
 const configs=[{}, {invalidate:true,cancelIndexed:true},{phase:false}];
 const baseline=[];
 for(let i=0;i<names.length;i++)baseline.push(await scenario(names[i],configs[i]));
 const observed=[];
 for(let i=0;i<names.length;i++)observed.push(await scenario(names[i],{...configs[i],observe:true}));
 const expected=await (await fetch("./observer-expected.json")).json();
 equal(baseline,expected,"unobserved original native history diverged");
 equal(observed.map(x=>x.actual),expected,"read-only observer changed actual commits/history");
 const key="11".repeat(32);
 const counts=[],negative=[];
 const rejects=async(label,fn)=>{
  let rejected=false;try{await fn();}catch(e){rejected=true;negative.push({label,error:String(e)});}
  check(rejected,"invalid projection accepted: "+label);
 };
 for(let i=0;i<observed.length;i++){
  const {trace,actual}=observed[i];validateTrace(trace);
  check(trace.events.length===actual.nativeHistory.length,"observer native history count");
  const direct=trace.actions.filter(a=>a.status==="content-finished");
  equal(direct.map(a=>a.skill),actual.commits.map(c=>c.skill),"content-finished does not equal actual fixture commits");
  check(trace.choices.length===1&&trace.choices[0].actor===2&&trace.choices[0].index===1,"native control observation");
  const before=JSON.stringify(trace);
  const views=await Promise.all([null,0,1,2].map(v=>viewTrace(trace,v,key)));
  equal(views[0],{match:trace.match,publicActions:[]},"public data leaked");
  equal(views[1].private.choices,[],"A private menu leak");
  equal(views[2].private.choices,[],"B private menu leak");
  equal(views[3].private.choices.map(q=>[q.options,q.index,q.selected]),[[["cOne","cTwo"],1,"cTwo"]],"C actual private selection");
  for(const [idx,v] of views.slice(1).entries()){
   equal(v.publicActions,[],"inferred public action");
   check(v.private.events.every(e=>e.actor===idx&&typeof e.event==="string"&&e.event.startsWith("v-")),"foreign actor/event identity leaked");
   const ids=new Set(v.private.events.map(e=>e.event));
   check(v.private.events.every((e,j)=>e.order===j+1&&(e.parent===null||ids.has(e.parent))),"global ordinal or private foreign parent leaked");
   check(v.private.actions.every(a=>ids.has(a.event)&&(a.content===null||ids.has(a.content))),"foreign content linkage leaked");
   check(v.private.choices.every(q=>ids.has(q.event))&&v.private.costs.every(c=>ids.has(c.event)),"foreign private event leaked");
   check(!JSON.stringify(v).includes(key),"host key leaked");
  }
  const replay=JSON.parse(before);
  equal(await Promise.all([null,0,1,2].map(v=>viewTrace(replay,v,key))),views,"replayed projection changed");
  check(JSON.stringify(trace)===before,"projection mutated trusted trace");
  const other=JSON.parse(before);other.match="other-"+trace.match;
  const otherView=await viewTrace(other,2,key);
  check(otherView.private.choices[0].event!==views[3].private.choices[0].event,"cross-match stable event leakage");
  const cancel=trace.actions.filter(a=>a.status==="cancelled");
  if(i===1){
   check(cancel.length===1&&cancel[0].skill==="bIndexed"&&cancel[0].content===null,"cancel outcome missing");
   check(!views[2].private.actions.some(a=>a.skill==="bIndexed"&&a.status==="content-finished"),"cancelled owner saw successful content");
  }else check(cancel.length===0,"unexpected cancellation");
  // Replay-log tampering must reject structurally, never broaden the owner boundary.
  const mutate=async(label,fn)=>{const x=JSON.parse(before);fn(x);await rejects(names[i]+"/"+label,()=>viewTrace(x,1,key));};
  await mutate("choice-owner",x=>x.choices[0].actor=0);
  await mutate("choice-index",x=>x.choices[0].index=0);
  await mutate("foreign-action-owner",x=>x.actions[0].actor=(x.actions[0].actor+1)%3);
  await mutate("omitted-action",x=>x.actions.pop());
  await mutate("omitted-choice",x=>x.choices=[]);
  await mutate("wrong-parent",x=>x.events[x.choices[0].event-1].parent=x.choices[0].event);
  await mutate("event-id",x=>x.events[0].event=2);
  await mutate("transition-order",x=>x.transitions[0].order++);
  await mutate("unexpected-game-state",x=>x.game={hidden:["not part of transcript"]});
  await mutate("foreign-source",x=>x.source="not-pinned");
  await rejects(names[i]+"/untrusted-viewer",()=>viewTrace(trace,3,key));
  await rejects(names[i]+"/missing-key",()=>viewTrace(trace,2,""));
  if(i===1){
   await mutate("cancel-as-success",x=>{const a=x.actions.find(a=>a.status==="cancelled");a.status="content-finished";a.content=x.actions[0].content;});
   await mutate("cancel-as-no-content",x=>x.actions.find(a=>a.status==="cancelled").status="no-content");
   await mutate("cancel-native-flag",x=>{const a=x.actions.find(a=>a.status==="cancelled");x.events[a.event-1].nativeCancelled=false;});
  }else await mutate("rejected-cost-with-content",x=>x.costs[0].accepted=false);
  counts.push({name:names[i],events:trace.events.length,switches:trace.transitions.length,actions:trace.actions.length,contentFinished:direct.length,cancelled:cancel.length,choices:trace.choices.length,costs:trace.costs.length});
 }
 emit("NATIVE_BROWSER_OBSERVER_OK",{baseline,observed:observed.map(x=>x.actual),traces:observed.map(x=>x.trace),counts,negative,publicDisclosure:false,actualSourceReadOnly:true,syntheticSkillsAndScriptedControlInput:true,fullApplicationBootstrap:false});
}catch(e){emit("NATIVE_BROWSER_OBSERVER_FAIL",{error:String(e),stack:String(e.stack)});}
