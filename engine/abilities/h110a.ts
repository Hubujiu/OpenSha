// Version-bound trial hooks for the classic cards, not their 界 / 谋 variants.
import type {Game,Use} from "../model.ts";
import {isBlack} from "../cards.ts";
import {canGift,canTake} from "../ruleset/permissions.ts";
import {declarations,responses,slashBudget} from "../rules.ts";
import {commit} from "../use.ts";
import {answer} from "../responses.ts";
import {resolveEffect} from "../effects.ts";
import {heal,lose} from "../damage.ts";
import {deck,receive,processCard,table} from "../movement.ts";
import {def,draw,emit,takeTop} from "../zones.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {printed} from "./filters.ts";
import {exactSeat} from "./h110.ts";

const fa="msgs-1641-classic",brothers="msgs-3256-classic",liao="msgs-2741-classic";
type State={
  owner:number;versionKey:string;matchId:string;
  usedPhase?:number;drawSeq?:number;grantTurn?:number;
  extraTurn?:number;extraActive?:boolean;revived?:boolean;declined?:number;
};
type Board=Game & {h110a?:State};
function valid(g:Board,owner:number,key:string){
  return [fa,brothers,liao].includes(key) && Number.isSafeInteger(owner) && g.players[owner]?.seat===owner &&
    !g.draft && !g.result && !g.scenario.contest && !!(g.scenario.identity || g.scenario.training) &&
    exactSeat(g,owner,key);
}
export function bindA(g:Board,owner:number,versionKey:string,matchId:string){
  if(g.h110a || typeof matchId!=="string" || !matchId.trim() || !valid(g,owner,versionKey) ||
    g.players[owner].life!=="alive" || g.players[owner].concealed)return false;
  g.h110a={owner,versionKey,matchId};
  return true;
}
function active(g:Board,key:string,name:string,dying=false){
  const s=g.h110a;
  if(!s || s.versionKey!==key || !valid(g,s.owner,key))return;
  const p=g.players[s.owner];
  if(p.life===(dying?"dying":"alive") && !muted(p) && !p.concealed && p.withheld!==name &&
    (!p.pressure || ["当先","恩怨","咆哮"].includes(name)))return s;
}
function announce(g:Board,s:State,name:string,skillId:string,derived=false){
  const origin={versionKey:s.versionKey,skillId,sourceId:derived?"derived":"printed",branchId:"base"};
  const e={type:"skill" as const,actor:s.owner,name,origin};
  emit(g,e);
}
// Private only. The trusted host also retains the complete Game. This is a
// stale-choice check against that snapshot, never external authentication.
export function saveA(g:Board){
  const s=g.h110a;
  if(s && valid(g,s.owner,s.versionKey))return JSON.stringify(["H110A/1",g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.rng,s,g.prompt,g.stack,g.players.map(p=>[p.life,p.hp,p.maxHp,p.faceDown,p.hand,p.equipment]),
    g.drawPile,g.discardPile]);
}
export function restoreA(g:Board,raw:string){
  if(typeof raw==="string" && saveA(g)===raw)return g;
}

function heart(g:Game,actor:number,id:number){
  const p=g.players[actor];
  return p.hand.includes(id) && printed(g,p,id).suit==="♥" && canGift(g,actor,id);
}
// Source attribution must come from the trusted recovery resolver.
export function enyuanHeal(g:Board,seq:number,source:number|null){
  const s=active(g,fa,"恩怨")??active(g,fa,"恩怨",true),e=g.events.at(-1);
  if(!s || g.prompt || seq!==g.sequence || source===null || !Number.isSafeInteger(source) ||
    source===s.owner || g.players[source]?.life!=="alive" || e?.type!=="heal" || e.actor!==s.owner ||
    e.seq!==seq || e.turn!==g.turn.number || e.amount<=0)return false;
  const delta=g.changes[s.owner].at(-1);
  if(delta?.kind!==2 || delta.amount!==e.amount)return false;
  announce(g,s,"恩怨","sk-1658");
  draw(g,g.players[source],e.amount);
  return true;
}
// Menu goes to the damage source alone. One decision per damage instance.
export function enyuanChoices(g:Board,actor:number){
  const s=active(g,fa,"恩怨"),e=g.stack.at(-1);
  if(!s || g.prompt || !Number.isSafeInteger(actor) || actor===s.owner || g.players[actor]?.life!=="alive" ||
    e?.kind!=="afterDamage" || e.reaction || e.actor!==s.owner || e.source!==actor || e.amount<=0)return;
  return {hearts:g.players[actor].hand.filter(id=>heart(g,actor,id)),seq:g.sequence};
}
export function enyuan(g:Board,actor:number,seq:number,choice:number|"lose"){
  const q=enyuanChoices(g,actor),e=g.stack.at(-1),s=g.h110a;
  if(!q || !s || seq!==q.seq || e?.kind!=="afterDamage" || (choice!=="lose" && !q.hearts.includes(choice)))return false;
  g.stack.pop();
  resolveEffect(g,e);
  announce(g,s,"恩怨","sk-1658");
  if(choice==="lose")lose(g,{kind:"loseHp",target:actor,amount:1});
  else resolveEffect(g,{kind:"gift",actor,target:s.owner,cards:[choice]});
  return true;
}
// A hand take is blind, including the newly given heart. The server
// prevalidates the whole transfer chain before any cards or PRNG are spent.
export function xuanhuo(g:Board,actor:number,seq:number,id:number,target:number,take:number|null,to:number){
  const s=active(g,fa,"眩惑"),q=g.prompt;
  if(!s || actor!==s.owner || g.sequence!==seq || q?.kind!=="play" || q.actor!==actor ||
    g.turn.seat!==actor || g.turn.phase!=="play" || !heart(g,actor,id) ||
    !Number.isSafeInteger(target) || !Number.isSafeInteger(to) || new Set([actor,target,to]).size!==3 ||
    g.players[target]?.life!=="alive" || g.players[to]?.life!=="alive")return false;
  const phase=g.events.findLast(e=>e.type==="phase" && e.phase==="play" && e.actor===actor && e.turn===g.turn.number);
  if(!phase || s.usedPhase===phase.seq)return false;
  const p=g.players[target];
  if(take!==null && !Object.values(p.equipment).includes(take))return false;
  if(!canTake(g,actor,target,true,take) || !(take===null?[...p.hand,id]:[take]).every(c=>canGift(g,actor,c)))return false;
  g.h110a={...s,usedPhase:phase.seq};
  announce(g,s,"眩惑","sk-1655");
  resolveEffect(g,{kind:"gift",actor,target,cards:[id]});
  resolveEffect(g,{kind:"take",actor,target,card:take,obtain:true});
  const gained=g.players[actor].hand.at(-1)!;
  resolveEffect(g,{kind:"gift",actor,target:to,cards:[gained]});
  return true;
}

// Invoke on the original draw phase body before popping it. Declining
// preserves the body for ordinary draw; the same menu cannot be retried.
export function fuhun(g:Board,actor:number,seq:number,accept:boolean){
  const s=active(g,brothers,"父魂"),frame=g.stack.at(-1);
  if(!s || actor!==s.owner || seq!==g.sequence || g.prompt || typeof accept!=="boolean" ||
    g.turn.seat!==actor || g.turn.phase!=="draw" || g.turn.skipped.includes("draw") ||
    frame?.kind!=="phaseBody" || frame.phase!=="draw")return false;
  const phase=g.events.findLast(e=>e.type==="phase" && e.phase==="draw" && e.actor===actor && e.turn===g.turn.number);
  if(!phase || s.drawSeq===phase.seq)return false;
  if(!accept){
    g.h110a={...s,drawSeq:phase.seq};
    return false;
  }
  if(g.drawPile.length+g.discardPile.length<2)return false;
  g.stack.pop();
  announce(g,s,"父魂","sk-3257");
  const ids:number[]=[];
  for(let i=0;i<2;i++){
    const id=takeTop(g)!;
    processCard(g,id,deck);
    ids.push(id);
  }
  for(const card of ids)emit(g,{type:"reveal",actor,card});
  for(const card of ids){
    g.resolving.splice(g.resolving.indexOf(card),1);
    receive(g,g.players[actor],card,table);
  }
  const mixed=isBlack(g.scenario.cards[ids[0]])!==isBlack(g.scenario.cards[ids[1]]);
  g.h110a={...s,drawSeq:phase.seq,grantTurn:mixed?g.turn.number:s.grantTurn};
  return true;
}
export function grantedA(g:Board,actor:number,name:"武圣"|"咆哮"){
  const s=active(g,brothers,name);
  return !!s && s.owner===actor && s.grantTurn===g.turn.number && (name==="武圣" || name==="咆哮");
}
function useSlash(g:Board,u:Use,convert:boolean){
  const {actor,card,target}=u,p=g.players[actor],q=g.prompt;
  if(q?.kind!=="play" || q.actor!==actor || g.turn.seat!==actor || g.turn.phase!=="play" ||
    target==null || !Number.isSafeInteger(target) || g.turn.lockedHand===actor && p.hand.includes(card))return false;
  const b=slashBudget(g,p,card),over=!b.unlimited && g.turn.attacks>=b.limit;
  if(over && !grantedA(g,actor,"咆哮"))return false;
  const probe=over?{...g,turn:{...g.turn,attacks:0}}:g;
  const name=def(g,u).name;
  if(!declarations(probe,q,card).some(a=>a.type==="play" && a.as===name && a.target===target && !a.extra?.length))return false;
  g.prompt=null;
  if(convert)announce(g,g.h110a!,"武圣","sk-3258",true);
  if(over)announce(g,g.h110a!,"咆哮","sk-3259",true);
  commit(g,u,true,actor,!over);
  return true;
}
export function wusheng(g:Board,actor:number,seq:number,card:number,target:number|null){
  const q=g.prompt;
  if(!grantedA(g,actor,"武圣") || !q || q.actor!==actor || g.sequence!==seq ||
    !owned(g.players[actor]).includes(card) || isBlack(printed(g,g.players[actor],card)))return false;
  if(q.kind==="play")return useSlash(g,{actor,card,target,as:"杀"},true);
  if(target!==null || !(q.kind==="duel" || q.kind==="assist" || q.kind==="borrow"))return false;
  const [reply]=responses(g,q,[{card,as:"杀"}]);
  if(reply?.type!=="respond")return false;
  g.prompt=null;
  announce(g,g.h110a!,"武圣","sk-3258",true);
  answer(g,q,reply);
  return true;
}
export function paoxiao(g:Board,actor:number,seq:number,card:number,target:number){
  if(!grantedA(g,actor,"咆哮") || seq!==g.sequence || !g.players[actor].hand.includes(card))return false;
  const e=g.scenario.cards[card].effect;
  if(e.kind!=="attack" || e.aim!=="other")return false;
  return useSlash(g,{actor,target,card},false);
}

// Called after begin has scheduled the six normal phases. Insert immediately
// above prepare; leave other start-of-turn jobs in their normal order.
export function dangxian(g:Board,actor:number,seq:number){
  const s=active(g,liao,"当先"),e=g.events.at(-1);
  if(!s || s.owner!==actor || g.prompt || s.extraTurn===g.turn.number || seq!==g.sequence ||
    g.turn.seat!==actor || g.turn.phase!=="prepare" || g.players[actor].faceDown ||
    e?.type!=="turn" || e.actor!==actor || e.turn!==g.turn.number || e.seq!==seq)return false;
  const at=g.stack.findLastIndex(x=>x.kind==="phase" && x.phase==="prepare");
  if(at<0)return false;
  g.stack.splice(at+1,0,{kind:"phase",phase:"play"});
  g.h110a={...s,extraTurn:g.turn.number,extraActive:true};
  announce(g,s,"当先","sk-2751");
  return true;
}
// Host boundary immediately before entering prepare. Reset only the
// phase-local Slash budget. Wine, turn flags, and restrictions carry over.
export function closeDangxian(g:Board){
  const s=g.h110a;
  if(!s?.extraActive || s.versionKey!==liao || !valid(g,s.owner,liao) || g.prompt ||
    g.turn.seat!==s.owner || s.extraTurn!==g.turn.number || g.turn.phase!=="play")return false;
  g.h110a={...s,extraActive:false};
  g.turn.attacks=0;
  return true;
}
export function fuli(g:Board,actor:number,seq:number,accept:boolean){
  const s=active(g,liao,"伏枥",true),e=g.events.at(-1);
  if(!s || s.owner!==actor || s.revived || g.prompt || s.declined===seq || typeof accept!=="boolean" ||
    seq!==g.sequence || e?.type!=="dying" || e.actor!==actor || e.seq!==seq || e.turn!==g.turn.number ||
    !g.stack.some(x=>x.kind==="rescue" && x.target===actor))return false;
  if(!accept){
    g.h110a={...s,declined:seq};
    return false;
  }
  const live=g.players.filter(p=>p.life!=="dead"),p=g.players[actor];
  if(live.some(q=>!q.general || q.concealed) || p.maxHp<1)return false;
  const n=new Set(live.map(q=>q.general!.faction)).size;
  g.h110a={...s,revived:true};
  announce(g,s,"伏枥","sk-2753");
  heal(g,p,Math.min(n,p.maxHp)-p.hp);
  resolveEffect(g,{kind:"ability",actor,name:"翻面"});
  return true;
}
