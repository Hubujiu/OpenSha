import {createHash} from "node:crypto";
import {newMatch,submit,legalActions,encode,restore,checkState} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {mode,select,isVine} from "../tests/jingxie-vine.ts";
import {maJunVersion,jingxieKey} from "../engine/abilities/jingxie-overlay.ts";
const hash=x=>createHash("sha256").update(x).digest("hex");
const issued=(g,id)=>isVine(id)&&g.jingxie?.entries.some(e=>e.card===id);
const wearer=g=>g.players.find(p=>p.life==="alive"&&issued(g,p.equipment.armor));
const cardName=(g,a)=>a.as??g.scenario.cards[a.card]?.name;
const armor=(g,id)=>{const e=g.scenario.cards[id].effect;return e.kind==="equipment"&&e.slot==="armor";};
function selectEdge(g,witness){
 const q=g.prompt,all=legalActions(g),p=g.players[q.actor],h=wearer(g);
 if(q.kind==="evade"&&h?.seat===p.seat&&q.nature==="fire"){const pass=all.find(a=>a.type==="pass");if(pass)return pass;}
 if(q.kind==="pick"&&h?.seat===p.seat&&q.title.includes("八卦"))return all.at(-1);
 if(q.kind==="play"){
  const selfChain=all.find(a=>a.type==="play"&&a.target===p.seat&&cardName(g,a)==="铁索连环");
  // Explicit legal self-link before upgrading/equipping if available.
  if(p.general?.versionKey===maJunVersion&&!p.linked&&p.hand.some(isVine)&&!issued(g,p.equipment.armor)&&!witness.carryLinked&&selfChain)return selfChain;
  if(h){
   const chain=all.find(a=>a.type==="play"&&a.target===h.seat&&cardName(g,a)==="铁索连环");
   if(h.linked&&chain)return chain;
   const fire=all.find(a=>a.type==="play"&&a.target===h.seat&&cardName(g,a)==="火杀");if(fire)return fire;
   const archery=all.find(a=>a.type==="play"&&cardName(g,a)==="万箭齐发");if(archery&&h.seat!==p.seat)return archery;
   if(!h.linked&&chain)return chain;
   if(witness.blocked&&h.seat===p.seat){
    const replacement=all.find(a=>a.type==="play"&&!isVine(a.card)&&armor(g,a.card));if(replacement)return replacement;
   }
  }
  const left=witness.departed?.find(s=>g.players[s].life==="alive"&&!g.players[s].linked&&!issued(g,g.players[s].equipment.armor));
  if(left!==undefined){const chain=all.find(a=>a.type==="play"&&a.target===left&&cardName(g,a)==="铁索连环");if(chain)return chain;}
 }
 return select(g);
}
function play(seed){
 let m=newMatch(mode,seed),w={carryLinked:0,unlink:0,blocked:0,reentry:0,fire:0,archery:0,departed:[]},records=[],trace={initial:project(m.state),moves:[]};
 let saved=false,restores=0,stale=0,upgrades=0;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,a=selectEdge(g,w),h=wearer(g);
  if(g.jingxieTicket?.ids.some(isVine)&&!saved){const clone=restore(mode,encode(m));if(JSON.stringify(project(clone.state))!==JSON.stringify(project(g)))throw Error("cold restore");m=clone;saved=true;restores++;}
  m=submit(m,a);checkState(m.state);
  const n=m.state,nh=wearer(n);
  for(const e of n.jingxie?.entries??[])if(isVine(e.card)&&!g.jingxie?.entries.some(t=>t.card===e.card)){upgrades++;if(tryStale(m,a)===false)stale++;}
  for(const p of g.players){const next=n.players[p.seat],before=p.equipment.armor,after=next.equipment.armor;
   if(!issued(g,before)&&issued(n,after)&&p.linked&&next.linked){w.carryLinked++;records.push({kind:"wear-already-linked",at:g.revision,actor:p.seat,armor:after,linkedBefore:p.linked,linkedAfter:next.linked});}
   if(issued(g,before)&&!issued(n,after)&&next.life==="alive"){if(!w.departed.includes(p.seat))w.departed.push(p.seat);records.push({kind:"left-armor",at:g.revision,actor:p.seat,armor:before});}
  }
  for(const e of n.events.filter(x=>x.seq>g.sequence)){
   if(e.type==="immune"&&issued(g,g.players[e.actor].equipment.armor)){
    const name=e.as??g.scenario.cards[e.card].name;
    if(name==="铁索连环"){w.blocked++;records.push({kind:"blocked",at:g.revision,actor:e.actor,armor:g.players[e.actor].equipment.armor,linkedBefore:g.players[e.actor].linked,linkedAfter:n.players[e.actor].linked,chainEdits:n.edits[e.actor].filter(x=>x.kind===0).length});}
    if(name==="万箭齐发"){w.archery++;records.push({kind:"archery-immune",at:g.revision,actor:e.actor,armor:g.players[e.actor].equipment.armor});}
   }
   if(e.type==="link"){
    const p=g.players[e.actor],t=n.players[e.actor];
    if(!e.active&&p.linked&&!t.linked&&issued(g,p.equipment.armor)&&issued(n,t.equipment.armor)&&n.edits[e.actor].some(x=>x.kind===0)){w.unlink++;records.push({kind:"linked-owner-unlinks",at:g.revision,actor:e.actor,armor:p.equipment.armor,chainEdits:n.edits[e.actor].filter(x=>x.kind===0).length});}
    if(e.active&&!p.linked&&t.linked&&w.departed.includes(e.actor)&&!issued(g,p.equipment.armor)&&!issued(n,t.equipment.armor)){w.reentry++;records.push({kind:"after-departure-links",at:g.revision,actor:e.actor,armor:p.equipment.armor??null,chainEdits:n.edits[e.actor].filter(x=>x.kind===0).length});}
   }
   if(e.type==="damage"&&e.nature==="fire"&&issued(g,g.players[e.actor].equipment.armor)){
    const base=q.kind==="evade"&&q.actor===e.actor&&q.nature==="fire"?q.damage:null;
    if(base!==null&&e.amount===base+1){w.fire++;records.push({kind:"fire-plus-one",at:g.revision,actor:e.actor,armor:g.players[e.actor].equipment.armor,base,amount:e.amount});}
   }
  }
  trace.moves.push({action:command(a),next:project(n)});
 }
 const save=encode(m),raw=JSON.stringify(trace)+"\n";
 if(m.state.result&&encode(restore(mode,save))!==save)throw Error("final restore");
 return {seed,steps:trace.moves.length,winner:m.state.result,w,records,upgrades,restores,stale,traceSHA:hash(raw),saveSHA:hash(save)};
}
import {trySubmit} from "../engine/index.ts";
function tryStale(m,a){return trySubmit(m,a).accepted;}
const start=Date.now(),results=[],covered=new Set();
for(let seed=1;seed<=2048;seed++){
 let m=newMatch(mode,seed);if(!m.state.draft?.pool.some(pool=>pool.some(h=>h.versionKey===maJunVersion)))continue;
 while(m.state.prompt?.kind==="draft")m=submit(m,select(m.state));
 const p=m.state.players.find(x=>x.general?.versionKey===maJunVersion);if(!p?.hand.some(isVine)&&!isVine(p?.equipment.armor))continue;
 const r=play(seed);if(r.winner){for(const k of ["carryLinked","unlink","blocked","reentry","fire","archery"])if(r.w[k])covered.add(k);}
 results.push(r);console.log("vine-edge "+JSON.stringify(r));
 if(covered.size===6||results.length>=48)break;
}
console.log("vine-edges "+JSON.stringify({elapsedMs:Date.now()-start,covered:[...covered],results}));
