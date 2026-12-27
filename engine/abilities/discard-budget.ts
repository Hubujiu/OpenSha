/** A host-owned, immutable compulsory-discard batch and bounded return
 * contract.  It is deliberately not connected to the live identity
 * resolver until the extended EndPlay proof is integrated. */
export type DiscardCause="discard"|"use"|"recast"|"death"|"equip"|"other";
export type DiscardBatch=Readonly<{
  actor:number;round:number;turn:number;anchor:number;cards:readonly number[];cause:DiscardCause;
}>;
export type MoveReceipt=Readonly<{card:number;from:"hand"|"discard"|"deck";to:"discard"|"hand";seat:number}>;
export type PendingReturn=Readonly<{owner:number;batch:DiscardBatch}>;
export type ClosingBatch=Readonly<{
  actor:number;round:number;turn:number;revision:number;hand:readonly number[];limit:number;
  // One unconsumed, host-authorized skill owner per recipient in this round.
  eligible:readonly number[];
  initialOwed:number;anchor:number;discarded:readonly number[];
  pending:PendingReturn|null;closed:boolean;
}>;
const nat=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const pos=(x:number)=>nat(x)&&x>0;
const identical=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((id,i)=>id===b[i]);
const distinct=(xs:readonly number[])=>xs.every(nat)&&new Set(xs).size===xs.length;
const overflow=(hand:readonly number[],limit:number)=>Math.max(0,hand.length-limit);
export function singleDiscard(batch:DiscardBatch,trash:readonly number[]){
  return batch.cause==="discard"&&nat(batch.actor)&&pos(batch.round)&&pos(batch.turn)&&nat(batch.anchor)&&
    batch.cards.length===1&&distinct(batch.cards)&&trash.includes(batch.cards[0])?batch.cards[0]:null;
}
export function owed(s:ClosingBatch){return overflow(s.hand,s.limit);}
export function remaining(s:ClosingBatch){
  if(s.closed)return 0;
  // Existing mode with no return budget keeps the exact old countdown.
  return s.eligible.length===0?owed(s):2*owed(s)+4*s.eligible.length+Number(s.pending!==null);
}
export function startClosing(actor:number,round:number,turn:number,revision:number,hand:readonly number[],limit:number,eligible:readonly number[]):ClosingBatch{
  if(!nat(actor)||!pos(round)||!pos(turn)||!nat(revision)||!nat(limit)||!distinct(hand)||!distinct(eligible))
    throw Error("Invalid closing authority");
  const n=overflow(hand,limit);
  return {actor,round,turn,revision,hand:[...hand],limit,eligible:[...eligible],initialOwed:n,anchor:revision,
    discarded:[],pending:null,closed:n===0};
}
export function validClosing(s:ClosingBatch){
  if(!nat(s.actor)||!pos(s.round)||!pos(s.turn)||!nat(s.revision)||!nat(s.limit)||!nat(s.anchor)||
     s.anchor>s.revision||!nat(s.initialOwed)||!distinct(s.hand)||!distinct(s.eligible)||!distinct(s.discarded)||
     s.discarded.some(id=>s.hand.includes(id))||s.discarded.length>s.initialOwed)return false;
  const n=owed(s);
  if(s.closed)return n===0&&s.pending===null;
  if(s.pending!==null){
    const {owner,batch}=s.pending;
    return n===0&&s.initialOwed===1&&s.discarded.length===1&&s.eligible.includes(owner)&&
      batch.actor===s.actor&&batch.round===s.round&&batch.turn===s.turn&&batch.anchor===s.anchor&&
      batch.cause==="discard"&&identical(batch.cards,s.discarded);
  }
  return n>0&&s.initialOwed-s.discarded.length===n;
}
function checked(before:ClosingBatch,after:ClosingBatch):ClosingBatch {
  if(!validClosing(after)||remaining(after)>=remaining(before))throw Error("Closing budget failed to decrease");
  return after;
}
export type DiscardStep=Readonly<{revision:number;card:number;handAfter:readonly number[];move:MoveReceipt;
  // Only at the end of the complete batch, and only if it was a single-card batch.
  offerOwner:number|null;trash:readonly number[];
}>;
export function discardStep(s:ClosingBatch,a:DiscardStep):ClosingBatch|null{
  if(!validClosing(s)||s.closed||s.pending||a.revision!==s.revision||
    !s.hand.includes(a.card)||a.move.card!==a.card||a.move.from!=="hand"||a.move.to!=="discard"||a.move.seat!==s.actor||
    !identical(a.handAfter,s.hand.filter(id=>id!==a.card))||!a.trash.includes(a.card))return null;
  const hand=[...a.handAfter],discarded=[...s.discarded,a.card],n=overflow(hand,s.limit);
  if(n!==owed(s)-1)return null;
  const next:ClosingBatch={...s,revision:s.revision+1,hand,discarded,closed:n===0};
  if(a.offerOwner===null)return checked(s,next);
  // Do not treat the last UI click of an initial two-or-more-card discard
  // obligation as a single discard.  The complete batch is the receipt.
  if(n!==0||s.initialOwed!==1||discarded.length!==1||!s.eligible.includes(a.offerOwner))return null;
  const batch:DiscardBatch={actor:s.actor,round:s.round,turn:s.turn,anchor:s.anchor,cause:"discard",cards:discarded};
  if(singleDiscard(batch,a.trash)!==a.card)return null;
  return checked(s,{...next,closed:false,pending:{owner:a.offerOwner,batch}});
}
export type ReturnAnswer=Readonly<{
  revision:number;owner:number;actor:number;round:number;turn:number;anchor:number;card:number;
  accept:boolean;handAfter:readonly number[];returned?:MoveReceipt;drawn?:MoveReceipt;drawEmpty?:boolean;
}>;
export function answerReturn(s:ClosingBatch,a:ReturnAnswer):ClosingBatch|null{
  if(!validClosing(s)||s.closed||!s.pending)return null;
  const {owner,batch}=s.pending;
  if(a.revision!==s.revision||a.owner!==owner||a.actor!==s.actor||a.round!==s.round||
     a.turn!==s.turn||a.anchor!==batch.anchor||a.card!==batch.cards[0])return null;
  if(!a.accept){
    if(a.returned||a.drawn||a.drawEmpty||!identical(a.handAfter,s.hand))return null;
    // A decline leaves the per-round skill eligibility unused, but this
    // batch is closed and cannot be reoffered.
    return checked(s,{...s,revision:s.revision+1,closed:true,pending:null});
  }
  const r=a.returned,d=a.drawn;
  if(!r||r.card!==a.card||r.from!=="discard"||r.to!=="hand"||r.seat!==s.actor||
     (d?d.from!=="deck"||d.to!=="hand"||d.seat!==owner||!nat(d.card)||d.card===r.card||s.hand.includes(d.card)||a.drawEmpty===true:a.drawEmpty!==true))return null;
  const hand=[...s.hand,r.card,...(d&&owner===s.actor?[d.card]:[])];
  if(!distinct(hand)||!identical(hand,a.handAfter))return null;
  const n=overflow(hand,s.limit);
  if(n>2)return null;
  // Returning one card and drawing at most one card for the forced
  // player may increase overflow by two, but consumes the exact token.
  return checked(s,{...s,revision:s.revision+1,anchor:s.revision+1,hand,eligible:s.eligible.filter(id=>id!==owner),
    initialOwed:n,discarded:[],closed:n===0,pending:null});
}


/** Per-round owner/recipient authority. The host persists this alongside
 * the actual game state; a new phase in the same round cannot reissue a
 * previously consumed pair.  Constructing from an arbitrary reset ledger
 * is not a valid game transition. */
export type RoundLedger=Readonly<{round:number;used:readonly Readonly<{owner:number;actor:number}>[]}>;
export function startLedger(round:number):RoundLedger{if(!pos(round))throw Error("Invalid round");return {round,used:[]};}
function validLedger(l:RoundLedger){
 return pos(l.round)&&l.used.every(x=>nat(x.owner)&&nat(x.actor))&&new Set(l.used.map(x=>x.owner+"/"+x.actor)).size===l.used.length;
}
export function rollLedger(l:RoundLedger,round:number):RoundLedger|null {
 if(!validLedger(l)||!pos(round)||round<l.round)return null;
 return round===l.round?l:startLedger(round);
}
export function availableOwners(l:RoundLedger,actor:number,candidates:readonly number[]){
 if(!validLedger(l)||!nat(actor)||!distinct(candidates))throw Error("Invalid return authority");
 return candidates.filter(owner=>!l.used.some(x=>x.owner===owner&&x.actor===actor));
}
export function closingWithLedger(l:RoundLedger,actor:number,turn:number,revision:number,hand:readonly number[],limit:number,candidates:readonly number[]){
 return startClosing(actor,l.round,turn,revision,hand,limit,availableOwners(l,actor,candidates));
}
export function answerWithLedger(l:RoundLedger,s:ClosingBatch,a:ReturnAnswer){
 if(!validLedger(l)||l.round!==s.round||l.used.some(x=>x.owner===a.owner&&x.actor===s.actor))return null;
 const state=answerReturn(s,a);if(!state)return null;
 return {state,ledger:a.accept?{round:l.round,used:[...l.used,{owner:a.owner,actor:s.actor}]}:l};
}
