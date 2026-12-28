import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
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
const typed=[],actual=[],pinned=[{"seed":0,"owner":3,"target":0,"branch":"other-other-none","weaponHold":false,"revision":28,"ownerHp":4,"physical":[51,79],"effective":["闪","桃"],"paid":[],"publicSeq":64,"reveals":[{"type":"reveal","actor":3,"card":51,"seq":65,"turn":4},{"type":"reveal","actor":0,"card":79,"seq":66,"turn":4}],"outcome":{"kind":"other-other-none","damage":null,"gain":null},"prefixSha":"a59a4ff965f47cff73b1f0b2c8200670a663f17e1bf41f7cf15238134b041952","sealedSha":"0ff92b7b26b73d5056b14f10b67af64cde590c65d91348f4159702d443b4e84c","revealSha":"c774d43babc26550fbcffaf13fff862339906cdd08d7aa49d4b299226ad36736","resultSha":"c774d43babc26550fbcffaf13fff862339906cdd08d7aa49d4b299226ad36736"},{"seed":0,"owner":3,"target":0,"branch":"damage","weaponHold":false,"revision":58,"ownerHp":4,"physical":[32,79],"effective":["火杀","桃"],"paid":[{"id":32,"src":15,"dst":1,"bottom":false}],"publicSeq":134,"reveals":[{"type":"reveal","actor":3,"card":32,"seq":135,"turn":9},{"type":"reveal","actor":0,"card":79,"seq":136,"turn":9}],"outcome":{"kind":"damage","damage":{"type":"damage","actor":0,"source":3,"amount":1,"nature":"normal","seq":138,"turn":9},"gain":null},"prefixSha":"ce5d40a79710f51ad792eae867ad3075ec0ed7c88bb568e3c82e1a192ce8bed0","sealedSha":"2ad92696fd7b299569f9f5eb6b5563f778337acb7b9af58df398b7dd2bd6f93f","revealSha":"6367bf015470e39c14a3ca94c4e72b8bd1c0a1d705dd126ccab755c8e19b3af8","resultSha":"6367bf015470e39c14a3ca94c4e72b8bd1c0a1d705dd126ccab755c8e19b3af8"},{"seed":0,"owner":3,"target":2,"branch":"take-equipment","weaponHold":false,"revision":83,"ownerHp":4,"physical":[55,58],"effective":["闪","闪"],"paid":[{"id":55,"src":15,"dst":1,"bottom":false}],"publicSeq":188,"reveals":[{"type":"reveal","actor":3,"card":55,"seq":189,"turn":13},{"type":"reveal","actor":2,"card":58,"seq":190,"turn":13}],"outcome":{"kind":"take-equipment","damage":null,"gain":{"event":{"type":"take","actor":3,"target":2,"card":141,"obtain":true,"seq":192,"turn":13},"move":{"id":141,"src":12,"dst":15,"bottom":false}}},"prefixSha":"13a799212a89ab07213f8dea48458f2fe8d623ba9667fc448d9a9b74f3612835","sealedSha":"a4f4c404231b834026d1b6f1e21065b14a54134c2e8503b51cbc22cf6842e412","revealSha":"8aa5600c828e57f5e3a9a97549431c376586a23599f3f3917af4f1b064162b39","resultSha":"564db93dbc232d494e367e2738ad4945060666b6b90deb7ffc4d9f1edc0d3cc2"},{"seed":0,"owner":3,"target":0,"branch":"slash-flash-none","weaponHold":false,"revision":105,"ownerHp":2,"physical":[40,67],"effective":["雷杀","闪"],"paid":[],"publicSeq":239,"reveals":[{"type":"reveal","actor":3,"card":40,"seq":240,"turn":17},{"type":"reveal","actor":0,"card":67,"seq":241,"turn":17}],"outcome":{"kind":"slash-flash-none","damage":null,"gain":null},"prefixSha":"267a0b1bb1d649b2cdd60e76370933afeee3bfd19de26f06656df770a68b622d","sealedSha":"032094dd7f4e63b7cdc70dd06aee6d1fac43752693161c5cc389fff7a4b370d7","revealSha":"a73dd1af57227f64cb7076f325538b924802175c60204979f5b74c62593822f7","resultSha":"a73dd1af57227f64cb7076f325538b924802175c60204979f5b74c62593822f7"},{"seed":0,"terminal":true,"moves":236,"saveSha":"4a8ec53aa4b4747850e1b74fdec39593fa12031592ee851b88ee3ae2df3a8f6a"},{"seed":1,"owner":3,"target":2,"branch":"take-hand","weaponHold":false,"revision":32,"ownerHp":4,"physical":[139,58],"effective":["寒冰剑","闪"],"paid":[{"id":139,"src":15,"dst":1,"bottom":false}],"publicSeq":67,"reveals":[{"type":"reveal","actor":3,"card":139,"seq":68,"turn":4},{"type":"reveal","actor":2,"card":58,"seq":69,"turn":4}],"outcome":{"kind":"take-hand","damage":null,"gain":{"event":{"type":"take","actor":3,"target":2,"card":null,"obtain":true,"seq":71,"turn":4},"move":{"id":51,"src":11,"dst":15,"bottom":false}}},"prefixSha":"e45a94811a664d7b31e26b8f2cba365a1f8e68d1bc23e4681f1cca0eedfb82c9","sealedSha":"4aecb9f1dd402d0a6ef6a5a58c25d177ce08c6647919385e4eb867dde04ff482","revealSha":"7dc11e8cd6926c7c5e083abd55878776ff96326bc0123dc2430a6a358f829181","resultSha":"35cd73a26cbd0564cc46014d6c04c587e0da778eff7cee5c546055547f706374"},{"seed":1,"terminal":true,"moves":297,"saveSha":"38ead3b679ae9435f49e41fd23612fe098aed815ad016100a6f9bf9eb30b3245"},{"seed":3,"owner":1,"target":4,"branch":"damage","weaponHold":false,"revision":87,"ownerHp":1,"physical":[65,146],"effective":["杀","麒麟弓"],"paid":[{"id":65,"src":7,"dst":1,"bottom":false}],"publicSeq":225,"reveals":[{"type":"reveal","actor":1,"card":65,"as":"杀","seq":226,"turn":16},{"type":"reveal","actor":4,"card":146,"seq":227,"turn":16}],"outcome":{"kind":"damage","damage":{"type":"damage","actor":4,"source":1,"amount":1,"nature":"normal","seq":229,"turn":16},"gain":null},"prefixSha":"55b54d77e9227c91b4e912bb31e6677866fc2b66b797f217c612b87ce3b4f7a3","sealedSha":"e2abba232abe11e5f9b0c9c477262d1443890baaa2f541d2b1675410f9abc75e","revealSha":"48ca19579760bdfb33133c4d76a1cd07b2b6b10e49a2dda21104952e169acbfc","resultSha":"48ca19579760bdfb33133c4d76a1cd07b2b6b10e49a2dda21104952e169acbfc"},{"seed":3,"terminal":true,"moves":161,"saveSha":"691fc4772abd97176e745689a608d7c85d3062cfebe735203ffb385948119b3b"},{"seed":11,"owner":0,"target":1,"branch":"take-delay","weaponHold":false,"revision":204,"ownerHp":3,"physical":[45,67],"effective":["闪","闪"],"paid":[{"id":45,"src":3,"dst":1,"bottom":false}],"publicSeq":526,"reveals":[{"type":"reveal","actor":0,"card":45,"seq":527,"turn":41},{"type":"reveal","actor":1,"card":67,"seq":528,"turn":41}],"outcome":{"kind":"take-delay","damage":null,"gain":{"event":{"type":"take","actor":0,"target":1,"card":131,"obtain":true,"seq":530,"turn":41},"move":{"id":131,"src":9,"dst":3,"bottom":false}}},"prefixSha":"b4a567bb888f3d144ea0bac5dd42a4e1333aff3ee25984c0ad5dac9bbf7cd9df","sealedSha":"7d7da1a664403b7273859f691a536ef998af440faa275e4676141a0bfcebefd7","revealSha":"0b030942255a7002e951b406d9bc1fedfab4930c116f42f24001829934fd2bf0","resultSha":"d7b1a3b6b98f95e06fe97f08cc5aac4dbbdda00ecf14b1336cf0d4000261f9c9"},{"seed":11,"terminal":true,"moves":280,"saveSha":"89dcd20a5f79d304356070b221ca3c9733a24bcca8ab94915d3b4bff5d7b0c84"},{"scope":"identity-classic-zhangni-wurong-preflight-5","found":["other-other-none","damage","take-equipment","slash-flash-none","take-hand","shizhi-reveal","take-delay"],"missingRequired":[],"optionalMissing":[],"terminal":4,"steps":974,"invalid":27,"cold":37,"cancels":2,"privacy":7,"registered":false,"actualAudio":false}];
const origPrint=console.log;console.log=line=>{origPrint(line);try{const x=JSON.parse(line);if(x.branch||x.terminal||x.scope)actual.push(x);}catch{}};
const found=new Map(),need=["damage","take-hand","take-equipment","take-delay","slash-flash-none","other-other-none","shizhi-reveal"],required=need.filter(x=>x!=="take-delay");
let invalid=0,cold=0,terminal=0,steps=0,cancels=0,privacy=0;const cancelRows=[];
const slash=x=>["杀","火杀","雷杀"].includes(x);
function bad(m,a){const before=encode(m);assert.equal(trySubmit(m,a).accepted,false);assert.equal(encode(m),before);invalid++;}
function restored(m){const n=restore(scenario,encode(m));assert.deepEqual(n.state,m.state);cold++;return n}
const act=(m,index)=>{const q=m.state.prompt;assert.equal(q.kind,"pick");return legalActions(m.state).find(x=>x.type==="choose"&&x.index===index)};
function choose(m,index){const a=act(m,index);assert.ok(a);const n=submit(m,a);checkState(n.state);return n;}
function skillEvents(g,after){return after.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.skillId===skill)}
const quiet=(g,n)=>Number(JSON.stringify(n.players.map(p=>p.hand))===JSON.stringify(g.players.map(p=>p.hand))&&JSON.stringify(n.players.map(p=>p.hp))===JSON.stringify(g.players.map(p=>p.hp))&&n.sequence===g.sequence&&!n.transfers.length&&!n.turn.flags.includes(classicWurongKey));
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
   assert.ok(legalActions(cancel.state).some(x=>x.type==="activate"&&x.name===classicWurongKey));cancelRows.push([1,quiet(t.state,cancel.state),Number(cancel.state.prompt?.kind==="play"),Number(cancel.state.prompt?.actor===owner),Number(legalActions(cancel.state).some(x=>x.type==="activate"&&x.name===classicWurongKey))]);cancels++;
 }
 const u=choose(t,idx);silent(t.state,u.state);present(u);restored(u);
 if(cancels===1){
  const cancel=choose(u,u.state.prompt.options.length-1);silent(u.state,cancel.state);restored(cancel);cancelRows.push([2,quiet(u.state,cancel.state),Number(cancel.state.prompt?.kind==="play"),Number(cancel.state.prompt?.actor===owner),Number(legalActions(cancel.state).some(x=>x.type==="activate"&&x.name===classicWurongKey))]);cancels++;
 }
 const first=menuIndex(u,a);assert.ok(first>=0);const secret=choose(u,first),sealed=secret.state;
 silent(u.state,sealed);present(secret);restored(secret);
 let privacySame=0;const alternative=u.state.players[owner].hand.find(id=>id!==a);
 if(alternative!==undefined){
  const alternate=choose(u,menuIndex(u,alternative));
  assert.deepEqual(perspective(alternate.state,target),perspective(sealed,target));privacy++;privacySame=1;
 }
 const peer=menuIndex(secret,b);assert.ok(peer>=0);const cmd=act(secret,peer);bad(secret,{...cmd,actor:owner});bad(secret,{...cmd,at:cmd.at-1});bad(secret,{...cmd,index:sealed.prompt.options.length}); 
 let n=choose(secret,peer),after=n.state;restored(n);
 const events=after.events.filter(e=>e.seq>sealed.sequence),reveals=events.filter(e=>e.type==="reveal");
 const cues=skillEvents(sealed,after);
 assert.equal(cues.length,1);assert.equal(cues[0].actor,owner);assert.deepEqual(cues[0].origin,{versionKey:key,skillId:skill,sourceId:"printed",branchId:"base"});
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
 const tag=x=>slash(x)?1:x==="闪"?2:0,physical=[g.scenario.cards[a].name,g.scenario.cards[b].name],d=outcome.damage,take=outcome.gain,discard=events.find(e=>e.type==="discard"&&e.actor===owner&&e.card===a);
 const mode=branch==="damage"?(physical[0]==="闪"?7:1):branch==="take-hand"?2:branch==="take-equipment"?3:branch==="take-delay"?4:branch==="slash-flash-none"?5:6;
 typed.push([mode,owner,target,g.players[owner].hp,a,b,tag(physical[0]),tag(physical[1]),tag(effective[0]),tag(effective[1]),Number(g.players[owner].hand.includes(a)),Number(g.players[target].hand.includes(b)),quiet(g,t.state),quiet(t.state,u.state),quiet(u.state,sealed),privacySame,cues[0].seq,reveals[0].seq,reveals[1].seq,reveals[0].actor,reveals[1].actor,reveals[0].card,reveals[1].card,pay.length,pay[0]?.id??0,pay[0]?.src??0,pay[0]?.dst??0,discard?.seq??0,d?.source??0,d?.actor??0,d?.amount??0,Number(d?.nature==="normal"),d?.seq??0,Number(!!take),take?.move.id??0,take?.move.src??0,take?.move.dst??0,take?.event.card==null?0:take.event.card+1,take?.event.seq??0,after.turn.flags.filter(f=>f===classicWurongKey).length,Number(after.players[owner].hand.includes(a)),Number(after.players[target].hand.includes(b)),take?.event.actor??0,take?.event.target??0,Number(take?.event.obtain===true)]);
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

assert.deepEqual(actual,pinned);assert.equal(typed.length,7);assert.deepEqual(typed.map(r=>r[0]).sort((a,b)=>a-b),[1,2,3,4,5,6,7]);assert.equal(cancelRows.length,2);writeFileSync(process.argv[2]??"/tmp/wurong-typed.json",JSON.stringify({typed,cancelRows}));console.log(JSON.stringify({typed:typed.length,actualReceipts:actual.length,cancelRows:cancelRows.length}));
