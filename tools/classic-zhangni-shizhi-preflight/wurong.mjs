import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {identity} from "../../standard/identity.ts";
import {pilotKeys,pilotIdentity} from "../../standard/hero-pilot.ts";
import {pilotRoster} from "../../engine/generated.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {classicZhangHero,classicWurongRow,classicWurongScope,classicWurongKey,classicShizhiKey,classicShizhiScope,classicShizhiRow} from "../../engine/abilities/classic-zhangni-shizhi.ts";
import {classicRongFace} from "../../engine/abilities/classic-zhangni-wurong.ts";
import {newMatch,submit,trySubmit,encode,restore} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions,checkState} from "../../engine/index.ts";
import {authorize,command,project} from "../../engine/kernel.ts";
import {pilotSpeech,approvedPilotVoices} from "../../ui/hero-voice.ts";
import {hand,trash,gear,delay} from "../../engine/movement.ts";
const H=x=>createHash("sha256").update(encode(x)).digest("hex");
const base=identity(5),hero={...classicZhangHero,skills:[...classicWurongRow.skills]},key=classicZhangHero.versionKey,skill="sk-3370";
const scenario=sealScenario({...base,id:classicWurongScope,identity:{roles:base.identity.roles,generals:[...base.identity.generals.slice(0,14),hero]}});
assert.equal(pilotKeys.length,50);assert.equal(pilotRoster.length,50);assert.ok(!pilotKeys.includes(key));assert.throws(()=>pilotIdentity(5,key));
assert.equal(approvedPilotVoices.length,0);
const found=new Map(),need=["damage","take-hand","take-equipment","take-delay","slash-flash-none","other-other-none","shizhi-reveal"],required=need.filter(x=>x!=="take-delay");
let invalid=0,cold=0,terminal=0,steps=0,cancels=0,privacy=0;
const slash=x=>["杀","火杀","雷杀"].includes(x);
function bad(m,a){const before=encode(m);assert.equal(trySubmit(m,a).accepted,false);assert.equal(encode(m),before);invalid++;}
function restored(m){const n=restore(scenario,encode(m));assert.deepEqual(n.state,m.state);cold++;return n}
const act=(m,index)=>{const q=m.state.prompt;assert.equal(q.kind,"pick");return legalActions(m.state).find(x=>x.type==="choose"&&x.index===index)};
function choose(m,index){const a=act(m,index);assert.ok(a);const n=submit(m,a);checkState(n.state);return n;}
function skillEvents(g,after){return after.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.skillId===skill)}
function silent(g,n){assert.deepEqual(n.players.map(p=>p.hand),g.players.map(p=>p.hand));assert.deepEqual(n.players.map(p=>p.hp),g.players.map(p=>p.hp));assert.equal(n.events.length,g.events.length);assert.equal(n.sequence,g.sequence);assert.deepEqual(n.transfers,[]);assert.ok(!n.turn.flags.includes(classicWurongKey));}
function present(m){const g=m.state;for(let i=0;i<5;i++){const v=perspective(g,i);assert.ok(!v.prompt.options.some(o=>"steps" in o));if(i!==g.prompt.actor){assert.deepEqual(v.prompt.options,[]);assert.deepEqual(v.actions,[]);}}}
function menuIndex(m,card){return m.state.prompt.options.findIndex(x=>x.card===card)}
function classify(g,owner,target,a,b){
 const x=classicRongFace(g,g.players[owner],a),y=classicRongFace(g,g.players[target],b);
 return slash(x)?(y==="闪"?"slash-flash-none":"damage"):(y==="闪"?"take":"other-other-none");
}
function record(start,owner,target,a,b,branch,zone,extra){
 const g=start.state,q=g.prompt,activation=legalActions(g).find(x=>x.type==="activate"&&x.name===classicWurongKey);
 assert.ok(activation);authorize(project(g),command(activation));
 const t=submit(start,activation),idx=t.state.prompt.options.findIndex(x=>x.target===target);
 assert.ok(idx>=0);silent(g,t.state);present(t);restored(t);
 if(!cancels){
   const cancel=choose(t,t.state.prompt.options.length-1);silent(t.state,cancel.state);restored(cancel);
   assert.ok(legalActions(cancel.state).some(x=>x.type==="activate"&&x.name===classicWurongKey));cancels++;
 }
 const u=choose(t,idx);silent(t.state,u.state);present(u);restored(u);
 if(cancels===1){
  const cancel=choose(u,u.state.prompt.options.length-1);silent(u.state,cancel.state);restored(cancel);cancels++;
 }
 const first=menuIndex(u,a);assert.ok(first>=0);const secret=choose(u,first),sealed=secret.state;
 silent(u.state,sealed);present(secret);restored(secret);
 const alternative=u.state.players[owner].hand.find(id=>id!==a);
 if(alternative!==undefined){
  const alternate=choose(u,menuIndex(u,alternative));
  assert.deepEqual(perspective(alternate.state,target),perspective(sealed,target));privacy++;
 }
 const peer=menuIndex(secret,b);assert.ok(peer>=0);const cmd=act(secret,peer);bad(secret,{...cmd,actor:owner});bad(secret,{...cmd,at:cmd.at-1});bad(secret,{...cmd,index:sealed.prompt.options.length}); 
 let n=choose(secret,peer),after=n.state;restored(n);
 const events=after.events.filter(e=>e.seq>sealed.sequence),reveals=events.filter(e=>e.type==="reveal");
 const cues=skillEvents(sealed,after);
 assert.equal(cues.length,1);assert.deepEqual(cues[0].origin,{versionKey:key,skillId:skill,sourceId:"printed",branchId:"base"});
 assert.deepEqual(reveals.slice(0,2).map(e=>[e.actor,e.card]),[[owner,a],[target,b]]);
 assert.equal(reveals[0].seq,cues[0].seq+1);assert.equal(reveals[1].seq,reveals[0].seq+1);
 assert.ok(after.turn.flags.includes(classicWurongKey));assert.ok(after.players[target].hand.includes(b));
 const route=pilotSpeech();route.reset("classic-rong",sealed.sequence);const routes=route.observe(perspective(after,(target+1)%5),sealed.sequence);
 assert.equal(routes.filter(r=>r.seq===cues[0].seq).length,1);assert.equal(route.take(),undefined);
 assert.deepEqual(route.observe(perspective(after,(target+1)%5),sealed.sequence),[]);
 route.reset("restored",after.sequence);assert.deepEqual(route.observe(perspective(restore(scenario,encode(n)).state,(target+1)%5),after.sequence),[]);
 const effective=[classicRongFace(g,g.players[owner],a),classicRongFace(g,g.players[target],b)];
 const pay=after.transfers.filter(x=>x.id===a&&x.src===hand(owner)&&x.dst===trash);
 let outcome={kind:branch,damage:null,gain:null};
 if(branch==="damage"){
  assert.equal(pay.length,1);assert.ok(!after.players[owner].hand.includes(a));
  const discard=events.find(e=>e.type==="discard"&&e.actor===owner&&e.card===a),hit=events.find(e=>e.type==="damage"&&e.source===owner&&e.actor===target&&e.nature==="normal");
  if(!hit){return null;} // Other legal damage reactions are not credited by this limited trial.
  assert.ok(discard&&discard.seq>reveals[1].seq&&hit.seq>discard.seq);assert.equal(hit.amount,1);outcome.damage=hit;
 } else if(branch.startsWith("take")){
  assert.equal(pay.length,1);assert.ok(!after.players[owner].hand.includes(a));
  if(after.prompt?.kind!=="pick"||after.prompt.actor!==owner||after.prompt.title!=="怃戎 · 获得一张牌")return null;
  present(n);const opt=zone==="hand"?after.prompt.options.findIndex(o=>o.steps[0]?.kind==="take"&&o.steps[0].card===null):after.prompt.options.findIndex(o=>o.steps[0]?.kind==="take"&&o.steps[0].card===extra);
  if(opt<0)return null;const gain=choose(n,opt),moved=gain.state.transfers.filter(x=>x.src===(zone==="hand"?hand(target):zone==="equipment"?gear(target):delay(target))&&x.dst===hand(owner));
  assert.equal(moved.length,1);assert.ok(gain.state.players[owner].hand.includes(moved[0].id));if(zone!=="hand")assert.equal(moved[0].id,extra);
  const ev=gain.state.events.find(e=>e.seq>after.sequence&&e.type==="take"&&e.actor===owner&&e.target===target&&e.obtain);
  assert.ok(ev);if(zone==="hand")assert.equal(ev.card,null);outcome.gain={event:ev,move:moved[0]};restored(gain);n=gain;
 } else {assert.equal(pay.length,0);assert.ok(after.players[owner].hand.includes(a));assert.deepEqual(after.players.map(t=>t.hp),g.players.map(t=>t.hp));}
 if(n.state.prompt?.kind==="play"&&n.state.prompt.actor===owner){assert.ok(!legalActions(n.state).some(x=>x.type==="activate"&&x.name===classicWurongKey));bad(n,{type:"activate",name:classicWurongKey,actor:owner,at:n.state.revision});}
 const row={seed:g.seed,owner,target,branch,weaponHold:false,revision:g.revision,ownerHp:g.players[owner].hp,physical:[a,b],effective,paid:pay,publicSeq:cues[0].seq,reveals:reveals.slice(0,2),outcome,prefixSha:H(start),sealedSha:H(secret),revealSha:H(choose(secret,peer)),resultSha:H(n)};
 const label=branch;
 found.set(label,row);if(g.players[owner].hp===1&&g.scenario.cards[a].name==="闪"&&branch==="damage"){assert.equal(effective[0],"杀");assert.equal(reveals[0].as,"杀");found.set("shizhi-reveal",row);}
 console.log(JSON.stringify(row));return n;
}
for(let seed=0;seed<160&&!need.every(k=>found.has(k));seed++){
 let m=newMatch(scenario,seed),owner,observed=false;
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(x=>x.versionKey===key);
  if(i>=0)owner=q.actor;m=submit(m,i>=0?v.actions[i]:chooseBotAction(v));
 }
 assert.ok(owner!==undefined);
 for(let n=0;n<700&&!m.state.result;n++){
  const g=m.state,q=g.prompt,acts=legalActions(g);let next;
  if(q.kind==="play"&&q.actor===owner&&acts.some(x=>x.type==="activate"&&x.name===classicWurongKey)){
   outer:for(const t of g.players.filter(t=>t.seat!==owner&&t.life==="alive"&&t.hp>1&&t.hand.length)){
    for(const a of g.players[owner].hand)for(const b of t.hand){
      const branch=classify(g,owner,t.seat,a,b),shizhi=!found.has("shizhi-reveal")&&g.players[owner].hp===1&&g.scenario.cards[a].name==="闪"&&branch==="damage";
      const zones=branch==="take"?[...(Object.values(t.equipment).length&&!found.has("take-equipment")?[["equipment",Object.values(t.equipment)[0]]]:[]),...(t.delays.length&&!found.has("take-delay")?[["delay",t.delays[0].card]]:[]),...(!found.has("take-hand")?[["hand",null]]:[])]:[];
      if(branch!=="take"&&(!found.has(branch)||shizhi)){next=record(m,owner,t.seat,a,b,branch);if(next){observed=true;break outer;} }
      if(branch==="take"&&zones.length){const [zone,extra]=zones[0];next=record(m,owner,t.seat,a,b,"take-"+zone,zone,extra);if(next){observed=true;break outer;}}
    }
   }
  }
  if(next){m=next;continue}
  const v=perspective(g,q.actor),chosen=chooseBotAction(v);
  const action=chosen.type==="activate"&&chosen.name===classicWurongKey?chooseBotAction({...v,actions:v.actions.filter(a=>!(a.type==="activate"&&a.name===classicWurongKey))}):chosen;
  assert.ok(action);m=submit(m,action);checkState(m.state);
 }
 if(observed&&m.state.result){terminal++;steps+=m.state.revision;restored(m);console.log(JSON.stringify({seed,terminal:true,moves:m.state.revision,saveSha:H(m)}))}
}
console.log(JSON.stringify({scope:scenario.id,found:[...found.keys()],missingRequired:required.filter(k=>!found.has(k)),optionalMissing:need.filter(k=>!required.includes(k)&&!found.has(k)),terminal,steps,invalid,cold,cancels,privacy,registered:false,actualAudio:false}));
assert.ok(required.every(k=>found.has(k)));assert.ok(terminal>0&&cancels===2&&privacy>0);
