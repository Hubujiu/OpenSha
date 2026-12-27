import type { Game,Effect } from "../model.ts";
import { resolveEffect } from "../effects.ts";
import { gear,hand,receive } from "../movement.ts";
import { seatOrder } from "../rules.ts";
import { canGift,canTake } from "../ruleset/permissions.ts";
import { detach,randomIndex } from "../zones.ts";
import { healOne,loseOne,owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

// 12576@35519. The current identity row and both current hero descriptions
// agree on three returned cards. 12578@23235 still says two (test wording).
export const mouFazheng={
  name:"谋法正",version:"经典",versionKey:"msgs-12576-classic",
  skills:{"sk-12577":"眩惑","sk-12578":"恩怨"},
} as const;
const printed={versionKey:mouFazheng.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  mark:{...printed,skillId:"sk-12577",branchId:"mark"},
  take:{...printed,skillId:"sk-12577",branchId:"take"},
  repay:{...printed,skillId:"sk-12578",branchId:"repay"},
  loss:{...printed,skillId:"sk-12578",branchId:"loss"},
} as const;

// Host-private. Only marked seat numbers and committed cues are public.
// The five-card quota counts random takes only. The repayment threshold
// counts every acquisition from this seat since placement of this mark.
type Mark={target:number;taken:number;total:number};
export type FazhengState={
  owner:number;versionKey:string;marks:Mark[];
  phase?:{seq:number;turn:number;kind:"play"|"prepare";used:boolean;queue:number[]};
  cursor?:{revision:number;end:number};
};
function bound(g:Game,s:FazhengState){
  return s.versionKey===mouFazheng.versionKey && !!g.players[s.owner] &&
    g.turn.number>0 && !g.draft && g.result===null;
}
function enabled(g:Game,s:FazhengState,name:"眩惑"|"恩怨"){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !muted(p) && !p.concealed &&
    p.withheld!==name && (name==="恩怨" || !p.pressure);
}
function gifts(g:Game,actor:number){
  return owned(g.players[actor]).filter(id=>canGift(g,actor,id));
}
export function fazhengPhase(g:Game,s:FazhengState){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="phase" || (e.phase!=="play" && e.phase!=="prepare") ||
      e.seq!==g.sequence || e.seq<=(s.phase?.seq??-1) || e.turn!==g.turn.number ||
      e.actor!==s.owner || g.turn.phase!==e.phase || g.turn.seat!==s.owner || g.turn.skipped.includes(e.phase))return;
  s.marks=s.marks.filter(m=>g.players[m.target]?.life!=="dead");
  const queue=e.phase==="prepare" && enabled(g,s,"恩怨")
    ?seatOrder(g,s.owner).filter(t=>s.marks.some(m=>m.target===t)):[];
  s.phase={seq:e.seq,turn:e.turn,kind:e.phase,used:false,queue};
  return e.seq;
}

function current(g:Game,s:FazhengState,actor:number,revision:number,phase:number,kind:"play"|"prepare"){
  return s.phase?.kind===kind && s.phase.seq===phase && s.phase.turn===g.turn.number &&
    actor===s.owner && g.turn.seat===actor && g.turn.phase===kind &&
    !g.turn.skipped.includes(kind) && g.revision===revision;
}

// 12577@23232. The initial card changes hands before the new mark exists.
export function xuanhuo(g:Game,s:FazhengState,actor:number,revision:number,phase:number,
    choice:{target:number;card:number}|null){
  if(!choice || !enabled(g,s,"眩惑") || !current(g,s,actor,revision,phase,"play") || s.phase!.used)return;
  const {target,card}=choice;
  if(target===actor || g.players[target]?.life!=="alive" || s.marks.some(m=>m.target===target) ||
      !gifts(g,actor).includes(card))return;
  s.phase!.used=true;
  resolveEffect(g,{kind:"gift",actor,target,cards:[card]});
  s.cursor={revision,end:g.transfers.length};
  s.marks.push({target,taken:0,total:0});
  return cues.mark;
}

// Trusted movement hook. One atomic gain batch per call, before opening
// nested windows. Include ordinary transfers even when the skill is muted.
// Random card ids and the RNG remain in the authoritative fork only.
export function xuanhuoBatch(g:Game,s:FazhengState,revision:number,start:number){
  if(!bound(g,s) || revision!==g.revision || !Number.isSafeInteger(start) || start<0 ||
      start>=g.transfers.length || (s.cursor?.revision===revision && start<s.cursor.end))return [];
  const batch=g.transfers.slice(start),events:{target:number;address:typeof cues.take}[]=[];
  for(const m of s.marks){
    m.total+=batch.filter(t=>t.dst===hand(s.owner) && (t.src===hand(m.target) || t.src===gear(m.target))).length;
  }
  for(const seat of seatOrder(g,g.turn.seat)){
    const m=s.marks.find(mark=>mark.target===seat),p=g.players[seat];
    if(!m || !enabled(g,s,"眩惑") || m.taken>=5 || p.life!=="alive" || !p.hand.length ||
        (g.turn.phase==="draw" && g.turn.seat===seat) ||
        !batch.some(t=>t.dst===hand(seat) && t.src!==t.dst) || !canTake(g,s.owner,seat,true,null))continue;
    const card=p.hand[randomIndex(g,p.hand.length)];
    receive(g,g.players[s.owner],card,detach(g,p,card));
    m.taken++;
    m.total++;
    events.push({target:seat,address:cues.take});
  }
  s.cursor={revision,end:g.transfers.length};
  return events;
}

// Resolve one marked seat at a time. Finish the returned effects in order,
// including any rescue window, before asking for the next seat's payment.
// An underfunded mandatory transfer gives all eligible cards.
export function enyuan(g:Game,s:FazhengState,actor:number,revision:number,phase:number,
    target:number,cards:readonly number[]){
  if(!enabled(g,s,"恩怨") || !current(g,s,actor,revision,phase,"prepare"))return;
  const queue=s.phase!.queue;
  while(queue.length && g.players[queue[0]].life==="dead"){
    const dead=queue.shift();
    s.marks=s.marks.filter(m=>m.target!==dead);
  }
  const mark=s.marks.find(m=>m.target===target);
  if(!mark || queue[0]!==target || g.players[target].life!=="alive")return;
  const repay=mark.total>=3,pool=gifts(g,actor);
  if(cards.length!==(repay?Math.min(pool.length,3):0) || new Set(cards).size!==cards.length ||
      cards.some(id=>!pool.includes(id)))return;
  queue.shift();
  s.marks=s.marks.filter(m=>m.target!==target);
  const effects:Effect[]=[];
  if(repay){
    if(cards.length)resolveEffect(g,{kind:"gift",actor,target,cards:[...cards]});
    return {address:cues.repay,effects};
  }
  effects.push(loseOne(target),healOne(actor));
  return {address:cues.loss,effects};
}
