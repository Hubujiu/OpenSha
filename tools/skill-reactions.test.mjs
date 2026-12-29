import {heroCatalog} from "../content/hero-catalog.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {bindReactions,compileReactions,reactionOperations} from "../engine/skill-dsl/reactions.ts";
import {reactionPrograms} from "../engine/skill-dsl/installed.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {admitCatalog,catalogSource} from "../engine/skill-dsl/catalog.ts";
import {skillReactions} from "../content/skill-reactions.ts";
import {familyFlag,originalSet,mirrorEvent,restricted,canResolve,distinctStep} from "../engine/skill-dsl/reaction-book.ts";
import {reactionMatches} from "../engine/atomic/reaction-check.ts";
import {blockedMaterial,runReaction} from "../engine/atomic/reactions.ts";
import {command,project} from "../engine/kernel.ts";
import {encode,perspective,restore,submit} from "../engine/index.ts";
import {thirdAt,decideThird} from "../tests/h3-third.ts";

test("only typed triggers, closed choices and owner-local links are admitted",()=>{
  assert.deepEqual(bindReactions(structuredClone(skillReactions)),reactionPrograms);
  for(const a of reactionPrograms){
    assert(Object.isFrozen(a));
    for(const name of reactionOperations(a))assert(atomicCapabilities.some(op=>op.operation===name),name);
    const source=JSON.parse(catalogSource);
    const skill=source.heroes.flatMap(h=>h.skills).find(s=>s.key===a.key);
    const p=skill.programs.find(x=>x.kind==="reaction").data;
    if(p.on==="freshSuit")p.cases[0][3][2]++;
    else if(p.on==="opening")p.cues[0]="foreign";
    else if(p.on==="injuredPoint")p.red[2][3][1]++;
    else if(p.on==="targeted")p.match[2]++;
    else p.title="替换";
    assert.doesNotThrow(()=>compileReactions([p]));
    assert.throws(()=>admitCatalog(JSON.stringify(source)),/altered version/);
  }
  assert.throws(()=>bindReactions([skillReactions[2]]),/unbound seat/);
  for(const mutate of [
    a=>a[0].key=a[1].key,a=>a[0].id=a[1].id,a=>a[0].release="start",a=>a[0].record[0]="all",
    a=>a[0].record[3]="turn",a=>a[0].cases[1][0]=2,a=>a[0].cases[0][0]=0,a=>a[0].cases[2][0]=5,
    a=>a[0].cases[0][3][2]=0,a=>a[0].cases[1][3][2]="inspect",a=>a[0].cases[2][3][1]="self",
    a=>a[0].cases[0][3].push(["linked",3,"boost"]),a=>a[0].cases[0].push("extra"),
    a=>a[1].watch[1]="declared",a=>a[1].watch[4]="again",a=>a[1].select[1]="self",a=>a[1].cues[0]="",
    a=>a[2].after="before",a=>a[2].check[1]="initial",a=>a[2].red[2][3][1]=0,a=>a[2].red[2][3][2]="@",
    a=>a[2].black[2][0]="draw",a=>a[2].check.push("raw"),a=>a[3].match[2]=1,a=>a[3].match[1]="remaining",
    a=>a[3].body.reverse(),a=>a[3].body[0][1]="all",a=>a[3].body[2][2]=1.5,a=>a[4].restrict[0]="target",
    a=>a[4].select[1]="delay",a=>a[4].restrict[1]="equipment",a=>a[4].restrict[5]="game",
    a=>a[4].host="native",a=>a[4].select[0]=()=>true,
  ]){
    const data=structuredClone(skillReactions);mutate(data);
    assert.throws(()=>compileReactions(data),/Invalid skill DSL/,String(mutate));
  }
});

test("a printed category applies to hand materials of just the named seat and turn",()=>{
  const a=reactionPrograms.find(x=>x.on==="injured");
  const flags=[familyFlag(a,8,2,"equipment"),familyFlag(a,8,2,"trick")];
  const g=thirdAt(a.versionKey,0,5).state;
  const gear=g.scenario.cards.findIndex(c=>c.family==="装备"),delay=g.scenario.cards.findIndex(c=>c.family==="延时");
  const board=structuredClone(g.players[2]);
  const game={...g,players:[...g.players],turn:{...g.turn,number:8,flags}};
  game.players[2]=board;
  board.hand=[gear,delay];
  assert(blockedMaterial(game,2,gear));
  assert(blockedMaterial(game,2,delay));
  assert(!restricted(flags,8,2,0));
  assert(!restricted(flags,9,2,3));
  assert(!restricted(flags,8,1,1));
  board.hand=[delay];board.equipment={weapon:gear};
  assert(!blockedMaterial(game,2,gear));
  game.turn.number++;
  assert(!blockedMaterial(game,2,delay));
});

test("original targets, one material and event budgets use exact identities",()=>{
  assert(!originalSet([2,2],2,2));
  assert(!originalSet([1,3],2,2));
  assert(originalSet([1,2,1],2,2));
  assert(!distinctStep(["♣"],"♣",1,false));
  assert(!distinctStep(["♣"],"♦",2,false));
  assert(!distinctStep(["♣"],"♦",1,true));
  assert(distinctStep(["♣"],"♦",1,false));
  assert(mirrorEvent(2,1,1,false));
  assert(!mirrorEvent(2,1,1,true));
  assert(!mirrorEvent(2,1,2,false));
  assert(!canResolve(2,2,false));
  assert(canResolve(2,1,false));
  assert(!canResolve(2,1,true));
});

test("the linked seat is mandatory, durable and never rebound to an alternative",()=>{
  const key="msgs-3956-classic",m=thirdAt(key,1,5,1);
  const a=decideThird(m.state,key,1),t=submit(m,a),s=project(m.state),next=project(t.state);
  assert.equal(s.pilot.reaction.stage,"bind");
  assert.equal(s.count,4);
  assert(reactionMatches(s,next,command(a)));
  assert(!reactionMatches(s,next,{...command(a),choice:1}));
  assert.deepEqual(restore(m.state.scenario,encode(t)).state.relations,t.state.relations);
  const stale=m.state.prompt.options[0].steps[0];
  assert.throws(()=>runReaction(structuredClone(t.state),stale),/Invalid linked/);
  const forged=structuredClone(next);
  forged.pilot.relations[0].target=s.actor;
  assert(!reactionMatches(s,forged,command(a)));
});

test("final judgement keeps other hands opaque, and a consumed damage point cannot be replayed",()=>{
  const key="msgs-3956-classic",m=thirdAt(key,1,11,1);
  const stale=m.state.prompt.options[0].steps[0],next=submit(m,decideThird(m.state,key,1));
  assert.throws(()=>runReaction(structuredClone(next.state),stale),/Expired judgement/);
  const forged=structuredClone(stale);
  forged.event.amount++;
  assert.throws(()=>runReaction(structuredClone(m.state),forged),/Expired judgement/);
  const t=thirdAt(key,1,13,1).state,w=project(t).pilot.reaction;
  assert.equal(w.stage,"resolve");assert.equal(w.index,1);
  assert.deepEqual(perspective(t,(t.prompt.actor+1)%5).prompt.options,[]);
  for(const [seat,code] of w.menu){
    if(seat!==t.prompt.actor+1&&code)assert(!t.players[seat-1].hand.includes(code-1));
  }
});

test("先辅 keeps the bound damage and healing reactions while 筹策 is suppressed",()=>{
  const general=heroCatalog.find(h=>h.versionKey==="msgs-3956-classic").general;
  const [,,judge]=general.skills;
  for(const cause of [{pressure:true},{mountedSilence:true}])for(const type of ["damage","heal"]){
    const owner={seat:0,general,hp:2,maxHp:3,life:"alive",...cause};
    assert.deepEqual(publicSkills(owner),["msgs-3956-classic/sk-3963"]);
    assert(!publicSkills(owner).includes(judge));
    const target={type,actor:1,amount:2,turn:4,seq:9,source:null};
    const self={...target,type:"damage",actor:0,seq:10};
    const g={scenario:{identity:{}},result:null,turn:{number:4,flags:[]},players:[owner],
      sequence:10,events:[target,self],stack:[],relations:[{id:1200002,actor:0,target:1}],prompt:null};
    const copy={kind:"reaction",id:1200002,actor:0,stage:"mirror",event:target};
    runReaction(g,copy);runReaction(g,copy);
    assert.equal(g.stack.length,1);
    const e=g.stack[0];
    assert.deepEqual([e.kind,e.actor??e.target,e.amount??e.damage],[type,0,2]);
    assert.equal(g.events.at(-1).origin.skillId,"sk-3963");
    runReaction(g,{kind:"reaction",id:1200003,actor:0,stage:"point",event:self});
    assert.equal(g.prompt,null);
    assert.equal(g.stack.length,1);
    owner.silenced=true;
    g.turn.flags=[];
    runReaction(g,copy);
    assert.equal(g.stack.length,1);
  }
});
