// Classic identity trials. The host owns the private match and event cursor.
import type {Game} from "../model.ts";
import {exactSeat} from "./h109.ts";
import {muted} from "./loadout.ts";
import {printed} from "./filters.ts";
import {cost,payment} from "./payment.ts";
import {deck,hand,processCard,receive,table,trash} from "../movement.ts";
import {detach,draw,emit,settle,takeTop,trace} from "../zones.ts";
import {has,legalActions} from "../rules.ts";
import {allowed,canGift} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {dispatch} from "../triggers.ts";
import {rule} from "../vm.ts";

const sun="msgs-3208-classic",zhang="msgs-3728-classic",ma="msgs-3986-classic";
const skills={
  谦雅:[sun,"sk-3209"],说盟:[sun,"sk-3210"],甚贤:[zhang,"sk-3740"],
  枪舞:[zhang,"sk-3743"],抚蛮:[ma,"sk-3987"],
} as const;
type Name=keyof typeof skills;
type Gift={id:number;target:number;turn:number;seq:number};
type State={owner:number;matchId:string;versionKey:string;gifts:Gift[];discard?:number;
  target?:string;dance?:{rank:number;turn:number}};
type Trial=Game & {h109c?:State};
export function bindC(g:Trial,owner:number,versionKey:string,matchId:string){
  if(g.h109c || g.result || g.draft || g.scenario.contest || (!g.scenario.identity && !g.scenario.training) ||
    !Number.isSafeInteger(owner) || typeof matchId!=="string" || !matchId.trim() ||
    ![sun,zhang,ma].includes(versionKey) || !exactSeat(g,owner,versionKey))return false;
  g.h109c={owner,versionKey,matchId,gifts:[]};
  return true;
}
function gate(g:Trial,actor:number,name:Name,seq=g.sequence){
  const s=g.h109c,p=g.players[actor];
  if(!s || s.owner!==actor || s.versionKey!==skills[name][0] || seq!==g.sequence ||
    !exactSeat(g,actor,s.versionKey) || p.life!=="alive" || p.concealed || muted(p) ||
    p.withheld===name || g.result || g.draft || g.scenario.contest)return;
  return s;
}
function announce(g:Trial,name:Name){
  const [versionKey,skillId]=skills[name];
  const event={type:"skill" as const,actor:g.h109c!.owner,name,origin:{versionKey,skillId,sourceId:"printed",branchId:"base"}};
  emit(g,event);
}
// Host only. Revalidate against the authoritative checkpoint, never load
// client-supplied counters into a different match or action.
export function saveC(g:Trial){
  const s=g.h109c;
  if(s && exactSeat(g,s.owner,s.versionKey))return JSON.stringify([s,g.scenario.id,g.seed,g.revision,
    g.sequence,g.turn,g.prompt,g.stack,g.transfers,g.trace.at(-1),g.drawPile,g.players.map(p=>[p.life,p.hand,p.equipment])]);
}
export function restoreC(g:Trial,raw:string){
  if(typeof raw==="string" && raw===saveC(g))return JSON.parse(raw)[0] as State;
}
function play(g:Game,actor:number){
  return g.turn.seat===actor && g.turn.phase==="play" && !g.turn.skipped.includes("play") &&
    g.prompt?.kind==="play" && g.prompt.actor===actor;
}
function other(g:Game,actor:number,target:number|null):target is number{
  return target!==null && Number.isSafeInteger(target) && target!==actor && g.players[target]?.life==="alive";
}
function slash(g:Game,id:number){
  const e=g.scenario.cards[id]?.effect;
  return e?.kind==="attack" && e.aim==="other";
}

export function fuman(g:Trial,owner:number,target:number|null,id:number,seq=g.sequence){
  const s=gate(g,owner,"抚蛮",seq),p=g.players[owner],flag="抚蛮/"+target;
  if(!s || !play(g,owner) || !other(g,owner,target) || !p.hand.includes(id) ||
    !slash(g,id) || !canGift(g,owner,id) || g.turn.flags.includes(flag))return false;
  announce(g,"抚蛮");
  g.turn.flags.push(flag);
  receive(g,g.players[target],id,detach(g,p,id));
  const gift={id,target,turn:g.turn.number,seq:g.sequence};
  g.h109c={...s,gifts:[...s.gifts.filter(x=>x.id!==id),gift]};
  return true;
}
// Call before the next action clears transfers. Reply/discard/transfer alone
// consumes the mark without earning a draw. Do not mutate previous snapshots.
export function fumanUse(g:Trial){
  const s=g.h109c;
  if(!s || s.versionKey!==ma || !exactSeat(g,s.owner,ma) || g.result)return 0;
  const remaining:Gift[]=[];
  let rewards=0;
  for(const gift of s.gifts){
    const {id,target,seq}=gift;
    const departure=g.transfers.find(t=>t.id===id && t.src===hand(target));
    if(!departure){if(g.players[target].hand.includes(id))remaining.push(gift);continue}
    if(departure.dst===table && gate(g,s.owner,"抚蛮") &&
      g.events.some(e=>e.seq>seq && e.type==="play" && e.actor===target && e.card===id && !e.as))rewards++;
  }
  g.h109c={...s,gifts:remaining};
  for(let i=0;i<rewards;i++)draw(g,g.players[s.owner],1);
  return rewards;
}
export function fumanEnd(g:Trial,seat:number){
  const s=g.h109c;
  if(!s || s.versionKey!==ma || !exactSeat(g,s.owner,ma) || g.turn.seat!==seat || (g.turn.phase!=="end" && g.stack.at(-1)?.kind!=="next"))return false;
  g.h109c={...s,gifts:s.gifts.filter(x=>x.target!==seat || g.turn.number<=x.turn)};
  return true;
}

export function shenxian(g:Trial,owner:number,accept:boolean,seq=g.sequence){
  const s=gate(g,owner,"甚贤",seq),e=g.events.at(-1);
  if(!s || typeof accept!=="boolean" || s.discard===seq || g.turn.seat===owner ||
    e?.type!=="discard" || e.actor===owner || e.seq!==seq || e.turn!==g.turn.number ||
    g.scenario.cards[e.card]?.family!=="基本" || !g.discardPile.includes(e.card) ||
    !g.transfers.some(t=>t.id===e.card && t.src===hand(e.actor) && t.dst===trash))return false;
  g.h109c={...s,discard:seq};
  if(!accept)return false;
  announce(g,"甚贤");draw(g,g.players[owner],1);
  return true;
}
// Single ordinary judgment. Replacement windows require a new reason in
// the shared Judge union, so reject known retrial loadouts in this trial.
export function qiangwu(g:Trial,owner:number,accept:boolean,seq=g.sequence){
  const s=gate(g,owner,"枪舞",seq);
  if(!s || !play(g,owner) || accept!==true || s.dance?.turn===g.turn.number ||
    g.players.some(p=>p.life!=="dead" && ["鬼才","鬼道","极略"].some(n=>has(p,n))) ||
    !g.drawPile.length && !g.discardPile.length)return false;
  announce(g,"枪舞");
  const card=takeTop(g)!;
  processCard(g,card,deck);
  trace(g,{point:"判定牌生效前",actor:owner,card});
  const rank=printed(g,g.players[owner],card).rank;
  emit(g,{type:"judge",actor:owner,name:"枪舞",card});
  trace(g,{point:"判定牌生效后",actor:owner,card});
  settle(g,card);
  g.h109c={...s,dance:{rank,turn:g.turn.number}};
  return true;
}
export function danceChoices(g:Trial,owner:number,id:number){
  const s=gate(g,owner,"枪舞"),p=g.players[owner];
  if(!s?.dance || s.dance.turn!==g.turn.number || !play(g,owner) || !p.hand.includes(id) || !slash(g,id))return [];
  const cards=g.scenario.cards.slice(),c=cards[id],rank=printed(g,p,id).rank;
  if(c.effect.kind!=="attack")return [];
  const free=rank>s.dance.rank;
  cards[id]={...c,effect:{...c.effect,ranged:c.effect.ranged && rank>=s.dance.rank,limited:c.effect.limited && !free}};
  return legalActions({...g,scenario:{...g.scenario,cards}}).filter(a=>a.type==="play" && a.card===id && !a.as);
}
export function danceSlash(g:Trial,owner:number,id:number,target:number,raw:string){
  if(!restoreC(g,raw) || !danceChoices(g,owner,id).some(a=>a.type==="play" && a.target===target && !a.extra))return false;
  const counted=printed(g,g.players[owner],id).rank<=g.h109c!.dance!.rank;
  g.prompt=null;
  commit(g,{actor:owner,card:id,target},true,owner,counted);
  return true;
}

// At the actual "after becoming a target" timing, before effect resolution.
// Declining consumes only the host window. Cannot expose other hand IDs.
export function qianya(g:Trial,owner:number,target:number|null,ids:number[],seq=g.sequence){
  const s=gate(g,owner,"谦雅",seq),e=g.trace.at(-1),p=g.players[owner];
  if(!s || e?.point!=="成为目标后" || e.target!==owner || e.card===undefined ||
    !Array.isArray(ids) || !p.hand.length)return false;
  const face=e.as?g.scenario.cards.find(c=>c.name===e.as):g.scenario.cards[e.card];
  const use=g.events.findLast(x=>x.type==="play" && x.actor===e.actor && x.card===e.card && x.as===e.as);
  if(!use || use.turn!==g.turn.number || (face?.family!=="锦囊" && face?.family!=="延时"))return false;
  const key=[use.seq,owner].join("/");
  if(s.target===key)return false;
  if(target===null){
    if(!ids.length)g.h109c={...s,target:key};
    return false;
  }
  if(!other(g,owner,target) || !ids.length || new Set(ids).size!==ids.length ||
    ids.some(id=>!p.hand.includes(id) || !canGift(g,owner,id)))return false;
  g.h109c={...s,target:key};
  announce(g,"谦雅");
  for(const id of ids.slice())receive(g,g.players[target],id,detach(g,p,id,id===ids[0]));
  return true;
}

// The trusted host collects both sealed choices, then invokes this hook
// instead of the ordinary end command. No intermediate public selection.
export function shuomeng(g:Trial,owner:number,target:number|null,id:number,otherId:number,seq=g.sequence){
  const s=gate(g,owner,"说盟",seq),p=g.players[owner];
  if(!s || !play(g,owner) || !other(g,owner,target) || !p.hand.includes(id) ||
    !g.players[target].hand.includes(otherId) || has(g.players[target],"谦节"))return false;
  const won=!!rule("rankWin",printed(g,p,id).rank,printed(g,g.players[target],otherId).rank);
  const as=won?"无中生有":"过河拆桥",actor=won?owner:target;
  const card=g.scenario.cards.findIndex(c=>c.name===as);
  if(card<0)return false;
  g.prompt=null;
  dispatch(g,{point:"出牌阶段结束时",actor:owner});
  announce(g,"说盟");
  emit(g,{type:"reveal",actor:owner,card:id});
  emit(g,{type:"reveal",actor:target,card:otherId});
  payment(g,cost(owner,"说盟",[id]));
  payment(g,cost(target,"说盟",[otherId]));
  if(allowed(g,actor,"@canUse",g.scenario.cards[card]) &&
    (won || p.hand.length || p.delays.length || Object.keys(p.equipment).length)){
    commit(g,{actor,target:won?null:owner,card,as,materials:[]},false);
  }
  return true;
}
