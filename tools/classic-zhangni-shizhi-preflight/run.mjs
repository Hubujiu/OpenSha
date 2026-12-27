import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {pilotIdentity,pilotKeys} from "../../standard/hero-pilot.ts";
import {pilotRoster} from "../../engine/generated.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {classicZhangHero,classicShizhiKey,classicShizhiRow,classicShizhiScope} from "../../engine/abilities/classic-zhangni-shizhi.ts";
import {newMatch,submit,restore,encode,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {authorize,command,project} from "../../engine/kernel.ts";
import {pilotSpeech,approvedPilotVoices} from "../../ui/hero-voice.ts";
import {hand,table} from "../../engine/movement.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const base=identity(5),hero={...classicZhangHero,skills:[...classicShizhiRow.skills]};
const scenario=sealScenario({...base,id:classicShizhiScope,identity:{roles:base.identity.roles,generals:[...base.identity.generals.slice(0,14),hero]}});
const key=classicZhangHero.versionKey,skill="sk-3371",found=new Set(),required=["play","duel","hp-one-no-evade","above-one-evade","damage-no-heal"];let invalid=0,cold=0,realMoves=0,complete=0;
assert.equal(pilotKeys.length,50);assert.equal(pilotRoster.length,50);assert.ok(!pilotKeys.includes(key));assert.throws(()=>pilotIdentity(5,key));
assert.throws(()=>newMatch(sealScenario({...scenario,id:"wrong-classic-scope"}),0),/classic Shizhi/);
assert.throws(()=>newMatch(sealScenario({...scenario,identity:{...scenario.identity,generals:[...scenario.identity.generals.slice(0,14),{...hero,skills:[...hero.skills,key+"/sk-3370"]}]}}),0),/mismatched identity/);
assert.equal(approvedPilotVoices.length,0);
function bad(m,a){const before=encode(m);assert.equal(trySubmit(m,a).accepted,false);assert.equal(encode(m),before);invalid++;}
function restored(m){assert.deepEqual(restore(scenario,encode(m)).state,m.state);cold++;}
function publish(before,next,action,owner,kind){
 const p=before.state.players[owner],g=before.state;
 const events=next.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.skillId===skill);
 const actual=next.state.events.find(e=>e.seq>g.sequence&&e.type===(action.type==="play"?"play":"respond")&&e.actor===owner&&e.card===action.card&&e.as==="杀");
 assert.ok(actual);assert.equal(events.length,1);assert.deepEqual(events[0].origin,{versionKey:key,skillId:skill,sourceId:"printed",branchId:"base"});
 const move=next.state.transfers.filter(x=>x.id===action.card&&x.src===hand(owner)&&x.dst===table);assert.equal(move.length,1);assert.ok(!next.state.players[owner].hand.includes(action.card));
 const q=pilotSpeech();q.reset("classic-shizhi-test",g.sequence);
 const v=perspective(next.state,(owner+1)%5),route=q.observe(v,g.sequence);
 assert.deepEqual(route.filter(r=>r.seq===events[0].seq),[{seq:events[0].seq,address:{kind:"skill",...events[0].origin},available:false}]);assert.equal(q.take(),undefined);assert.deepEqual(q.observe(v,g.sequence),[]);
 restored(next);q.reset("restored",next.state.sequence);assert.deepEqual(q.observe(perspective(restore(scenario,encode(next)).state,(owner+1)%5),next.state.sequence),[]);
 assert.ok(!next.state.events.some(e=>e.seq>g.sequence&&e.type==="heal"&&e.actor===owner));
 const first=!found.has(kind);found.add(kind);if(first)console.log(JSON.stringify({seed:g.seed,kind,scope:kind==="held-qinglong-launch"?"unreviewed-weapon-followup":"ordinary",step:next.state.revision,owner,card:action.card,sourceFace:g.scenario.cards[action.card].name,hp:p.hp,target:action.target??null,payment:move[0],publicSeq:events[0].seq,address:events[0].origin,prefixSha:hash(encode(before)),resultSha:hash(encode(next)),actualAudio:false}));
}
for(let seed=0;seed<100&&(!required.every(x=>found.has(x))||!found.has("invasion")||!found.has("spear"));seed++){
 let m=newMatch(scenario,seed),owner,pending,observed=false;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(x=>x.versionKey===key);
  if(i>=0)owner=q.actor;
  m=submit(m,i>=0?v.actions[i]:chooseBotAction(v));
 }
 assert.ok(owner!==undefined);
 for(let n=0;n<700&&!m.state.result;n++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),p=g.players[owner],actions=legalActions(g),flash=id=>g.scenario.cards[id]?.name==="闪";
  const single=actions.find(a=>(a.type==="play"||a.type==="respond")&&!a.materials&&a.as==="杀"&&flash(a.card));
  const spear=actions.find(a=>(a.type==="play"||a.type==="respond")&&a.materials?.length===2&&a.materials.some(flash)&&a.as==="杀");
  let a;
  if(pending&&q.kind==="evade"&&q.actor===pending.target)a=actions.find(a=>a.type==="pass");
  if(!a&&q.actor===owner&&p.hp===1){
   if(q.kind==="evade"&&p.hand.some(flash)){
    assert.ok(!actions.some(a=>a.type==="respond"&&flash(a.card)&&!a.materials));
    if(!found.has("hp-one-no-evade")){const card=p.hand.find(flash);bad(m,{type:"respond",card,actor:owner,at:g.revision});found.add("hp-one-no-evade");observed=true;console.log(JSON.stringify({seed,kind:"hp-one-no-evade",step:g.revision,owner,card,hp:1,prefixSha:hash(encode(m))}));}
   }
   if(["play","duel"].includes(q.kind)){
    const kind=q.kind==="play"?"play":q.invasion?"invasion":"duel";
    if(single&&(!found.has(kind)||kind==="play"&&!found.has("damage-no-heal")))a=single;
    else if(spear&&!found.has("spear"))a=spear;
   }
   if(["borrow","assist"].includes(q.kind)&&single)a??=actions.find(x=>x.type==="pass");
  }
  if(!a&&q.actor===owner&&p.hp>1&&q.kind==="evade"){
   const real=actions.find(x=>x.type==="respond"&&!x.as&&!x.materials&&flash(x.card));
   assert.ok(!actions.some(x=>x.type==="respond"&&x.as==="杀"&&flash(x.card)&&!x.materials));
   if(real&&!found.has("above-one-evade"))a=real;
   else if(p.hp>1)a=actions.find(x=>x.type==="pass");
  }
  if(!a&&q.actor!==owner&&q.kind==="play"&&p.hp===1&&p.hand.some(flash)){
   a=actions.find(x=>x.type==="play"&&x.target===owner&&g.scenario.cards[x.card].name==="决斗"&&!found.has("duel"))??
     actions.find(x=>x.type==="play"&&g.scenario.cards[x.card].name==="南蛮入侵"&&!found.has("invasion"))??
     actions.find(x=>x.type==="play"&&x.target===owner&&!x.extra?.length&&(x.as??g.scenario.cards[x.card].name)==="杀"&&!found.has("hp-one-no-evade"));
  }
  a??=chooseBotAction(v);
  const forced=q.actor===owner&&p.hp===1&&(a.type==="play"||a.type==="respond")&&!a.materials&&flash(a.card)&&a.as==="杀";
  const multi=q.actor===owner&&p.hp===1&&(a.type==="play"||a.type==="respond")&&a.materials?.length===2&&a.materials.some(flash)&&a.as==="杀";
  const normal=q.actor===owner&&p.hp>1&&q.kind==="evade"&&a.type==="respond"&&!a.as&&!a.materials&&flash(a.card);
  if(forced){
   const f=project(g),c=command(a);authorize(f,c);
   const healed=structuredClone(f);healed.people[owner].hp=2;assert.throws(()=>authorize(healed,c),/card or skill/);
   const wrong=structuredClone(f);wrong.people[owner].general="许褚";assert.throws(()=>authorize(wrong,c),/card or skill/);
   assert.throws(()=>authorize(f,{...c,name:""}),/card or skill/);
   bad(m,{...a,as:undefined});bad(m,{...a,actor:(owner+1)%5});bad(m,{...a,at:a.at-1});
  }
  const chosenLaunch=q.kind==="pick"&&q.title==="青龙偃月刀"&&q.options[a.index]?.steps[0]?.kind==="launch"?q.options[a.index].steps[0].use:undefined;
  const special=chosenLaunch&&chosenLaunch.actor===owner&&p.hp===1&&flash(chosenLaunch.card)&&chosenLaunch.as==="杀"&&!chosenLaunch.materials;
  if(special&&!found.has("held-qinglong-launch")){
   const reject=q.options.findIndex(o=>!o.steps.some(x=>x.kind==="launch"));assert.ok(reject>=0);const decline=submit(m,actions.find(x=>x.type==="choose"&&x.index===reject));
   assert.ok(!decline.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.skillId===skill));
   assert.ok(decline.state.players[owner].hand.includes(chosenLaunch.card));restored(decline);
  }
  const next=submit(m,a);checkState(next.state);
  if(q.actor!==owner&&p.hp===1&&p.hand.some(flash)&&a.type==="play"&&a.target===owner&&!a.extra?.length&&(a.as??g.scenario.cards[a.card].name)==="杀"&&!found.has("hp-one-no-evade")){
   const hit=next.state.events.find(e=>e.seq>g.sequence&&e.type==="damage"&&e.actor===owner&&e.source===a.actor&&e.nature==="normal");
   if(hit){assert.ok(!(next.state.prompt?.kind==="evade"&&next.state.prompt.actor===owner));assert.ok(!next.state.events.some(e=>e.seq>g.sequence&&e.type==="respond"&&e.actor===owner&&flash(e.card)));const card=p.hand.find(flash);bad(next,{type:"respond",card,actor:owner,at:next.state.revision});found.add("hp-one-no-evade");observed=true;console.log(JSON.stringify({seed,kind:"hp-one-no-evade",step:next.state.revision,owner,card,hp:1,actualHit:hit,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
  }
  if(forced){
   const kind=a.type==="play"?"play":q.kind==="duel"?(q.invasion?"invasion":"duel"):"special-response-not-accepted";
   assert.ok(kind!=="special-response-not-accepted","unscoped special response");
   publish(m,next,a,owner,kind);bad(next,a);observed=true;
   if(kind==="play"&&a.target!==null&&!found.has("damage-no-heal"))pending={target:a.target,owner,seq:g.sequence};
  }else if(special){
   publish(m,next,{type:"play",card:chosenLaunch.card,as:"杀",target:chosenLaunch.target},owner,"held-qinglong-launch");observed=true;
  }else{
   const extra=next.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.skillId===skill);
   if(extra.length)console.log(JSON.stringify({unexpected:true,seed,rev:g.revision,owner,actor:q.actor,prompt:q.kind,title:q.kind==="pick"?q.title:null,actionType:a.type,choice:a.index??null,kindOfChosen:q.kind==="pick"?q.options[a.index]?.steps.map(x=>x.kind):null,publicEvents:next.state.events.filter(e=>e.seq>g.sequence&&["skill","play","respond","damage"].includes(e.type)),moves:next.state.transfers}));
   assert.ok(!extra.length,"false single-card skill cue");
   if(multi&&!found.has("spear")){assert.ok(a.materials.every(id=>!next.state.players[owner].hand.includes(id)));found.add("spear");restored(next);observed=true;console.log(JSON.stringify({seed,kind:"spear",step:next.state.revision,owner,cost:a.materials,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
   if(normal&&!found.has("above-one-evade")){assert.ok(!next.state.players[owner].hand.includes(a.card));found.add("above-one-evade");restored(next);observed=true;console.log(JSON.stringify({seed,kind:"above-one-evade",step:next.state.revision,owner,card:a.card,hp:p.hp,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
  }
  if(pending){
   const d=next.state.events.find(e=>e.seq>pending.seq&&e.type==="damage"&&e.source===owner&&e.actor===pending.target&&e.nature==="normal");
   if(d&&next.state.players[owner].life==="alive"){assert.equal(next.state.players[owner].hp,1);assert.ok(!next.state.events.some(e=>e.seq>pending.seq&&e.type==="heal"&&e.actor===owner));found.add("damage-no-heal");observed=true;console.log(JSON.stringify({seed,kind:"damage-no-heal",step:next.state.revision,owner,damage:d,ownerHp:next.state.players[owner].hp,resultSha:hash(encode(next))}));pending=undefined;}
   else if(next.state.prompt?.kind==="play")pending=undefined;
  }
  m=next;
 }
 if(observed&&m.state.result){complete++;realMoves+=m.state.revision;restored(m);console.log(JSON.stringify({seed,terminal:true,moves:m.state.revision,result:m.state.result,saveSha:hash(encode(m))}));}
 }
console.log(JSON.stringify({scope:scenario.id,found:[...found],requiredMissing:required.filter(x=>!found.has(x)),optionalMissing:["invasion","spear"].filter(x=>!found.has(x)),invalid,cold,complete,realMoves,actualAudio:false,registered:false}));
assert.ok(required.every(x=>found.has(x)));
