import {accountOwner} from "./training.ts";
import {announceSkill} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Game,Player } from "../model.ts";
import { has } from "./loadout.ts";
import {pick} from "../zones.ts";

export type Fate={
  owner:number;target:number;card:number|null;
  stage:"chosen"|"spared"|"doomed"|"dead";
};
export type Sentence=
  | {kind:"sentence";actor:number;target:number;source:number|null}
  | {kind:"execution";actor:number};

export function markDream(g:Game,p:Player,source:number|null,amount:number) {
  if(source==null || p.life!=="alive" || !has(p,"武魂"))return;
  const t=g.players[source];
  if(t.life==="dead")return;
  t.nightmares=(t.nightmares??0)+amount;
  announceSkill(g,atom.announce(p.seat,"武魂"));
}

// Marks accrue only at damage end. In particular, an unresolved lethal
// blow never counts against its author when this prompt is constructed.
function candidates(g:Game,p:Player) {
  const rivals=g.players.filter(t=>t!==p && t.life!=="dead" && t.nightmares);
  const highest=Math.max(0,...rivals.map(t=>t.nightmares!));
  return rivals.filter(t=>t.nightmares===highest);
}
export function chooseFate(g:Game,p:Player,source:number|null) {
  if(g.fate || !has(p,"武魂"))return false;
  const list=candidates(g,p);
  if(!list.length)return false;
  pick(g,p.seat,"武魂 · 选择梦魇最多的角色",list.map(t=>({
    label:"令其判定",target:t.seat,priority:t.team===p.team?0:1,
    steps:[{kind:"sentence",actor:p.seat,target:t.seat,source}],
  })));
  return true;
}

function spares(g:Game,card:number|null) {
  if(card==null)return true;
  const name=g.scenario.cards[card].name;
  return name==="桃" || name==="桃园结义";
}
export function resolveFate(g:Game,target:number,card:number|null) {
  const f=g.fate;
  if(!f || f.target!==target || f.stage!=="chosen" || f.card!==card)throw Error("No pending judgement");
  const safe=spares(g,card);
  g.fate={...f,card,stage:safe?"spared":"doomed"};
  g.verdictAt=g.transfers.length;
  return safe?[]:[{kind:"execution" as const,actor:target}];
}

export function pendingMarks(g:Game) {
  let count=0;
  for(const e of g.stack)if(e.kind==="afterDamage" && !e.reaction && e.source!=null &&
      accountOwner(g,g.players[e.actor],"nightmare"))count+=e.amount;
  return count;
}

function debt(g:Game) {
  return g.players.reduce((n,p)=>n+(p.nightmares??0),pendingMarks(g));
}

/** Check the old prompt, the physical card at the exact verdict, and
 * the only health ledger that may carry an immediate elimination. */
export function legalFate(g:Game,t:Game) {
  let damage=0;
  for(const p of t.players){
    const old=g.players[p.seat];
    if((p.nightmares??0)<(old.nightmares??0))return false;
    if(accountOwner(g,p,"nightmare"))
      for(const d of t.changes[p.seat])if(d.kind===0)damage+=d.amount;
  }
  if(debt(t)>debt(g)+damage)return false;
  const a=g.fate,b=t.fate;
  const direct=b?.stage==="dead" && a?.stage!=="dead"?b.target:null;
  if(t.changes.some((steps,i)=>steps.filter(d=>d.kind===8).length!==Number(direct===i)))return false;
  if(a===b)return t.verdictAt==null;
  if(!b || a && (a.owner!==b.owner || a.target!==b.target || a.stage==="dead" || a.stage==="spared"))return false;
  if(!a){
    const p=g.players[b.owner];
    if(!p || !has(p,"武魂") || p.life!=="dying" || g.prompt?.actor!==b.owner ||
      t.players[b.owner].life!=="dead" || !candidates(g,p).some(q=>q.seat===b.target))return false;
  }
  if(a?.stage==="doomed")return b.stage==="dead" && a.card===b.card && t.verdictAt==null;
  const awaiting=b.stage==="chosen";
  const k=awaiting?t.transfers.length:t.verdictAt;
  if(k==null || k<0 || k>t.transfers.length || (awaiting?t.verdictAt!=null:spares(t,b.card)!==(b.stage==="spared")))return false;
  let last=a?.card??null;
  for(const m of t.transfers.slice(0,k))if(m.dst===2)last=m.id;
  if(last!==b.card)return false;
  if(b.card==null)return awaiting || !t.drawPile.length && !t.discardPile.length;
  let revealed=g.resolving.includes(b.card);
  for(const m of t.transfers.slice(0,k))if(m.id===b.card)revealed=m.dst===2;
  return revealed;
}
