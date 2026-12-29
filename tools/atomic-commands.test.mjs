import assert from "node:assert/strict";
import test from "node:test";
import {identity} from "../standard/identity.ts";
import {act,createGame} from "../engine/game.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {contest} from "../standard/contest.ts";
import {checkState} from "../engine/invariants.ts";
import {suspend,damageWindow,nextRescuer} from "../engine/atomic/continuations.ts";
import {helped} from "../engine/responses.ts";
import {resolveEffect} from "../engine/effects.ts";
import {statusChange} from "../engine/status.ts";
import {hostStatus} from "../engine/atomic/status-boundaries.ts";
import {statusCommands,statusContract} from "../engine/atomic/status.ts";
import {laboratory} from "../standard/lab.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {attached,deck,table,hand,gear,stored,delay,trash,processCard} from "../engine/movement.ts";
import {blindHand,hasArea,obtainable,sampleArea,sampleCard} from "../engine/atomic/sampling.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {atom,atomicContract} from "../engine/atomic/commands.ts";
import {authorizeAtom} from "../engine/atomic/access.ts";
import {hostCards,redrawEligible} from "../engine/atomic/card-boundaries.ts";
import {installEquipment,placeDelay,openDelay,moveBoardCard} from "../engine/atomic/board.ts";
import {checkPiles} from "../engine/ledger.ts";
import {reservePile,placePile,gainMatching} from "../engine/atomic/pile.ts";
import {put,release,selectField} from "../engine/atomic/attachments.ts";
import {eventPrograms,interceptPrograms,reactionPrograms,judgmentPrograms,reservePrograms} from "../engine/skill-dsl/installed.ts";
import {thirdAt} from "../tests/h3-third.ts";
import {reserveUse,payReservedUse,enterProcessing,deliverOwned,finishProcessing} from "../engine/atomic/materials.ts";
import {applyGift,applyTake,replaceProcessing,claimProcessing,discardOwned,debitOwned,recoverDiscard,enqueueTurn,writeRuleMark} from "../engine/atomic/apply.ts";
import {bindOperation,lowerIntent,lowerOperation} from "../engine/atomic/lower.ts";

const scenario=identity(5);
const initial=()=>createGame(scenario,324);
const key={owner:1,id:91};
const event={point:"判定牌生效后",actor:3,target:2,amount:1,name:"杀",family:"基本",card:42};
function unchanged(g,action,pattern){
  const before=structuredClone(g);
  if(pattern)assert.throws(action,pattern);else action();
  assert.deepEqual(g,before);
}

test("every common command has a typed result and a registered contract",()=>{
  const cases=[
    [["draw",2,0],"draw",{kind:"draw",actor:2,count:0}],
    [["heal",2,3],"heal",{kind:"heal",actor:2,amount:3}],
    [["duel",1,2,2],"duel",{kind:"duel",source:1,target:2,needed:2}],
    [["turnOver",2,310],"turnOver",{kind:"eventTurnOver",id:310,actor:2}],
    [["damage",null,2,3,"fire",true],"damage",
      {kind:"damage",source:null,target:2,damage:3,nature:"fire",spread:true}],
    [["loseHp",2,3],"loseHp",{kind:"loseHp",target:2,amount:3}],
    [["loseMaxHp",2,3],"loseMaxHp",{kind:"loseMaxHp",target:2,amount:3}],
    [["extraTurn",2],"extraTurn",{kind:"extraTurn",target:2}],
    [["discard",2,3],"payCards",{kind:"discard",actor:2,card:3}],
    [["claim",2,3],"claim",{kind:"gain",actor:2,card:3}],
    [["store",2,4,3],"store",{kind:"store",actor:2,card:4,target:3}],
    [["gift",2,3,[4,5]],"giftCards",{kind:"gift",actor:2,target:3,cards:[4,5]}],
    [["take",2,3,null,true],"take",{kind:"take",actor:2,target:3,card:null,obtain:true}],
    [["flag","已使用"],"usageFlag",{kind:"flag",name:"已使用"}],
    [["announce",1,"标题"],"announce",{kind:"logSkill",actor:1,name:"标题"}],
    [["mark",key,91],"mark",{kind:"mark",key}],
    [["signal",key,{...event,private:99},"子事件"],"signal",
      {kind:"signal",event:{...event,actor:1,point:"signal/子事件"}}],
  ];
  assert.deepEqual(Object.keys(atom).sort(),cases.map(([c])=>c[0]).sort());
  for(const [command,operation,expected] of cases){
    const contract=atomicContract(command[0]);
    assert.equal(contract.operation,operation);
    assert.ok(contract.contracts.length);
    assert.deepEqual(lowerIntent(command),expected);
    assert.throws(()=>lowerIntent([...command,()=>{},{}]));
  }
});

test("host evidence is closed, mutually exclusive and copied",()=>{
  for(const [why,receipt] of [
    [["delay",7],{delayDraw:7}],
    [["judgment",8],{judgmentDraw:8}],
    [["distribution",9],{distribution:9}],
    [["status",2,5],{statusDraw:{owner:2,seq:5}}],
  ])assert.deepEqual(atom.draw(1,2,why),{kind:"draw",actor:1,count:2,...receipt});
  const hit=atom.damage(1,2,1,"thunder",false);
  assert.deepEqual(atom.damage(1,2,1,"thunder",false,["duel",undefined,true]),
    {...hit,card:undefined,invasion:true});
  assert.deepEqual(atom.damage(1,2,1,"thunder",false,["card",7]),{...hit,card:7});
  const materials=[2,3],strike=atom.damage(1,2,1,"thunder",false,["strike",2,materials,true,true]);
  materials.push(4);
  assert.deepEqual(strike,{...hit,card:2,materials:[2,3],ignoreArmor:true,slash:true});
  const origin={versionKey:"v",skillId:"sk-1",sourceId:"printed",branchId:"main"};
  const announcement=atom.announce(0,"技能",origin);
  origin.branchId="forged";
  assert.equal(announcement.origin.branchId,"main");
  for(const invalid of [
    ["noop"],["draw",1],["draw",1,-1],["heal",1,0.25],["extraTurn",Number.NaN],
    ["discard",0,2**53],["claim",-1,5],["flag",""],["mark",key,key.id+1],
    ["draw",1,2,["distribution",2,["delay",3]]],["draw",0,1,{kind:"damage"}],
    ["damage",1,2,1,"ice",true],["damage",1,2,1,"fire",true,["duel",1,()=>{}]],
    ["damage",1,2,1,"fire",true,["strike",1,[1,1],true,true]],
    ["damage",1,2,1,"fire",true,["strike",1,[1,-1],true,true]],
    ["announce",0,"标题",{...origin,run:()=>{}}],["signal",key,event,""],
    ["gift",0,1,[]],["gift",0,1,[3,3]],["gift",1,1,[1]],["gift",0,2,[1,-1]],
    ["take",0,0,null,true],["take",0,1,1,"yes"],["take",0,1,-1,false],
  ])assert.throws(()=>lowerIntent(invalid));
});

test("portable binding fixes source, living recipient, current judgement and turn restrictions",()=>{
  const g=initial(),v={...snapshot(g),processing:[event.card]};
  const bind=(op,view=v,e=event)=>bindOperation(view,e,key,op,"标题");
  assert.deepEqual(bind({damage:{who:"target",n:2,element:"fire"}}),["damage",1,2,2,"fire",true]);
  assert.deepEqual(bind({heal:{who:"actor",n:1}}),["heal",3,1]);
  assert.deepEqual(bind({extraTurn:{who:"owner"}}),["extraTurn",1]);
  assert.equal(bind({extraTurn:{who:"owner"}},{...v,extra:true}),null);
  assert.equal(bind({draw:{who:"target",n:1}},v,{...event,target:null}),null);
  assert.equal(bind({draw:{who:{seat:{index:99}},n:1}}),null);
  const claim={takeJudgement:{who:"owner"}};
  assert.deepEqual(bind(claim),["claim",1,42]);
  assert.equal(bind(claim,v,{...event,point:"prepare"}),null);
  assert.equal(bind(claim,v,{...event,card:null}),null);
  assert.equal(bind(claim,{...v,processing:[41]}),null);
  assert.throws(()=>bind({...claim,extraTurn:{who:"owner"}}));
  assert.throws(()=>bind({kind:"draw",actor:0,count:6}));
  assert.throws(()=>lowerOperation(v,event,key,{mark:{n:90}},"标题"),/Foreign/);
  v.people[1].alive=false;
  assert.equal(bind(claim),null);
  assert.deepEqual(lowerOperation(v,event,key,{draw:{who:"owner",n:2}},"标题"),{kind:"effects",steps:[]});
});

test("foreign, malformed and stale debits fail before triggers or a partial payment",()=>{
  const g=initial();
  resolveEffect(g,atom.draw(1,2));
  resolveEffect(g,atom.draw(2,1));
  const [one,two]=g.players[1].hand,other=g.players[2].hand[0];
  for(const access of [["x",1],["address",1,2],["claim",1],["recipient",-1],["discard",0,1.5],
    ["claim",1,scenario.cards.length],["discard",1,other],["address",100]])assert.equal(authorizeAtom(g,...access),"invalid");
  unchanged(g,()=>discardOwned(g,1,other),/authority/);
  for(const cards of [[one,one],[one,other]])
    unchanged(g,()=>payment(g,{...cost(1,"代价",cards),after:[atom.heal(1,1)]}),/payment/);
  const start=g.transfers.length;
  payment(g,cost(1,"代价",[one,two]));
  assert.deepEqual(g.transfers.slice(start),[one,two].map(id=>({id,src:hand(1),dst:trash,bottom:false})));
  assert.deepEqual(g.events.slice(-2).map(e=>[e.type,e.actor,e.card]),[["discard",1,one],["discard",1,two]]);
  unchanged(g,()=>resolveEffect(g,atom.discard(1,one)),/authority/);
  checkState(g);
});

test("a contest for a processing card commits only the first living claim",()=>{
  const g=initial(),card=g.drawPile.pop();
  processCard(g,card,deck);
  const start=g.transfers.length;
  g.players[1].life="dead";g.players[1].hp=0;
  unchanged(g,()=>assert.equal(claimProcessing(g,1,card),false));
  const e={...event,card},view=snapshot(g);
  const plan=who=>lowerOperation(view,e,key,{takeJudgement:{who}},"标题").steps[0];
  const winner=plan("target"),late=plan("actor");
  resolveEffect(g,winner);
  unchanged(g,()=>resolveEffect(g,late));
  assert.deepEqual(g.transfers.slice(start),[{id:card,src:table,dst:hand(2),bottom:false}]);
  assert.equal(authorizeAtom(g,"claim",3,card),"expired");
  checkState(g);
});

test("execution retains life boundaries, damage windows, turn ticks, marks and draw receipts",()=>{
  const g=initial(),p=g.players[2];
  resolveEffect(g,atom.loseMaxHp(2,1));
  assert.equal(p.maxHp,3);
  resolveEffect(g,atom.loseHp(2,p.hp));
  assert.equal(p.life,"dying");
  assert.equal(authorizeAtom(g,"recipient",2),"commit");
  resolveEffect(g,atom.heal(2,99));
  assert.equal(p.life,"alive");
  assert.equal(p.hp,p.maxHp);
  assert.ok(!g.stack.some(e=>e.kind==="rescue"&&e.target===2));
  const damage=atom.damage(null,2,2,"fire",true);
  resolveEffect(g,damage);
  assert.deepEqual(g.stack.at(-1),{kind:"applyDamage",hit:damage});
  assert.equal(g.trace.at(-1).point,"伤害前");
  assert.equal(p.hp,p.maxHp);
  enqueueTurn(g,atom.extraTurn(3));
  assert.deepEqual(g.extraTurns,[3]);
  assert.deepEqual(g.ticks.at(-1),{kind:3,value:3});
  for(let i=0;i<2;i++)resolveEffect(g,atom.flag("charged"));
  assert.deepEqual(g.turn.flags,["charged","charged"]);
  for(const owner of [2,2,3])writeRuleMark(g,{owner,id:91});
  assert.deepEqual(g.ruleMarks,[{owner:3,id:91},{owner:2,id:91}]);
  const dead=g.players[1];
  dead.life="dead";dead.hp=0;
  for(const step of [atom.heal(1,1),atom.loseHp(1,1),atom.draw(1,2),atom.loseMaxHp(1,1)])
    unchanged(g,()=>resolveEffect(g,step));
  const start=g.transfers.length;
  resolveEffect(g,atom.draw(1,2,["distribution",9]));
  assert.deepEqual(g.visits.at(-1),{id:9,seat:1,start,stop:start});
  unchanged(g,()=>resolveEffect(g,atom.damage(1,50,1,"normal",false)),/authority/);
  unchanged(g,()=>enqueueTurn(g,atom.extraTurn(99)),/authority/);
  checkState(g);
});

test("phase debits, ordinary payments, silent moves and discard recovery preserve their windows",()=>{
  const g=initial();
  const rules=["失去牌后","获得牌后"].map((point,i)=>({id:201+i,point,bindTo:"actor",
    order:{layer:0,priority:0,later:false},requireAll:[],replace:null,body:"skip"}));
  g.rules=readPack(JSON.stringify({version:1,rules,labels:rules.map(r=>({id:r.id,title:r.point,description:""}))}));
  Object.assign(g.turn,{phase:"discard",number:1,seat:1});
  resolveEffect(g,atom.draw(1,4));
  const [silent,ordinary,phase]=g.players[1].hand;
  const windows=point=>g.stack.filter(e=>e.kind==="bus"&&e.frame.op==="open"&&e.frame.event.point===point).length;
  const drops=()=>g.events.filter(e=>e.type==="discard").map(e=>e.card);
  assert.equal(windows("获得牌后"),1);
  debitOwned(g,1,silent);
  assert.equal(windows("失去牌后"),1);
  assert.deepEqual(drops(),[]);
  discardOwned(g,1,ordinary,false);
  assert.equal(windows("失去牌后"),2);
  assert.equal(g.turn.compulsory??0,0);
  discardOwned(g,1,phase,true,"discard");
  assert.equal(g.turn.compulsory,1);
  assert.equal(windows("失去牌后"),2);
  assert.deepEqual(drops(),[ordinary,phase]);
  assert.equal(recoverDiscard(g,1,ordinary,"conversion"),true);
  assert.equal(windows("获得牌后"),1);
  assert.equal(recoverDiscard(g,2,phase,"required"),true);
  assert.equal(windows("获得牌后"),2);
  assert.deepEqual(g.transfers.slice(-2),[
    {id:ordinary,src:trash,dst:hand(1),bottom:false},
    {id:phase,src:trash,dst:hand(2),bottom:false},
  ]);
  unchanged(g,()=>assert.equal(recoverDiscard(g,1,phase),false));
  unchanged(g,()=>recoverDiscard(g,1,phase,"required"),/Expired reserved/);
  unchanged(g,()=>claimProcessing(g,1,phase,"required"),/Expired reserved/);
  unchanged(g,()=>discardOwned(g,1,phase,true,"discard"),/authority/);
  assert.equal(g.turn.compulsory,1);
});

test("gift preflight protects the full price and preserves individual and bundled notices",()=>{
  for(const window of ["each","batch"]){
    const g=initial(),p=g.players[1],t=g.players[2];
    resolveEffect(g,atom.draw(1,2));
    resolveEffect(g,atom.draw(2,1));
    g.turn.number=1;
    g.rules=readPack(JSON.stringify({version:1,rules:[{id:501,point:"获得牌后",bindTo:"actor",
      order:{layer:0,priority:0,later:false},requireAll:[],replace:null,body:"skip"}],
      labels:[{id:501,title:"获得",description:""}]}));
    const [one,two]=p.hand,other=t.hand[0];
    unchanged(g,()=>applyGift(g,atom.gift(1,2,[one,other]),window),/authority/);
    unchanged(g,()=>applyGift(g,{kind:"gift",actor:1,target:2,cards:[one,one]},window),/authority/);
    const order=[two,one],gift=atom.gift(1,2,order);
    order.reverse();
    const start=g.transfers.length;
    applyGift(g,gift,window);
    assert.deepEqual(t.hand,[other,two,one]);
    assert.deepEqual(g.transfers.slice(start),[two,one].map(id=>({id,src:hand(1),dst:hand(2),bottom:false})));
    assert.deepEqual(g.stack.filter(e=>e.kind==="bus"&&e.frame.op==="open").map(e=>e.frame.event.amount),
      window==="each"?[1,1]:[2]);
    unchanged(g,()=>applyGift(g,gift,window),/authority/);
  }
});

test("takes distinguish blind hands from public ids and reject stale or forbidden picks before sampling",()=>{
  const g=initial(),p=g.players[1],t=g.players[2];
  const id=g.drawPile.find(i=>scenario.cards[i].effect.slot==="weapon");
  g.drawPile.splice(g.drawPile.indexOf(id),1);t.equipment.weapon=id;
  resolveEffect(g,atom.draw(2,3));
  const privateId=t.hand[0],original=g.rng;
  unchanged(g,()=>resolveEffect(g,atom.take(1,2,privateId,true)));
  unchanged(g,()=>resolveEffect(g,atom.take(1,2,scenario.cards.length,true)),/authority/);
  const pack=g.rules;
  g.rules=readPack(JSON.stringify({version:1,rules:[{id:502,point:"@canGain",bindTo:"target",
    order:{layer:0,priority:0,later:false},requireAll:[],replace:{fix:{n:0}},body:"skip"}],
    labels:[{id:502,title:"禁止获得",description:""}]}));
  unchanged(g,()=>resolveEffect(g,atom.take(1,2,null,true)));
  unchanged(g,()=>resolveEffect(g,atom.take(1,2,id,true)));
  g.rules=pack;
  resolveEffect(g,atom.take(1,2,id,true));
  assert.equal(g.rng,original);
  assert.deepEqual(g.transfers.at(-1),{id,src:gear(2),dst:hand(1),bottom:false});
  assert.equal(g.events.at(-1).card,id);
  unchanged(g,()=>resolveEffect(g,atom.take(1,2,id,true)));
  resolveEffect(g,atom.take(1,2,null,true));
  assert.notEqual(g.rng,original);
  assert.equal(g.events.at(-1).card,null);
  assert.equal(p.hand.length,2);
  resolveEffect(g,atom.take(1,2,null,false));
  assert.equal(g.events.at(-1).card,g.discardPile.at(-1));
  checkState(g);
});

test("status intents have distinct replay codes and preserve immediate orientation windows",()=>{
  const g=initial(),p=g.players[1],id=g.drawPile.find(i=>g.scenario.cards[i].effect.kind==="status");
  g.drawPile.splice(g.drawPile.indexOf(id),1);
  g.resolving.push(id);
  const paid=g.drawPile.pop();
  g.discardPile.push(paid);
  const entries=Object.entries(statusCommands);
  assert.deepEqual(entries.map(([,x])=>x.kind),Array.from({length:11},(_,i)=>i));
  for(const [key,desc] of entries){
    const contract=statusContract(key);
    if(desc.host)assert.deepEqual(contract.host,desc.host);
    else assert.equal(contract.operation,key);
  }
  const commit=(...c)=>statusChange(g,1,...c);
  const start=g.sequence;
  for(const instruction of [
    ["chain",id,null],["release","fire"],["turnOver"],["faceUp"],["overlapCost"],
    ["chain",id,null],["restoreStatus"],["turnTarget",2],["turnOnFailure",id],["penalizeSuit",paid],
    ["chain",id,null],["release","selection"],["chain",id,null],["release","thunder"],
  ])assert.equal(commit(...instruction),undefined);
  assert.deepEqual(g.edits[1].map(e=>[e.kind,e.value]),[
    [0,id],[1,1],[4,0],[2,0],[5,0],[0,id],[6,0],[7,2],[8,id],[9,paid],[0,id],[1,1],[0,id],[1,2],
  ]);
  assert.deepEqual(g.events.filter(e=>e.seq>start).map(e=>[e.type,e.actor,e.active]),[
    ["link",1,true],["link",1,false],["flip",1,true],["flip",1,false],["flip",1,true],
    ["link",1,true],["flip",1,false],["link",1,false],["flip",1,true],["flip",1,false],
    ["flip",1,true],["link",1,true],["link",1,false],["link",1,true],["link",1,false],
  ]);
  assert.equal(p.linked,false);
  assert.equal(p.faceDown,true);
  assert.equal(p.shield,0);
  checkState(g);
});

test("status changes reject stale physical evidence and invalid scopes before writing or notifying",()=>{
  const g=initial(),id=g.drawPile.at(-1);
  for(const c of [
    ["chain",id,null],["chain",-1,null],["release","fire"],["faceUp"],["turnOver",0],["shield",2],
    ["absorb",1],["absorb",-1],["turnOnFailure",id],["penalizeSuit",id],["turnTarget",1],
    ["turnTarget",g.players.length],["__proto__"],["apply",1],
  ])unchanged(g,()=>statusChange(g,1,...c),/Invalid|Unknown/);
  const other=g.drawPile.find(i=>g.scenario.cards[i].effect.kind!=="status");
  g.drawPile.splice(g.drawPile.indexOf(other),1);
  g.resolving.push(other);
  unchanged(g,()=>statusChange(g,1,"chain",other,null),/Invalid/);
  g.receipts=[{id:other,kind:4}];
  unchanged(g,()=>statusChange(g,1,"chain",other,"铁索连环"),/Invalid/);
  g.receipts=[{id:other,kind:5}];
  statusChange(g,1,"chain",other,"铁索连环");
  assert.equal(g.players[1].linked,true);
  unchanged(g,()=>statusChange(g,1,"release","normal"),/Invalid/);
  g.players[1].life="dead";
  unchanged(g,()=>statusChange(g,1,"turnOver"),/Invalid/);
  for(const boundary of ["trainingOpen","trainingLink","trainingFlip","trainingRescue","death",
    "contestOpen","contestRescue","cardFlip","unknown"])
    unchanged(g,()=>hostStatus(g,2,boundary),/Invalid|Unknown/);
});

test("shield notices remain deferred until the surrounding receipt closes",()=>{
  const g=initial(),p=g.players[1],seq=g.sequence;
  const change=(...command)=>statusChange(g,1,...command);
  for(let i=0;i<2;i++)assert.deepEqual(change("shield",1),{type:"shield",actor:1,amount:1});
  unchanged(g,()=>change("absorb",3),/Invalid/);
  unchanged(g,()=>change("absorb",0.5),/Invalid/);
  assert.deepEqual(change("absorb",2),{type:"shield",actor:1,amount:-2});
  assert.deepEqual(g.edits[1],[{kind:10,value:1},{kind:10,value:1},{kind:3,value:2}]);
  assert.equal(p.shield,0);
  assert.equal(g.sequence,seq);
  checkState(g);
});

test("training recovery preserves pre-reset link-before-flip notifications and creates no identity edits",()=>{
  const g=createGame(laboratory(["张飞","关羽","吕布","马超"]),324),p=g.players[2];
  hostStatus(g,2,"trainingLink");
  hostStatus(g,2,"trainingFlip");
  assert.ok(p.faceDown&&p.linked);
  p.life="dying";
  p.hp=0;
  const seq=g.sequence,edits=structuredClone(g.edits);
  hostStatus(g,2,"trainingRescue");
  assert.deepEqual(g.events.filter(e=>e.seq>seq).map(e=>[e.type,e.actor,e.active]),
    [["link",2,false],["flip",2,false]]);
  assert.deepEqual(g.edits,edits);
  assert.ok(!p.linked&&!p.faceDown);
  p.life="dead";
  p.shield=2;
  hostStatus(g,2,"death");
  assert.equal(p.shield,0);
  assert.deepEqual(g.edits,edits);
});

test("announced materials keep the original reservation order and reject stale or repeated debits",()=>{
  const g=initial(),p=g.players[1];
  resolveEffect(g,atom.draw(1,3));
  const [one,two,three]=p.hand,order=[two,one];
  const start=g.transfers.length;
  unchanged(g,()=>reserveUse(g,1,[one,one]),/material set/);
  unchanged(g,()=>reserveUse(g,1,[one,g.drawPile.at(-1)]),/authority/);
  const reserved=reserveUse(g,1,order);
  order.reverse();
  assert.deepEqual(g.resolving,[two,one]);
  assert.deepEqual(p.hand,[one,two,three]);
  assert.equal(g.transfers.length,start);
  unchanged(g,()=>reserveUse(g,1,[one]),/Stale material/);
  g.resolving.reverse();
  unchanged(g,()=>payReservedUse(g,reserved),/Lost material/);
  g.resolving.reverse();
  // A harvest may publish additional cards after the original material.
  const extra=g.drawPile.pop();
  processCard(g,extra,deck);
  payReservedUse(g,reserved);
  assert.deepEqual(g.resolving,[two,one,extra]);
  assert.deepEqual(g.transfers.slice(start+1),[two,one].map(id=>({id,src:hand(1),dst:table,bottom:false})));
  assert.deepEqual(p.hand,[three]);
  unchanged(g,()=>payReservedUse(g,reserved),/authority/);
  checkState(g);
});

test("reply, hand placement and two-seat comparisons preflight the complete price",()=>{
  const g=initial(),p=g.players[1],q=g.players[2];
  const treasure=g.drawPile.find(id=>g.scenario.cards[id].effect.slot==="treasure");
  assert.notEqual(treasure,undefined);
  g.drawPile.splice(g.drawPile.indexOf(treasure),1);
  p.equipment.treasure=treasure;
  resolveEffect(g,atom.draw(1,3));
  resolveEffect(g,atom.draw(2,1));
  const [one,two,three]=p.hand,[other]=q.hand;
  const cargo=g.drawPile.pop();
  p.storage.push(cargo);
  unchanged(g,()=>enterProcessing(g,1,"commitHand",treasure),/material source/);
  unchanged(g,()=>enterProcessing(g,1,"response",[one,treasure,cargo]),/Stale material/);
  unchanged(g,()=>enterProcessing(g,1,"compareRanks",one,2,two),/authority/);
  unchanged(g,()=>enterProcessing(g,1,"compareRanks",one,2,one),/comparison price/);
  unchanged(g,()=>enterProcessing(g,1,"response",[one,other]),/authority/);
  enterProcessing(g,1,"compareRanks",two,2,other);
  enterProcessing(g,1,"commitHand",one);
  enterProcessing(g,1,"response",[three,cargo,treasure]);
  assert.deepEqual(g.resolving,[two,other,one,three,cargo,treasure]);
  assert.equal(p.storage.length,0);
  assert.equal(p.hand.length,0);
  assert.equal(q.hand.length,0);
  checkState(g);
});

test("private hand transfers and visible choices retain distinct zones, RNG and disclosure",()=>{
  const g=initial(),p=g.players[1],q=g.players[2];
  resolveEffect(g,atom.draw(1,4));
  const [one,two]=p.hand;
  const weapon=g.drawPile.find(id=>g.scenario.cards[id].effect.slot==="weapon");
  g.drawPile.splice(g.drawPile.indexOf(weapon),1);
  p.equipment.weapon=weapon;
  const seq=g.sequence,rng=g.rng;
  unchanged(g,()=>deliverOwned(g,1,2,"handCards",[one,weapon]),/hand source/);
  unchanged(g,()=>deliverOwned(g,1,2,"boardChoice",one),/board choice/);
  unchanged(g,()=>deliverOwned(g,1,2,"giftCards",[one],"bad"),/gift notice/);
  deliverOwned(g,1,2,"handCards",[two]);
  deliverOwned(g,1,2,"moveCard",weapon);
  assert.equal(g.rng,rng);
  deliverOwned(g,1,2,"boardChoice",null);
  assert.notEqual(g.rng,rng);
  const rest=p.hand.slice();
  deliverOwned(g,1,2,"allHand");
  assert.deepEqual(q.hand.slice(0,2),[two,weapon]);
  assert.deepEqual(q.hand.slice(-rest.length),rest);
  assert.equal(g.sequence,seq);
  const cue=atom.announce(1,"取牌");
  unchanged(g,()=>applyTake(g,atom.take(2,1,null,true),cue),/Foreign/);
  assert.equal(applyTake(g,atom.take(1,2,null,true),cue),true);
  assert.deepEqual(g.events.slice(-2).map(e=>e.type),["skill","take"]);
  assert.equal(g.events.at(-1).card,null);
  checkState(g);
});

test("replacement validates both physical sources before settling the preceding judgment",()=>{
  for(const obtain of [false,true]){
    const g=initial(),p=g.players[1];
    resolveEffect(g,atom.draw(1,1));
    const card=p.hand[0],old=g.drawPile.pop();
    processCard(g,old,deck);
    unchanged(g,()=>replaceProcessing(g,1,g.drawPile.at(-1),card,obtain),/replacement/);
    unchanged(g,()=>replaceProcessing(g,1,old,g.drawPile.at(-1),obtain),/authority/);
    replaceProcessing(g,1,old,card,obtain);
    assert.deepEqual(g.resolving,[card]);
    assert.deepEqual(p.hand,obtain?[old]:[]);
    assert.deepEqual(g.transfers.slice(-2),[
      {id:old,src:table,dst:obtain?hand(1):trash,bottom:false},
      {id:card,src:hand(1),dst:table,bottom:false},
    ]);
    checkState(g);
  }
});

test("store and intact equipment relocation preserve different transfer and notification orders",()=>{
  const g=initial(),p=g.players[1],t=g.players[2];
  const treasure=g.drawPile.find(id=>g.scenario.cards[id].effect.slot==="treasure");
  g.drawPile.splice(g.drawPile.indexOf(treasure),1);
  const first=g.drawPile.pop(),second=g.drawPile.pop();
  p.hand.push(first,second);
  unchanged(g,()=>resolveEffect(g,atom.store(1,first,2)),/Invalid treasure/);
  p.equipment.treasure=treasure;
  t.disabled=["treasure"];
  unchanged(g,()=>resolveEffect(g,atom.store(1,first,2)),/Invalid treasure/);
  delete t.disabled;
  resolveEffect(g,atom.store(1,first,1));
  const start=g.transfers.length;
  resolveEffect(g,atom.store(1,second,2));
  const receipts=()=>g.transfers.slice(start).map(({id,src,dst})=>[id,src,dst]);
  assert.deepEqual(receipts(),[
    [second,hand(1),stored(1)],[treasure,gear(1),gear(2)],
    [first,stored(1),stored(2)],[second,stored(1),stored(2)],
  ]);
  assert.deepEqual(t.storage,[first,second]);
  assert.equal(p.equipment.treasure,undefined);
  unchanged(g,()=>moveBoardCard(g,1,2,treasure),/Invalid equipment/);
  moveBoardCard(g,2,1,treasure);
  assert.deepEqual(receipts().slice(-3),[
    [first,stored(2),stored(1)],[second,stored(2),stored(1)],[treasure,gear(2),gear(1)],
  ]);
  assert.deepEqual(p.storage,[first,second]);
  assert.deepEqual(t.storage,[]);
  assert.equal(p.equipment.treasure,treasure);
  checkState(g);
});

test("delays preserve the bound source on transfer and expire before a scheduled judgment",()=>{
  const g=initial(),p=g.players[1],t=g.players[2];
  const card=g.drawPile.find(id=>g.scenario.cards[id].effect.kind==="delay");
  g.drawPile.splice(g.drawPile.indexOf(card),1);
  const entry={source:0,card,as:g.scenario.cards[card].name};
  processCard(g,card,deck);
  placeDelay(g,1,entry);
  unchanged(g,()=>placeDelay(g,2,entry),/Expired/);
  unchanged(g,()=>enterProcessing(g,1,"response",[card]),/authority/);
  moveBoardCard(g,1,2,card);
  assert.deepEqual(p.delays,[]);
  assert.deepEqual(t.delays,[entry]);
  unchanged(g,()=>assert.equal(openDelay(g,1,card),undefined));
  assert.deepEqual(openDelay(g,2,card),entry);
  assert.deepEqual(g.transfers.slice(-4).map(m=>[m.src,m.dst]),[
    [table,delay(1)],[delay(1),table],[table,delay(2)],[delay(2),table],
  ]);
  unchanged(g,()=>assert.equal(openDelay(g,2,card),undefined));
  checkState(g);
});

test("a grouped public reveal holds the full set across a short draw pile and never recycles a rejected card",()=>{
  const g=initial(),all=g.drawPile.splice(0);
  g.drawPile.push(...all.splice(0,2));
  g.discardPile.push(...all.splice(0,3));
  g.players[3].hand.push(...all);
  const before=structuredClone(g);
  unchanged(g,()=>reservePile(g,"top",0.5),/Invalid pile count/);
  unchanged(g,()=>reservePile(g,"reveal",2,99),/authority/);
  unchanged(g,()=>reservePile(g,"market",2),/reservation/);
  const ids=reservePile(g,"reveal",8,2);
  assert.equal(ids.length,5);
  assert.equal(new Set(ids).size,5);
  assert.deepEqual(ids.slice(0,2),before.drawPile.slice().reverse());
  assert.deepEqual(g.resolving,ids);
  assert.deepEqual(g.events.slice(before.events.length).map(e=>e.type),
    ["reveal","reveal","shuffle","reveal","reveal","reveal"]);
  assert.deepEqual(g.events.filter(e=>e.type==="reveal").map(e=>[e.actor,e.card]),ids.map(id=>[2,id]));
  assert.deepEqual(reservePile(g,"bottom",1),[]);
  checkPiles(before,g);
  checkState(g);
});

test("paid judgment rechecks the binding before refill and records only the actual processing edge",()=>{
  const g=initial(),judge={reason:"paidJudgment",program:53,source:1,actor:3};
  g.discardPile=g.drawPile;
  g.drawPile=[];
  const pending={program:53,owner:1,target:3,paid:88,card:0};
  g.pendingJudgment=pending;
  unchanged(g,()=>reservePile(g,"judge",{...judge,source:2}),/initial judgment/);
  const total=g.discardPile.length,start=g.transfers.length+total;
  const [card]=reservePile(g,"judge",judge);
  assert.deepEqual(g.pendingJudgment,{...pending,card:card+1});
  assert.deepEqual(g.judgmentJournal,[{...pending,card:card+1,kind:0,old:0,actor:1,draw:0,start,end:start+1}]);
  assert.deepEqual(g.transfers[start],{id:card,src:deck,dst:table,bottom:false});
  unchanged(g,()=>reservePile(g,"judge",judge),/initial judgment/);
  checkState(g);
});

test("placing both ends validates every card and keeps the player's exact choice order",()=>{
  const g=initial(),before=structuredClone(g);
  const [a,b,c,d]=reservePile(g,"top",4),old=g.drawPile.slice();
  unchanged(g,()=>placePile(g,"arrangeTop",[a,b],[c,b]),/Repeated/);
  unchanged(g,()=>placePile(g,"arrangeTop",[a,b],[c,old[0]]),/Expired/);
  unchanged(g,()=>assert.equal(placePile(g,"returnUse",[a,old[0]]),false));
  assert.equal(placePile(g,"arrangeTop",[a,b],[c,d]),true);
  assert.deepEqual(g.drawPile,[d,c,...old,b,a]);
  assert.deepEqual(g.resolving,[]);
  assert.deepEqual(reservePile(g,"bottom",2),[d,c]);
  assert.deepEqual(reservePile(g,"top",2),[a,b]);
  assert.equal(placePile(g,"returnUse",[d,b]),true);
  assert.deepEqual(g.drawPile,[...old,b,d]);
  assert.deepEqual(g.resolving,[c,a]);
  checkPiles(before,g);
  checkState(g);
});

test("hand placement requires an exact hand source and does not create a pending material",()=>{
  const g=initial(),id=g.drawPile.pop(),foreign=g.drawPile.pop();
  g.players[2].hand.push(id);
  g.players[1].hand.push(foreign);
  unchanged(g,()=>placePile(g,"returnHand",2,foreign),/authority/);
  assert.equal(placePile(g,"returnHand",2,id),true);
  assert.equal(g.drawPile.at(-1),id);
  assert.deepEqual(g.transfers.slice(-2),[
    {id,src:hand(2),dst:table,bottom:false},{id,src:table,dst:deck,bottom:false},
  ]);
  assert.deepEqual(g.resolving,[]);
  unchanged(g,()=>placePile(g,"returnHand",2,id),/authority/);
  checkState(g);
});

test("settlement separates required costs, expired claims, market aliases and terminal cleanup",()=>{
  const g=initial(),[a,b,c]=reservePile(g,"top",3),[market]=reservePile(g,"market");
  assert.deepEqual(g.market,[market]);
  unchanged(g,()=>finishProcessing(g,"terminal"),/Premature/);
  unchanged(g,()=>finishProcessing(g,"spend",[a,market]),/market/);
  unchanged(g,()=>placePile(g,"arrangeTop",[market],[]),/Expired/);
  assert.equal(claimProcessing(g,3,b),true);
  unchanged(g,()=>finishProcessing(g,"spend",[a,b]),/Expired/);
  finishProcessing(g,"release",[a,b]);
  unchanged(g,()=>finishProcessing(g,"release",[b]));
  assert.deepEqual(g.discardPile,[a]);
  finishProcessing(g,"scheduled",market);
  assert.deepEqual(g.market,[]);
  assert.deepEqual(g.discardPile,[a,market]);
  const [last]=reservePile(g,"market");
  g.result="主忠";
  finishProcessing(g,"terminal");
  assert.deepEqual(g.resolving,[]);
  assert.deepEqual(g.market,[]);
  assert.deepEqual(g.discardPile,[a,market,c,last]);
  assert.deepEqual(g.players[3].hand,[b]);
});

test("stock group, rank and slot searches sample the physical pile once and restore skipped cards before delivery",()=>{
  for(const [query,filter] of [
    [["rank",7],c=>c.rank===7],
    [["group",1],c=>c.family==="锦囊"||c.family==="延时"],
    [["slot","weapon"],c=>c.effect.kind==="equipment"&&c.effect.slot==="weapon"],
  ]){
    const g=initial(),before=structuredClone(g),pool=g.drawPile.filter(id=>filter(g.scenario.cards[id]));
    assert.ok(pool.length);
    const rng=(Math.imul(g.rng,1664525)+1013904223)>>>0;
    const id=pool[Math.floor(rng*pool.length/4294967296)],skipped=g.drawPile.slice(g.drawPile.indexOf(id)+1);
    assert.ok(skipped.length);
    assert.equal(gainMatching(g,1,...query),id);
    assert.equal(g.rng,rng);
    assert.deepEqual(g.drawPile,before.drawPile.filter(i=>i!==id));
    assert.deepEqual(g.players[1].hand,[id]);
    assert.deepEqual(g.events,before.events);
    assert.deepEqual(g.resolving,before.resolving);
    assert.deepEqual(g.transfers.slice(before.transfers.length).map(m=>[m.id,m.src,m.dst]),[
      ...skipped.slice().reverse().map(i=>[i,deck,table]),[id,deck,table],
      ...skipped.map(i=>[i,table,deck]),[id,table,hand(1)],
    ]);
    checkPiles(before,g);
    checkState(g);
  }
});

test("a failed or unauthorized stock search cannot consume RNG, run a predicate or recycle discards",()=>{
  const g=initial();
  for(const query of [["slot","cloak"],["group",2],["rank",1.1],["rank",2,3],[()=>true]])
    unchanged(g,()=>gainMatching(g,2,...query),/Invalid stock query/);
  unchanged(g,()=>gainMatching(g,99,"slot","armor"),/authority/);
  const p=g.players[3];p.life="dead";p.hp=0;
  unchanged(g,()=>assert.equal(gainMatching(g,3,"rank",9),undefined));
  g.discardPile=g.drawPile;
  g.drawPile=[];
  unchanged(g,()=>assert.equal(gainMatching(g,1,"rank",9),undefined));
  checkState(g);
});

test("attachment batches preflight every source before loss, keep notice order and release only selected fields",()=>{
  const g=createGame(laboratory(["张飞","关羽","吕布","马超"]),324),p=g.players[2],q=g.players[1];
  const [a,b]=p.hand,foreign=q.hand[0],seq=g.sequence,start=g.transfers.length;
  assert.ok(a!==undefined&&b!==undefined&&foreign!==undefined);
  unchanged(g,()=>put(g,1,"owned",2,[a,foreign],"batch","reveal"),/authority/);
  unchanged(g,()=>put(g,1,"owned",2,[a,a],"each","silent"),/material set/);
  unchanged(g,()=>put(g,1,"owned",2,[a,b],"all","silent"),/attachment loss/);
  put(g,1,"owned",2,[b,a],"batch","reveal");
  assert.deepEqual(q.fields,[b,a]);
  assert.deepEqual(g.events.filter(e=>e.seq>seq&&e.type==="reveal").map(e=>[e.actor,e.card]),[[1,b],[1,a]]);
  assert.deepEqual(g.transfers.slice(start).map(m=>[m.id,m.src,m.dst]),[
    [b,hand(2),table],[b,table,attached(1)],[a,hand(2),table],[a,table,attached(1)],
  ]);
  unchanged(g,()=>put(g,2,"owned",1,[a],"batch","silent"),/material source/);
  unchanged(g,()=>release(g,2,"field",a),/Missing attached/);
  release(g,1,"field",a);
  assert.deepEqual(q.fields,[b]);
  assert.deepEqual(g.resolving,[a]);
  unchanged(g,()=>release(g,1,"field",a),/Missing attached/);
  put(g,1,"judgment",a);
  unchanged(g,()=>put(g,1,"judgment",a),/Expired judgment/);
  release(g,1,"all");
  assert.deepEqual(q.fields,[]);
  assert.deepEqual(g.discardPile.slice(-2),[b,a]);
  checkState(g);
});

test("simultaneous stock attachments distinguish shortage from a partial reveal and preserve the refill order",()=>{
  const g=initial(),p=g.players[1];
  g.players[2].hand.push(...g.drawPile.splice(0,g.drawPile.length-3));
  g.discardPile.push(...g.drawPile.splice(0,2));
  const before=structuredClone(g),seq=g.sequence;
  unchanged(g,()=>put(g,1,"stock",4,"exact","silent"),/Insufficient/);
  unchanged(g,()=>put(g,1,"stock",1,"upTo","open"),/attachment notice/);
  const [one]=put(g,1,"stock",1,"exact","silent");
  assert.equal(seq,g.sequence);
  const rest=put(g,1,"stock",5,"upTo","reveal");
  assert.equal(rest.length,2);
  assert.deepEqual(p.fields,[one,...rest]);
  assert.deepEqual(g.events.filter(e=>e.seq>seq&&e.type==="reveal").map(e=>e.card),rest);
  assert.equal(g.resolving.length,0);
  release(g,1,"all");
  checkPiles(before,g);
  checkState(g);
});

test("private seal cannot publish a new field, market aliases cannot pay a judgment",()=>{
  const key=reservePrograms.find(a=>a.trigger==="closing").versionKey;
  const g=structuredClone(thirdAt(key,1,25).state),{actor}=g.hiddenNames[0];
  unchanged(g,()=>put(g,actor,"stock",1,"upTo","reveal"),/attachment notice/);
  const [card]=reservePile(g,"market");
  unchanged(g,()=>put(g,actor,"judgment",card),/Expired judgment/);
});

test("a live escrow cannot be spent as a field, claimed twice or returned before the holder dies",()=>{
  const key=reservePrograms.find(a=>a.trigger==="playStart").versionKey;
  const g=structuredClone(thirdAt(key,1,10).state),b=g.reserveStock;
  const p=g.players[b.holder],owner=g.players[b.owner],other=g.players.find(q=>q!==owner&&q!==p);
  const [id,...rest]=b.cards;
  assert.ok(rest.length&&other);
  unchanged(g,()=>release(g,p.seat,"field",id),/Missing attached/);
  unchanged(g,()=>release(g,p.seat,"claimOne",other.seat,id,b),/Invalid deposit claim/);
  unchanged(g,()=>release(g,p.seat,"returnOnDeath",b),/Invalid deposit return/);
  const next={...b,cards:rest};
  g.reserveStock=next;
  release(g,p.seat,"claimOne",other.seat,id,b);
  assert.equal(other.hand.at(-1),id);
  assert.deepEqual(p.escrow,rest);
  assert.deepEqual(g.transfers.slice(-2),[
    {id,src:attached(p.seat),dst:table,bottom:false},{id,src:table,dst:hand(other.seat),bottom:false},
  ]);
  unchanged(g,()=>release(g,p.seat,"claimOne",other.seat,id,b),/Invalid deposit claim/);
  delete g.reserveStock;
  unchanged(g,()=>release(g,p.seat,"returnOnDeath",next),/Invalid deposit return/);
  p.life="dead";
  p.hp=0;
  release(g,p.seat,"returnOnDeath",next);
  assert.deepEqual(owner.hand.slice(-rest.length),rest);
  assert.deepEqual(p.escrow,[]);
  unchanged(g,()=>release(g,p.seat,"returnOnDeath",next));
});

test("blind field selection rejects explicit opponent hand ids and samples only the authorized ordered pool",()=>{
  const g=initial(),p=g.players[2];
  const gear=g.drawPile.find(id=>g.scenario.cards[id].effect.slot==="weapon");
  g.drawPile.splice(g.drawPile.indexOf(gear),1);
  p.equipment.weapon=gear;
  unchanged(g,()=>selectField(g,1,2,"boardChoice",null),/sample/);
  unchanged(g,()=>assert.equal(selectField(g,1,2,"boardChoice",gear),gear));
  p.hand.push(g.drawPile.pop(),g.drawPile.pop());
  unchanged(g,()=>selectField(g,1,2,"boardChoice",p.hand[0]),/Private attachment/);
  unchanged(g,()=>assert.equal(selectField(g,2,2,"boardChoice",p.hand[0]),p.hand[0]));
  for(const [order,ids] of [[["sampleOwned"],[...p.hand,gear]],[["boardChoice",null],p.hand]]){
    const rng=(Math.imul(g.rng,1664525)+1013904223)>>>0;
    assert.equal(selectField(g,1,2,...order),ids[Math.floor(rng*ids.length/4294967296)]);
    assert.equal(g.rng,rng);
  }
  checkState(g);
});

test("a failed installation cannot discard the old equipment and a grant cannot replace it",()=>{
  const g=initial(),p=g.players[2];
  const [old,next]=g.drawPile.filter(id=>g.scenario.cards[id].effect.slot==="weapon");
  g.drawPile.splice(g.drawPile.indexOf(old),1);
  p.equipment.weapon=old;
  unchanged(g,()=>installEquipment(g,2,next,"weapon","use"),/installation/);
  g.drawPile.splice(g.drawPile.indexOf(next),1);
  processCard(g,next,deck);
  unchanged(g,()=>installEquipment(g,2,next,"armor","use"),/installation/);
  unchanged(g,()=>installEquipment(g,2,next,"weapon","grant"),/Occupied/);
  installEquipment(g,2,next,"weapon","use");
  assert.deepEqual(g.transfers.slice(-2),[
    {id:old,src:gear(2),dst:trash,bottom:false},{id:next,src:table,dst:gear(2),bottom:false},
  ]);
  assert.equal(p.equipment.weapon,next);
  checkState(g);
});

test("whole hands swap simultaneously, with no intermediate discard or exposure",()=>{
  const g=initial(),p=g.players[1],q=g.players[3];
  p.hand.push(...g.drawPile.splice(0,3));
  q.hand.push(...g.drawPile.splice(0,2));
  const left=p.hand.slice(),right=q.hand.slice(),seq=g.sequence;
  unchanged(g,()=>assert.equal(deliverOwned(g,1,1,"swapHands"),false));
  q.hand.push(left[0]);
  unchanged(g,()=>deliverOwned(g,1,3,"swapHands"),/Overlapping/);
  q.hand.pop();
  assert.equal(deliverOwned(g,1,3,"swapHands"),true);
  assert.deepEqual(p.hand,right);
  assert.deepEqual(q.hand,left);
  assert.equal(g.sequence,seq);
  assert.deepEqual(g.transfers.slice(-5).map(m=>[m.id,m.src,m.dst]),[
    ...left.map(id=>[id,hand(1),hand(3)]),...right.map(id=>[id,hand(3),hand(1)]),
  ]);
  assert.equal(deliverOwned(g,1,4,"swapHands"),true);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.players[4].hand,right);
  checkState(g);
});

test("market claims recheck the public alias and disclose a successful acquisition exactly once",()=>{
  const g=initial(),[normal]=reservePile(g,"top",1),[card]=reservePile(g,"market");
  unchanged(g,()=>claimProcessing(g,2,normal,"market"),/Missing market/);
  resolveEffect(g,{kind:"market",actor:2,card});
  assert.deepEqual(g.market,[]);
  assert.deepEqual(g.resolving,[normal]);
  assert.equal(g.players[2].hand.at(-1),card);
  assert.deepEqual(g.events.filter(e=>e.type==="reveal").map(e=>[e.actor,e.card]),[[2,card]]);
  unchanged(g,()=>resolveEffect(g,{kind:"market",actor:3,card}));
  checkState(g);
});

test("opening shuffle and bulk clearance are restricted to their actual lifecycle boundary",()=>{
  const g=initial(),p=g.players[1];
  unchanged(g,()=>hostCards(g,"deal"),/opening deck/);
  unchanged(g,()=>hostCards(g,"death",1),/clearance/);
  unchanged(g,()=>hostCards(g,"trainingRescue",1),/clearance/);
  unchanged(g,()=>hostCards(g,"contestRescue",1),/clearance/);
  unchanged(g,()=>hostCards(g,"openingRedraw",1),/redraw/);
  g.draft=null;
  const original=g.drawPile[0];
  g.drawPile[0]=g.drawPile[1];
  unchanged(g,()=>hostCards(g,"deal"),/physical group/);
  g.drawPile[0]=original;
  hostCards(g,"deal");
  assert.deepEqual(g.initialOrder,g.drawPile);
  unchanged(g,()=>hostCards(g,"deal"),/opening deck/);
  const old=g.drawPile.pop();
  p.hand.push(old);
  p.life="dead";p.hp=0;
  g.resolving.push(old);
  unchanged(g,()=>hostCards(g,"death",1),/Unpaid reservation/);
  g.resolving.pop();
  hostCards(g,"death",1);
  assert.deepEqual(g.discardPile,[old]);
  assert.deepEqual(p.hand,[]);
  assert.equal(g.initialOrder.length,g.scenario.cards.length);
});

function dealContest(key){
  let g=createGame(contest(key),1);
  while(g.draft)g=act(g,chooseBotAction(perspective(g,g.prompt.actor)));
  checkState(g);
  return g;
}

test("a contest redraw removes the old hand before drawing and returns it only after receipt",()=>{
  const g=dealContest("banner"),seat=g.prompt.actor;
  assert.equal(g.turn.number,0);
  assert.equal(redrawEligible(g,seat),true);
  unchanged(g,()=>hostCards(g,"openingRedraw",g.first),/redraw/);
  const start=g.transfers.length,prior=g.players[seat].hand.slice();
  hostCards(g,"openingRedraw",seat);
  const next=g.players[seat].hand;
  assert.equal(next.length,prior.length);
  assert.equal(next.some(id=>prior.includes(id)),false);
  assert.deepEqual(g.transfers.slice(start).map(m=>[m.id,m.src,m.dst]),[
    ...prior.map(id=>[id,hand(seat),table]),...next.map(id=>[id,deck,hand(seat)]),
    ...prior.map(id=>[id,table,deck]),
  ]);
  g.turn.number++;
  unchanged(g,()=>hostCards(g,"openingRedraw",seat),/redraw/);
});

test("contest family draw takes topmost matches with a one-card waste fallback and no shuffle",()=>{
  const g=dealContest("surge"),seat=g.turn.seat,p=g.players[seat];
  g.turn.phase="prepare";
  g.contest.bonus=3;
  unchanged(g,()=>hostCards(g,"familyDraw",seat),/family draw/);
  g.contest.bonus=4;
  const trick=g.drawPile.find(id=>g.scenario.cards[id].family==="锦囊");
  const [one,two]=g.drawPile.filter(id=>g.scenario.cards[id].family==="基本");
  assert.ok(trick!==undefined&&two!==undefined);
  const rest=g.drawPile.filter(id=>![one,two,trick].includes(id));
  g.drawPile=[one,two];
  g.discardPile.push(...rest,trick);
  const rng=g.rng;
  hostCards(g,"familyDraw",seat);
  assert.deepEqual(p.hand.slice(-2),[two,trick]);
  assert.deepEqual(g.drawPile,[one]);
  assert.equal(g.rng,rng);
  assert.deepEqual(g.transfers.slice(-3).map(m=>[m.id,m.src,m.dst]),[
    [two,deck,hand(seat)],[trick,trash,deck],[trick,deck,hand(seat)],
  ]);
});

test("only a surviving enemy can receive the crossing reward and clearance cannot move the hand twice",()=>{
  const g=dealContest("crossing"),p=g.players[g.first],enemy=g.players.find(q=>q.team!==p.team);
  const ids=p.hand.slice(),start=g.transfers.length;
  unchanged(g,()=>hostCards(g,"deathReward",p.seat,enemy.seat),/death reward/);
  p.life="dead";p.hp=0;
  unchanged(g,()=>hostCards(g,"deathReward",p.seat,p.seat),/death reward/);
  hostCards(g,"deathReward",p.seat,enemy.seat);
  hostCards(g,"death",p.seat);
  assert.deepEqual(enemy.hand.slice(-ids.length),ids);
  assert.deepEqual(p.hand,[]);
  assert.deepEqual(g.transfers.slice(start).filter(m=>ids.includes(m.id)).map(m=>[m.id,m.src,m.dst]),
    ids.map(id=>[id,hand(p.seat),hand(enemy.seat)]));
});

test("blind samples spend exactly one roll even for a singleton and never spend a card",()=>{
  const g=initial(),p=g.players[2];
  for(const order of [["blindHand"],["sampleHand"],["sampleOwned"],["obtainable",1],["discardRandom"]])
    unchanged(g,()=>assert.equal(sampleCard(g,2,...order),undefined));
  unchanged(g,()=>blindHand(g,2),/Expired blind/);
  p.hand.push(g.drawPile.pop());
  for(const order of [["blindHand"],["sampleHand"],["sampleOwned"],["obtainable",1],["discardRandom"]]){
    const expected=structuredClone(g);
    expected.rng=(Math.imul(1664525,g.rng)+1013904223)>>>0;
    assert.equal(sampleCard(g,2,...order),p.hand[0]);
    assert.deepEqual(g,expected);
  }
  for(const order of [["blindHand",p.hand[0]],["sampleOwned",[0]],["discardRandom",()=>true],["obtainable"],["other"]])
    unchanged(g,()=>sampleCard(g,2,...order),/Invalid sample order/);
  unchanged(g,()=>sampleCard(g,2,"obtainable",52),/authority/);
  unchanged(g,()=>assert.equal(sampleCard(g,2,"obtainable",2),undefined));
  p.hand.push(p.hand[0]);
  unchanged(g,()=>sampleCard(g,2,"sampleHand"),/pool/);
  p.hand.pop();
  p.life="dead";
  unchanged(g,()=>assert.equal(sampleCard(g,2,"discardRandom"),undefined));
});

function sampleFixture(){
  const g=initial(),p=g.players[2];
  function remove(name){
    const i=g.drawPile.findIndex(id=>g.scenario.cards[id].name===name);
    assert.ok(i>=0,name);
    return g.drawPile.splice(i,1)[0];
  }
  p.hand.push(remove("桃"),remove("闪"));
  p.equipment.weapon=remove("青釭剑");
  p.equipment.armor=remove("八卦阵");
  const card=remove("乐不思蜀");
  p.delays.push({card,actor:2});
  return {g,p,card};
}

test("obtainable never checks a hand face and random payment checks each face in stable order",()=>{
  const {g,p}=sampleFixture();
  const ban=(id,point,name)=>({id,point,title:"禁止",bindTo:"actor",
    requireAll:name?[{isCard:{name}}]:[],replace:{fix:{n:0}}});
  g.rules=readPack(definePack([ban(501,"@canGain","桃"),ban(502,"@canGain","青釭剑"),
    ban(503,"@discardable","闪"),ban(504,"@discardable","八卦阵")]));
  const allowed=[...p.hand,p.equipment.armor];
  unchanged(g,()=>assert.deepEqual(obtainable(g,1,2),allowed));
  for(const [order,pool] of [
    [["sampleHand"],p.hand],[["obtainable",1],allowed],[["discardRandom"],[p.hand[0],p.equipment.weapon]],
    [["sampleOwned"],[...p.hand,...Object.values(p.equipment)]],
  ]){
    const seen=new Set();
    for(let i=0;i<48;i++){
      const next=(Math.imul(1664525,g.rng)+1013904223)>>>0;
      const card=sampleCard(g,2,...order);
      assert.equal(card,pool[Math.floor(next/4294967296*pool.length)]);
      assert.equal(g.rng,next);
      seen.add(card);
    }
    assert.deepEqual(seen,new Set(pool));
  }
  g.rules=readPack(definePack([ban(505,"@canGain"),ban(506,"@discardable")]));
  unchanged(g,()=>assert.equal(sampleCard(g,2,"obtainable",1),undefined));
  unchanged(g,()=>assert.equal(sampleCard(g,2,"discardRandom"),undefined));
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"判定区"),undefined));
});

test("a zone preview defers a hidden draw, takes a public singleton directly and samples a public tie",()=>{
  const {g,p,card}=sampleFixture();
  for(const zone of ["手牌区","装备区","判定区"])
    unchanged(g,()=>assert.equal(hasArea(g,1,2,zone),true));
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"手牌区"),null));
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"判定区"),card));
  const next=(Math.imul(1664525,g.rng)+1013904223)>>>0;
  assert.equal(sampleArea(g,1,2,"装备区"),Object.values(p.equipment)[Math.floor(next/4294967296*2)]);
  assert.equal(g.rng,next);
  delete p.equipment.armor;
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"装备区"),p.equipment.weapon));
  delete p.equipment.weapon;
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"装备区"),null));
  p.hand=[];
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"装备区"),card));
  unchanged(g,()=>sampleArea(g,1,2,"手牌"),/priority/);
  unchanged(g,()=>sampleArea(g,2,2,"手牌区"),/priority/);
  p.life="dying";
  unchanged(g,()=>assert.equal(hasArea(g,1,2,"手牌区"),false));
  unchanged(g,()=>assert.equal(sampleArea(g,1,2,"手牌区"),undefined));
});

test("a committed hidden discard rejects a forged opponent id and a self blind choice before drawing",()=>{
  const {g,p}=sampleFixture();
  const effect={kind:"control",actor:1,name:"弃置",target:2,card:p.hand[0]};
  unchanged(g,()=>resolveEffect(g,effect),/visibility/);
  unchanged(g,()=>resolveEffect(g,{...effect,actor:2,card:null}),/visibility/);
  const next=(Math.imul(1664525,g.rng)+1013904223)>>>0;
  resolveEffect(g,{...effect,card:null});
  assert.equal(g.rng,next);
  assert.deepEqual(g.stack.at(-1),atom.discard(2,p.hand[Math.floor(next/4294967296*p.hand.length)]));
});

test("duel debt binds its pair, retains the paid card and changes roles only after the last response",()=>{
  const g=initial();
  g.stack=[];
  for(const count of [1,2,3,4]){
    const active=["duel",1,2,count,["card",9,false]];
    assert.deepEqual(lowerIntent(active),{kind:"duel",source:1,target:2,card:9,invasion:false,needed:count});
    for(let left=count;left>0;left--){
      helped(g,{kind:"duel",source:1,actor:2,card:9,needed:left});
      assert.deepEqual(g.stack.pop(),left===1?
        {kind:"duel",source:2,target:1,needed:1,card:9}:
        {kind:"duel",source:1,target:2,needed:left-1,card:9});
    }
  }
  unchanged(g,()=>helped(g,{kind:"duel",source:1,actor:2,card:9,needed:1,invasion:true}));
  helped(g,{kind:"duel",source:1,actor:2});
  assert.deepEqual(g.stack.pop(),{kind:"duel",source:2,target:1,needed:1,card:undefined});
  const q=atom.duel(1,2,2,["reply",9]);
  for(const bad of [
    ["duel",1,2,2,["card",9,true]],["duel",1,1,1],["duel",1,2,0],["duel",1,2,5],
    ["duel",1,2,2,["card",9]],["duel",1,2,1,["reply",9,true]],["duel",1,2,1,{}],
    ["turnOver",1,0],["turnOver",1,2,"extra"],
  ])assert.throws(()=>lowerIntent(bad));
  for(const bad of [{needed:0},{needed:5},{invasion:true},{source:2},{card:g.scenario.cards.length}])
    unchanged(g,()=>resolveEffect(g,{...q,...bad}),/duel window/);
  g.players[2].life="dead";
  unchanged(g,()=>resolveEffect(g,q));
  unchanged(g,()=>resolveEffect(g,atom.turnOver(2,310)),/Expired orientation/);
});

test("host continuations carry the original hit, preserve provenance and offer exactly the remaining windows",()=>{
  const g=initial(),hit=atom.damage(1,2,1,"fire",true,["strike",5,[5,6],true,true]);
  const rows=[
    ["open",["host","redirect","enhance","prevent","replace"]],
    ["redirect",["host","enhance","prevent","replace"]],
    ["enhance",["host","prevent","replace"]],
    ["paid",["host","prevent","replace"]],
    ["prevent",["host","replace"]],
    ["accepted",["replace"]],
    ["replace",["host"]],
  ];
  for(const [stage,expected] of rows){
    const e=suspend.applyDamage(hit,stage);
    assert.equal(e.hit,hit);
    const active=damageWindow(g,e);
    assert.deepEqual(Object.keys(active).filter(key=>active[key]),expected);
    assert.deepEqual(damageWindow(g,structuredClone(e)),active);
  }
  const pending=suspend.applyDamage(hit,"paid");
  hit.damage++;
  assert.equal(pending.hit.damage,2);
  assert.equal(pending.after,"enhance");
  assert.deepEqual(suspend.afterDamage(hit,2,7,8,9),
    {kind:"afterDamage",actor:2,source:1,card:5,materials:[5,6],amount:2,hitSeq:7,counterSeq:8,injuryTicket:9});
  assert.throws(()=>suspend.afterDamage(hit,0));
  assert.throws(()=>suspend.applyDamage(hit,"unknown"));
  assert.throws(()=>suspend.applyDamage({...hit,materials:[1,1]},"open"));
  for(const bad of [{after:"error"},{after:"enhance",accepted:true},{accepted:2},
    {hit:{...hit,card:g.scenario.cards.length}},{hit:{...hit,target:g.players.length}}])
    unchanged(g,()=>resolveEffect(g,{...pending,...bad}),/checkpoint|card|authority/);
});

test("a rescue retry preserves the queue, a decline consumes its head, and a healed patient closes the window",()=>{
  const g=initial(),p=g.players[2],seats=[3,4,0,1,2];
  const e=suspend.rescue(1,2,seats);
  seats.reverse();
  unchanged(g,()=>assert.deepEqual(nextRescuer(g,e),{action:"closed"}));
  p.life="dying";p.hp=0;
  const q=nextRescuer(g,e);
  assert.deepEqual(q,{action:"offer",actor:3,rest:[4,0,1,2]});
  const retry=suspend.rescue(1,2,q.rest,q.actor);
  assert.deepEqual(retry,e);
  assert.deepEqual(nextRescuer(g,suspend.rescue(1,2,q.rest)),{action:"offer",actor:4,rest:[0,1,2]});
  assert.deepEqual(nextRescuer(g,suspend.rescue(1,2,[])),{action:"fall"});
  assert.deepEqual(suspend.distress(2,null),{kind:"distress",target:2,source:null});
  assert.throws(()=>suspend.rescue(1,2,[3,4],4),/list/);
  unchanged(g,()=>resolveEffect(g,{...e,seats:[2,3,2]}),/list/);
  unchanged(g,()=>resolveEffect(g,{...e,seats:[2,9]}),/authority/);
  p.life="alive";p.hp=1;
  unchanged(g,()=>resolveEffect(g,retry));
});

test("scheduled reveals, market claims and settlement recheck the actual zone before any public notice",()=>{
  const g=initial(),actor=2,card=g.drawPile.pop(),cause=g.drawPile[0];
  const show=suspend.show(actor,1,card,cause);
  g.players[1].hand.push(card);
  unchanged(g,()=>resolveEffect(g,show),/Expired revealed hand/);
  g.players[actor].hand.push(g.players[1].hand.pop());
  resolveEffect(g,show);
  assert.equal(g.events.at(-1).type,"reveal");
  assert.equal(g.events.at(-1).card,card);
  const id=g.drawPile.pop();
  processCard(g,id,deck);
  unchanged(g,()=>resolveEffect(g,suspend.market(actor,id)),/market alias/);
  g.market.push(id);
  resolveEffect(g,suspend.market(actor,id));
  unchanged(g,()=>resolveEffect(g,suspend.settle(id)));
  for(const name of ["settle","market","show","applyDamage","afterDamage","rescue","distress"]){
    assert.ok(!Object.hasOwn(atom,name));
    assert.throws(()=>lowerIntent([name,0,1,2]));
  }
  checkState(g);
});

test("a judgment only resumes its installed route, event cursor and original target",()=>{
  const g=initial();
  const {id}=judgmentPrograms.find(a=>a.judgmentRule==="paid");
  const paid={actor:1,source:2,program:id,reason:"paidJudgment"};
  const event=eventPrograms.find(a=>a.point==="beforeEvasion"&&a.blocks.some(b=>b.some(op=>op[0]==="judge")));
  const block=event.blocks.findIndex(b=>b.some(op=>op[0]==="judge"));
  const index=event.blocks[block].findIndex(op=>op[0]==="judge");
  const attack={kind:"attack",source:3,target:1,card:3,nature:"normal",damage:1};
  const cursor={id:event.id,block,index,actor:3,source:1,strike:attack};
  const evt={reason:"event",actor:3,cursor,source:1,attack:structuredClone(attack)};
  const reaction={reason:"reaction",actor:1,reaction:reactionPrograms.find(p=>p.on==="injuredPoint").id};
  const intercept={reason:"intercept",actor:1,intercept:{
    id:interceptPrograms.find(p=>p.timing==="replace").id,hit:atom.damage(1,2,1,"normal",false)}};
  const delay={reason:"delay",actor:1,use:{actor:3,target:1,judging:true,card:2}};
  const assist={kind:"assist",actor:0,checked:true,rest:[3,4],
    request:{kind:"evade",actor:1,source:3,card:3,nature:"normal",damage:1,attack}};
  const assisted={reason:"八卦阵",actor:0,assist};
  for(const judge of [evt,paid,reaction,intercept,delay,{reason:"八卦阵",actor:1,attack},assisted]){
    assert.deepEqual(suspend.judgeStart(judge),{kind:"judgeStart",judge});
    const saved=JSON.parse(JSON.stringify(judge));
    assert.deepEqual(suspend.replaceJudge(saved,14,[1,2]),{kind:"replaceJudge",judge:saved,revealed:14,seats:[1,2]});
  }
  for(const judge of [
    {...paid,program:id+1000},{...paid,source:undefined},{...paid,reaction:reaction.reaction},
    {...evt,actor:0},{...evt,source:0},{...evt,cursor:{...cursor,index:index+1}},
    {...evt,attack:{...attack,damage:2}},{...evt,cursor:{...cursor,block:-1}},
    {...reaction,reaction:id},{...intercept,actor:2},{...delay,actor:0},
    {...delay,use:{...delay.use,judging:false}},{...delay,source:2},
    {...assisted,attack},{...assisted,assist:{...assist,rest:[0]}},
    {...assisted,assist:{...assist,request:{...assist.request,card:2}}},
    {...assisted,assist:{...assist,checked:false}},{reason:"unknown",actor:1},
  ]){
    assert.throws(()=>suspend.judgeStart(judge));
    unchanged(g,()=>resolveEffect(g,{kind:"judgeStart",judge}),/Invalid/);
  }
  unchanged(g,()=>resolveEffect(g,suspend.judgeStart(intercept)),/judgement provenance/);
  unchanged(g,()=>resolveEffect(g,suspend.judgeStart(reaction)),/judgment reaction/);
  unchanged(g,()=>resolveEffect(g,suspend.judgeStart(paid)),/initial judgment/);
  const card=g.drawPile.at(-1);
  g.pendingJudgment={program:id,target:1,owner:2,card:0,paid:4};
  resolveEffect(g,suspend.judgeStart(paid));
  assert.equal(g.pendingJudgment.card,card+1);
  unchanged(g,()=>resolveEffect(g,suspend.judgeResult({...paid,source:0},card)),/judgment receipt/);
  unchanged(g,()=>resolveEffect(g,suspend.judgeResult(evt,card)),/judgment receipt/);
  unchanged(g,()=>resolveEffect(g,suspend.judgeResult(paid,g.drawPile.at(-1))),/judgment card/);
});

test("retrial passes a frozen clockwise suffix, replacing just the physical card",()=>{
  const g=createGame(laboratory(["司马懿","张角","吕布","马超"]),324);
  const judge={reason:"暴虐",actor:2},card=g.drawPile.at(-1);
  g.prompt=null;
  g.transfers=[];
  const before=structuredClone(g);
  resolveEffect(g,suspend.judgeStart(judge));
  const frame=g.stack.pop();
  assert.deepEqual(frame,suspend.replaceJudge(judge,card,[0,1,2,3]));
  const seats=frame.seats.slice();
  const stable=suspend.replaceJudge(judge,card,seats);
  seats.shift();
  assert.deepEqual(stable,frame);
  for(const seq of [[0,2,1],[0,2,2],[4]]){
    unchanged(g,()=>resolveEffect(g,{...frame,seats:seq}),/Invalid/);
  }
  resolveEffect(g,frame);
  const choices=g.prompt.options;
  const [pass]=choices.at(-1).steps;
  const [swap,next]=choices[0].steps;
  assert.deepEqual(pass,suspend.replaceJudge(judge,card,[1,2,3]));
  assert.deepEqual(next,suspend.replaceJudge(judge,swap.card,[1,2,3]));
  assert.deepEqual(swap,suspend.swapJudge(0,swap.card,card,swap.name,false));
  for(const corrupt of [{name:""},{old:swap.card},{obtain:1}]){
    unchanged(g,()=>resolveEffect(g,{...swap,...corrupt}),/Invalid retrial/);
  }
  assert.throws(()=>suspend.swapJudge(1,3,2,"answer",undefined,52),/Invalid retrial/);
  g.prompt=null;
  resolveEffect(g,swap);
  assert.ok(g.discardPile.includes(card));
  assert.ok(g.resolving.includes(swap.card));
  unchanged(g,()=>resolveEffect(g,pass),/judgment card/);
  resolveEffect(g,JSON.parse(JSON.stringify(next)));
  assert.equal(g.prompt.actor,1);
  const [take,rest]=g.prompt.options[0].steps;
  assert.equal(take.obtain,true);
  g.prompt=null;
  resolveEffect(g,take);
  assert.ok(g.players[1].hand.includes(swap.card));
  assert.ok(g.resolving.includes(take.card));
  assert.deepEqual(rest,suspend.replaceJudge(judge,take.card,[2,3]));
  for(let i=0;i<3;i++)resolveEffect(g,i===0?rest:g.stack.pop());
  assert.deepEqual(g.stack.at(-1),suspend.judgeResult(judge,take.card));
  unchanged(g,()=>resolveEffect(g,suspend.judgeReward(2,card)));
  checkPiles(before,g);
});
