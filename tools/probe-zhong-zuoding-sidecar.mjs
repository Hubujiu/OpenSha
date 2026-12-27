// Isolated Zhong Yao test profile contains Zuoding only. No real full hero or Huomo/Lean/Ranked claim.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
import {mkdirSync,writeFileSync} from "node:fs";
import {checkZhongWitness,phaseHurt} from "./zhong-zuoding-sidecar-check.mjs";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zuodingSkill} from "../engine/abilities/h4c-zhong-binding.ts";
const ver="msgs-2593-classic",mode=pilotIdentity(5,ver);
const counts={games:0,steps:0,windows:0,offered:0,blocked:0,accepted:0,declined:0,draw1:0,draw0:0,restores:0,stale:0,invalid:0,bothSafe:0,ownerSafeTargetHurt:0,ownerHurtTargetSafe:0,bothHurt:0,multiTarget:0,distinctBothHurt:0};
const samples={},rows=[],unavailableSeeds=[],evidence=[],skipped={};
for(let seed=1;seed<=24;seed++){
  const decline=seed%3===0;
  let m=newMatch(mode,seed),steps=0,heroSelected=false,offered=0,accepted=0,declined=0;
  assert.ok(m.state.draft);
  if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){
    unavailableSeeds.push(seed);console.log("ZHONG_DRAFT_UNAVAILABLE "+seed);continue;
  }
  const checked=new Map(),menus=new Set(),history=[],pendingWitness=new Map();
  while(m.state.prompt&&steps<5000){
    const g=m.state,q=g.prompt,v=perspective(g,q.actor);
    const selected=v.candidates.findIndex(h=>h.versionKey===ver);
    const hero=g.players.find(p=>p.general?.versionKey===ver);
    let act,offer,chosen;
    if(g.draft&&selected>=0){act=v.actions[selected];heroSelected=true;assert.deepEqual(v.candidates[selected].skills,[zuodingSkill.key]);}
    else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"){
      const options=q.options.map(o=>o.steps[0]),first=options[0];
      assert.ok(first.kind==="zhong"&&first.stage==="choose");offer=first.offer;
      assert.equal(g.players[q.actor].general.versionKey,ver);assert.equal(offer.owner,q.actor);
      assert.ok(checked.has(offer.sourceSeq));assert.ok(!menus.has(offer.sourceSeq));menus.add(offer.sourceSeq);offered++;
      assert.deepEqual(options.slice(0,-1).map(o=>o.target),offer.eligible);
      for(const opt of options){assert.equal(opt.kind,"zhong");assert.equal(opt.stage,"choose");assert.deepEqual(opt.offer,offer);}
      assert.equal(options.at(-1).target,null);
      const from=g.events.find(e=>e.seq===offer.sourceSeq);
      assert.ok(from&&from.type==="play"&&from.actor===offer.source&&from.card===offer.card&&!from.as);
      assert.equal(g.scenario.cards[offer.card].suit,"♠");
      assert.equal(g.turn.phase,"play");assert.equal(g.turn.seat,offer.source);assert.notEqual(offer.source,offer.owner);
      assert.ok(g.resolving.includes(offer.card));assert.ok(!g.turn.flags.includes(zuodingSkill.key+"/seen/"+offer.sourceSeq));
      const other=perspective(g,(q.actor+1)%g.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      assert.deepEqual(restore(mode,encode(m)).state,g);counts.restores++;
      const index=decline?options.length-1:Math.max(0,offer.eligible.findIndex(i=>(g.zhongHurt??[]).includes(i)));
      act=v.actions[index];chosen=options[index].target;
      for(const [kind,bad] of [["stale",{...act,at:g.revision+1}],["invalid",{...act,index:9999}]]){
        const reject=trySubmit(m,bad);assert.equal(reject.accepted,false);assert.equal(encode(reject.match),encode(m));counts[kind]++;
      }
    }else if(q.kind==="play"&&hero?.life==="alive"&&g.turn.seat!==hero.seat){
      const attack=v.actions.find(a=>a.type==="play"&&a.target===hero.seat&&!a.as&&v.scenario.cards[a.card].name.endsWith("杀"));
      const spade=v.actions.find(a=>a.type==="play"&&!a.as&&!a.materials&&v.scenario.cards[a.card].suit==="♠"&&a.target!=null);
      const damageOther=seed>=7&&(g.zhongHurt??[]).includes(hero.seat)&&!counts.distinctBothHurt?v.actions.find(a=>a.type==="play"&&!a.as&&a.target!=null&&a.target!==hero.seat&&!(g.zhongHurt??[]).includes(a.target)&&["杀","火杀","雷杀","决斗","火攻","南蛮入侵","万箭齐发"].includes(v.scenario.cards[a.card].name)):undefined;
      act=(!(g.zhongHurt??[]).includes(hero.seat)?attack:undefined)??damageOther??spade??chooseBotAction(v);
    }else act=chooseBotAction(v);
    try{m=submit(m,act);checkState(m.state);}catch(e){console.error("ZHONG_ACTUAL_ERROR "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,action:act,error:String(e)}));throw e;}
    steps++;
    history.push({before:project(g),entry:{action:command(act),next:project(m.state)},events:m.state.events.filter(e=>e.seq>g.sequence)});
    for(const w of m.state.zhongChecked??[]){
      assert.ok(!checked.has(w.sourceSeq));checked.set(w.sourceSeq,w);counts.windows++;
      const src=m.state.events.find(e=>e.seq===w.sourceSeq);
      assert.ok(src&&src.type==="play"&&src.actor===w.source&&src.card===w.card&&!src.as);
      const start=m.state.events.findLast(e=>e.seq<=w.checkedSeq&&e.type==="phase"&&e.phase==="play"&&e.actor===w.source&&e.turn===w.turn);
      assert.ok(start,"no real play-phase start");
      const damage=[...new Set(m.state.events.filter(e=>e.seq>start.seq&&e.seq<=w.checkedSeq&&e.turn===w.turn&&e.type==="damage"&&e.amount>0).map(e=>e.actor))];
      assert.deepEqual(w.hurt,damage);
      const expected=w.targets.filter(i=>w.alive.includes(i)&&(!damage.includes(w.owner)||!damage.includes(i)));
      assert.deepEqual(w.eligible,expected);assert.equal(w.offered,expected.length>0);
      if(w.targets.length>1)counts.multiTarget++;
      if(w.offered)counts.offered++;else counts.blocked++;
      const sourceIndex=history.findIndex(h=>h.events.some(e=>e.seq===w.sourceSeq));
      const phaseIndex=history.findIndex(h=>h.events.some(e=>e.seq===start.seq));
      const sourcePair=history[sourceIndex];
      if(!sourcePair||phaseIndex<0||phaseIndex>=sourceIndex||sourceIndex!==history.length-1){
        skipped["source-or-phase-boundary"]=(skipped["source-or-phase-boundary"]??0)+1;
      }else{
        const sample={seed,window:w,prefix:history.slice(phaseIndex,sourceIndex).map(h=>({before:h.before,entry:h.entry})),
          sourcePair:{before:sourcePair.before,entry:sourcePair.entry},choicePair:null,journal:null};
        const actualHurt=phaseHurt(sample);
        if(actualHurt===null||actualHurt.length!==w.hurt.length||actualHurt.some(i=>!w.hurt.includes(i))){
          skipped["phase-damage-boundary"]=(skipped["phase-damage-boundary"]??0)+1;
        }else if(w.targets.some(i=>w.alive.includes(i)!==(sourcePair.entry.next.people[i]?.life===0))){
          skipped["target-life-after-window"]=(skipped["target-life-after-window"]??0)+1;
        }else if(w.offered)pendingWitness.set(w.sourceSeq,sample);
        else evidence.push(sample);
      }
      for(const target of w.alive){
        const ownerHurt=damage.includes(w.owner),targetHurt=damage.includes(target);
        const kind=ownerHurt?(targetHurt?"bothHurt":"ownerHurtTargetSafe"):(targetHurt?"ownerSafeTargetHurt":"bothSafe");
        counts[kind]++;if(kind==="bothHurt"&&target!==w.owner){counts.distinctBothHurt++;samples.distinctBothHurt??={seed,sourceSeq:w.sourceSeq,owner:w.owner,target,damage,eligible:w.eligible,offered:w.offered};}samples[kind]??={seed,sourceSeq:w.sourceSeq,source:w.source,card:w.card,owner:w.owner,target,damage,eligible:w.eligible,offered:w.offered};
      }
    }
    if(offer){
      const found=(m.state.zhongJournal??[]).filter(j=>j.sourceSeq===offer.sourceSeq);
      assert.equal(found.length,1);const j=found[0];assert.equal(j.target,chosen);
      if(m.state.turn.number===g.turn.number)assert.ok(m.state.turn.flags.includes(zuodingSkill.key+"/seen/"+offer.sourceSeq));
      const publicEvents=m.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId===zuodingSkill.id);
      assert.equal(publicEvents.length,chosen===null?0:1);
      const pending=pendingWitness.get(offer.sourceSeq);
      if(pending){const pair=history.at(-1);pending.choicePair={before:pair.before,entry:pair.entry};pending.journal=j;evidence.push(pending);}
      if(chosen===null){assert.equal(j.draw,0);assert.equal(j.start,j.end);counts.declined++;declined++;}
      else{
        assert.equal(publicEvents[0].origin.branchId,"draw");assert.equal(publicEvents[0].origin.sourceId,"printed");assert.equal(publicEvents[0].actor,offer.owner);
        const actual=m.state.transfers.slice(j.start,j.end).filter(move=>move.src===0&&move.dst===3+4*chosen);
        const expected=Math.min(1,g.drawPile.length+g.discardPile.length);
        assert.equal(j.draw,expected);assert.equal(actual.length,expected);
        if(expected)counts.draw1++;else counts.draw0++;
        counts.accepted++;accepted++;
        samples.actualDraw??={seed,sourceSeq:j.sourceSeq,source:j.source,card:j.card,owner:j.owner,target:chosen,slice:actual};
      }
    }
  }
  assert.ok(m.state.result!==null);assert.ok(heroSelected,"available trial hero not selected at seed "+seed);assert.deepEqual(restore(mode,encode(m)).state,m.state);
  for(const [id,w] of checked)assert.equal(menus.has(id),w.offered);
  counts.games++;counts.steps+=steps;rows.push({seed,steps,offered,accepted,declined,windows:checked.size});
  if(counts.accepted&&counts.declined&&counts.bothSafe&&counts.ownerSafeTargetHurt&&counts.ownerHurtTargetSafe&&counts.bothHurt&&counts.multiTarget&&counts.distinctBothHurt)break;
}
const representative=new Map();
for(const sample of evidence){
  assert.ok(checkZhongWitness(sample),"narrow actual witness rejected seed "+sample.seed+" seq "+sample.window.sourceSeq);
  const w=sample.window;
  const keys=[];
  for(const target of w.alive){
    const own=w.hurt.includes(w.owner),t= w.hurt.includes(target);
    keys.push(own?(t?(target===w.owner?"bothHurtSame":"bothHurtDistinct"):"ownerHurtTargetSafe"):(t?"ownerSafeTargetHurt":"bothSafe"));
  }
  if(w.targets.length>1)keys.push("multiTarget");
  if(!w.offered)keys.push("blocked");
  else keys.push(sample.journal.target===null?"declined":"accepted");
  for(const key of keys)if(!representative.has(key))representative.set(key,sample);
}
const witnesses=[...new Set(representative.values())];
const negatives=[];
function neg(label,sample,mutate){const bad=structuredClone(sample);mutate(bad);assert.equal(checkZhongWitness(bad),false,label);negatives.push({label,sample:bad});}
const accepted=representative.get("accepted"),blocked=representative.get("blocked"),multi=representative.get("multiTarget");
assert.ok(accepted&&blocked&&multi);
neg("wrong-card",accepted,b=>b.window.card=(b.window.card+1)%162);
neg("forged-phase-hurt",accepted,b=>b.window.hurt.includes(b.window.owner)?b.window.hurt=b.window.hurt.filter(i=>i!==b.window.owner):b.window.hurt.push(b.window.owner));
neg("wrong-draw-recipient",accepted,b=>b.journal.target=(b.journal.target+1)%b.choicePair.before.people.length);
neg("wrong-draw-amount",accepted,b=>b.journal.draw+=1);
neg("wrong-source-owner",accepted,b=>b.window.source=b.window.owner);
neg("blocked-forged-eligible",blocked,b=>b.window.eligible=[b.window.owner]);
neg("multi-target-omission",multi,b=>b.window.targets=b.window.targets.slice(1));
mkdirSync(".nsh/verify/zhong-zuoding",{recursive:true});writeFileSync(".nsh/verify/zhong-zuoding/witness.json",JSON.stringify({cases:witnesses,negative:negatives}));
console.log("ZHONG_NARROW_TS "+JSON.stringify({actualWindows:evidence.length,representatives:[...representative.keys()],unique:witnesses.length,negative:negatives.map(n=>n.label),skipped,lean:"not-run"}));
console.log("ZHONG_ZUODING_HOST "+JSON.stringify({counts,rows,samples,unavailableSeeds,missing:["accepted","declined","bothSafe","ownerSafeTargetHurt","ownerHurtTargetSafe","bothHurt","multiTarget","distinctBothHurt"].filter(k=>!counts[k]),lean:"not-run",huomo:"not-implemented",roster:"isolated Zuoding-only trial"}));
