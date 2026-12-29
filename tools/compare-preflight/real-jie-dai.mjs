import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,perspective,restore,encode,chooseBotAction,legalActions} from "../../engine/index.ts";
import {distance} from "../../engine/rules.ts";
import {isBlack} from "../../engine/cards.ts";
import {project,command,certify,authorize} from "../../engine/kernel.ts";
import {gateMatches} from "../../engine/atomic/gate-check.ts";
const version="msgs-1556-classic",mode=pilotIdentity(5,version),dir=".nsh/verify/jie-dai";
const hostOnly=process.argv.includes("--host-only"),search=process.argv.includes("--search");
const hash=s=>createHash("sha256").update(s).digest("hex");
mkdirSync(dir,{recursive:true});
function run(seed,policy="accept"){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]};let offers=0,rideCues=0,ambushCues=0,paid=[],targets=[],blocked=[],opposite=[],ride=[],restores=0,negatives=[],declined=0,expired=0;
 const corrupt=(name,s,t,c,fn)=>{const bad=structuredClone(t);fn(bad);assert.equal(gateMatches(s,bad,c),false,name);assert.throws(()=>certify(s,bad,c));negatives.push({name,at:s.revision,bad});};
 for(let i=0;i<2000&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g),tag=before.pilot.tag,draft=v.candidates.findIndex(h=>h.versionKey===version);
  const dai=g.players.find(p=>p.general?.versionKey===version);let a;
  if(dai&&dai.life==="alive"&&!g.draft){
   for(const p of g.players.filter(p=>p.seat!==dai.seat&&p.life!=="dead")){const actual=distance(g,dai.seat,p.seat);const live=g.players.filter(p=>p.life!=="dead").map(p=>p.seat),gap=Math.abs(live.indexOf(p.seat)-live.indexOf(dai.seat));const plain=Math.max(1,Math.min(gap,live.length-gap)+Number(p.equipment.defensive!=null)-Number(dai.equipment.offensive!=null));if(actual<plain&&!ride.some(x=>x.seat===p.seat))ride.push({at:g.revision,seat:p.seat,actual,plain});}
  }
  if(g.draft&&draft>=0)a=v.actions[draft];
  else if(tag==="gateOffer"){
   offers++;a=v.actions[policy==="decline"?1:0];if(policy==="decline")declined++;
  }else if(tag==="gatePay"){
   const prefer=g.players.find(p=>p.seat!==q.actor&&p.role!==dai.role&&p.life==="alive"&&p.hand.some(i=>g.scenario.cards[i].name==="闪"));
   const opts=q.options.map(o=>o.card);let ix=0;
   const desired=policy==="black"?true:policy==="red"?false:null;
   if(policy==="mount"){const mount=g.players[q.actor].equipment.offensive;const at=opts.indexOf(mount);if(at>=0)ix=at;}
   if(desired!==null){const at=opts.findIndex(i=>isBlack(g.scenario.cards[i])===desired);if(at>=0)ix=at;}
   else if(prefer&&policy!=="mount"){const dodge=prefer.hand.find(i=>g.scenario.cards[i].name==="闪"),same=opts.findIndex(i=>isBlack(g.scenario.cards[i])===isBlack(g.scenario.cards[dodge]));if(same>=0)ix=same;}
   a=v.actions[ix];
  } else if(tag==="gateTarget"){
   const black=isBlack(g.scenario.cards[g.materialGate.paid]);const opts=q.options.map(o=>o.target);
   let ix=opts.findIndex(i=>g.players[i].hand.some(id=>g.scenario.cards[id].name==="闪"&&isBlack(g.scenario.cards[id])===black));if(ix<0)ix=0;
   a=v.actions[ix];
  }else{
   const ban=g.materialGate?.ban;
   if(ban?.turn===g.turn.number&&q.actor===ban.target){
    // Only a counterfactual copy is altered. The canonical game stays untouched.
    const unbanned=restore(mode,encode(m)).state;delete unbanned.materialGate.ban;
    const prevented=legalActions(unbanned).filter(a=>(a.type==="play"||a.type==="respond")&&(a.materials??[a.card]).length&&(a.materials??[a.card]).every(id=>isBlack(g.scenario.cards[id])===ban.black));
    for(const x of prevented){assert.ok(!v.actions.some(y=>JSON.stringify(y)===JSON.stringify(x)));const r=trySubmit(m,x);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));assert.throws(()=>authorize(before,command(x)));negatives.push({name:"blocked-"+(ban.black?"black":"red")+"-"+q.kind,at:g.revision,badAction:command(x)});blocked.push({at:g.revision,actor:q.actor,type:x.type,prompt:q.kind,black:ban.black,card:x.card});}
    const oppositeActs=v.actions.filter(a=>(a.type==="play"||a.type==="respond")&&(a.materials??[a.card]).length&&!(a.materials??[a.card]).every(id=>isBlack(g.scenario.cards[id])===ban.black));
    if(oppositeActs.length){a=oppositeActs[0];authorize(before,command(a));opposite.push({at:g.revision,actor:q.actor,type:a.type,prompt:q.kind,card:a.card});}
   }
   if(!a&&q.kind==="play"&&g.materialGate?.ban?.turn===g.turn.number&&q.actor===g.turn.seat){
    const attack=v.actions.find(x=>x.type==="play"&&x.target===g.materialGate.ban.target&&g.scenario.cards[x.card].effect.kind==="attack");if(attack)a=attack;
   }
   a??=chooseBotAction(v);
  }
  if(tag.startsWith("gate")){
   for(const p of g.players.filter(x=>x.seat!==q.actor)){const view=perspective(g,p.seat);assert.equal(view.actions.length,0);assert.equal(view.prompt.options.length,0);}
   for(const x of [{...a,at:a.at-1},{...a,actor:(a.actor+1)%g.players.length},{...a,index:9999}]){const r=trySubmit(m,x);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
   const restored=restore(mode,encode(m));assert.equal(encode(restored),encode(m));restores++;assert.equal(encode(submit(restored,a)),encode(submit(m,a)));assert.deepEqual(project(m.state),before,"previous true match projection is unchanged after branch");
  }
  const n=submit(m,a),after=project(n.state),cmd=command(a);assert.ok(gateMatches(before,after,cmd));trace.moves.push({action:cmd,next:after});
  const cues=n.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===version);
  for(const e of cues){assert.equal(e.origin.sourceId,"printed");if(e.origin.branchId==="ride"){assert.equal(e.origin.skillId,"sk-4778");rideCues++;}else{assert.equal(e.origin.branchId,"ambush");assert.equal(e.origin.skillId,"sk-4780");ambushCues++;}}
  if(tag==="gateOffer")assert.equal(cues.filter(e=>e.origin.branchId==="ambush").length,a.index===0?1:0);
  else assert.equal(cues.filter(e=>e.origin.branchId==="ambush").length,0);
  if(tag==="gateOffer"&&a.index===0&&after.pilot.tag==="gatePay")corrupt("omit-draw",before,after,cmd,t=>{t.transfers=t.transfers.filter(m=>!(m.src===0&&m.dst===3+4*g.turn.seat));});
  if(tag==="gatePay"){paid.push({at:g.revision,card:q.options[a.index].card,paid:after.pilot.gatePaid,source:g.players[q.actor].hand.includes(q.options[a.index].card)?"hand":g.players[q.actor].equipment.offensive===q.options[a.index].card?"offensive":"gear"});if(after.pilot.tag==="gateTarget"){corrupt("wrong-payment",before,after,cmd,t=>t.pilot.gatePaid=[]);corrupt("wrong-target-menu",before,after,cmd,t=>t.pilot.gateMenu=[]);
    corrupt("payment-colour",before,after,cmd,t=>t.pilot.gatePaid[1]^=1);
    corrupt("payment-route",before,after,cmd,t=>t.transfers[0].bottom=true);
    if(paid.at(-1).source==="offensive"){assert.ok(!after.people[g.turn.seat].slots.includes("offensive"));corrupt("mount-wrong-distance-menu",before,after,cmd,t=>{t.pilot.gateMenu.push(t.owner);t.count++;});}}}
  if(tag==="gateTarget"&&after.pilot.materialBan.length){targets.push({at:g.revision,turn:g.turn.number,card:g.materialGate.paid,ban:after.pilot.materialBan});corrupt("wrong-colour",before,after,cmd,t=>t.pilot.materialBan[1]=1-t.pilot.materialBan[1]);corrupt("wrong-target",before,after,cmd,t=>t.pilot.materialBan[0]=g.turn.seat);corrupt("omitted-ban",before,after,cmd,t=>t.pilot.materialBan=[]);}
  if(before.pilot.materialBan.length&&before.turn!==after.turn){expired++;assert.deepEqual(after.pilot.materialBan,[]);}
  m=n;
 }
 assert.ok(m.state.result);if(offers){assert.equal(rideCues,1);assert.equal(ambushCues,offers-declined);}assert.equal(encode(restore(mode,encode(m))),encode(m));const skill=m.state.events.filter(e=>e.type==="skill"&&e.origin?.versionKey===version);
 const raw=JSON.stringify(trace)+"\n";return {summary:{seed,policy,steps:trace.moves.length,result:m.state.result,offers,declined,rideCues,ambushCues,paid,targets,blocked,opposite,ride,expired,restores,negatives:negatives.map(x=>({name:x.name,at:x.at})),save:hash(encode(m)),trace:hash(raw),remainingSkillLog:skill.map(e=>e.origin.branchId)},trace,raw,negatives};
}
function proof(name,r){const path=dir+"/"+name+".ndjson";writeFileSync(path,r.raw);if(hostOnly)return;const exe="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");const rr=spawnSync(exe,["verify",path],{encoding:"utf8"});assert.equal(rr.status,0,rr.stderr);assert.match(rr.stdout,/Lean accepted 1 complete match/);
 const seen=new Set();for(const n of r.negatives){if(seen.has(n.name))continue;seen.add(n.name);const t=structuredClone(r.trace);if(n.badAction)t.moves[n.at].action=n.badAction;else t.moves[n.at].next=n.bad;const p=dir+"/negative-"+name+"-"+n.name+".ndjson";writeFileSync(p,JSON.stringify(t)+"\n");const rr=spawnSync(exe,["verify",p],{encoding:"utf8"});assert.equal(rr.status,1,rr.stdout);assert.ok(rr.stderr.includes("rejected after revision "+n.at+","),rr.stderr);}
 console.log("JIE_DAI_LEAN "+JSON.stringify({name,steps:r.summary.steps,classes:[...seen]}));}
if(search){let found=0;const policy=process.argv.includes("--search-black")?"black":process.argv.includes("--search-mount")?"mount":"accept";for(let seed=0;seed<80;seed++)try{const r=run(seed,policy);if(r.summary.offers&&r.summary.targets.length&&r.summary.ride.length){console.log("JIE_DAI_SEARCH "+JSON.stringify(r.summary));if(policy==="mount"?r.summary.paid.some(x=>x.source==="offensive"):r.summary.blocked.some(x=>policy!=="black"||x.black)&&r.summary.expired&&r.summary.opposite.length){found++;if(found>=3)break;}}}catch(e){console.log("JIE_DAI_SEARCH_FAILURE "+JSON.stringify({seed,message:e.message}));} }
else {const seed=Number(process.argv[2]??0),policy=process.argv[3]??"accept";const r=run(seed,policy);assert.ok(r.summary.offers);if(policy!=="decline")assert.ok(r.summary.targets.length&&r.summary.ride.length);proof(policy+"-"+seed,r);console.log("JIE_DAI_ACTUAL "+JSON.stringify(r.summary));}
