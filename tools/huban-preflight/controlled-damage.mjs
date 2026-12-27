import assert from "node:assert/strict";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {huHero,huSkill,huHostId} from "../../engine/abilities/huban-binding.ts";
import {newMatch,submit} from "../../engine/match.ts";
import {chooseBotAction,perspective,legalActions} from "../../engine/index.ts";
import {damage} from "../../engine/damage.ts";
const base=identity(5),scenario=sealScenario({...base,id:huHostId,identity:{roles:base.identity.roles,generals:[...base.identity.generals.slice(0,14),{...huHero,skills:[huSkill.key]}]}});
let m=newMatch(scenario,0);
while(m.state.prompt?.kind==="draft"){
 const g=m.state,v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===huHero.versionKey);
 m=submit(m,i>=0?legalActions(g).find(a=>a.type==="choose"&&a.index===i):chooseBotAction(v));
}
m=submit(m,legalActions(m.state).at(-1));
const real=m.state,ward=real.huban.ward;
function hit(armor,shield,amount){
 const g=structuredClone(real),p=g.players[ward],before=g.sequence,hp=p.hp;
 // Controlled position ONLY: put the physical armor in its slot, no duplicate cards.
 if(armor){
  const id=g.scenario.cards.findIndex(c=>c.name===armor&&c.effect.kind==="equipment");
  assert.ok(id>=0);for(const a of [g.drawPile,g.discardPile,g.resolving,...g.players.map(x=>x.hand)]){const i=a.indexOf(id);if(i>=0)a.splice(i,1);}
  assert.ok(p.equipment.armor===undefined);p.equipment.armor=id;
 }
 p.shield=shield;
 damage(g,{kind:"damage",target:ward,source:(ward+1)%5,nature:"normal",spread:false,damage:amount});
 return {hpBefore:hp,hpAfter:p.hp,shield:p.shield,marks:g.huban.marks,events:g.events.filter(e=>e.seq>before)};
}
const cases=[["shield fully absorbs",null,1,1,0],["shield absorbs one; prevent remaining two",null,1,3,2],["silver lion reduces three to one","白银狮子",0,3,1],["shield then silver lion caps remaining","白银狮子",1,4,1]];
for(const [label,armor,shield,amount,marks] of cases){
 const r=hit(armor,shield,amount),ev=r.events;
 assert.equal(r.marks,marks);assert.equal(r.hpAfter,r.hpBefore);assert.equal(r.shield,0);
 const pi=ev.findIndex(e=>e.origin?.branchId==="prevent");
 assert.equal(pi>=0,marks>0);
 if(shield&&marks>0)assert.ok(ev.findIndex(e=>e.type==="shield")<pi&&ev.some(e=>e.type==="shield"));
 if(armor)assert.ok(ev.findIndex(e=>e.type==="absorb")>=0&&ev.findIndex(e=>e.type==="absorb")<pi);
 console.log(JSON.stringify({controlledDamage:label,...r}));
}
