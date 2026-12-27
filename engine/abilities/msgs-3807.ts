import type {Action,Game} from "../model.ts";
import {declarations,has,responses,sameAction} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {def,draw,emit} from "../zones.ts";
import {printed,rescueAllowed} from "./filters.ts";
import {owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";

export const cai3807={versionKey:"msgs-3807-classic",name:"SP蔡文姬",gender:"女",faction:"魏",hp:3,skills:["msgs-3807-classic/sk-3808","msgs-3807-classic/sk-3809"]} as const;
// Store with the server continuation. A client gets its own choices only.
export type Cai3807={
  actor:number;
  round?:number;
  declined?:number;
  pending?:{helper:number;patient:number;turn:number;depth:number};
  memory?:{turn:number;seq:number;names:string[];next:number;waiting?:number};
};
const ids={"陈情":"sk-3808","默识":"sk-3809"} as const;
function ready(g:Game,s:Cai3807,name:keyof typeof ids){
  const p=g.players[s.actor],hero=p?.general;
  return !!(g.scenario.identity || g.scenario.contest==="pairs") && g.result===null &&
    !!hero && "versionKey" in hero && hero.versionKey===cai3807.versionKey &&
    hero.name===cai3807.name && p.life!=="dead" && has(p,cai3807.versionKey+"/"+ids[name]);
}
function cue(g:Game,s:Cai3807,name:keyof typeof ids,branchId:string){
  const origin={versionKey:cai3807.versionKey,sourceId:"printed" as const,skillId:ids[name],branchId};
  emit(g,{type:"skill",actor:s.actor,name,...{origin}});
  return {seq:g.sequence,actor:s.actor,address:{versionKey:cai3807.versionKey,kind:"skill",
    sourceId:"printed",skillId:ids[name],branchId}};
}

// The initial distress event, never a repeated pass of the rescue queue.
export function chenqing(g:Game,s:Cai3807,at:number,helper:number|null){
  const top=g.stack.at(-1),last=g.events.at(-1);
  if(at!==g.revision || g.prompt || !ready(g,s,"陈情") || s.pending || s.round===g.turn.round ||
     top?.kind!=="rescue" || last?.type!=="dying" || last.actor!==top.target ||
     last.seq===s.declined || g.players[top.target].life!=="dying")return;
  if(helper===null){s.declined=last.seq;return;}
  const p=g.players[helper];
  if(p?.life!=="alive" || helper===s.actor || helper===top.target)return;
  s.round=g.turn.round;
  s.pending={helper,patient:top.target,turn:g.turn.number,depth:g.stack.length};
  const event=cue(g,s,"陈情","draw");
  draw(g,p,4);
  return event;
}
export function costs3807(g:Game,s:Cai3807,viewer:number){
  const w=s.pending;
  if(!w || g.prompt || g.result!==null || w.helper!==viewer || g.turn.number!==w.turn ||
    g.stack.length!==w.depth || g.players[viewer].life!=="alive")return [];
  return owned(g.players[viewer]).filter(id=>canTake(g,viewer,viewer,false,id));
}
// Validate the whole private set before discarding. A virtual Peach has no
// materials. The displayed reference is an already public discard.
export function discard3807(g:Game,s:Cai3807,at:number,actor:number,cards:number[]){
  const w=s.pending;
  if(!w || actor!==w.helper || at!==g.revision || g.prompt || g.stack.length>w.depth)return;
  const p=g.players[actor],top=g.stack.at(-1);
  if(g.result!==null || w.turn!==g.turn.number || p.life!=="alive" ||
     top?.kind!=="rescue" || top.target!==w.patient || g.stack.length!==w.depth){
    delete s.pending;
    return;
  }
  const pool=costs3807(g,s,actor);
  if(cards.length!==Math.min(4,pool.length) || new Set(cards).size!==cards.length ||
    cards.some(id=>!pool.includes(id)))return;
  const distinct=new Set(cards.map(id=>printed(g,p,id).suit)).size===4;
  delete s.pending;
  payment(g,cost(actor,"陈情",cards));
  const patient=w.patient;
  const virtual={card:cards[0],as:"桃",materials:[]};
  const canSave=distinct && g.players[patient].life==="dying" && rescueAllowed(g,actor,patient) &&
    responses(g,{kind:"rescue",actor,target:patient,source:top.source,rest:[]},[virtual]).length>0;
  const event=cue(g,s,"陈情",canSave?"peach":"discard");
  if(canSave)commit(g,{...virtual,actor,target:patient,rescuing:true},false);
  return event;
}

// Called immediately after each public play. Two names survive event-log
// truncation, without retaining the original physical cards or targets.
export function remember3807(g:Game,s:Cai3807){
  const e=g.events.at(-1);
  if(!ready(g,s,"默识") || g.turn.seat!==s.actor || g.turn.phase!=="play" ||
    e?.type!=="play" || e.actor!==s.actor || e.turn!==g.turn.number)return;
  const face=def(g,e);
  if(face.family!=="基本" && face.family!=="锦囊")return;
  if(s.memory?.turn!==e.turn)s.memory={turn:e.turn,seq:-1,names:[],next:0};
  const m=s.memory;
  if(m.seq>=e.seq || m.names.length>=2)return;
  m.names.push(face.name);
  m.seq=e.seq;
}
function endWindow(g:Game,s:Cai3807){
  const m=s.memory;
  if(g.prompt || !m || s.pending || m.turn!==g.turn.number || g.turn.seat!==s.actor ||
     g.turn.phase!=="end" || !ready(g,s,"默识") || g.players[s.actor].life!=="alive" ||
     m.next>=m.names.length || (m.waiting!==undefined && m.waiting!==g.stack.length))return;
  return m;
}
export function moshiChoices(g:Game,s:Cai3807,viewer:number){
  const m=endWindow(g,s);
  if(viewer!==s.actor || !m || g.turn.lockedHand===viewer)return [];
  // The play-phase Slash quota has expired. Preserve range and all target
  // restrictions, and do not mutate the actual usage counters.
  const query={...g,turn:{...g.turn,attacks:0}};
  return g.players[viewer].hand.flatMap(card=>
    declarations(query,{kind:"play",actor:viewer},card).filter(a=>
      a.type==="play" && a.as===m.names[m.next]));
}
export function moshi(g:Game,s:Cai3807,at:number,actor:number,action:Action|null){
  const m=endWindow(g,s);
  if(!m || actor!==s.actor || at!==g.revision)return;
  if(action===null){m.next=m.names.length;return;}
  const a=moshiChoices(g,s,actor).find(choice=>sameAction(choice,action));
  if(a?.type!=="play")return;
  m.waiting=g.stack.length;
  const event=cue(g,s,"默识",m.next++===0?"first":"second");
  commit(g,{actor,card:a.card,as:a.as,target:a.target,extra:a.extra},false);
  return event;
}
