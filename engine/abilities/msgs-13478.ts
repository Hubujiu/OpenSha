import type { Game } from "../model.ts";
import type { Card } from "../cards.ts";
import { muted } from "./loadout.ts";
import { def,detach,draw,equip,remove } from "../zones.ts";
import { hand,processCard,receive,trash } from "../movement.ts";
import { dispatch } from "../triggers.ts";
import { turnLimit } from "../rules.ts";
import { discardPlan } from "../ruleset/permissions.ts";
import { snapshot } from "../ruleset/core.ts";

// 13478@33942, identity. Do not additionally grant the standard names.
export const mouHuangYueying={
  name:"谋黄月英",version:"经典",versionKey:"msgs-13478-classic",
  skills:{"sk-13480":"集智","sk-13482":"奇才"},
} as const;
function cue(skillId:keyof typeof mouHuangYueying.skills,branchId:string){
  return {versionKey:mouHuangYueying.versionKey,skillId,kind:"skill",sourceId:"printed",branchId} as const;
}
export const cues={
  draw:cue("sk-13480","draw"),install:cue("sk-13482","install"),collect:cue("sk-13482","collect"),
};

// Private host sidecar. A movement batch is [start, transfers.length) in the
// current revision. Feed every batch before opening any nested choices.
export type YueyingState={
  owner:number;versionKey:string;lastUse?:number;
  free?:{turn:number;ids:number[]};
  phase?:{seq:number;turn:number;used:boolean};
  due:Record<number,number>;cursor?:{revision:number;end:number};
};
function bound(g:Game,s:YueyingState){
  return s.versionKey===mouHuangYueying.versionKey && !!g.players[s.owner] &&
    g.result===null && !g.draft && g.turn.number>0;
}
function enabled(g:Game,s:YueyingState,name:"集智"|"奇才"){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !muted(p) && !p.concealed &&
    p.withheld!==name && (name==="集智" || !p.pressure);
}

// 13480@25890. Counterspell is committed via the response path. An ordinary
// trick's use counts even if it will later be cancelled. Recasts never count.
export function jizhi(g:Game,s:YueyingState){
  const e=g.events[g.events.length-1];
  if(!enabled(g,s,"集智") || !e || (e.type!=="play" && e.type!=="respond") ||
      e.turn!==g.turn.number || e.actor!==s.owner || e.seq!==g.sequence || e.seq<=(s.lastUse??-1))return;
  const face=def(g,e);
  if(face.family!=="锦囊" || (e.type==="respond" && face.effect.kind!=="counter"))return;
  s.lastUse=e.seq;
  const p=g.players[s.owner],before=p.hand.length;
  draw(g,p,1);
  if(s.free?.turn!==e.turn)s.free={turn:e.turn,ids:[]};
  if(p.hand.length>before)s.free.ids.push(p.hand[before]);
  return cues.draw;
}

// Owner-only query. Compose with existing ignored and non-discardable cards.
// No public limit changes, no counting a drawn card that already left hand.
export function jizhiDiscard(g:Game,s:YueyingState,actor:number){
  if(!bound(g,s) || actor!==s.owner)return;
  const p=g.players[actor],free=s.free?.turn===g.turn.number?s.free.ids:[];
  const counted=p.hand.filter(id=>!free.includes(id));
  const plan=discardPlan(g.rules.rules,snapshot(g),actor,counted,turnLimit(g,p),id=>g.scenario.cards[id]);
  return {...plan,allowance:plan.allowance+p.hand.length-counted.length};
}

const trick=(c:Card)=>c.family==="锦囊" || c.family==="延时";
// 13482@43151. Passive, silent. Replace only the distance gate, before
// target prohibitions and other range policies. Never grant an extra target.
export function qicaiRange(g:Game,s:YueyingState,actor:number,face:Card,normal:boolean){
  return normal || (actor===s.owner && enabled(g,s,"奇才") && trick(face));
}

export function qicaiPhase(g:Game,s:YueyingState){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="phase" || e.phase!=="play" || e.actor!==s.owner ||
      e.turn!==g.turn.number || e.seq!==g.sequence || e.seq<=(s.phase?.seq??-1) ||
      g.turn.phase!=="play" || g.turn.seat!==s.owner || g.turn.skipped.includes("play"))return;
  s.phase={seq:e.seq,turn:e.turn,used:false};
  return e.seq;
}
export function qicai(g:Game,s:YueyingState,actor:number,revision:number,phase:number,
    choice:{target:number;card:number}|null){
  if(!choice || !enabled(g,s,"奇才") || actor!==s.owner || g.turn.seat!==actor || revision!==g.revision ||
      g.turn.phase!=="play" || g.turn.skipped.includes("play") || s.phase?.seq!==phase ||
      s.phase.turn!==g.turn.number || s.phase.used)return;
  const {target,card}=choice,p=g.players[actor],t=g.players[target],effect=g.scenario.cards[card]?.effect;
  if(target===actor || t?.life!=="alive" || effect?.kind!=="equipment" || t.disabled?.includes(effect.slot))return;
  const fromHand=p.hand.includes(card);
  if(!fromHand && !g.discardPile.includes(card))return;
  s.phase.used=true;
  if(!fromHand)remove(g.discardPile,card);
  processCard(g,card,fromHand?detach(g,p,card):trash);
  equip(g,t,effect.slot,card);
  s.due[target]=(s.due[target]??0)+3;
  return cues.install;
}

// A previously installed obligation survives the phase and turn. Consume
// in acquisition order, including delayed tricks, never preexisting cards.
export function qicaiBatch(g:Game,s:YueyingState,revision:number,start:number){
  if(!bound(g,s) || revision!==g.revision || !Number.isSafeInteger(start) || start<0 ||
      start>=g.transfers.length || (s.cursor?.revision===revision && start<s.cursor.end))return;
  const batch=g.transfers.slice(start);
  s.cursor={revision,end:g.transfers.length};
  if(s.free)s.free.ids=s.free.ids.filter(id=>!batch.some(m=>m.src===hand(s.owner) && m.id===id));
  const owner=g.players[s.owner];
  if(owner.life!=="alive")return;
  let amount=0;
  for(const m of batch){
    const p=g.players.find(t=>hand(t.seat)===m.dst);
    if(!p || p===owner || p.life!=="alive" || !(s.due[p.seat]>0) || !p.hand.includes(m.id) ||
        m.src===m.dst || !trick(g.scenario.cards[m.id]))continue;
    receive(g,owner,m.id,detach(g,p,m.id),false);
    s.due[p.seat]--;
    amount++;
  }
  if(!amount)return;
  dispatch(g,{point:"获得牌后",actor:s.owner,amount});
  return cues.collect;
}
