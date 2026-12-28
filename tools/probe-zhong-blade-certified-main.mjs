// Bounded real Game policy search. Only actual legal menu commands are submitted;
// no state injection, reshuffle, skill grant, synthetic damage or cloned simulation.
// Original host deliberately predates the Zuoding proof hook; observation only.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify,checkOpening} from "../engine/kernel.ts";
import {zhongBladeView as bladeView} from "../engine/abilities/native-blade-source.ts";
import {bladePairOK,bladeChainOK,bladeLedger} from "../engine/abilities/native-blade-check.ts";
import {writeFileSync,mkdirSync} from "node:fs";
import {zuodingLedger,zuodingHold} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),wanted={
 fan:["fan-spade","fan-other"],spear:["spear-both-spade"],stored:["stored-qixi-spade"],
 negative:["wusheng-red","longdan-red","guose-diamond"]};
const observations={},stats={};
const digest=x=>createHash("sha256").update(x).digest("hex");
const suits=(g,p,ids)=>ids.map(id=>printed(g,p,id).suit);
const own=(p,id)=>p.hand.includes(id)?"hand":p.storage.includes(id)?"stored":Object.values(p.equipment).includes(id)?"gear":"other";
function classify(g,p,a){
 if(a.type!=="play"||!a.as||a.via)return null;
 const costs=a.materials??[a.card],inks=suits(g,p,costs),name=p.general?.name,raw=g.scenario.cards[a.card];
 if(a.materials?.length===2&&a.as==="杀"&&g.scenario.cards[p.equipment.weapon]?.name==="丈八蛇矛")return inks.every(x=>x==="♠")?"spear-both-spade":"spear-other";
 if(a.materials)return null;
 if(a.as==="火杀"&&raw.name==="杀"&&g.scenario.cards[p.equipment.weapon]?.name==="朱雀羽扇")return inks[0]==="♠"?"fan-spade":"fan-other";
 if(a.as==="过河拆桥"&&name==="甘宁"&&own(p,a.card)==="stored"&&inks[0]==="♠")return "stored-qixi-spade";
 if(a.as==="杀"&&name==="关羽"&&raw.name!=="杀"&&["♥","♦"].includes(inks[0]))return "wusheng-red";
 if(a.as==="杀"&&name==="赵云"&&raw.name==="闪"&&["♥","♦"].includes(inks[0]))return "longdan-red";
 if(a.as==="乐不思蜀"&&name==="大乔"&&raw.name!=="乐不思蜀"&&inks[0]==="♦")return "guose-diamond";
 return null;
}
let blade,seed8Count=0;
const chains=[],proofNeg=[],canonical=[];const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
for(const [lane,targets] of [["negative",wanted.negative]]){
 const stat=stats[lane]={searched:0,selected:0,terminal:0,unavailable:0,steps:0,seen:[],drafted:{},heldWeaponTurns:0,heldTreasureTurns:0,errors:[]};
 for(const seed of [1,2,8,8,8]){
  if(seed===8)seed8Count++;
  const declining=seed===8&&seed8Count===2,nonspade=seed===8&&seed8Count===3;
  if(declining||nonspade)delete observations["longdan-red"]; // reset policy-only coverage, not Game state, for exact same draft and prefix
  if(targets.every(k=>observations[k])&&seed!==8)break;
  stat.searched++;const chain=[];let m=newMatch(mode,seed),selected=false,steps=0,pending=[],nonce=new Set();const trace={initial:project(m.state),moves:[]};
  if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){stat.unavailable++;continue;}
  while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),p=g.players[q.actor],z=g.players.find(p=>p.general?.versionKey===ver);
   const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
   let a,kind;
   if(g.draft&&idx>=0){a=v.actions[idx];selected=true;}
   else if(g.draft){
    const pref=lane==="stored"?["甘宁"]:lane==="negative"?[...["关羽","赵云","大乔"].filter(n=>!observations[n==="关羽"?"wusheng-red":n==="赵云"?"longdan-red":"guose-diamond"])]:[];
    const i=pref.map(n=>v.candidates.findIndex(h=>h.name===n&&!g.players.some(x=>x.general?.name===n))).find(i=>i>=0);
    a=i===undefined?chooseBotAction(plain):v.actions[i];
   }else if(seed===8&&g.revision===66&&q.kind==="pick"&&q.title==="青龙偃月刀"){
    a=v.actions[declining?v.actions.length-1:nonspade?1:0];
   }else if(seed===8&&!declining&&!nonspade&&q.kind==="pick"&&g.zhongOffer?.token===66){
    a=v.actions[0];
   }else if(q.kind==="pick"&&q.title.startsWith("木牛流马")&&lane==="stored"&&p.general?.name==="甘宁"&&!observations["stored-qixi-spade"]){
    const options=q.options,i=options.findIndex(o=>o.card!=null&&p.hand.includes(o.card)&&printed(g,p,o.card).suit==="♠"&&g.scenario.cards[o.card].name!=="过河拆桥");
    const self=options.findIndex(o=>o.target===p.seat);const finish=options.findIndex(o=>o.label==="发动木牛流马");
    a=v.actions[finish>=0?finish:self>=0?self:i>=0?i:options.length-1];
   }else if(q.kind==="play"&&z?.life==="alive"&&z.seat!==p.seat){
    if(p.equipment.weapon!==undefined&&["朱雀羽扇","丈八蛇矛"].includes(g.scenario.cards[p.equipment.weapon]?.name)){const key=p.seat+"/"+g.turn.number;if(!nonce.has(key)){stat.heldWeaponTurns++;nonce.add(key);}}
    if(p.equipment.treasure!==undefined&&p.general?.name==="甘宁"){const key="t/"+p.seat+"/"+g.turn.number;if(!nonce.has(key)){stat.heldTreasureTurns++;nonce.add(key);}}
    const actual=plain.actions.find(a=>{const k=classify(g,p,a);return targets.includes(k)&&!observations[k]&&!pending.some(x=>x.kind===k)&&a.target!=null&&g.players[a.target]?.life==="alive";});
    if(actual){a=actual;kind=classify(g,p,a);}
    else if(lane==="fan"||lane==="spear"){
     const equip=lane==="fan"?"朱雀羽扇":"丈八蛇矛";
     a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name===equip&&p.equipment.weapon!==a.card);
    }else if(lane==="stored"&&p.general?.name==="甘宁"){
     a=plain.actions.find(a=>a.type==="play"&&!a.as&&g.scenario.cards[a.card]?.name==="木牛流马"&&p.equipment.treasure!==a.card);
     if(!a&&p.hand.some(id=>printed(g,p,id).suit==="♠"&&g.scenario.cards[id].name!=="过河拆桥"))a=plain.actions.find(a=>a.type==="activate"&&a.name==="木牛流马");
    }
    a??=chooseBotAction(plain);
   }else a=chooseBotAction(plain);
   if(seed===8&&g.revision===66){
    assert.equal(q.title,"青龙偃月刀");assert.equal(p.general.name,"郭嘉");assert.equal(p.equipment.weapon,142);assert.equal(a.type,"choose");assert.equal(a.index,declining?q.options.length-1:nonspade?1:0);const use=q.options[0].steps[0].use;assert.deepEqual([q.options[0].steps[0].kind,use.actor,use.target,use.card,use.as,use.materials],["launch",4,0,5,undefined,undefined]);
    assert.equal(q.options.at(-1).label,"放弃");assert.ok(p.hand.includes(5));assert.equal(printed(g,p,5).suit,"♠");
    assert.deepEqual(restore(mode,encode(m)).state,g);
    blade={seed,declining,nonspade,revision:66,actor:p.seat,turn:g.turn.number,phase:g.turn.phase,weapon:p.equipment.weapon,options:q.options,command:command(a),previousEvents:g.events.slice(-18),owner:z.seat};
   }
   const action=command(a),costs=a.type==="play"?(a.materials??[a.card]):[],source=kind?{card:a.card,as:a.as,skills:p.general?.skills,actor:p.seat,hero:p.general?.name,targets:[a.target,...a.extra??[]],raw:costs.map(id=>g.scenario.cards[id]),effective:suits(g,p,costs),zones:costs.map(id=>own(p,id)),equipment:p.equipment,storage:p.storage,turn:g.turn.number,hurt:g.zhongHurt??[],owner:z.seat,revision:g.revision}:null;
   try{m=submit(m,a);checkState(m.state);}catch(e){stat.errors.push({seed,rev:g.revision,action,error:String(e)});console.log("NATIVE_SOURCE_REAL_ERROR "+JSON.stringify(stat.errors.at(-1)));break;}
   steps++;const before=project(g),after=project(m.state);assert.equal(zuodingHold(before,after,action),0);assert.ok(bladeLedger(before,after,action)&&zuodingLedger(before,after,action));trace.moves.push({action,next:after});
   if(seed===8&&g.revision>=63&&g.revision<=((declining||nonspade)?66:67)){
    const stage=["direct","evade","menu",declining?"decline":nonspade?"nonspade":"launch","reward"][g.revision-63];const pair={stage,before,after,command:action,bv:bladeView(g),av:bladeView(m.state),events:after.pilot.bladeEvents};assert.deepEqual(before.pilot.bladeEvade,pair.bv.evade);assert.deepEqual(before.pilot.bladeOffer,pair.bv.offer);assert.deepEqual(after.pilot.bladeEvade,pair.av.evade);assert.deepEqual(after.pilot.bladeOffer,pair.av.offer);
    if(!bladePairOK(pair)){console.error("BLADE_LOCAL_REJECT "+JSON.stringify({stage,bv:pair.bv,av:pair.av,command:action,s:{prompt:pair.before.prompt,book:pair.before.book.map(r=>r.point),offer:pair.before.pilot.zhongOffer},t:{prompt:pair.after.prompt,moves:pair.after.transfers,queue:pair.after.pilot.zhongQueued,journal:pair.after.pilot.zhongJournal},events:pair.events}));throw Error("actual local proof rejected "+stage);}
    chain.push(pair);console.log("BLADE_LOCAL_STAGE "+JSON.stringify({stage,bv:pair.bv,av:pair.av,command:action}));}
   if(seed===8&&g.revision>=63&&g.revision<=67)console.log("BLADE_PRIOR_FRAME "+JSON.stringify({declining,revision:g.revision,prompt:q,action,before:{pilot:project(g).pilot.zhongOffer,actor:project(g).actor,resolving:g.resolving,hand:g.players[q.actor].hand,stack:g.stack.slice(-6)},after:{prompt:m.state.prompt,transfers:m.state.transfers,resolving:m.state.resolving,stack:m.state.stack.slice(-6),events:m.state.events.filter(e=>e.seq>g.sequence),nextTurn:m.state.turn.number,nextPhase:m.state.turn.phase}}));
   if(seed===8&&g.revision===66&&declining){const n=project(m.state);assert.ok(!n.transfers.some(t=>[5,21,16].includes(t.id)&&t.dst===2));assert.ok(!n.pilot.zhongQueued.some(z=>z.token===66));assert.ok(m.state.players[4].hand.includes(5));assert.deepEqual(restore(mode,encode(m)).state,m.state);blade.decline={transfers:n.transfers,queues:n.pilot.zhongQueued,hand:m.state.players[4].hand};console.log("BLADE_FOLLOW_DECLINE_ACTUAL "+JSON.stringify(blade));}
   if(seed===8&&g.revision===66&&nonspade){const n=project(m.state),move=n.transfers.find(t=>t.id===21&&t.src===19&&t.dst===2),event=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===4&&e.card===21&&e.target===0&&!e.as);assert.ok(move&&event);assert.ok(!n.pilot.zhongQueued.some(z=>z.token===66));assert.ok(m.state.players[4].hand.includes(5));assert.deepEqual(restore(mode,encode(m)).state,m.state);Object.assign(blade,{move,event,queued:n.pilot.zhongQueued});console.log("BLADE_LOCAL_NONSPADE "+JSON.stringify(blade));}
   if(seed===8&&g.revision===66&&!declining&&!nonspade){const n=project(m.state),move=n.transfers.find(t=>t.id===5&&t.src===19&&t.dst===2),event=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===4&&e.card===5&&e.target===0&&!e.as);const source=n.pilot.zhongQueued[0],checked=n.pilot.zhongChecked[0];assert.ok(move&&event&&source&&checked&&checked.offered);assert.equal(source.token,66);assert.equal(checked.sourceSeq,event.seq);assert.deepEqual(source.targets,[0]);assert.deepEqual(restore(mode,encode(m)).state,m.state);Object.assign(blade,{move,event,source,checked});console.log("BLADE_FOLLOW_ACTUAL "+JSON.stringify(blade));}
   if(seed===8&&!declining&&!nonspade&&g.zhongOffer?.token===66&&q.kind==="pick"){const reward=project(m.state).pilot.zhongJournal[0];assert.ok(reward&&reward.card===5);blade.reward=reward;console.log("BLADE_FOLLOW_REWARD "+JSON.stringify(reward));}
   if(kind){
    const n=project(m.state),e=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===p.seat&&e.card===a.card&&e.as===a.as),moves=costs.map((id,i)=>n.transfers.find(t=>t.id===id&&t.dst===2&&!t.bottom&&t.src===({hand:3,gear:4,stored:6}[source.zones[i]])+4*p.seat));
    assert.ok(e&&moves.every(Boolean));assert.deepEqual(restore(mode,encode(m)).state,m.state);
    const queues=n.pilot.zhongQueued.filter(x=>x.token===a.at);assert.equal(queues.length,0,"unimplemented positive or expected negative: never silently report success if scope already fires");
    if(!pending.some(x=>x.kind===kind))pending.push({kind,seed,source,action,event:e,moves,queued:queues,actualRestore:true});
    console.log("NATIVE_SOURCE_ACTUAL "+JSON.stringify(pending.at(-1)));
   }
  }
  if(!selected){stat.unavailable++;continue;}
  stat.selected++;stat.steps+=steps;
  for(const p of m.state.players)if(p.general)stat.drafted[p.general.name]=(stat.drafted[p.general.name]??0)+1;
  if(m.state.result===null)continue;
  if(seed===8){assert.ok(bladeChainOK(chain));chains.push({declining,nonspade,pairs:chain});if(replayDir){const name=declining?"decline":nonspade?"nonspade":"accept",bytes=JSON.stringify(trace)+"\n";writeFileSync(replayDir+"/blade-"+name+".ndjson",bytes);canonical.push({name,steps,raw:digest(bytes),save:digest(encode(m))});console.log("BLADE_MAIN_FULL_TRACE "+JSON.stringify(canonical.at(-1)));}assert.ok(declining?blade?.decline:nonspade?blade?.event&&blade.queued.length===0:blade?.reward);console.log("BLADE_FOLLOW_TERMINAL "+JSON.stringify({steps,result:m.state.result,save:digest(encode(m)),blade}));}
  stat.terminal++;assert.deepEqual(restore(mode,encode(m)).state,m.state);
  for(const row of pending){observations[row.kind]??={...row,steps,save:digest(encode(m)),result:m.state.result};stat.seen.push(row.kind);console.log("NATIVE_SOURCE_TERMINAL "+JSON.stringify(observations[row.kind]));}
 }
}
console.log("NATIVE_SOURCE_SUMMARY "+JSON.stringify({stats,observed:Object.keys(observations),missing:Object.values(wanted).flat().filter(k=>!observations[k]),scope:"original lawful replay; positives and negatives are observation, not new certification; unknowns retain hold"}));

assert.equal(chains.length,3);const yes=chains.find(x=>!x.declining&&!x.nonspade).pairs,no=chains.find(x=>x.declining).pairs,club=chains.find(x=>x.nonspade).pairs;
function reject(label,pair,change){
 const bad=structuredClone(pair);change(bad);assert.equal(bladePairOK(bad),false,label);Object.assign(bad.before.pilot,{bladeEvade:bad.bv.evade,bladeOffer:bad.bv.offer});Object.assign(bad.after.pilot,{bladeEvade:bad.av.evade,bladeOffer:bad.av.offer,bladeEvents:bad.events});assert.throws(()=>certify(bad.before,bad.after,bad.command),undefined,label);proofNeg.push({label,pair:bad});
}
reject("wrong-origin",yes[1],p=>p.av.evade[0].card=21);
reject("wrong-origin-seq",yes[1],p=>p.av.evade[0].seq++);
reject("wrong-origin-target",yes[1],p=>p.av.evade[0].target=1);
reject("wrong-origin-weapon",yes[1],p=>p.av.evade[0].weapon=145);
reject("missing-evade",yes[2],p=>p.bv.evade=[]);
reject("wrong-defender",yes[2],p=>p.av.offer[0].defense.actor=2);
reject("wrong-response",yes[2],p=>p.av.offer[0].defense.card=45);
reject("missing-real-response-payment",yes[2],p=>p.after.transfers.pop());
reject("forged-response-seq",yes[2],p=>p.av.offer[0].defense.seq++);
reject("wrong-menu-order",yes[2],p=>p.av.offer[0].cards.reverse());
reject("wrong-menu-card",yes[2],p=>p.av.offer[0].cards[0]=143);
reject("omitted-menu-card",yes[2],p=>p.av.offer[0].cards.pop());
reject("missing-offer",yes[3],p=>p.bv.offer=[]);
reject("wrong-launch-index",yes[3],p=>p.command.choice=1);
reject("wrong-launch-source",yes[3],p=>p.after.pilot.zhongQueued[0].source=3);
reject("wrong-launch-zone",yes[3],p=>p.after.transfers[0].src=20);
reject("fake-launch-event",yes[3],p=>p.events[0].card=21);
reject("decline-as-accept",no[3],p=>p.command.choice=0);
reject("decline-paid-card",no[3],p=>p.after.transfers.push({id:5,src:19,dst:2,bottom:false}));
reject("decline-forged-source",no[3],p=>p.after.pilot.zhongQueued=structuredClone(yes[3].after.pilot.zhongQueued));
reject("wrong-followup-draw",yes[4],p=>p.after.pilot.zhongJournal[0].target=2);
reject("nonspade-forged-source",club[3],p=>p.after.pilot.zhongQueued=structuredClone(yes[3].after.pilot.zhongQueued));
reject("nonspade-missing-settle",club[3],p=>p.after.transfers.pop());
reject("nonspade-wrong-damage-target",club[3],p=>p.after.pilot.zhongDamage[0].target=2);
reject("nonspade-wrong-index",club[3],p=>p.command.choice=0);
reject("omitted-evade-creation",yes[1],p=>p.av.evade=[]);
reject("omitted-menu-creation",yes[2],p=>p.av.offer=[]);
reject("omitted-entire-launch-source",yes[3],p=>{for(const k of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"])p.after.pilot[k]=[];});
const opening=project(newMatch(mode,8).state);checkOpening(opening);
for(const [field,values] of [["bladeEvade",yes[1].after.pilot.bladeEvade],["bladeOffer",yes[2].after.pilot.bladeOffer],["bladeEvents",yes[3].after.pilot.bladeEvents]]){const forged=structuredClone(opening);forged.pilot[field]=structuredClone(values);assert.throws(()=>checkOpening(forged));}
const cross=structuredClone(chains[0].pairs);cross[2].bv.evade[0].seq++;assert.equal(bladeChainOK(cross),false);
const wire=[yes[0].before,yes[1].after,yes[2].after,yes[3].after,no[3].after,club[3].after],missing=[];for(const [i,frame] of wire.entries())for(const f of ["bladeEvade","bladeOffer","bladeEvents"]){const bad=structuredClone(frame);delete bad.pilot[f];missing.push({label:i+"/"+f,frame:bad});}
for(const [base,field,keys] of [[yes[1].after,"bladeEvade",["source","target","card","weapon","turn","seq"]],[yes[2].after,"bladeOffer",["source","target","card","weapon","turn","seq","defense","cards"]],[yes[3].after,"bladeEvents",["type","actor","card","as","seq","turn"]]])for(const name of keys){const bad=structuredClone(base);delete bad.pilot[field][0][name];missing.push({label:field+"/"+name,frame:bad});}
for(const name of ["actor","card","seq"]){const bad=structuredClone(yes[2].after);delete bad.pilot.bladeOffer[0].defense[name];missing.push({label:"bladeOffer/defense/"+name,frame:bad});}
writeFileSync(process.argv[2]??"blade-main-wire.json",JSON.stringify({chains,negative:proofNeg,cross,wire,missing,canonical}));
console.log("BLADE_LOCAL_PROOF "+JSON.stringify({chains:chains.map(x=>({declining:x.declining,stages:x.pairs.map(p=>p.stage)})),actualPairs:chains.reduce((n,x)=>n+x.pairs.length,0),negative:proofNeg.map(x=>x.label),crossRejected:true,openingRejected:3,wire:wire.length,missing:missing.length,canonical,scope:"actual private Blade core integration in independent Zhong trial, not whole hero"}));
