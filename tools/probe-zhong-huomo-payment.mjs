// Scoped actual engine payment model in cloned real Game prompts.
// No legalActions registration, no virtual card effect executed; no full hero.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,perspective,checkState} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhongHero,huomoSkill,zuodingSkill} from "../engine/abilities/h4c-zhong-binding.ts";
import {prepareHuomo,moveHuomoCost,huomoForms,huomoBudget} from "../engine/abilities/h4c-zhong-huomo-model.ts";
import {takeTop} from "../engine/zones.ts";
import {receive} from "../engine/movement.ts";
const mode=pilotIdentity(5,zhongHero.versionKey),samples={},counts={games:0,steps:0,active:0,evade:0,borrow:0,rescue:0,negative:0,top:0,gear:0};
const blackNonbasic=c=>c.family!=="基本"&&(c.suit==="♠"||c.suit==="♣");
function independentClone(g,actor){
  const h=structuredClone(g),p=h.players[actor];
  p.general={...p.general,skills:[huomoSkill.key,zuodingSkill.key]};
  checkState(h);return h;
}
function insertHand(g,actor,pred){
  const i=g.drawPile.findIndex(id=>pred(g.scenario.cards[id]));
  assert.ok(i>=0);const id=g.drawPile.splice(i,1)[0];g.players[actor].hand.push(id);return id;
}
function pay(g,actor,cost,name,kind,origin){
  const plan=prepareHuomo(g,actor,cost,name,g.revision);assert.ok(plan);
  assert.equal(plan.virtual.suit,null);assert.equal(plan.virtual.rank,null);assert.deepEqual(plan.virtual.materials,[]);
  assert.equal("card" in plan.virtual,false);assert.equal(plan.virtual.source,huomoSkill.key);
  const before=JSON.stringify(g);
  assert.equal(moveHuomoCost(g,{...plan,revision:plan.revision+1}),undefined);assert.equal(JSON.stringify(g),before);counts.negative++;
  assert.equal(moveHuomoCost(g,{...plan,virtual:{...plan.virtual,suit:"♠"}}),undefined);assert.equal(JSON.stringify(g),before);counts.negative++;
  const proof=moveHuomoCost(g,plan);assert.ok(proof);
  assert.equal(g.drawPile.at(-1),cost);assert.ok(!g.resolving.includes(cost));
  const slice=g.transfers.slice(proof.start,proof.end);
  assert.deepEqual(slice.filter(t=>t.id===cost),[{id:cost,src:origin,dst:0,bottom:false}]);
  assert.ok(g.turn.flags.includes(huomoBudget(actor,name)));checkState(g);
  const after=JSON.stringify(g);
  assert.equal(moveHuomoCost(g,plan),undefined);assert.equal(JSON.stringify(g),after);counts.negative++;
  const id=takeTop(g);assert.equal(id,cost);receive(g,g.players[actor],id,0);checkState(g);counts.top++;
  if(name.endsWith("杀")){
    const forms=huomoForms(g,actor,cost);
    assert.ok(!forms.some(x=>x.endsWith("杀")));counts.negative++;
    if(kind==="play"){assert.ok(forms.includes("桃")&&forms.includes("酒"));}
  }else assert.ok(!huomoForms(g,actor,cost).includes(name));
  samples[kind]??={actor,cost,origin,face:name,virtual:proof.virtual,physical:slice,actualTakeTop:id};
}
for(let seed=1;seed<=24;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===zhongHero.versionKey))continue;
 while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===zhongHero.versionKey);
   const hero=g.players.find(p=>p.general?.versionKey===zhongHero.versionKey);
   if(hero&&q.actor===hero.seat&&["play","evade","borrow","rescue"].includes(q.kind)&&
      !samples[q.kind]&&(hero.life==="alive"||q.kind==="rescue"&&q.target===hero.seat&&hero.life==="dying")){
     const material=hero.hand.find(id=>blackNonbasic(g.scenario.cards[id]));
     if(material!==undefined){
       const fixture=independentClone(g,hero.seat),name=q.kind==="evade"?"闪":q.kind==="rescue"?"桃":"杀";
       const ctl=insertHand(fixture,hero.seat,c=>c.family!=="基本"&&(c.suit==="♥"||c.suit==="♦"));
       const basic=insertHand(fixture,hero.seat,c=>c.family==="基本"&&c.suit==="♠");
       assert.deepEqual(huomoForms(fixture,hero.seat,ctl),[]);assert.deepEqual(huomoForms(fixture,hero.seat,basic),[]);counts.negative+=2;
       if(q.kind==="play"){fixture.turn.flags.push("usedAttack");assert.ok(huomoForms(fixture,hero.seat,material).includes("杀"));}
       pay(fixture,hero.seat,material,name,q.kind,3+4*hero.seat);
       counts[q.kind==="play"?"active":q.kind]++;
       if(q.kind==="play"&&!counts.gear){
         const f=independentClone(g,hero.seat),i=f.drawPile.findIndex(id=>blackNonbasic(f.scenario.cards[id])&&f.scenario.cards[id].effect.kind==="equipment"&&f.scenario.cards[id].effect.slot==="weapon");
         if(i>=0&&!f.players[hero.seat].equipment.weapon){
           const id=f.drawPile.splice(i,1)[0];f.players[hero.seat].equipment.weapon=id;checkState(f);
           pay(f,hero.seat,id,"杀","gear",4+4*hero.seat);counts.gear++;
         }
       }
     }
   }
   let a;if(g.draft&&i>=0){a=v.actions[i];selected=true;}else a=chooseBotAction(v);
   m=submit(m,a);checkState(m.state);steps++;
 }
 assert.ok(selected&&m.state.result!==null);counts.games++;counts.steps+=steps;
 if(samples.play&&samples.evade&&samples.borrow&&samples.rescue&&samples.gear)break;
}
console.log("HUOMO_PAYMENT_MODEL "+JSON.stringify({counts,samples,missing:["play","evade","borrow","rescue","gear"].filter(k=>!samples[k]),scope:"cloned actual prompts; controlled extra negative cards; actual engine cost+takeTop only; virtual effect and legal action not implemented; no Lean"}));
