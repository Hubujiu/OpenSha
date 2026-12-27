import type {Game,Player,Use,GameEvent} from "../model.ts";
import {def,detach,draw,emit,remove,randomIndex} from "../zones.ts";
import {has} from "./loadout.ts";
import {drawN} from "./jobs.ts";
import {deck,move,table,receive,trash,discard} from "../movement.ts";
import {canTake} from "../ruleset/permissions.ts";

export const dong="msgs-14304-classic",scheme=dong+"/sk-14287",escort=dong+"/sk-14290";
export const wisdomNames=["过河拆桥","无懈可击","无中生有"] as const;
export function ownsDong(g:Game,p:Player,key:string){
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" &&
    !!p.general && "versionKey" in p.general && p.general.versionKey===dong && has(p,key);
}
function publish(g:Game,actor:number,key:string,branchId:string){
  const origin={versionKey:dong,skillId:key===scheme?"sk-14287":"sk-14290",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:key===scheme?"妙略":"迎驾",...{origin}});
}
// Fixed reserve is separate from the 162-card shuffle. Expanded test packs use their own physical cards.
export function grantVeils(g:Game,actor:number){
  const p=g.players[actor];
  if(g.scenario.id==="identity-pilot-1-5-msgs-14304-classic"){
    if(!ownsDong(g,p,scheme) || g.turn.number!==0 || p.spent?.includes(scheme) ||
       g.transfers.length!==4*g.players.length || ![162,163].every(id=>veilExempt(g,id)))return false;
    p.spent=[...p.spent??[],scheme];
    for(const id of [162,163])receive(g,p,id,table);
    publish(g,actor,scheme,"opening");
    return true;
  }
  if(!ownsDong(g,p,scheme) || g.turn.number!==1 || g.turn.phase!=="prepare" || p.spent?.includes(scheme))return false;
  const ids=["♥","♦"].map(s=>g.drawPile.find(i=>{
    const c=g.scenario.cards[i];
    return c.name==="瞒天过海" && c.family==="锦囊" && c.rank===5 && c.suit===s;
  }));
  if(ids[0]==null || ids[1]==null)return false;
  p.spent=[...p.spent??[],scheme];
  publish(g,actor,scheme,"opening");
  for(const id of ids)gain(g,p,id!);
  return true;
}
function gain(g:Game,p:Player,id:number){
  const above=g.drawPile.splice(g.drawPile.indexOf(id)+1);
  for(let i=above.length-1;i>=0;i--)move(g,above[i],deck,table);
  remove(g.drawPile,id);
  move(g,id,deck,table);
  for(const other of above){move(g,other,table,deck);g.drawPile.push(other)}
  receive(g,p,id,table);
}
export function strategy(g:Game,actor:number,event:GameEvent,choice:number){
  const p=g.players[actor],key=scheme+"/"+event.seq;
  if(!ownsDong(g,p,scheme) || event.type!=="damage" || event.actor!==actor || event.turn!==g.turn.number ||
    g.turn.flags.includes(key) || !Number.isInteger(choice) || choice<0 || choice>7 ||
    !g.events.some(e=>e.type==="damage" && e.actor===actor && e.seq===event.seq && e.amount===event.amount))return false;
  g.turn.flags.push(key);
  if(choice===7)return true;
  if(choice===0){
    publish(g,actor,scheme,"draw");
    g.stack.push(drawN(actor,2));
    return true;
  }
  const fromWaste=choice>3,name=wisdomNames[(choice-1)%3];
  const id=(fromWaste?g.discardPile:g.drawPile).findLast(i=>g.scenario.cards[i].name===name);
  if(id==null){publish(g,actor,scheme,"empty");return true}
  publish(g,actor,scheme,fromWaste?"discard":"deck");
  if(fromWaste){remove(g.discardPile,id);receive(g,p,id,trash)}
  else gain(g,p,id);
  return true;
}
export function noteTrick(g:Game,u:Use){
  const p=g.players[u.actor];
  if(!ownsDong(g,p,escort) || p.spent?.includes(escort) || u.judging)return;
  const c=def(g,u);
  if(c.family!=="锦囊" && c.family!=="延时")return;
  const mark=escort+"/name/"+c.name;
  if(g.turn.flags.includes(mark))g.turn.flags.push(escort+"/ready");
  g.turn.flags.push(mark);
}
export function canEscort(g:Game,p:Player){
  return ownsDong(g,p,escort) && !p.spent?.includes(escort) && !!p.hand.length &&
    g.turn.flags.includes(escort+"/ready") && !g.turn.flags.includes(escort+"/asked");
}
const waiting=escort+"/extra";
export function invite(g:Game,actor:number,seq:number,card:number|null,target:number){
  const p=g.players[actor],t=g.players[target];
  if(seq!==g.sequence || !canEscort(g,p) || g.stack.at(-1)?.kind!=="next" ||
    card!==null && (!p.hand.includes(card) || t?.life!=="alive" || !canTake(g,actor,actor,false,card)))return false;
  g.turn.flags.push(escort+"/asked");
  if(card===null)return true;
  p.spent=[...p.spent??[],escort];
  t.spent=[...t.spent??[],waiting];
  publish(g,actor,escort,"extra");
  g.stack.push({kind:"extraTurn",target});
  discard(g,card,detach(g,p,card));
  emit(g,{type:"discard",actor,card});
  return true;
}
export function escortStart(g:Game){
  const p=g.players[g.turn.seat];
  if(!g.turn.extra || !p.spent?.includes(waiting) || p.life!=="alive")return false;
  p.spent=p.spent.filter(m=>m!==waiting);
  const source=g.players.find(t=>t.spent?.includes(escort));
  if(source)publish(g,source.seat,escort,"draw");
  draw(g,p,2);
  return true;
}

// Standalone derived-card settlement for expanded-deck fixtures. The shared
// standard identity deck does not include these cards. Only give the actor
// their own gained IDs, never broadcast a random hand transfer.
type VeilGame=Game & {veilExchange?:{actor:number;targets:number[];card:number;turn:number}};
export function veilExempt(g:Game,id:number){
  const c=g.scenario.cards[id];
  return c?.name==="瞒天过海" && c.family==="锦囊" && c.rank===5 && (c.suit==="♥" || c.suit==="♦");
}
export function takeVeils(g:VeilGame,actor:number,seq:number,card:number,choices:{target:number;id:number|null}[]){
  const p=g.players[actor];
  if(g.result!==null || g.veilExchange || g.sequence!==seq || g.turn.phase!=="play" ||
    g.turn.seat!==actor || p?.life!=="alive" || !p.hand.includes(card) || !veilExempt(g,card) ||
    choices.length<1 || choices.length>2 || new Set(choices.map(c=>c.target)).size!==choices.length)return false;
  for(const {target,id} of choices){
    const t=g.players[target];
    if(target===actor || t?.life!=="alive" || !canTake(g,actor,target,true,id) ||
      (id===null?!t.hand.length:!Object.values(t.equipment).includes(id) && !t.delays.some(d=>d.card===id)))return false;
  }
  const ordered=choices.slice().sort((a,b)=>((a.target-actor+g.players.length)%g.players.length)-
    ((b.target-actor+g.players.length)%g.players.length));
  const targets=ordered.map(c=>c.target);
  g.veilExchange={actor,targets,turn:g.turn.number,card};
  move(g,card,detach(g,p,card),table);
  g.resolving.push(card);
  const u={actor,card,target:targets[0],extra:targets.slice(1)};
  emit(g,{type:"play",...u});
  noteTrick(g,u);
  for(const {target,id} of ordered){
    const t=g.players[target],taken=id??t.hand[randomIndex(g,t.hand.length)];
    receive(g,p,taken,detach(g,t,taken));
    emit(g,{type:"take",actor,target,card:id,obtain:true});
  }
  return true;
}
export function giveVeils(g:VeilGame,actor:number,seq:number,ids:number[]){
  const pending=g.veilExchange,p=g.players[actor];
  if(g.sequence!==seq || !pending || pending.actor!==actor || g.turn.number!==pending.turn ||
    g.result!==null || !g.resolving.includes(pending.card) || ids.length!==pending.targets.length ||
    new Set(ids).size!==ids.length || ids.some(id=>!p.hand.includes(id) && !Object.values(p.equipment).includes(id)))return false;
  for(const [i,id] of ids.entries())receive(g,g.players[pending.targets[i]],id,detach(g,p,id));
  remove(g.resolving,pending.card);
  discard(g,pending.card,table);
  delete g.veilExchange;
  return true;
}
