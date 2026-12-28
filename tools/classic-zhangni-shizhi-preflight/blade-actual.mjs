import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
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
const rows=[],proofRows=[],expected=[{"kind":"above-one-evade","seed":0,"step":62,"prefixSha":"e59e3d84ee4a3720544e43c0feefaa0d63acc6e23074ca5f4bb1ad8f067bd895","resultSha":"02c1f1392ff54654b586ba76659db4c4fe166adbb4bf203ca04c8c9b368ca631"},{"kind":"duel","seed":0,"step":86,"prefixSha":"e17e3e324ab05b3ceecfce7babc2b59480d04bd4c25dbfb0a84a1eef57b27def","resultSha":"2f75f269356a3b042b0c86370009251883694373d10143aab6b7c89d110980aa"},{"terminal":true,"seed":0,"moves":185,"saveSha":"d48e3925fddc0e1cec6852b18487bbcf57c90ca15740e622407ee9178c2b2e7f"},{"kind":"hp-one-no-evade","seed":2,"step":80,"prefixSha":"b7fc94f66d98b5f5cbfa3a46fc59efacc0f84de404fbb4b072d42b8158e43202","resultSha":"ecce389af018efe1d798742db178d46660981d517271d6e5e0236629675a22bc"},{"kind":"play","seed":2,"step":84,"prefixSha":"dd6d2dff23daa2f87a61752eeb193a9eaf969c34a00980bc464acb27ac465180","resultSha":"9ccc5f3550d55ab470d6e1b4c7ba88f419a925d230a77699514c2acf3786fead"},{"kind":"damage-no-heal","seed":2,"step":85,"prefixSha":null,"resultSha":"a3a244c611999e82b299747c7ab3e60f07de7fe57f4ca10e3ac67a76f7a5605d"},{"terminal":true,"seed":2,"moves":95,"saveSha":"f1e1b6533f1a0f06ff1f2c6c6328d1027210482bb4e7c6faa598ca5b237de667"},{"terminal":true,"seed":4,"moves":251,"saveSha":"73b1e208b984936f8109de50f5854b7ddf12db40051b1708540b2029b6060a58"},{"kind":"invasion","seed":5,"step":151,"prefixSha":"bd5808f92437c15c0225b1fee32b922643c145171f3cd9046667c626b2ad4b12","resultSha":"d271e4c56c3a55a5e732a2a05d0cfbfc8e9e32c564ee1ae3310c5c66816641aa"},{"terminal":true,"seed":5,"moves":181,"saveSha":"554511c7e45c82eeb02042df4c43ffd93f20ac5328932c83cce3d2afe978f43d"},{"terminal":true,"seed":6,"moves":194,"saveSha":"91c2e4a0812c603da639aa40573c501e37cccebd4950cd00f71b24e40bca33ba"},{"terminal":true,"seed":9,"moves":105,"saveSha":"34f643dbec5cee24575b7f656c6a16fdbb58d33b0208f04c0bade45d7d81278f"},{"terminal":true,"seed":12,"moves":294,"saveSha":"a6fc5ff467d9b714f498a87b8921e1be1fcd2af597a943f3ea16b162a3ff146a"},{"kind":"held-qinglong-launch","seed":15,"step":198,"prefixSha":"c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd","resultSha":"369d202fadcef2f47c2033dd98e4f6670eb2a7e10b3aec9f393e8a87c214326c"},{"terminal":true,"seed":15,"moves":285,"saveSha":"7f74130030a0804dc0688b8b570503127a381b0b9b68bd37a3bca5f3413b875a"},{"terminal":true,"seed":18,"moves":168,"saveSha":"d83b28bcad255c20ba3bc011ba125d94955e90bf6fb89cf82602469e9658ce70"},{"terminal":true,"seed":19,"moves":167,"saveSha":"c0885a3f55c3d62304aa61b841568b3e414ac71698b86de63ed365c7e535ab76"},{"terminal":true,"seed":20,"moves":183,"saveSha":"a9c149a97b7b45a74809d37529daac4eb8715ce93ebd05da443d432c6c11d292"},{"terminal":true,"seed":21,"moves":164,"saveSha":"1e42636c65384a4986ff87ec05f62199e1062a1b67dbdbd5c0833c3e6c49adf0"},{"terminal":true,"seed":23,"moves":154,"saveSha":"006f3928bcfe3689820cb282a05896e85707c3e3bc1320e2b0312dddfb5174ce"},{"terminal":true,"seed":25,"moves":186,"saveSha":"22d706c28ef9b8647badb8b8b8b2fce40f1abda488ca5d3b8b26cb0313b60dab"},{"terminal":true,"seed":26,"moves":226,"saveSha":"52c81d2b2dc70d83510e25f6489b3f0561418f07299272a47e83e205e2490cc4"},{"terminal":true,"seed":28,"moves":123,"saveSha":"44f3b43488aacc884934afafe7ebe1b15025717f257b99058983dda44218c116"},{"terminal":true,"seed":29,"moves":241,"saveSha":"e0871e25a5cdef57f3394a397c49eef5222ca92b3da207df4b93983eb6988407"},{"terminal":true,"seed":31,"moves":153,"saveSha":"ae3f8a1fff41d24a2c13c4407d11e8f43eacc448c5cdbca47a7ea1a1f30b219c"},{"terminal":true,"seed":35,"moves":256,"saveSha":"c8a12b28c7d4cf1d5bb4f912d73ec25010babecdacdc0a81927011d0acf6dbe5"},{"terminal":true,"seed":36,"moves":219,"saveSha":"fcb11c86611e1189396eda88ef4f4e813119044d7ecdbe536cbe9f4959be2560"},{"terminal":true,"seed":37,"moves":335,"saveSha":"9c57e8e79c01ad7f185f660e90f67bac4b72638615ab26c4a9f88b0f8d1498d1"},{"terminal":true,"seed":38,"moves":226,"saveSha":"98784fce097ced664e3f7b30fe4ea3c9ea847af6d333fba1aaace8114252a61e"},{"terminal":true,"seed":41,"moves":81,"saveSha":"b7d141e37f18b4297e1458adfdb48e9dfb8c0dc3613e43355431acc418566bbe"},{"kind":"spear","seed":45,"step":68,"prefixSha":"a09f6e2b99b6787674af60a491c1e4b9971aba6ffb70de21bf87f4918f792cb0","resultSha":"c94c70a02f4c68d7b994d63c53af033d0253faade8b30e48b386f3e400317edf"},{"terminal":true,"seed":45,"moves":76,"saveSha":"8ccc82c50dd755e27080185f365e806d04890f13fe8d50c3a3d28b4b5ba75261"}];
const print=console.log;console.log=(line)=>{print(line);try{const x=JSON.parse(line);if(x.kind)proofRows.push({kind:x.kind,seed:x.seed,step:x.step,prefixSha:x.prefixSha??null,resultSha:x.resultSha??null});else if(x.terminal)proofRows.push({terminal:true,seed:x.seed,moves:x.moves,saveSha:x.saveSha});}catch{}};
const nat=x=>x?1:0;
function cueCount(g,n,owner){return n.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.actor===owner&&e.origin?.versionKey===key&&e.origin.skillId===skill&&e.origin.sourceId==="printed"&&e.origin.branchId==="base").length}
function healCount(g,n,owner){return n.events.filter(e=>e.seq>g.sequence&&e.type==="heal"&&e.actor===owner).length}
function witness(mode,g,n,owner,ids,face,effective,cmd,legal,paid,cues,source,target=owner,amount=0,normal=false){
 const p=g.players[owner],q=n.players[owner];
 rows.push([mode,owner,p.hp,q.hp,face,effective,cmd,nat(legal),ids.length,ids[0]??0,ids[1]??0,paid.length,paid[0]?.id??0,paid[0]?.src??0,paid[0]?.dst??0,paid[1]?.id??0,paid[1]?.src??0,paid[1]?.dst??0,cues,healCount(g,n,owner),source,target,amount,nat(normal),nat(ids.every(id=>p.hand.includes(id))),nat(ids.every(id=>!q.hand.includes(id)))]);
}

// Independent host replay from original submitted commands. The Lean witness is
// narrow and conditional on these actual fields, not a general causal proof.
const bladeRows=[],branchRuns=[];
const earliest=[];
function skillCount(g,n,owner){return n.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.actor===owner&&e.origin?.versionKey===key&&e.origin.skillId===skill&&e.origin.sourceId==="printed"&&e.origin.branchId==="base").length}
function physical(g,n,id,src,dst){return n.transfers.filter(t=>t.id===id&&t.src===src&&t.dst===dst);}
function finishBranch(m){let n=0;while(!m.state.result&&n++<900){const v=perspective(m.state,m.state.prompt.actor);m=submit(m,chooseBotAction(v));checkState(m.state);}assert.ok(m.state.result,"branch must finish a real identity game");restored(m);return {moves:m.state.revision,result:m.state.result,saveSha:hash(encode(m))};}
function blade(gm,next,originalChoice,owner,history){
 const g=gm.state,[first,reply]=history.slice(-2);assert.ok(first&&reply);
 const a=first.action,b=reply.action,pre=first.before.state,def=reply.before.state;
 assert.equal(pre.seed,15);assert.equal(pre.revision,195);assert.equal(def.revision,196);assert.equal(g.revision,197);
 assert.equal(a.type,"play");assert.equal(a.actor,owner);assert.equal(a.as,"杀");assert.ok(!a.materials);
 const target=a.target,card=a.card,answer=b.card,atk=def.prompt.attack;
 assert.equal(pre.turn.seat,owner);assert.equal(pre.players[owner].hp,1);assert.equal(g.players[owner].hp,1);
 assert.equal(pre.scenario.cards[card].name,"闪");assert.equal(pre.players[owner].hand.includes(card),true);
 assert.equal(def.prompt.kind,"evade");assert.equal(atk.source,owner);assert.equal(atk.target,target);assert.equal(atk.card,card);assert.equal(atk.as,"杀");assert.equal(atk.needed,1);assert.equal(atk.nature,"normal");assert.equal(b.actor,target);assert.equal(b.type,"respond");assert.ok(!b.as&&!b.materials);assert.equal(def.scenario.cards[answer].name,"闪");assert.ok(def.players[target].hand.includes(answer));
 const original=def.events.find(e=>e.seq>pre.sequence&&e.type==="play"&&e.card===card&&e.actor===owner&&e.target===target&&e.as==="杀"),evade=g.events.find(e=>e.seq>def.sequence&&e.type==="respond"&&e.actor===target&&e.card===answer&&!e.as);
 assert.ok(original&&evade&&original.seq<evade.seq);assert.equal(skillCount(pre,def,owner),1);
 const op=physical(pre,def,card,hand(owner),table),ep=physical(def,g,answer,hand(target),table);
 assert.equal(op.length,1);assert.equal(ep.length,1);assert.equal(physical(def,g,answer,table,1).length,1);
 const weapon=g.players[owner].equipment.weapon;assert.equal(g.scenario.cards[weapon].name,"青龙偃月刀");assert.equal(pre.players[owner].equipment.weapon,weapon);
 assert.equal(g.prompt.kind,"pick");assert.equal(g.prompt.actor,owner);assert.equal(g.prompt.title,"青龙偃月刀");
 const choices=g.prompt.options.flatMap((o,i)=>o.steps[0]?.kind==="launch"?[{i,use:o.steps[0].use}]:[]);
 assert.deepEqual(project(g).followUps,choices.map(x=>x.i));assert.equal(choices.length,2);assert.ok(choices.every(x=>x.use.actor===owner&&x.use.target===target&&!x.use.materials&&g.players[owner].hand.includes(x.use.card)));
 const conv=choices.find(x=>g.scenario.cards[x.use.card].name==="闪"&&x.use.as==="杀"),plain=choices.find(x=>g.scenario.cards[x.use.card].name==="杀"&&!x.use.as);assert.ok(conv&&plain);
 const decline=g.prompt.options.findIndex(o=>!o.steps.length);assert.ok(decline>=0);assert.equal(originalChoice.index,conv.i);
 assert.ok(!perspective(g,target).prompt.options.length);assert.ok(!perspective(g,target).actions.length);assert.ok(perspective(g,owner).prompt.options.every(o=>!("steps" in o)));
 const h0=restore(scenario,encode(first.before)),h1=submit(h0,a),h2=submit(h1,b);
 assert.equal(hash(encode(h1)),hash(encode(reply.before)));assert.equal(hash(encode(h2)),hash(encode(gm)));
 function make(mode,action,out,attempt){
   const before=mode===4?def:g,np=out.state,move=attempt===null?[]:physical(before,np,attempt,hand(owner),table),evt=attempt===null?undefined:np.events.find(e=>e.seq>before.sequence&&e.type==="play"&&e.card===attempt&&e.actor===owner&&e.target===target),cues=skillCount(before,np,owner);
   const hit=np.events.find(e=>e.seq>before.sequence&&e.type==="damage"&&e.actor===target&&e.source===owner&&e.nature==="normal");
   if(mode===1||mode===3){assert.ok(evt);assert.equal(move.length,1);assert.ok(!np.players[owner].hand.includes(attempt));assert.deepEqual(project(np).modes,[3]);assert.equal(cues,mode===1?1:0);assert.equal(evt.as??np.scenario.cards[evt.card].name,"杀");}
   if(mode===2||mode===4){assert.equal(cues,0);assert.ok(np.players[owner].hand.includes(conv.use.card));assert.ok(np.players[owner].hand.includes(plain.use.card));assert.ok(!np.events.some(e=>e.seq>before.sequence&&e.type==="play"&&e.actor===owner));assert.ok(!(np.prompt?.kind==="pick"&&np.prompt.title==="青龙偃月刀"));assert.ok(!project(np).modes.includes(3));}
   if(mode===4){assert.ok(hit);assert.equal(hit.amount,1);assert.ok(!np.events.some(e=>e.seq>before.sequence&&e.type==="respond"&&e.actor===target));}
   assert.ok(!np.events.some(e=>e.seq>before.sequence&&e.type==="heal"&&e.actor===owner));restored(out);
   const tag=id=>g.scenario.cards[id].name==="闪"?2:g.scenario.cards[id].name==="杀"?1:0;
   const row=[mode,owner,target,g.turn.number,pre.revision,def.revision,g.revision,pre.players[owner].hp,g.players[owner].hp,weapon,Number(g.scenario.cards[weapon].name==="青龙偃月刀"),card,answer,tag(card),tag(answer),op[0].src,op[0].dst,ep[0].src,ep[0].dst,original.seq,evade.seq,atk.source,atk.target,atk.card,atk.needed,Number(atk.as==="杀"),conv.use.card,plain.use.card,tag(conv.use.card),tag(plain.use.card),conv.i,plain.i,decline,Number(choices.every(x=>x.use.target===target&&x.use.actor===owner)),action.actor,action.at,action.type==="choose"?action.index:99,attempt??0,attempt===null?0:tag(attempt),move.length,move[0]?.id??0,move[0]?.src??0,move[0]?.dst??0,evt?.actor??0,evt?.target??0,evt?.seq??0,cues,Number(project(np).modes.includes(3)),Number(np.players[owner].hand.includes(conv.use.card)),Number(np.players[owner].hand.includes(plain.use.card)),hit?.amount??0,Number(np.events.some(e=>e.seq>before.sequence&&e.type==="heal"&&e.actor===owner)),Number(np.prompt?.kind==="pick"&&np.prompt.title==="青龙偃月刀")];
   bladeRows.push(row);const ended=finishBranch(out);branchRuns.push({mode,action,prefixSha:hash(encode(mode===4?reply.before:gm)),branchSha:hash(encode(out)),...ended});
 }
 const choicesA=legalActions(g),choose=i=>choicesA.find(a=>a.type==="choose"&&a.index===i);
 const d=choose(decline),p=choose(plain.i);assert.ok(d&&p);
 bad(gm,{...originalChoice,actor:target});bad(gm,{...originalChoice,at:g.revision-1});bad(gm,{...originalChoice,index:g.prompt.options.length});
 const pass=legalActions(def).find(x=>x.type==="pass");assert.ok(pass);
 make(1,originalChoice,next,conv.use.card);make(2,d,submit(h2,d),null);make(3,p,submit(h2,p),plain.use.card);make(4,pass,submit(h1,pass),null);
 console.log(JSON.stringify({bladeActual:true,seed:g.seed,owner,target,weapon,original:card,evade:answer,converted:conv.use.card,ordinary:plain.use.card,originalSeq:original.seq,evadeSeq:evade.seq,branches:branchRuns}));
}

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
 const first=!found.has(kind);if(first)witness(kind==="held-qinglong-launch"?7:kind==="play"?1:kind==="duel"?2:3,g,next.state,owner,[action.card],1,2,action.type==="play"?1:2,true,move,cueCount(g,next.state,owner),owner,action.target??owner);
 const firstAlias=first;found.add(kind);if(firstAlias)console.log(JSON.stringify({seed:g.seed,kind,scope:kind==="held-qinglong-launch"?"unreviewed-weapon-followup":"ordinary",step:next.state.revision,owner,card:action.card,sourceFace:g.scenario.cards[action.card].name,hp:p.hp,target:action.target??null,payment:move[0],publicSeq:events[0].seq,address:events[0].origin,prefixSha:hash(encode(before)),resultSha:hash(encode(next)),actualAudio:false}));
}
for(let seed=0;seed<100&&(!required.every(x=>found.has(x))||!found.has("invasion")||!found.has("spear"));seed++){
 let m=newMatch(scenario,seed),owner,pending,observed=false;const history=[];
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
  if(special&&!found.has("held-qinglong-launch"))blade(m,next,a,owner,history);
  history.push({before:m,action:a});if(history.length>4)history.shift();
  if(q.actor!==owner&&p.hp===1&&p.hand.some(flash)&&a.type==="play"&&a.target===owner&&!a.extra?.length&&(a.as??g.scenario.cards[a.card].name)==="杀"&&!found.has("hp-one-no-evade")){
   const hit=next.state.events.find(e=>e.seq>g.sequence&&e.type==="damage"&&e.actor===owner&&e.source===a.actor&&e.nature==="normal");
   if(hit){assert.ok(!(next.state.prompt?.kind==="evade"&&next.state.prompt.actor===owner));assert.ok(!next.state.events.some(e=>e.seq>g.sequence&&e.type==="respond"&&e.actor===owner&&flash(e.card)));const card=p.hand.find(flash);witness(4,g,next.state,owner,[card],1,2,2,false,[],cueCount(g,next.state,owner),a.actor,owner,hit.amount,hit.nature==="normal");bad(next,{type:"respond",card,actor:owner,at:next.state.revision});found.add("hp-one-no-evade");observed=true;console.log(JSON.stringify({seed,kind:"hp-one-no-evade",step:next.state.revision,owner,card,hp:1,actualHit:hit,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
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
   if(multi&&!found.has("spear")){const cost=a.materials;witness(6,g,next.state,owner,cost,1,2,a.type==="play"?1:2,true,cost.map(id=>next.state.transfers.find(t=>t.id===id&&t.src===hand(owner)&&t.dst===table)).filter(Boolean),cueCount(g,next.state,owner),owner);assert.ok(a.materials.every(id=>!next.state.players[owner].hand.includes(id)));found.add("spear");restored(next);observed=true;console.log(JSON.stringify({seed,kind:"spear",step:next.state.revision,owner,cost:a.materials,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
   if(normal&&!found.has("above-one-evade")){witness(5,g,next.state,owner,[a.card],1,1,2,true,next.state.transfers.filter(t=>t.id===a.card&&t.src===hand(owner)&&t.dst===table),cueCount(g,next.state,owner),owner);assert.ok(!next.state.players[owner].hand.includes(a.card));found.add("above-one-evade");restored(next);observed=true;console.log(JSON.stringify({seed,kind:"above-one-evade",step:next.state.revision,owner,card:a.card,hp:p.hp,prefixSha:hash(encode(m)),resultSha:hash(encode(next))}));}
  }
  if(pending){
   const d=next.state.events.find(e=>e.seq>pending.seq&&e.type==="damage"&&e.source===owner&&e.actor===pending.target&&e.nature==="normal");
   if(d&&next.state.players[owner].life==="alive"){assert.equal(next.state.players[owner].hp,1);witness(8,g,next.state,owner,[],0,0,0,true,[],cueCount(g,next.state,owner),d.source,d.actor,d.amount,d.nature==="normal");assert.ok(!next.state.events.some(e=>e.seq>pending.seq&&e.type==="heal"&&e.actor===owner));found.add("damage-no-heal");observed=true;console.log(JSON.stringify({seed,kind:"damage-no-heal",step:next.state.revision,owner,damage:d,ownerHp:next.state.players[owner].hp,resultSha:hash(encode(next))}));pending=undefined;}
   else if(next.state.prompt?.kind==="play")pending=undefined;
  }
  m=next;
 }
 if(observed&&m.state.result){complete++;realMoves+=m.state.revision;restored(m);console.log(JSON.stringify({seed,terminal:true,moves:m.state.revision,result:m.state.result,saveSha:hash(encode(m))}));}
 }
console.log(JSON.stringify({scope:scenario.id,found:[...found],requiredMissing:required.filter(x=>!found.has(x)),optionalMissing:["invasion","spear"].filter(x=>!found.has(x)),invalid,cold,complete,realMoves,actualAudio:false,registered:false}));
assert.ok(required.every(x=>found.has(x)));

assert.deepEqual(proofRows,expected);assert.equal(rows.length,8);assert.deepEqual(rows.map(r=>r[0]).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8]);
assert.equal(bladeRows.length,4);assert.deepEqual(branchRuns,[{"mode":1,"action":{"actor":2,"at":197,"type":"choose","index":0},"prefixSha":"c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd","branchSha":"369d202fadcef2f47c2033dd98e4f6670eb2a7e10b3aec9f393e8a87c214326c","moves":277,"result":"内奸","saveSha":"879b6bd74a9bf137dd1483092a6c078ea51f904ee161ef22766b87be69dc383e"},{"mode":2,"action":{"actor":2,"at":197,"type":"choose","index":2},"prefixSha":"c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd","branchSha":"22c206b838869d816582cbfc17155894b605c06ca1400aac06b07c3b5555d579","moves":278,"result":"内奸","saveSha":"d93c3f61bbb0cee6f82e067eb1c18ad02c0fc1b1d0ffd28b1244cc835fbc0b13"},{"mode":3,"action":{"actor":2,"at":197,"type":"choose","index":1},"prefixSha":"c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd","branchSha":"bc2b40ff2d2ba80cfa6cc7e3f574c8e8d3a84bcb1e0b895fbe430695bf19696b","moves":277,"result":"内奸","saveSha":"1a6b9cabbc5a9b6aec6c1ef509ed507db40c85ec9fc09bc42b4511227b8deeb6"},{"mode":4,"action":{"actor":3,"at":196,"type":"pass"},"prefixSha":"2c339049838569b7517abfe1c6d50dce9be1d3a3c15a916caa3d9e0b29bb1bef","branchSha":"bc1e3c24e3f4818ce8d9f3fd8c5b40da74e067c0365bc711379b05990ca935fb","moves":208,"result":"内奸","saveSha":"8d267ec4e92a5a0e633452a98f3be4873276aa2be7e1be8dfac0c206f2adb7f0"}]);writeFileSync(process.argv[2]??"/tmp/classic-blade-rows.json",JSON.stringify({bladeRows,branchRuns}));
console.log(JSON.stringify({typedRows:rows.length,pinnedReplayRows:proofRows.length}));
