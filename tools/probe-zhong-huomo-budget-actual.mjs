// Independent actual active Huomo budget, successful dodge and immune-close coverage.
// No controlled state is submitted as a valid action: the counterfactual only
// removes one used-name marker on a clone to identify otherwise-legal repeats.
import assert from "node:assert/strict";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {legalActions} from "../engine/rules.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {huomoSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
import {huomoBudget} from "../engine/abilities/h4c-zhong-huomo-model.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver);
const counts={games:0,steps:0,used:0,priorSameName:0,repeatContexts:0,repeatRejected:0,threeNameRepeatContexts:0,crossTurn:0,dodgeResponses:0,dodgeNoDamage:0,immuneNoDamage:0,blackCostVsRenwang:0,restores:0};
const samples={},rows=[],unavailableSeeds=[];
const isHuomo=a=>a.type==="play"&&a.via===huomoSkill.key;
const armorOf=(g,seat)=>{const id=g.players[seat]?.equipment.armor;return id===undefined?"":g.scenario.cards[id].name;};
for(let seed=1;seed<=64;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===ver)){unavailableSeeds.push(seed);continue;}
 const uses=new Map(),usedTurns=new Set(),hits=new Set(),dodge=new Map(),immune=new Map(),renwang=new Set(),repeatTurns=new Set();
 while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver);
   let a,prior;
   const i=v.candidates.findIndex(h=>h.versionKey===ver);
   if(g.draft&&i>=0){a=v.actions[i];selected=true;}
   else if(q.kind==="evade"&&q.attack.virtual){
     if(armorOf(g,q.actor)==="仁王盾")renwang.add(q.attack.huomoToken);
     const d=v.actions.find(x=>x.type==="respond");
     a=d??chooseBotAction(v);
     if(d){
       dodge.set(q.attack.huomoToken,{seed,target:q.actor,responseCard:d.card,responseFace:d.as??g.scenario.cards[d.card].name});
       counts.dodgeResponses++;
     }
   }else if(q.kind==="pick"&&g.huomoActive&&(q.title==="贯石斧"||q.title==="青龙偃月刀"))a=v.actions.at(-1);
   else if(q.kind==="play"&&hero?.seat===q.actor){
     const choices=v.actions.filter(isHuomo),marker=huomoBudget(q.actor,"杀");
     const ordinary=g.events.findLast(e=>e.turn===g.turn.number&&e.actor===q.actor&&e.type==="play"&&
       (e.as??g.scenario.cards[e.card].name).endsWith("杀"));
     if(g.turn.flags.includes(marker)){
       assert.equal(choices.length,0);
       if(!repeatTurns.has(g.turn.number)){
         const alternative=structuredClone(g);alternative.turn.flags=alternative.turn.flags.filter(f=>f!==marker);
         const candidates=legalActions(alternative).filter(isHuomo);
         if(candidates.length){
           const repeating=[];
           for(const face of ["杀","火杀","雷杀"]){
             const bad=candidates.find(a=>a.as===face);if(!bad)continue;
             const attempt=trySubmit(m,bad);assert.equal(attempt.accepted,false);assert.equal(encode(attempt.match),encode(m));
             repeating.push(face);counts.repeatRejected++;
           }
           assert.ok(repeating.length);repeatTurns.add(g.turn.number);counts.repeatContexts++;
           if(repeating.length===3)counts.threeNameRepeatContexts++;
           samples.repeat??={seed,actor:q.actor,turn:g.turn.number,marker,actualLegal:choices.length,otherwiseLegalFaces:repeating};
         }
       }
     }
     const weapon=hero.equipment.weapon===undefined?"":g.scenario.cards[hero.equipment.weapon].name;
     const bow=v.actions.find(x=>x.type==="play"&&!x.via&&!x.as&&g.scenario.cards[x.card].name==="诸葛连弩");
     const slash=v.actions.find(x=>x.type==="play"&&!x.via&&!x.as&&g.scenario.cards[x.card].name.endsWith("杀"));
     const virtualImmune=choices.find(x=>x.as==="杀"&&armorOf(g,x.target)==="藤甲");
     const ren=choices.find(x=>armorOf(g,x.target)==="仁王盾");
     if(!counts.priorSameName&&weapon!=="诸葛连弩"&&bow)a=bow;
     else if(!counts.priorSameName&&weapon==="诸葛连弩"&&!ordinary&&slash&&choices.length)a=slash;
     else if(choices.length){
       a=(!counts.immuneNoDamage?virtualImmune:undefined)??(!counts.blackCostVsRenwang?ren:undefined)??choices.find(x=>x.as==="杀")??choices[0];
       prior=ordinary;
       if(usedTurns.size&&!usedTurns.has(g.turn.number)){
         assert.ok(!g.turn.flags.includes(marker));counts.crossTurn++;
         samples.crossTurn??={seed,actor:q.actor,priorTurns:[...usedTurns],newTurn:g.turn.number,actualFace:a.as};
       }
     }else a=chooseBotAction(v);
   }else a=chooseBotAction(v);
   const use=isHuomo(a);
   try{m=submit(m,a);checkState(m.state);}catch(e){console.error("HUOMO_BUDGET_ERROR "+JSON.stringify({seed,revision:g.revision,action:a,error:String(e)}));throw e;}
   steps++;
   if(use){
     const receipt=m.state.huomoIssued[0];assert.ok(receipt);assert.equal(receipt.token,a.at);
     uses.set(receipt.token,receipt);usedTurns.add(receipt.turn);counts.used++;used++;
     if(prior){
       counts.priorSameName++;samples.priorSameName??={seed,turn:receipt.turn,actor:receipt.actor,ordinary:{seq:prior.seq,id:prior.card,name:prior.as??g.scenario.cards[prior.card].name},virtual:receipt};
     }
     assert.deepEqual(restore(mode,encode(m)).state,m.state);counts.restores++;
   }
   for(const event of m.state.events.filter(e=>e.seq>g.sequence))if(event.type==="virtualImmune"&&event.sourceId===huomoSkill.key){
     const receipt=m.state.huomoActive??g.huomoActive??m.state.huomoIssued?.[0];
     assert.ok(receipt);immune.set(receipt.token,{seed,event});
   }
   for(const h of m.state.huomoHits??[])hits.add(h.token);
   for(const token of m.state.huomoClosed??[]){
     assert.ok(uses.has(token));
     if(!hits.has(token)&&dodge.has(token)){counts.dodgeNoDamage++;samples.dodgeNoDamage??={...dodge.get(token),receipt:uses.get(token)};}
     if(immune.has(token)){assert.ok(!hits.has(token));counts.immuneNoDamage++;samples.immuneNoDamage??={...immune.get(token),receipt:uses.get(token)};}
     if(renwang.has(token)&&!immune.has(token)){counts.blackCostVsRenwang++;samples.blackCostVsRenwang??={seed,receipt:uses.get(token),hit:hits.has(token),responded:dodge.has(token),armorAtActualEvade:"仁王盾"};}
   }
 }
 assert.ok(selected&&m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used});
 if(counts.priorSameName&&counts.threeNameRepeatContexts&&counts.crossTurn&&counts.dodgeNoDamage&&counts.immuneNoDamage&&counts.blackCostVsRenwang)break;
}
console.log("HUOMO_BUDGET_ACTUAL "+JSON.stringify({counts,samples,rows,unavailableSeeds,missing:["priorSameName","threeNameRepeatContexts","crossTurn","dodgeNoDamage","immuneNoDamage","blackCostVsRenwang"].filter(k=>!counts[k]),scope:"actual original Game and one-marker counterfactual enumeration followed by actual rejection; no response Huomo/peach/wine/formal/wire"}));
