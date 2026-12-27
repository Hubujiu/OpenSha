import type {Game,Action,GameEvent} from "../model.ts";
import {huHostId,huHero,huSkill} from "./huban-binding.ts";
import {rule} from "../vm.ts";
export type HuHit={start:number;seq:number;target:number;source:number|null;raw:number;resolved:number;shieldBefore:number;absorbed:number;armor:number|null;armorUsed:boolean;fire:boolean;final:number;prevented:boolean;hpIndex:number};
const req=(x:unknown,msg:string)=>{if(!x)throw Error("Hu Ban witness: "+msg)};
const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const isHu=(e:GameEvent)=>e.type==="skill"&&e.origin?.versionKey===huHero.versionKey;
export function checkHu(before:Game,next:Game,a:Action){
 if(before.scenario.id!==huHostId && next.scenario.id!==huHostId)return;
 req(before.scenario.id===next.scenario.id&&a.at===before.revision&&next.revision===before.revision+1,"revision");
 const actor=next.players.findIndex(p=>p.general?.versionKey===huHero.versionKey),s=before.huban,t=next.huban;
 const events=next.events.filter(e=>e.seq>before.sequence),cues=events.filter(isHu);
 req(events.length===next.sequence-before.sequence,"complete event window");
 if(next.draft){req(!t&&!cues.length&&!next.huHits?.length,"no early ledger");return;}
 req(actor>=0&&t?.actor===actor,"exact owner");
 if(!s){
   const q=next.prompt;
   req(before.draft&&next.turn.number===1&&next.turn.phase==="prepare"&&q?.kind==="pick"&&q.actor===actor&&t?.ward===null&&t.marks===0,"mandatory first table opening");
   const ids=next.players.filter(p=>p.seat!==actor&&p.life==="alive").map(p=>p.seat);
   req(q?.kind==="pick"&&same(q.options.map(o=>o.target),ids)&&q.options.every(o=>same(o.steps,[{kind:"huGuard",actor,target:o.target}])),"exact mandatory menu");
   req(!cues.length&&!next.huHits?.length,"no implicit choice");return;
 }
 let ward=s.ward,marks=s.marks;
 req(s.actor===actor,"owner continuity");
 const guards=cues.filter(e=>e.type==="skill"&&e.origin?.branchId==="guard");
 if(ward===null){
   const q=before.prompt;
   req(q?.kind==="pick"&&a.type==="choose"&&a.actor===actor&&q.actor===actor&&before.turn.number===1&&before.turn.phase==="prepare","authenticated choice");
   ward=q?.kind==="pick"&&a.type==="choose"?q.options[a.index]?.target??null:null;
   req(ward!==null&&ward!==actor&&before.players[ward]?.life==="alive"&&guards.length===1,"guard selection");
 }else req(!guards.length,"duplicate guard");
 req(ward===t?.ward,"ward unchanged");
 const claimed=new Set<number>(),hits=next.huHits??[];
 let prior=before.sequence;
 for(const h of hits){
   req([h.start,h.seq,h.target,h.raw,h.resolved,h.shieldBefore,h.absorbed,h.final,h.hpIndex].every(nat)&&h.start>=prior&&h.seq>=h.start&&h.seq<=next.sequence&&next.players[h.target]&&
    (h.source===null||nat(h.source)&&!!next.players[h.source]),"hit order or fields");
   prior=h.seq;
   req(h.absorbed===Math.min(h.resolved,h.shieldBefore),"shield arithmetic");
   let remain=h.resolved-h.absorbed;
   if(h.armorUsed){
    const c=next.scenario.cards[h.armor??-1];
    req(c?.effect.kind==="equipment"&&c.effect.slot==="armor"&&remain>0,"armor identity");
    if(c?.effect.kind==="equipment")remain=c.family==="装备"?rule("armor",remain,Number(c.name==="藤甲"&&h.fire),Number(c.name==="白银狮子")):Math.max(0,remain-c.effect.value);
   }
   req(remain===h.final,"final mitigation");
   const window=events.filter(e=>e.seq>h.start&&e.seq<=h.seq);
   if(h.absorbed)req(window.some(e=>e.type==="shield"&&e.actor===h.target&&e.amount===-h.absorbed),"shield event");
   if(h.armorUsed&&h.resolved-h.absorbed>h.final)req(window.some(e=>e.type==="absorb"&&e.actor===h.target&&e.card===h.armor&&e.amount===h.resolved-h.absorbed-h.final),"armor event");
   if(!h.final){req(!h.prevented&&h.seq>=h.start,"zero no prevention");continue;}
   const e=events.find(e=>e.seq===h.seq);
   if(h.prevented){req(h.target===ward&&e?.type==="skill"&&e.actor===actor&&e.origin?.branchId==="prevent"&&e.origin.versionKey===huHero.versionKey,"prevention receipt");claimed.add(h.seq);}
   else req(e?.type==="damage"&&e.actor===h.target&&e.source===h.source&&e.amount===h.final&&next.changes[h.target]?.[h.hpIndex]?.kind===0&&next.changes[h.target]?.[h.hpIndex]?.amount===h.final,"committed damage");
 }
 const damages=events.filter(e=>e.type==="damage");
 req(damages.every(e=>hits.some(h=>!h.prevented&&h.final>0&&h.seq===e.seq)),"every committed damage witnessed");
 for(const e of cues){
   req(e.type==="skill"&&e.actor===actor&&e.origin?.sourceId==="printed"&&e.origin.skillId===huSkill.id,"exact cue");
   if(e.type!=="skill")continue;
   const branch=e.origin?.branchId;
   if(branch==="guard")continue;
   if(branch==="prevent"){
      const h=hits.find(h=>h.seq===e.seq&&h.prevented);
      req(claimed.has(e.seq)&&marks===0&&!!h,"prevent once");
      marks=h?.final??0;
   }else if(branch==="recover"){
     const h=hits.find(h=>!h.prevented&&h.final>0&&h.source===ward&&h.target!==ward&&h.seq<e.seq&&h.seq>(cues.filter(x=>x.seq<e.seq&&x.type==="skill"&&x.origin?.branchId==="recover").at(-1)?.seq??before.sequence));
     req(!!h&&events.some(x=>x.type==="heal"&&x.actor===actor&&x.amount===1&&x.seq>h.seq&&x.seq<e.seq),"actual recover");
   }else if(branch==="pay"){
     const last=cues.filter(x=>x.seq<e.seq).at(-1)?.seq??before.sequence;
     const w=events.filter(x=>x.seq>last&&x.seq<e.seq),draw=w.find(x=>x.type==="draw"&&x.actor===actor);
     const cost=w.find(x=>x.type==="loseHp"&&x.actor===actor&&x.amount===marks);
     req(marks>0&&draw?.type==="draw"&&draw.amount<=1&&!!cost&&draw.seq<cost.seq&&
       (before.turn.seat===actor&&before.turn.phase==="end"||events.some(x=>x.type==="phase"&&x.actor===actor&&x.phase==="end"&&x.seq<e.seq)),"end settlement");
     marks=0;
   }else req(false,"unknown cue");
 }
 req(t?.marks===marks,"marker conservation");
}
