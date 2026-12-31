import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {skillActions} from "../content/skill-actions.ts";
import {compileActions} from "../engine/skill-dsl/actions.ts";
import {actionPrograms,actionProgram,availableActions,progressIndex,runProgram,selectAction,selectionState} from "../engine/atomic/actions.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
import {encode,newMatch,restore,submit,trySubmit} from "../engine/match.ts";
import {project} from "../engine/kernel.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {validIntent} from "../engine/intent.ts";
import {canInstigate} from "../engine/rules.ts";

test("selection programs reject unbound operands, stale locals, host data and illegal payment shapes",()=>{
  assert.deepEqual(compileActions(structuredClone(skillActions)),actionPrograms);
  assert(Object.isFrozen(actionPrograms[3].body[4][2][0]));
  const bad=(key,change)=>{
    const row=structuredClone(actionProgram(key));
    change(row);
    assert.throws(()=>compileActions([row]),/Invalid skill DSL/);
  };
  assert.throws(()=>compileActions([...skillActions,skillActions[2]]),/identity/);
  bad("制衡",a=>a.cards.min=0);
  bad("制衡",a=>a.cards.max=163);
  bad("制衡",a=>a.cards.pay="give");
  bad("青囊",a=>a.body[0][1]="second");
  bad("苦肉",a=>a.body[0][2]="selected");
  bad("苦肉",a=>a.body[0][2]=0);
  bad("苦肉",a=>a.body.push(["call",{kind:"damage"}]));
  bad("苦肉",a=>a.body.push(["heal","owner",()=>4]));
  bad("苦肉",a=>a.body.length=65);
  bad("仁德",a=>a.body[0][1]=["one","one"]);
  bad("仁德",a=>a.body[0][2].push(["sampleHand","owner"],["revealCard","owner"]));
  bad("反间",a=>a.body.splice(2,0,["heal","owner",1]));
  bad("反间",a=>a.body[2][1]="target");
  bad("反间",a=>a.body.splice(4,0,a.body[3]));
  bad("反间",a=>a.body.shift());
  bad("反间",a=>a.body.pop());
  bad("反间",a=>a.body[3][1]="owner");
  bad("木牛流马",a=>a.targets.freeTreasure=false);
  bad("离间",a=>a.targets.other=false);
  bad("离间",a=>a.body[0][2]="target");
  let touched=false;
  bad("制衡",a=>Object.defineProperty(a,"body",{get(){touched=true;return []}}));
  assert.equal(touched,false);
});

test("distinct bound cards, fresh seats, exact counts and threshold crossing",()=>{
  const a=actionProgram("结姻"),menu=(cards,targets=[])=>selectionState(a,[8,3,1],[0,2],cards,targets);
  assert.deepEqual(menu([3]),{cards:[8,1],targets:[],confirm:false});
  assert.deepEqual(menu([3,8]),{cards:[],targets:[0,2],confirm:false});
  assert.deepEqual(menu([3,8],[2]),{cards:[],targets:[],confirm:true});
  for(const args of [[[8,8]],[[4]],[[8,3,1]],[[8],[2]],[[8,3],[2,2]],[[8,3],[0,2]]])
    assert.throws(()=>menu(...args),/Stale/);
  const marks=["f1","f2"];
  assert.deepEqual(progressIndex([],marks,2),{flag:"f2",crossed:true});
  assert.deepEqual(progressIndex(["f1"],marks,4),{flag:"f2",crossed:true});
  assert.deepEqual(progressIndex(["f2","f1"],marks,4),{flag:null,crossed:false});
});

test("paired selections require one unconditional duel between the two selected seats",()=>{
  const paired=skillActions.find(a=>a.key==="离间");
  const [forward]=paired.body,reverse=["duel","second","target"],draw=["draw","owner",1];
  assert.deepEqual(forward,["duel","target","second"]);
  const compile=(body,pair="duel")=>compileActions([{...paired,targets:{...paired.targets,pair},body}]);
  assert.deepEqual(compile([reverse])[0].body,[reverse]);
  for(const body of [[],[draw],[forward,draw],[draw,reverse],[forward,reverse],
    [["duel","owner","second"]],[["duel","target","owner"]],[["duel","target","target"]],
    [["duel","second","second"]],[["progress",["one"],[forward]]]])
    assert.throws(()=>compile(body),/Invalid skill DSL: duel/);
  for(const body of [[forward],[reverse],[["progress",["one"],[reverse]]]])
    assert.throws(()=>compile(body,"any"),/Invalid skill DSL: duel/);
  assert.deepEqual(compile([draw],"any")[0].body,[draw]);
});

// Load a second copy of the action book and its consumers. Only the
// declaration changes. The production registry and saved games stay intact.
async function reversedDuel(gender="男"){
  const path=s=>new URL("../"+s+".ts",import.meta.url).href;
  const source=path("content/skill-actions"),actions=path("engine/atomic/actions");
  const trial="?reverse-duel="+encodeURIComponent(gender),modules=[source,actions,path("engine/skill-dsl/installed")];
  const rows=structuredClone(skillActions);
  const row=rows.find(a=>a.key==="离间");
  row.body=[["duel","second","target"]];
  row.targets.gender=gender;
  const hooks=registerHooks({
    resolve(id,context,next){
      const result=next(id,context);
      return context.parentURL?.endsWith(trial)&&modules.includes(result.url)
        ?{...result,url:result.url+trial}:result;
    },
    load(url,context,next){
      if(url!==source+trial)return next(url,context);
      return {shortCircuit:true,format:"module",source:"export const skillActions="+JSON.stringify(rows)};
    },
  });
  try{
    const book=await import(actions+trial);
    return {...book,validIntent:(await import(path("engine/intent")+trial)).validIntent};
  }finally{hooks.deregister();}
}

test("both duel directions check the actual defender and use the attacker's response count",async()=>{
  const reversed=await reversedDuel();
  for(const api of [{availableActions,selectAction,validIntent},reversed]){
    const g=structuredClone(fixture([2086,359,2078,2027,1602],356,5).state);
    const [actor,protectedSeat,other]=g.players;
    assert.equal(g.prompt.kind,"play");
    assert.equal(g.prompt.actor,0);
    const name="离间",cursor={kind:"selectSkill",name,actor:0,cards:[actor.hand[0]]};
    const menu=targets=>{
      g.prompt=null;
      assert(api.selectAction(g,{...cursor,targets}));
      return g.prompt.options;
    };
    const choices=targets=>menu(targets).flatMap(o=>o.target===undefined?[]:[o.target]);
    const effect=targets=>menu(targets)[0].steps.find(e=>e.kind==="duel");
    const [first,second]=api===reversed?[2,1]:[1,2];
    const hand=protectedSeat.hand.splice(0);
    g.drawPile.push(...hand);
    const frame=project(g);
    assert(api.validIntent(frame,{kind:1,name}));
    assert(api.availableActions(g,actor,"normal").includes(name));
    assert.deepEqual(choices([]),[first]);
    assert.deepEqual(choices([first]),[second]);
    assert.throws(()=>menu([second]),/Expired target/);
    assert.deepEqual(effect([first,second]),{kind:"duel",source:1,target:2,needed:1});
    protectedSeat.hand=g.drawPile.splice(-hand.length);
    assert.deepEqual(choices([]),[1,2]);
    assert.deepEqual(effect([second,first]),{kind:"duel",source:2,target:1,needed:2});
    g.drawPile.push(...protectedSeat.hand.splice(0));
    assert.throws(()=>menu([second,first]),/Expired target/);
    other.life="dead";
    assert.throws(()=>menu([first]),/Expired target/);
    assert(!api.availableActions(g,actor,"normal").includes(name));
    frame.people[2].life=2;
    assert(!api.validIntent(frame,{kind:1,name}));
  }
  assert.deepEqual(actionProgram("离间").body,[["duel","target","second"]]);
});

test("the declared gender filters both seats without relaxing owner or activation checks",async()=>{
  for(const gender of ["女","any"]){
    const api=await reversedDuel(gender);
    const g=structuredClone(fixture([2086,359,2078,2027,1602],356,5).state);
    const name="离间",cursor={kind:"selectSkill",name,actor:0,cards:[g.players[0].hand[0]]};
    const choices=targets=>{
      g.prompt=null;
      assert(api.selectAction(g,{...cursor,targets}));
      return g.prompt.options.flatMap(o=>o.target===undefined?[]:[o.target]);
    };
    assert(!canInstigate(g,0,3,4));
    assert(canInstigate(g,0,3,4,gender));
    const frame=project(g);
    assert(api.validIntent(frame,{kind:1,name}));
    assert.deepEqual(choices([]),gender==="女"?[3,4]:[1,2,3,4]);
    assert.deepEqual(choices([3]),gender==="女"?[4]:[1,2,4]);
    assert.throws(()=>choices([0]),/Expired target/);
    assert.throws(()=>choices([3,0]),/Expired target/);
    frame.people[4].life=2;
    g.players[4].life="dead";
    assert.equal(api.validIntent(frame,{kind:1,name}),gender==="any");
    assert.equal(api.availableActions(g,g.players[0],"normal").includes(name),gender==="any");
    g.turn.flags.push(name);
    assert.throws(()=>choices([]),/Expired action authority/);
  }
});

function fixture(keys,seed,steps){
  const scenario=installedIdentity(keys.map(n=>"msgs-"+n+"-classic"));
  let match=newMatch(scenario,seed),r=seed+888;
  for(let i=0;i<steps;i++){
    const g=match.state,view=perspective(g,g.prompt.actor);
    let a=chooseBotAction(view);
    if(seed%2 && (r=(Math.imul(1664525,r)+1013904223)>>>0)%5===0)a=view.actions[(r>>>8)%view.actions.length];
    match=submit(match,a);
  }
  return match;
}
function option(m,i){
  const g=m.state;
  return perspective(g,g.prompt.actor).actions.find(a=>a.type==="choose"&&a.index===i);
}
function choose(m,i){return submit(m,option(m,i));}
function cold(m){
  const text=encode(m),copy=restore(m.state.scenario,text);
  assert.deepEqual(project(copy.state),project(m.state));
  assert.deepEqual(copy.state.prompt,m.state.prompt);
  assert.equal(encode(copy),text);
  return copy;
}
function unchanged(m,n){
  const before=project(m.state),after=project(n.state);
  for(const key of ["people","flags","ruleMarks","draw","discard","resolving"])
    assert.deepEqual(after[key],before[key],key);
  assert.equal(n.state.rng,m.state.rng);
  assert.deepEqual(n.state.transfers,[]);
}

test("multi-card gifts keep selections private across restart, drop stale owners and cancel for free",()=>{
  const open=fixture([141,2762,3439,3120,3776],10007,110);
  assert.equal(open.state.prompt.title,"仁德");
  const second=cold(choose(choose(open,0),0)),confirm=cold(choose(second,4));
  for(const m of [second,confirm]){
    unchanged(open,m);
    const other=perspective(m.state,1);
    assert.equal(other.actions.length,0);
    const a=option(m,0);
    for(const input of [{...a,actor:1},{...a,index:m.state.prompt.options.length}]){
      const result=trySubmit(m,input);
      assert(!result.accepted);
      assert.equal(result.match,m);
    }
    const cancel=cold(choose(m,m.state.prompt.options.length-1));
    unchanged(open,cancel);
    assert.equal(cancel.state.prompt.kind,"play");
  }
  const g=structuredClone(confirm.state);
  g.prompt=null;
  const cursor={kind:"selectSkill",name:"仁德",actor:0,cards:[125,69],targets:[1]};
  assert.throws(()=>selectAction(g,{...cursor,targets:[0]}),/Expired target/);
  assert.throws(()=>selectAction(g,{...cursor,cards:[125,125]}),/Stale/);
  assert.throws(()=>selectAction(g,{...cursor,actor:1}),/Expired action/);
  g.players[1].life="dead";
  assert.throws(()=>selectAction(g,cursor),/Expired target/);
  const paid=choose(confirm,0);
  assert.deepEqual(paid.state.transfers.map(m=>[m.id,m.src,m.dst]),[[125,3,7],[69,3,7]]);
  assert.deepEqual(project(paid.state),project(choose(cold(confirm),0).state));
});

test("hidden suit cursor resumes by installed id and rejects forged offsets, replies and roles",()=>{
  const m=cold(fixture([1416,17464,3300,359,1541],10018,13)),g=m.state;
  assert.equal(g.prompt.actor,0);
  assert.deepEqual(g.prompt.options.map(o=>o.label),["♠","♥","♣","♦"]);
  const step=g.prompt.options[0].steps[0];
  assert.deepEqual([step.kind,step.id,step.pc],["programStep",200004,1]);
  const before=encode(m);
  for(const fields of [{pc:2},{pc:-1},{pc:0},{id:200005},{id:0},{answer:"?"},{targets:[4]},{targets:[0,1]}])
    assert.throws(()=>runProgram(g,{...step,...fields}),/Invalid program continuation/);
  assert.equal(encode(m),before);
  const paid=choose(m,0);
  assert.deepEqual(paid.state.transfers.map(x=>[x.id,x.src,x.dst]),[[79,19,3]]);
  assert.deepEqual(project(paid.state),project(choose(cold(m),0).state));
  assert.equal(trySubmit(paid,option(m,0)).accepted,false);
});

test("activation is checked independently of the menu and pays hand plus equipment in order",()=>{
  const before=fixture([2475,14393,1990,17464,2122],10221,75);
  const frame=project(before.state);
  const c={kind:1,name:"制衡"};
  assert(validIntent(frame,c));
  for(const edit of [{phase:4},{owner:0},{flags:["制衡"]}])assert(!validIntent({...frame,...edit},c));
  const empty=structuredClone(frame);
  empty.people[empty.actor].hand=[];
  empty.people[empty.actor].equipment=[];
  assert(!validIntent(empty,c));
  const open=submit(before,perspective(before.state,1).actions.find(a=>a.name==="制衡"));
  const confirm=cold(choose(choose(open,0),2));
  unchanged(open,confirm);
  const paid=choose(confirm,2);
  assert.deepEqual(paid.state.transfers.slice(0,2).map(m=>[m.id,m.src,m.dst]),[[65,7,1],[158,8,1]]);
  assert.equal(paid.state.transfers.filter(m=>m.src===0&&m.dst===7).length,2);
});
