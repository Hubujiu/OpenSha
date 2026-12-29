import assert from "node:assert/strict";
import test from "node:test";
import {identity} from "../standard/identity.ts";
import {createGame} from "../engine/game.ts";
import {checkState} from "../engine/invariants.ts";
import {resolveEffect} from "../engine/effects.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {deck,table,hand,gear,trash,processCard} from "../engine/movement.ts";
import {readPack} from "../engine/ruleset/pack.ts";
import {snapshot} from "../engine/ruleset/core.ts";
import {atom,atomicContract} from "../engine/atomic/commands.ts";
import {authorizeAtom} from "../engine/atomic/access.ts";
import {applyGift,claimProcessing,discardOwned,debitOwned,recoverDiscard,enqueueTurn,writeRuleMark} from "../engine/atomic/apply.ts";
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
    [["damage",null,2,3,"fire",true],"damage",
      {kind:"damage",source:null,target:2,damage:3,nature:"fire",spread:true}],
    [["loseHp",2,3],"loseHp",{kind:"loseHp",target:2,amount:3}],
    [["loseMaxHp",2,3],"loseMaxHp",{kind:"loseMaxHp",target:2,amount:3}],
    [["extraTurn",2],"extraTurn",{kind:"extraTurn",target:2}],
    [["discard",2,3],"payCards",{kind:"discard",actor:2,card:3}],
    [["claim",2,3],"claim",{kind:"gain",actor:2,card:3}],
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
