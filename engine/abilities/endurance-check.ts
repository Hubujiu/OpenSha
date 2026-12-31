import type { Action,Effect,Game,Player } from "../model.ts";
import { gear,hand,stored,table,trash } from "../movement.ts";
import { waitingHits } from "./injury.ts";
import { has } from "./loadout.ts";
import { spent } from "./filters.ts";
import {accountOwner} from "./training.ts";
import {decisionFor,exchangeFlag,trainingDecisions as book} from "./decisions.ts";

const decision=(e?:Effect)=>e?.kind==="endurance" && e.name==="发动"?e.skill:undefined;
const exchanged=(g:Game)=>g.turn.flags.includes(exchangeFlag);
const queued=(g:Game,i:number)=>g.ticks.some(t=>t.kind===3 && t.value===i);
const waiting=(g:Game,i:number)=>g.extraTurns.filter(j=>j===i).length;
function extra(g:Game,i:number){
  const first=g.ticks.find(t=>t.kind<=1);
  return first?.kind===1 && first.value===i;
}

// Carry a window tag, never prompt text, options or private card identities.
function window(g:Game,p:Player){
  const q=g.prompt;
  if(q?.actor!==p.seat)return "";
  if(q.kind==="discard" && has(p,book.mark))return "弃牌";
  if(q.kind==="pick")for(const o of q.options){
    const id=decision(o.steps[0]);
    if(id)return id;
  }
  return "";
}

export function enduranceFrame(g:Game){
  const p=g.players.find(t=>accountOwner(g,t,"endurance"));
  if(!p)return null;
  return {owner:p.seat,marks:p.endurance??0,slain:g.turn.slain??null,exchange:exchanged(g),
    finalBlow:!!p.finalBlow,offer:window(g,p),used:g.enduranceUse??"",queued:queued(g,p.seat),extra:extra(g,p.seat),
    waiting:waiting(g,p.seat),started:g.ticks.filter(t=>t.kind===1 && t.value===p.seat).length};
}

function sourceOfKill(g:Game,t:Game,p:Player){
  const id=t.turn.slain;
  if(g.turn.number===t.turn.number && g.turn.slain!=null)return id===g.turn.slain;
  return id==null || id!==p.seat && g.players[id]?.life!=="dead" && t.players[id]?.life==="dead" &&
    waitingHits(g).concat(t.hits??[]).some(h=>h.source===p.seat && h.target===id);
}

// 放权 may already have promised the same seat a turn. Consume each
// queued credit once, including a face-down turn with no decision.
function validQueue(g:Game,t:Game,owner:number,grant:boolean){
  let count=waiting(g,owner),started:boolean|undefined;
  for(const k of t.ticks)if(k.value===owner){
    if(k.kind===3){
      if(!grant)return false;
      grant=false;
      count++;
    }else if(k.kind<=1){
      started=k.kind===1;
      if(started && --count<0)return false;
    }
  }
  if(t.turn.seat===owner && t.players[owner].life==="alive" && t.turn.extra!==(started??g.turn.extra))return false;
  return !grant && waiting(t,owner)===(t.result===null?count:0);
}

export function validEndurance(g:Game,t:Game,a:Action){
  const p=g.players.find(u=>accountOwner(g,u,"endurance"));
  if(t.players.some(u=>u.seat!==p?.seat && (u.endurance!=null || u.finalBlow)))return false;
  if(!p)return !t.enduranceUse && t.turn.slain==null && !t.players.some(u=>u.pressure!=null);

  const owner=p.seat,q=t.players[owner],same=g.turn.number===t.turn.number;
  const locks=t.stack.filter(e=>e.kind==="endurance" && e.name==="解禁");
  if(t.players.some(u=>(u.pressure??0)!==(u===q?0:locks.filter(e=>"actor" in e && e.actor!==u.seat).length)))return false;
  const option=a.type==="choose" && g.prompt?.kind==="pick"?g.prompt.options[a.index]:undefined;
  const selected=decision(option?.steps[0]);
  if(t.enduranceUse!==selected || selected && a.actor!==owner)return false;
  const discard=window(g,p)==="弃牌";
  if(discard && (a.type!=="discard" || t.transfers[0]?.id!==a.card ||
      t.transfers[0].src!==hand(owner) || t.transfers[0].dst!==trash))return false;

  const rule=selected?decisionFor(selected):undefined,charged=rule?.price??0;
  if(charged && (!has(p,book.grant) || (p.endurance??0)<charged || p.life!=="alive"))return false;
  if(rule?.op==="exchange" && (exchanged(g) || g.turn.seat!==owner ||
      !t.transfers.some(m=>m.dst===trash && (m.src===hand(owner) || m.src===gear(owner)))))return false;
  if(rule?.op==="suppressRescue" && (p.finalBlow || g.turn.seat!==owner))return false;
  if(rule?.op==="retrial" && (!t.transfers.some(m=>m.src===table && m.dst===trash) ||
      !t.transfers.some(m=>m.dst===table && [hand(owner),gear(owner),stored(owner)].includes(m.src))))return false;
  if(rule?.op==="extraTurn" && (!has(p,rule.key) || g.turn.slain==null || !queued(t,owner) || !extra(t,owner) || same))return false;
  const delegated=!!option?.steps.some(e=>e.kind==="extraTurn" && e.target===owner) && a.actor===g.turn.seat &&
    has(g.players[a.actor],"放权") && t.transfers.some(m=>m.src===hand(a.actor) && m.dst===trash);
  if(!validQueue(g,t,owner,rule?.op==="extraTurn" || delegated))return false;
  if(exchanged(t)!==(same && (exchanged(g) || rule?.op==="exchange")))return false;

  const before=p.endurance??0,after=q.endurance??0;
  if(!Number.isSafeInteger(after) || after<0)return false;
  const damage=(t.settledHits??[]).reduce((n,h)=>n+(h.target===owner?h.amount:0),0);
  const base=before+Number(discard)-charged;
  const awakened=!spent(p,book.unlock.key) && spent(q,book.unlock.key);
  if(awakened && (base+damage<book.unlock.threshold || !t.ticks.some(k=>k.kind<=1 && k.value===owner) ||
      t.changes[owner].filter(d=>d.kind===3 && d.amount===book.unlock.loss).length!==1))return false;
  if(q.life==="dead" || q.silenced)return !after && !q.finalBlow && t.turn.slain==null;
  // 缠怨 can temporarily disable the gain as HP passes through one.
  return after<=base+damage && after>=(p.resent || q.resent?base:base+damage) &&
    !!q.finalBlow===(same && t.result===null && (!!p.finalBlow || rule?.op==="suppressRescue")) && sourceOfKill(g,t,p);
}
