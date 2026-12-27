// Independent actual Zuoding transition ledger and real private menu witnesses.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify,checkOpening} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {zuodingSkill,huomoSkill} from "../engine/abilities/h4c-zhong-binding.ts";
const ver="msgs-2593-classic",mode=pilotIdentity(5,ver),prefix=zuodingSkill.key+"/seen/";
const counts={games:0,steps:0,queued:0,checked:0,offered:0,blocked:0,accepted:0,declined:0,draw1:0,draw0:0,restores:0,hostReject:0,damage:0,crossPhaseDamage:0,playDamage:0,otherDamage:0,multiTarget:0,bothSafe:0,ownerSafeTargetHurt:0,ownerHurtTargetSafe:0,bothHurt:0,distinctBothHurt:0,checkedBeforeDamage:0,checkedBeforeHealth:0,playEntryDamage:0,delayedCheck:0};
const cases=[],negative=[],seen=new Set(),samples={},rows=[],unavailable=[];
const reject=(label,pair,mutate)=>{if(seen.has(label))return;const bad=structuredClone(pair);mutate(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));seen.add(label);negative.push({label,pair:bad,hold:null});};
let real;
for(const seed of [2]){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
 const opening=project(m.state);checkOpening(opening);
 for(const flag of [prefix+"999","huomo/0/杀"]){const bad=structuredClone(opening);bad.flags.push(flag);assert.throws(()=>checkOpening(bad));}
 assert.ok(!opening.pilot.zhongSources.length&&!opening.pilot.zhongOffer.length&&!opening.pilot.zhongDamage.length&&!opening.pilot.zhongHurt.length);
 while(m.state.prompt&&steps<5000){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver);
  const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
  let a,chosen;
  if(g.draft&&idx>=0){a=v.actions[idx];selected=true;assert.deepEqual(v.candidates[idx].skills,[huomoSkill.key,zuodingSkill.key]);}
  else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"){
   const opts=q.options.map(o=>o.steps[0]),offer=opts[0].offer;
   assert.deepEqual(offer,g.zhongOffer);assert.deepEqual(opts.slice(0,-1).map(x=>x.target),offer.eligible);assert.equal(opts.at(-1).target,null);
   assert.ok(opts.every(x=>x.kind==="zhong"&&x.stage==="choose"&&JSON.stringify(x.offer)===JSON.stringify(offer)));
   const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
   assert.deepEqual(restore(mode,encode(m)).state,g);counts.restores++;
   a=v.actions[seed%3===0?opts.length-1:Math.max(0,offer.eligible.findIndex(i=>(g.zhongHurt??[]).includes(i)))];chosen=opts[a.index].target;
   for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const rejected=trySubmit(m,bad);assert.equal(rejected.accepted,false);assert.equal(encode(rejected.match),encode(m));counts.hostReject++;}
  }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat){
   const attack=v.actions.find(a=>a.type==="play"&&a.target===hero.seat&&!a.as&&g.scenario.cards[a.card].name.endsWith("杀"));
   const spade=v.actions.find(a=>a.type==="play"&&!a.as&&!a.materials&&g.scenario.cards[a.card].suit==="♠"&&a.target!=null);
   const other=seed>=7&&(g.zhongHurt??[]).includes(hero.seat)&&!counts.distinctBothHurt?v.actions.find(a=>a.type==="play"&&!a.as&&a.target!=null&&a.target!==hero.seat&&!(g.zhongHurt??[]).includes(a.target)&&["杀","火杀","雷杀","决斗","火攻","南蛮入侵","万箭齐发"].includes(g.scenario.cards[a.card].name)):undefined;
   a=(!(g.zhongHurt??[]).includes(hero.seat)?attack:undefined)??other??spade??chooseBotAction(plain);
  }else a=chooseBotAction(plain);
  const action=command(a),p=g.players[q.actor];
  if(g.revision===169){assert.equal(action.actor,4);assert.equal(p.general.name,"吕布");assert.equal(action.name,"");assert.equal(action.costs[0],143);assert.ok(p.storage.includes(143)&&!p.hand.includes(143)&&!Object.values(p.equipment).includes(143));assert.equal(printed(g,p,143).suit,"♠");}
  m=submit(m,a);checkState(m.state);steps++;
  if(g.revision===169){const next=project(m.state),payment=next.transfers.find(m=>m.id===143&&m.src===22&&m.dst===2&&!m.bottom),event=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===4&&e.card===143&&!e.as),z=next.pilot.zhongQueued[0],w=next.pilot.zhongChecked[0];assert.ok(payment&&event&&z&&w);assert.equal(m.state.players[4].storage.includes(143),false);assert.equal(z.card,143);assert.equal(z.token,169);assert.equal(w.sourceSeq,event.seq);assert.deepEqual(z.targets,[4]);assert.equal(w.offered,true);assert.deepEqual(restore(mode,encode(m)).state,m.state);real={seed,stamp:169,actor:4,general:p.general.name,storage:p.storage,afterStorage:m.state.players[4].storage,equipment:p.equipment,raw:g.scenario.cards[143],effective:printed(g,p,143).suit,payment,event,source:z,checked:w};console.log("STORED_PRINTED_ACTUAL "+JSON.stringify(real));}
  if(g.zhongOffer?.token===169&&q.kind==="pick"){const j=project(m.state).pilot.zhongJournal[0];assert.equal(j.card,143);assert.equal(j.target,4);assert.equal(j.draw,1);real.reward=j;console.log("STORED_PRINTED_REWARD "+JSON.stringify(j));}
 }
 assert.ok(selected&&m.state.result!==null&&real?.reward);assert.deepEqual(restore(mode,encode(m)).state,m.state);console.log("STORED_PRINTED_TERMINAL "+JSON.stringify({steps,real,scope:"original no Zuoding proof hook; real legal Game, not current certified candidate"}));
}
