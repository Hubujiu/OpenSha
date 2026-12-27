// Preview 16746@37711, 灭害 16747@37713. No 刺杀 card in main.
// Dedicated experimental resolution; do not register it as an ordinary Slash.
import type {Game} from "../model.ts";
import {damage,heal} from "../damage.ts";
import {resolveEffect} from "../effects.ts";
import {discard,processCard} from "../movement.ts";
import {canDuel,item,seatOrder} from "../rules.ts";
import {permissions} from "../ruleset/permissions.ts";
import {spend} from "../usage.ts";
import {detach,draw,emit,settle} from "../zones.ts";
import {printed} from "./filters.ts";
import {loadTrial,recordSkill,saveTrial,trialStamp} from "./h1-04.ts";
import type {TrialBinding} from "./h1-04.ts";
import {owned} from "./jobs.ts";
import {barred} from "./vows.ts";

export const yiHuaTuo={versionKey:"msgs-16746-classic",skillIds:["sk-16747"],mode:"preview",stage:0,revision:37711,hp:4,maxHp:4} as const;
const key=yiHuaTuo.versionKey,skill=yiHuaTuo.skillIds[0],face={name:"刺杀",family:"基本"};
const flag=key+"/"+skill;
type Trial="experimental-stab";
type Input={actor:number;at:number} & (
  {kind:"use";cards:[number,number];target:number} |
  {kind:"dodge"|"discard";card:number|null} |
  {kind:"draw";targets:number[]}
);
type Stab={
  turn:number;target:number;materials:[number,number];amount:number;
  stage:"dodge"|"discard"|"draw";spades:number[];depth:number;
};
// Private transaction. A null game prompt while pending belongs exclusively
// to this adapter, never to the ordinary advance loop or a public client.
export type HuaTrial={
  versionKey:string;owner:number;ruling:Trial;game:Game;pending?:Stab;history:Input[];
};
function copy<T>(x:T):T{return JSON.parse(JSON.stringify(x))}
export function openHua(g:Game,b:TrialBinding,ruling?:Trial):HuaTrial|undefined{
  const {owner,versionKey}=b;
  if(!trialStamp(g,b))return;
  if(versionKey!==key || ruling!=="experimental-stab" || g.result ||
    g.turn.seat!==owner || g.turn.phase!=="play" || g.prompt?.kind!=="play" ||
    g.prompt.actor!==owner || g.players[owner]?.life!=="alive" || g.players[owner].concealed)return;
  return {versionKey,owner,ruling,game:copy(g),history:[]};
}

// Never infer causality from the last N public events. Record only this
// attack's physical payments, before cards leave their original zones.
function spade(s:HuaTrial,c:Stab,seat:number,cards:number[]){
  const g=s.game,p=g.players[seat];
  if(!c.spades.includes(seat) && cards.some(id=>printed(g,p,id).suit==="♠"))c.spades.push(seat);
}

// Only process effects originating inside the transaction. Unknown nested
// interactive windows are unsupported and reject the private proposal.
function drain(g:Game,depth:number){
  while(g.stack.length>depth && !g.prompt){
    const e=g.stack.pop()!;
    if(e.kind==="phase" || e.kind==="phaseBody" || e.kind==="skip" || e.kind==="start" ||
       e.kind==="resume" || e.kind==="next" || e.kind==="extraTurn")return false;
    resolveEffect(g,e);
  }
  return !g.prompt && g.stack.length===depth;
}

function resolveStab(s:HuaTrial,c:Stab,hit:boolean){
  const g=s.game,owner=s.owner;
  if(hit)damage(g,{kind:"damage",source:owner,target:c.target,damage:c.amount,nature:"normal",
    spread:false,slash:true,materials:c.materials,ignoreArmor:item(g,g.players[owner],"weapon")==="青釭剑"});
  if(!drain(g,c.depth))return false;
  let recovered=false;
  for(const seat of seatOrder(g,owner))if(c.spades.includes(seat)){
    const p=g.players[seat],hp=p.hp;
    heal(g,p,1);
    if(p.hp>hp)recovered=true;
  }
  if(recovered)recordSkill(g,owner,key,skill,"heal");
  for(const id of c.materials)settle(g,id);
  if(!drain(g,c.depth))return false;
  if(c.spades.length)c.stage="draw";
  else {delete s.pending;g.prompt={kind:"play",actor:owner}}
  return true;
}

function apply(s:HuaTrial,a:Input):boolean{
  const g=s.game,owner=s.owner,p=g.players[owner];
  if(s.versionKey!==key || s.ruling!=="experimental-stab" || !a || a.at!==g.revision ||
    g.result || g.turn.phase!=="play" || g.turn.seat!==owner || p?.life!=="alive" || p.concealed)return false;
  if(a.kind==="use"){
    const t=g.players[a.target],ids=a.cards;
    if(s.pending || p.silenced || a.actor!==owner || g.prompt?.kind!=="play" || g.prompt.actor!==owner ||
      !Number.isSafeInteger(a.target) || !t || t===p || !canDuel(t) || barred(g,owner,a.target) ||
      g.turn.flags.includes("天义败") || g.turn.flags.filter(v=>v===flag).length>=3 ||
      !Array.isArray(ids) || ids.length!==2 || ids[0]===ids[1] || ids.some(id=>!owned(p).includes(id)) ||
      (g.turn.lockedHand===owner && ids.some(id=>p.hand.includes(id))))return false;
    const permit=permissions(g,owner);
    if(permit && !permit("use",face,{card:ids[0],materials:ids}))return false;
    g.prompt=null;
    const c:Stab={turn:g.turn.number,target:a.target,materials:ids.slice() as [number,number],
      amount:1+spend(g,"forced"),spades:[],stage:"dodge",depth:g.stack.length};
    s.pending=c;
    g.turn.flags.push(flag);
    recordSkill(g,owner,key,skill,"use");
    spade(s,c,owner,ids);
    for(const id of ids)processCard(g,id,detach(g,p,id,id===ids[0]));
    emit(g,{type:"play",actor:owner,card:ids[0],as:face.name,target:t.seat});
    if(!drain(g,c.depth))return false;
    const armor=item(g,p,"weapon")==="青釭剑"?null:item(g,t,"armor");
    if(armor==="藤甲" || (armor==="仁王盾" && ids.every(id=>["♠","♣"].includes(g.scenario.cards[id].suit)))){
      emit(g,{type:"immune",actor:t.seat,card:ids[0],as:face.name});
      return resolveStab(s,c,false);
    }
    return true;
  }
  const c=s.pending;
  if(!c || c.turn!==g.turn.number || a.kind!==c.stage || g.prompt)return false;
  if(a.kind==="draw"){
    if(a.actor!==owner || !Array.isArray(a.targets) || new Set(a.targets).size!==a.targets.length ||
      a.targets.some(i=>!c.spades.includes(i) || g.players[i].life!=="alive"))return false;
    let gained=false;
    for(const i of seatOrder(g,owner))if(a.targets.includes(i)){
      const t=g.players[i],before=t.hand.length;
      draw(g,t,2);
      if(t.hand.length>before)gained=true;
    }
    if(gained)recordSkill(g,owner,key,skill,"draw");
    if(!drain(g,c.depth))return false;
    delete s.pending;
    g.prompt={kind:"play",actor:owner};
    return true;
  }
  if(a.actor!==c.target)return false;
  const t=g.players[c.target],id=a.card;
  if(id===null)return resolveStab(s,c,true);
  if(!t.hand.includes(id))return false;
  if(a.kind==="dodge"){
    const card=g.scenario.cards[id],permit=permissions(g,t.seat);
    if(card.effect.kind!=="evade" || g.turn.lockedHand===t.seat ||
      (permit && !permit("respond",card,{card:id})))return false;
    spade(s,c,t.seat,[id]);
    processCard(g,id,detach(g,t,id));
    emit(g,{type:"respond",actor:t.seat,card:id});
    settle(g,id);
    if(!drain(g,c.depth))return false;
    if(!t.hand.length)return resolveStab(s,c,false);
    c.stage="discard";
    return true;
  }
  spade(s,c,t.seat,[id]);
  discard(g,id,detach(g,t,id,true,"discard"));
  emit(g,{type:"discard",actor:t.seat,card:id});
  return resolveStab(s,c,false);
}

// Null cancels before use. No mutation or branch event on any rejection.
export function playHua(state:HuaTrial,input:Input|null):HuaTrial|undefined{
  if(!input || state.history.length>=12)return;
  const next=copy(state);
  if(!apply(next,input))return;
  next.history.push(copy(input));
  next.game.revision++;
  return next;
}

// Rebuild from a trusted start and a separate committed command journal.
// The snapshot cannot supply its own owner, experimental ruling or actions.
export function saveHua(s:HuaTrial,b:TrialBinding){
  if(b.versionKey===key && b.owner===s.owner)return saveTrial(s.game,b,s);
}
export function restoreHua(start:Game,b:TrialBinding,ruling:Trial,actions:readonly Input[],snapshot:string){
  let state=openHua(start,b,ruling);
  if(!state || actions.length>12)return;
  for(const action of actions){
    state=playHua(state,action);
    if(!state)return;
  }
  const expected=state;
  return loadTrial(state.game,b,snapshot,x=>JSON.stringify(x)===JSON.stringify(expected)?expected:undefined);
}
