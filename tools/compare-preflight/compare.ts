// Isolated host-only private comparison preflight. Not a game action, skill grant,
// roster registration or a formal replay theorem. The caller authenticates viewer.
import {createHash,timingSafeEqual} from "node:crypto";
import {detach,emit,settle} from "../../engine/zones.ts";
import {hand,table,trash,processCard} from "../../engine/movement.ts";
import {printed} from "../../engine/abilities/filters.ts";
import {has,muted} from "../../engine/abilities/loadout.ts";
import {checkState} from "../../engine/invariants.ts";
import type {Game} from "../../engine/model.ts";
type Phase="owner"|"target"|"closed";
export type Session={owner:number;target:number;at:number;turn:number;seq:number;binding:string;stage:Phase;step:0|1|2;first?:number;closed?:"cancelled"|"compared"};
export type Choice={actor:number;at:number;step:number;card:number};
export type Outcome={winner:number|null;loser:number|null;owner:number;target:number;cards:[number,number];ranks:[number,number];transferStart:number;sequenceStart:number};
const sha=(x:string)=>createHash("sha256").update(x).digest("hex");
const gamePin=(g:Game)=>sha(JSON.stringify(g));
const safe=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const clone=<T>(x:T):T=>structuredClone(x);
function eligible(g:Game,owner:number,target:number){
  if(!safe(owner)||!safe(target)||owner===target||!g.scenario.identity||g.scenario.training||g.scenario.contest||g.result!==null||g.draft||
     g.turn.phase!=="play"||g.turn.seat!==owner||g.prompt?.kind!=="play"||g.prompt.actor!==owner||g.turn.skipped.includes("play"))return false;
  const a=g.players[owner],b=g.players[target];
  return !!a&&!!b&&a.life==="alive"&&b.life==="alive"&&!a.concealed&&!a.pressure&&!muted(a)&&a.hand.length>0&&b.hand.length>0&&!has(b,"谦节");
}
function bound(g:Game,s:Session){
  return (s.stage==="owner"||s.stage==="target")&&s.at===g.revision&&s.turn===g.turn.number&&s.seq===g.sequence&&s.binding===gamePin(g)&&eligible(g,s.owner,s.target)&&
    (s.stage==="owner"?s.step===0&&s.first===undefined:s.step===1&&s.first!==undefined&&g.players[s.owner].hand.includes(s.first));
}
export function beginCompare(g:Game,at:number,owner:number,target:number|null):Session|null {
  if(target===null||at!==g.revision||!eligible(g,owner,target))return null;
  return {owner,target,at,turn:g.turn.number,seq:g.sequence,binding:gamePin(g),stage:"owner",step:0};
}
// Never send Session or its binding digest to the client. Return only the
// authenticated actor's available IDs, without the other participant's choice.
export function compareMenu(g:Game,s:Session,viewer:number){
  if(!bound(g,s)||viewer!==(s.stage==="owner"?s.owner:s.target))return null;
  return {at:s.at,step:s.step,actor:viewer,cards:g.players[viewer].hand.slice()};
}
export function cancelCompare(g:Game,s:Session,viewer:number,at:number,step:number):Session|null{
  // A prospective offer may be withdrawn before either private commitment.
  // After sealing, the target cannot cancel a mandatory comparison.
  if(!bound(g,s)||s.stage!=="owner"||viewer!==s.owner||at!==s.at||step!==s.step)return null;
  return {...s,stage:"closed",step:2,closed:"cancelled"};
}
function actualOutcome(g:Game,owner:number,target:number,a:number,b:number):Outcome{
  const ranks:[number,number]=[printed(g,g.players[owner],a).rank,printed(g,g.players[target],b).rank];
  return {owner,target,cards:[a,b],ranks,winner:ranks[0]===ranks[1]?null:ranks[0]>ranks[1]?owner:target,
    loser:ranks[0]===ranks[1]?null:ranks[0]>ranks[1]?target:owner,transferStart:g.transfers.length,sequenceStart:g.sequence};
}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
// Re-check the actual effect slice, not self-reported winner or arbitrary
// card IDs. Non-comparison side effects are not silently attributed to it.
export function checkCompare(before:Game,after:Game,r:Outcome):boolean{
  try{
    const [a,b]=r.cards;
    if(!eligible(before,r.owner,r.target)||a===b||!before.players[r.owner].hand.includes(a)||!before.players[r.target].hand.includes(b)||!same(r,actualOutcome(before,r.owner,r.target,a,b)))return false;
    const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
    if(!same(after.transfers.slice(0,r.transferStart),before.transfers)||!same(after.transfers.slice(r.transferStart),[
      move(a,hand(r.owner),table),move(b,hand(r.target),table),move(a,table,trash),move(b,table,trash)]))return false;
    for(const p of before.players){
      const expected=p.hand.filter(x=>!(p.seat===r.owner&&x===a)&&!(p.seat===r.target&&x===b));
      const next=after.players[p.seat];
      if(!same(next.hand,expected)||!same(next.equipment,p.equipment)||!same(next.storage,p.storage)||!same(next.delays,p.delays)||!same(next.fields,p.fields)||
         next.hp!==p.hp||next.maxHp!==p.maxHp||next.life!==p.life||next.faceDown!==p.faceDown||next.linked!==p.linked||next.shield!==p.shield)return false;
    }
    const events=after.events.filter(e=>e.seq>r.sequenceStart);
    if(events.length!==2||after.sequence!==r.sequenceStart+2||events.some(e=>e.type!=="reveal"))return false;
    const [one,two]=events;
    if(one.type!=="reveal"||two.type!=="reveal"||one.actor!==r.owner||one.card!==a||two.actor!==r.target||two.card!==b)return false;
    if(!same(after.discardPile,[...before.discardPile,a,b])||!same(after.drawPile,before.drawPile)||!same(after.resolving,before.resolving))return false;
    checkState(after);
    return true;
  }catch{return false}
}
export function seal(g:Game,s:Session,authenticatedViewer:number,c:Choice):
  {kind:"rejected"}|{kind:"sealed";session:Session}|{kind:"compared";session:Session;game:Game;receipt:Outcome}{
  const menu=compareMenu(g,s,authenticatedViewer);
  if(!menu||c.actor!==authenticatedViewer||c.at!==menu.at||c.step!==menu.step||!menu.cards.includes(c.card))return {kind:"rejected"};
  if(s.stage==="owner")return {kind:"sealed",session:{...s,stage:"target",step:1,first:c.card}};
  if(s.first===undefined||s.first===c.card)return {kind:"rejected"};
  // Atomic isolated fork: never partially mutate the original Game if a
  // downstream primitive or invariant rejects. No host state is sent to anyone.
  const next=clone(g),r=actualOutcome(g,s.owner,s.target,s.first,c.card);
  try{
    const a=next.players[s.owner],b=next.players[s.target];
    processCard(next,s.first,detach(next,a,s.first));processCard(next,c.card,detach(next,b,c.card));
    emit(next,{type:"reveal",actor:s.owner,card:s.first});emit(next,{type:"reveal",actor:s.target,card:c.card});
    settle(next,s.first);settle(next,c.card);
    if(!checkCompare(g,next,r))return {kind:"rejected"};
    return {kind:"compared",session:{owner:s.owner,target:s.target,at:s.at,turn:s.turn,seq:s.seq,binding:s.binding,stage:"closed",step:2,closed:"compared"},game:next,receipt:r};
  }catch{return {kind:"rejected"}}
}
// Only the host persists the private checkpoint. A trusted external digest
// pins the actual sealed bytes. It is NOT a client-supplied signature or grant.
export function checkpoint(s:Session){const text=JSON.stringify(s);return {text,digest:sha(text)}}
export function restoreCompare(g:Game,text:string,trustedDigest:string):Session|null{
  try{
    if(text.length>1000||!(/^[a-f0-9]{64}$/.test(trustedDigest)))return null;
    if(!timingSafeEqual(Buffer.from(trustedDigest,"hex"),Buffer.from(sha(text),"hex")))return null;
    const s=JSON.parse(text) as Session;
    const ks=["owner","target","at","turn","seq","binding","stage","step",...(s.stage==="target"?["first"]:[])].sort();
    if(!same(Object.keys(s).sort(),ks)||!bound(g,s))return null;
    return s;
  }catch{return null}
}
