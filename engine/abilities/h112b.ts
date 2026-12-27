import type {Game} from "../model.ts";
import {discard,receive} from "../movement.ts";
import {seatOrder,threatens} from "../rules.ts";
import {canTake} from "../ruleset/permissions.ts";
import {detach,draw,emit,randomIndex} from "../zones.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {exactSeat} from "./h112.ts";

const key="msgs-3403-classic";
const skills={"sk-3404":[key,"寝情"],"sk-3405":[key,"贿生"]} as const;
type Skill=keyof typeof skills;
type Binding={owner:number;versionKey:string;matchId:string};
type State={
  binding:Binding;court?:number;paid:number[];
  offer?:{source:number;cards:number[];stamp:string};
};
type Trial=Game & {h112b?:State};
function valid(g:Trial,b:Binding){
  return !g.draft && !g.result && !g.scenario.contest && (g.scenario.identity || g.scenario.training) &&
    b.versionKey===key && Number.isSafeInteger(b.owner) && g.players[b.owner]?.seat===b.owner &&
    typeof b.matchId==="string" && !!b.matchId.trim() && exactSeat(g,b.owner,b.versionKey);
}
export function bindB(g:Trial,owner:number,versionKey:string,matchId:string){
  const binding={owner,versionKey,matchId};
  if(g.h112b || !valid(g,binding) || g.players[owner].life!=="alive" || g.players[owner].concealed)return;
  g.h112b={binding:{...binding},paid:[]};
  return binding;
}
export function bindingB(g:Trial){
  const b=g.h112b?.binding;
  if(b && valid(g,b))return {...b};
}
function state(g:Trial,b:Binding){
  const key=bindingB(g);
  if(key && key.matchId===b.matchId && key.owner===b.owner && key.versionKey===b.versionKey)return g.h112b;
}
function ready(g:Trial,b:Binding,id:Skill){
  const s=state(g,b),p=g.players[b.owner];
  if(!s || s.offer || skills[id][0]!==b.versionKey || p.life!=="alive" ||
     muted(p) || p.concealed || p.withheld===skills[id][1] || p.pressure)return;
  return s;
}
function announce(g:Trial,b:Binding,skillId:Skill){
  const event={type:"skill" as const,actor:b.owner,name:skills[skillId][1],
    origin:{versionKey:b.versionKey,skillId,sourceId:"printed",branchId:"base"}};
  emit(g,event);
}
export function saveB(g:Trial,b:Binding){
  const s=state(g,b);
  if(s && (!s.offer || bribeOptionsB(g,b,s.offer.source)))return JSON.stringify([g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn.number,g.turn.phase,g.turn.seat,g.stack,s,g.prompt,g.resolving,g.players[b.owner].hand]);
}
export function restoreB(g:Trial,b:Binding,raw:string){
  return typeof raw==="string" && raw===saveB(g,b);
}

function phase(g:Game,name:string,actor:number){
  const e=g.events.at(-1);
  return e?.type==="phase" && e.phase===name && e.actor===actor && e.turn===g.turn.number &&
    e.seq===g.sequence && g.turn.seat===actor && g.turn.phase===name && !g.turn.skipped.includes(e.phase) && !g.prompt;
}
function live(g:Game,actor:number){
  return Number.isSafeInteger(actor) && g.players[actor]?.life==="alive";
}

// Identity only. The ranges are checked simultaneously, before anyone
// loses equipment. A null card means a seeded blind hand selection.
type Choice={target:number;card:number|null};
export function courtOptionsB(g:Trial,b:Binding,actor:number):Choice[]{
  const s=ready(g,b,"sk-3404"),lord=g.players.find(p=>p.role==="主公");
  const out:Choice[]=[];
  if(!s || actor!==b.owner || !g.scenario.identity || !lord || lord.life!=="alive" ||
    s.court===g.turn.number || !phase(g,"end",actor))return out;
  for(const target of seatOrder(g,actor)){
    const p=g.players[target];
    if(p.life!=="alive" || !threatens(g,p,lord.seat))continue;
    if(target!==actor && p.hand.length && canTake(g,actor,target,false,null))out.push({target,card:null});
    for(const card of target===actor?owned(p):Object.values(p.equipment))
      if(canTake(g,actor,target,false,card))out.push({target,card});
  }
  return out;
}
export function courtB(g:Trial,b:Binding,actor:number,seq:number,choices:Choice[]|null){
  const s=ready(g,b,"sk-3404"),opts=courtOptionsB(g,b,actor);
  if(!s || !opts.length || seq!==g.sequence)return false;
  if(choices===null){s.court=g.turn.number;return true}
  if(!Array.isArray(choices) || !choices.length ||
    !Array.from(choices).every(x=>x && opts.some(o=>o.target===x.target && o.card===x.card)) ||
    new Set(choices.map(x=>x.target)).size!==choices.length)return false;
  const lord=g.players.find(p=>p.role==="主公")!;
  const ordered=opts.filter(o=>choices.some(x=>x.target===o.target && x.card===o.card));
  s.court=g.turn.number;
  announce(g,b,"sk-3404");
  for(const x of ordered){
    const p=g.players[x.target],card=x.card??p.hand[randomIndex(g,p.hand.length)];
    discard(g,card,detach(g,p,card,true,"discard"));
    emit(g,{type:"discard",actor:x.target,card});
  }
  for(const x of ordered)draw(g,g.players[x.target],1);
  const n=ordered.filter(x=>g.players[x.target].hand.length>lord.hand.length).length;
  if(n)draw(g,g.players[actor],n);
  return true;
}

// A sealed offer suspends exactly the current hit, not the whole card.
// Only taking a card consumes the source-specific restriction.
const stamp=(g:Game)=>JSON.stringify([g.turn.number,g.sequence,g.stack.length,g.stack.at(-1)]);
export function bribeB(g:Trial,b:Binding,actor:number,seq:number,cards:number[]|null){
  const s=ready(g,b,"sk-3405"),e=g.stack.at(-1);
  if(!s || seq!==g.sequence || actor!==b.owner || g.prompt || e?.kind!=="applyDamage" ||
    e.hit.target!==actor || e.hit.damage<=0 || e.hit.source===null || e.hit.source===actor ||
    !live(g,e.hit.source) || s.paid.includes(e.hit.source) || "h112Done" in e)return false;
  if(cards===null){Object.assign(e,{h112Done:true});return true}
  const source=e.hit.source;
  if(!Array.isArray(cards) || !cards.length || new Set(cards).size!==cards.length ||
    !Array.from(cards).every(id=>owned(g.players[actor]).includes(id) && canTake(g,source,actor,true,id)))return false;
  announce(g,b,"sk-3405");
  s.offer={source,cards:[...cards],stamp:stamp(g)};
  return true;
}
export function bribeOptionsB(g:Trial,b:Binding,viewer:number){
  const w=state(g,b)?.offer;
  if(!w || w.source!==viewer || !live(g,viewer) || !live(g,b.owner) || g.prompt || stamp(g)!==w.stamp ||
     !w.cards.every(id=>owned(g.players[b.owner]).includes(id) && canTake(g,viewer,b.owner,true,id)))return;
  const costs=owned(g.players[viewer]).filter(id=>canTake(g,viewer,viewer,false,id));
  return {cards:[...w.cards],costs,count:w.cards.length};
}
export function replyB(g:Trial,b:Binding,actor:number,seq:number,choice:{take:number}|{discard:number[]}){
  const s=state(g,b),q=bribeOptionsB(g,b,actor);
  if(!s || !q || seq!==g.sequence || !choice || Object.keys(choice).length!==1)return false;
  const p=g.players[actor];
  if("take" in choice){
    const id=choice.take;
    if(!q.cards.includes(id))return false;
    g.stack.pop();
    s.paid.push(actor);
    receive(g,p,id,detach(g,g.players[b.owner],id));
  }else{
    const ids=choice.discard;
    if(!Array.isArray(ids) || ids.length!==q.count || new Set(ids).size!==ids.length ||
      !Array.from(ids).every(id=>q.costs.includes(id)))return false;
    Object.assign(g.stack.at(-1)!,{h112Done:true});
    for(const [i,card] of ids.entries()){
      discard(g,card,detach(g,p,card,i===0,"discard"));
      emit(g,{type:"discard",actor,card});
    }
  }
  delete s.offer;
  return true;
}
