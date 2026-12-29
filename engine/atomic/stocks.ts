import {announceSkill,applyFlag,debitOwned,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player,Option,Use} from "../model.ts";
import type {Exchange,Gather,StockProgram} from "../skill-dsl/stocks.ts";
import {enough,extraLimit,keepStock,limitMark,needsUse,otherGroups,repeatMark,stackGroup,stockClass} from "../skill-dsl/stocks.ts";
import {exchangeFor,gatherFor} from "../skill-dsl/stock-book.ts";
import {catalog} from "../generated.ts";
import {deck,move,receive,table} from "../movement.ts";
import {pick,randomIndex} from "../zones.ts";
import {has} from "../abilities/loadout.ts";
import {canTake} from "../ruleset/permissions.ts";
import {label,omit} from "../abilities/jobs.ts";

export type StockStep={kind:"stockSearch";actor:number;program:number;card:number;seq:number};
export type StockReceipt={program:number;owner:number;turn:number;seq:number;paid:number[];
  got:number[];before:number;after:number;stop:number};
function ready(g:Game,p:Player,a:StockProgram){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&g.turn.seat===p?.seat&&g.turn.phase==="play"&&
    p.life==="alive"&&p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(g:Game,a:StockProgram,actor:number,branchId:string){
  const origin={versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed" as const,branchId};
  announceSkill(g,atom.announce(actor,a.title,origin));
  return g.sequence;
}
export function exchangePrice(g:Game,p:Player){
  const a=exchangeFor(p?.general?.versionKey);
  if(!a||!ready(g,p,a))return [];
  const paid=[...p.hand,...Object.values(p.equipment)];
  return enough(a,!!p.spent?.includes(a.key),paid.length,g.drawPile.map(id=>catalog[id][1]))?paid:[];
}
export function gatherCosts(g:Game,p:Player){
  const a=gatherFor(p?.general?.versionKey);
  if(!a||!ready(g,p,a)||g.turn.flags.includes(a.key))return [];
  return p.hand.filter(card=>canTake(g,p.seat,p.seat,false,card));
}
export function stockActions(g:Game,p:Player){
  const actions:string[]=[],v=p.general?.versionKey;
  const gather=gatherFor(v),exchange=exchangeFor(v);
  if(gather&&gatherCosts(g,p).length)actions.push(gather.key);
  if(exchange&&exchangePrice(g,p).length)actions.push(exchange.key);
  return actions;
}
export function askGather(g:Game,p:Player,key:string){
  const a=gatherFor(p.general?.versionKey);
  if(!a||a.key!==key)return false;
  const cards=gatherCosts(g,p);
  if(!cards.length)return false;
  const opts:Option[]=cards.map(card=>({card,label:label(g,card),steps:[
    {kind:"stockSearch",program:a.id,actor:p.seat,card,seq:g.sequence}]}));
  pick(g,p.seat,a.title+" · "+a.pay[3],[...opts,omit]);
  return true;
}

// The physical pile is bottom-first. A miss consumes no randomness and
// must never turn a search into a refill from the discard pile.
function sampleStock(g:Game,group:number){
  const pool=g.drawPile.filter(id=>stackGroup(catalog[id][1])===group);
  return pool.length?pool[randomIndex(g,pool.length)]:undefined;
}
function extractStock(g:Game,owner:number,id:number){
  const skipped=g.drawPile.splice(g.drawPile.indexOf(id)+1);
  for(let i=skipped.length-1;i>=0;i--)move(g,skipped[i],deck,table);
  if(g.drawPile.pop()!==id)throw Error("Invalid pile extraction");
  move(g,id,deck,table);
  restoreSkipped(g,skipped);
  receive(g,g.players[owner],id,table);
}
function restoreSkipped(g:Game,cards:readonly number[]){
  for(const id of cards){
    move(g,id,table,deck);
    g.drawPile.push(id);
  }
}
function search(g:Game,a:StockProgram,owner:number,seq:number,paid:number[],groups:readonly number[]){
  const before=g.rng,got:number[]=[];
  for(const group of groups){
    const id=sampleStock(g,group);
    if(id!==undefined){
      extractStock(g,owner,id);
      got.push(id);
    }
  }
  g.stockReceipt={program:a.id,turn:g.turn.number,owner,seq,paid,got,before,after:g.rng,stop:g.transfers.length};
  return got;
}
function applyLimit(g:Game,a:Exchange,got:readonly number[]){
  const amount=extraLimit(a,got.map(id=>catalog[id][0]));
  for(let i=0;i<amount;i++)applyFlag(g,atom.flag(limitMark(a)));
}
export function finishExchange(g:Game,actor:number,seq:number,accept:boolean){
  const p=g.players[actor],a=exchangeFor(p?.general?.versionKey);
  if(!accept||!a||seq!==g.sequence)return false;
  const paid=exchangePrice(g,p);
  if(!paid.length)return false;
  p.spent=[...p.spent??[],a.key];
  const stamp=announce(g,a,actor,a.take[3]);
  for(const id of paid)debitOwned(g,p.seat,id,id===paid[0]);
  const got=search(g,a,actor,stamp,paid,paid.map(()=>stockClass(a.take[2])));
  if(got.length!==paid.length)throw Error("Incomplete pile exchange");
  applyLimit(g,a,got);
  return true;
}
export function payGather(g:Game,actor:number,seq:number,id:number|null){
  const p=g.players[actor],a=gatherFor(p?.general?.versionKey);
  if(!a||id==null||seq!==g.sequence||!gatherCosts(g,p).includes(id))return false;
  const again=g.turn.flags.includes(repeatMark(a));
  applyFlag(g,atom.flag(a.key));
  const stamp=announce(g,a,actor,again?a.repeat[2]:a.take[3]);
  discardOwned(g,p.seat,id);
  const got=search(g,a,actor,stamp,[id],otherGroups(a,catalog[id][1]));
  const pending=needsUse(a,again,got);
  if(pending.length)g.stockObligation=pending;
  return true;
}
export function runStock(g:Game,e:StockStep){
  const a=gatherFor(g.players[e.actor]?.general?.versionKey);
  if(!a||e.program!==a.id||!payGather(g,e.actor,e.seq,e.card))throw Error("Invalid pile search payment");
}
function reopen(g:Game,a:Gather){
  delete g.stockObligation;
  g.turn.flags=g.turn.flags.filter(f=>f!==a.key);
  applyFlag(g,atom.flag(repeatMark(a)));
}
// Only the materials of an actual use count. Loss, transfer or payment
// of the same cards as another skill's cost cannot discharge this debt.
export function trackMaterials(g:Game,u:Pick<Use,"actor"|"materials"|"card">){
  if(!g.stockObligation?.length)return;
  const p=g.players[u.actor],a=gatherFor(p?.general?.versionKey);
  if(!a||!ready(g,p,a)||!g.turn.flags.includes(a.key)||g.turn.flags.includes(repeatMark(a)))return;
  g.stockObligation=keepStock(g.stockObligation,u.materials??[u.card]);
  if(!g.stockObligation.length)reopen(g,a);
}
