import { useTimings } from "../model.ts";
import type { Game,Use,DamageEffect } from "../model.ts";
import type { Card } from "../cards.ts";
import { declarations } from "../rules.ts";
import { def,detach,draw } from "../zones.ts";
import { deck,hand,move,receive,table } from "../movement.ts";
import { dispatch } from "../triggers.ts";
import { commit } from "../use.ts";
import { cost,payment } from "./payment.ts";
import { loseOne,owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

// Identity 14390@38259, 14391@43434, 14392@43423.
export const qinghe={name:"清河公主",version:"经典",versionKey:"msgs-14390-classic",
  skills:{"sk-14391":"谮构","sk-14392":"诽离"}} as const;
const base={versionKey:qinghe.versionKey,kind:"skill",sourceId:"printed"} as const;
export const cues={
  inspect:{...base,skillId:"sk-14391",branchId:"inspect"},
  imitate:{...base,skillId:"sk-14391",branchId:"imitate"},
  replace:{...base,skillId:"sk-14391",branchId:"replace"},
  mark:{...base,skillId:"sk-14391",branchId:"mark"},
  loss:{...base,skillId:"sk-14391",branchId:"loss"},
  discard:{...base,skillId:"sk-14392",branchId:"discard"},
  clear:{...base,skillId:"sk-14392",branchId:"clear"},
} as const;
type Pending={target:number;ids:number[];names:string[];left:number};
type First={turn:number;id:number;name:string;finished:boolean};
export function startQing(owner:number){
  return {owner,versionKey:qinghe.versionKey as string,phase:-1,turn:-1,used:-1,lastHit:-1,
    pending:null as Pending|null,marks:{} as Record<number,string[]>,banned:[] as number[],
    exempt:{} as Record<number,number[]>,first:{} as Record<number,First>};
}
type Qing=ReturnType<typeof startQing>;
const name=(c:Card)=>c.family==="基本" && c.effect.kind==="attack"?"杀":c.name;
const basics=["杀","闪","桃","酒"];
function bound(g:Game,s:Qing){
  return s.versionKey===qinghe.versionKey && !!g.players[s.owner] && !g.draft && g.result===null && g.turn.number>0;
}
function enabled(g:Game,s:Qing){
  const p=g.players[s.owner];
  return bound(g,s) && p.life==="alive" && !muted(p) && !p.pressure && !p.concealed && p.withheld!=="谮构";
}

export function qingPhase(g:Game,s:Qing){
  const e=g.events[g.events.length-1];
  if(!bound(g,s) || e?.type!=="phase" || e.turn!==g.turn.number || e.actor!==g.turn.seat ||
      e.seq!==g.sequence || g.turn.phase!==e.phase || g.turn.skipped.includes(e.phase))return;
  if(e.phase==="end")delete s.exempt[e.actor];
  if(e.phase==="play" && e.actor===s.owner && e.seq>s.phase){
    s.phase=e.seq;s.turn=e.turn;s.pending=null;
  }
}
function current(g:Game,s:Qing,actor:number,revision:number){
  return enabled(g,s) && actor===s.owner && revision===g.revision && g.turn.seat===actor &&
    g.turn.phase==="play" && !g.turn.skipped.includes("play") && s.turn===g.turn.number;
}
// Opening the private inspection spends the use. Its result is never logged.
export function zengou(g:Game,s:Qing,actor:number,revision:number,target:number|null){
  if(!current(g,s,actor,revision) || target===null || g.players[target]?.life!=="alive" ||
      s.banned.includes(target) || s.used===s.phase)return;
  const ids=g.players[target].hand.slice();
  s.used=s.phase;
  s.pending={target,ids,names:ids.map(id=>name(g.scenario.cards[id])),left:2};
  return cues.inspect;
}
export function inspected(s:Qing,viewer:number){
  return s.owner===viewer?s.pending?.ids.slice():undefined;
}
function resolving(g:Game,actor:number){
  return g.stack.some(e=>e.kind==="time" && e.point===useTimings[11] &&
    e.use.actor===actor && e.use.materials?.length===0);
}
export function qingChoices(g:Game,s:Qing,actor:number){
  const q=s.pending;
  if(!q?.left || !current(g,s,actor,g.revision) || g.turn.pending || resolving(g,actor))return [];
  const free={...g,turn:{...g.turn,attacks:0,drank:false}};
  return declarations(free,{kind:"play",actor},0).flatMap(a=>{
    if(a.type!=="play" || !a.as || !["杀","桃","酒"].includes(a.as) || q.names.includes(a.as))return [];
    const card=g.scenario.cards.findIndex(c=>c.name===a.as);
    return [{actor,card,as:a.as,target:a.target,extra:a.extra,materials:[]} as Use];
  });
}
// Resolve the first use fully before requesting the second. The training
// drink budget has no native free-use mode, so preserve its prior debit
// separately. That path is excluded from identity certification.
export function imitate(g:Game,s:Qing,actor:number,revision:number,choice:Use){
  if(!current(g,s,actor,revision))return;
  const u=qingChoices(g,s,actor).find(a=>a.as===choice.as && a.target===choice.target &&
    JSON.stringify(a.extra??[])===JSON.stringify(choice.extra??[]));
  if(!u || (u.as==="酒" && !g.scenario.training))return;
  const drank=g.turn.drank;
  if(u.as==="酒"){
    if(g.turn.wine)g.turn.reserveWine=(g.turn.reserveWine??0)+1;
    g.turn.drank=false;
  }
  commit(g,u,false,actor,false);
  if(u.as==="酒")g.turn.drank=drank;
  s.pending!.left--;
  return cues.imitate;
}

// Swap physically at the same stack positions. The temporary overlying
// cards return in order via the private table ledger. No discard events.
export function replaceShared(g:Game,s:Qing,actor:number,revision:number){
  const q=s.pending;
  if(!q || q.left!==2 || !current(g,s,actor,revision) || g.players[q.target].life!=="alive")return;
  const common=g.players[actor].hand.map(id=>name(g.scenario.cards[id])).filter(n=>q.names.includes(n));
  const seats=[...new Set([actor,q.target])];
  const swaps=seats.flatMap(seat=>g.players[seat].hand.filter(id=>common.includes(name(g.scenario.cards[id])))
    .map(id=>({seat,id})));
  const slashes=g.drawPile.filter(id=>name(g.scenario.cards[id])==="杀").reverse();
  if(swaps.length>slashes.length)return;
  for(let j=0;j<swaps.length;j++){
    const {seat,id}=swaps[j],p=g.players[seat],fresh=slashes[j];
    const cover=g.drawPile.splice(g.drawPile.indexOf(fresh)+1);
    for(let k=cover.length-1;k>=0;k--)move(g,cover[k],deck,table);
    g.drawPile.pop();
    move(g,id,detach(g,p,id),table);
    receive(g,p,fresh,deck,false);
    move(g,id,table,deck);
    g.drawPile.push(id);
    for(const top of cover){move(g,top,table,deck);g.drawPile.push(top);}
    (s.exempt[seat]??=[]).push(fresh);
  }
  for(const seat of seats){
    const amount=swaps.filter(x=>x.seat===seat).length;
    if(amount)dispatch(g,{point:"获得牌后",actor:seat,amount});
  }
  q.left=0;
  return cues.replace;
}
export function qingExempt(g:Game,s:Qing,seat:number){
  if(!bound(g,s))return [];
  return g.players[seat].hand.filter(id=>s.exempt[seat]?.includes(id));
}
export function qingMoved(g:Game,s:Qing,start:number){
  if(!bound(g,s))return;
  for(const p of g.players){
    const ids=s.exempt[p.seat];
    if(ids)s.exempt[p.seat]=ids.filter(id=>!g.transfers.slice(start).some(m=>m.id===id && m.src===hand(p.seat)));
  }
}
export function accuse(g:Game,s:Qing,actor:number,revision:number,basic:string){
  const q=s.pending;
  if(!q || q.left || resolving(g,actor) || !current(g,s,actor,revision) || !basics.includes(basic) ||
      g.players[q.target]?.life!=="alive")return;
  const list=s.marks[q.target]??=[];
  if(!list.includes(basic))list.push(basic);
  s.pending=null;
  return cues.mark;
}
// Track first use even before a mark is placed. Match the completed frame,
// not the first resolution (a nested counter may finish earlier).
export function qingUse(g:Game,s:Qing,id:number,u:Use){
  if(!bound(g,s) || s.first[u.actor]?.turn===g.turn.number || u.judging)return;
  s.first[u.actor]={turn:g.turn.number,id,name:name(def(g,u)),finished:false};
}
export function qingFinish(g:Game,s:Qing,id:number,actor:number){
  const r=s.first[actor],list=s.marks[actor];
  if(!bound(g,s) || r?.turn!==g.turn.number || r.finished || r.id!==id)return;
  r.finished=true;
  if(!list?.includes(r.name) || g.players[actor]?.life!=="alive")return;
  s.marks[actor]=list.filter(n=>n!==r.name);
  return {address:cues.loss,effect:loseOne(actor)};
}

export function feili(g:Game,s:Qing,serial:number,actor:number,revision:number,
    hit:DamageEffect,answer:"clear"|readonly number[]|null){
  const p=g.players[actor];
  if(!enabled(g,s) || actor!==s.owner || p.withheld==="诽离" || revision!==g.revision ||
      hit.target!==actor || hit.damage<=0 || !Number.isSafeInteger(serial) || serial<=s.lastHit)return;
  if(answer===null){s.lastHit=serial;return;}
  if(answer==="clear"){
    if(hit.source===null || !s.marks[hit.source]?.length)return;
    s.lastHit=serial;
    delete s.marks[hit.source];
    if(!s.banned.includes(hit.source))s.banned.push(hit.source);
    draw(g,p,2);
    return {prevented:true,address:cues.clear};
  }
  if(answer.length!==2 || new Set(answer).size!==2 || answer.some(id=>!owned(p).includes(id)))return;
  s.lastHit=serial;
  payment(g,cost(actor,"诽离",answer));
  return {prevented:true,address:cues.discard};
}
