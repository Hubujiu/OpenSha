import type {Frame,Command} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {StockReceipt} from "./stocks.ts";
import type {StockProgram} from "../skill-dsl/stocks.ts";
import {stockPrograms} from "../skill-dsl/installed.ts";
import {exchangeFor,gatherFor,stockById,searchByKey,watchesStock} from "../skill-dsl/stock-book.ts";
import {extraLimit,keepStock,limitMark,needsUse,otherGroups,repeatMark,stackGroup,stockClass} from "../skill-dsl/stocks.ts";
import {stockReady,discardableHand,visible} from "../intent.ts";
import {catalog} from "../generated.ts";
import {deck,gear,hand,stored,table,trash} from "../movement.ts";

type Window={program:number;menu:number[];spent:number[];pending:readonly number[];response:boolean;
  rng:number;clock:number;note:StockReceipt|null};
const windowOf=(s:Frame):Window=>s.pilot.stockWindow;
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(xs:readonly number[])=>xs.length===new Set(xs).size;
const valid=(xs:readonly number[])=>unique(xs)&&xs.every(id=>natural(id)&&id<catalog.length);
const markCount=(s:Frame,key:string)=>s.flags.filter(f=>f===key).length;

export function stockView(g:Game,first?:Effect):Window{
  const q=g.prompt,watch=g.players.some(p=>watchesStock(p.general?.versionKey));
  const r:Window={program:0,menu:[],spent:g.players.flatMap(p=>{
    const a=exchangeFor(p.general?.versionKey);
    return a&&p.spent?.includes(a.key)?[a.id]:[];
  }).sort((a,b)=>a-b),pending:g.stockObligation??[],
    response:watch&&(q?.kind==="evade"||q?.kind==="counter"||q?.kind==="borrow"||q?.kind==="rescue"),
    rng:watch?g.rng:0,clock:watch?g.sequence:0,note:g.stockReceipt??null};
  if(r.note){
    const x=r.note,a=stockById(x.program),e=g.events.find(z=>z.seq===x.seq);
    if(!a||g.players[x.owner]?.general?.versionKey!==a.versionKey||e?.type!=="skill"||e.turn!==x.turn||
      e.actor!==x.owner||e.name!==a.title||e.origin?.versionKey!==a.versionKey||e.origin.sourceId!=="printed"||
      a.key!==a.versionKey+"/"+e.origin.skillId||e.origin.branchId!==(
        a.stockRule==="gather"&&g.turn.flags.includes(repeatMark(a))?a.repeat[2]:a.take[3]))
      throw Error("Unverified pile search receipt");
  }
  if(first?.kind!=="stockSearch")return r;
  const a=gatherFor(g.players[first.actor]?.general?.versionKey);
  if(!a||q?.kind!=="pick"||first.actor!==q.actor||q.options.length<2)throw Error("Invalid stock menu");
  r.program=a.id;
  for(const [i,o] of q.options.entries()){
    if(i+1===q.options.length){
      if(o.steps.length||o.card!=null||o.target!=null)throw Error("Invalid stock refusal");
      continue;
    }
    const x=o.steps[0];
    if(o.steps.length!==1||x?.kind!=="stockSearch"||x.actor!==q.actor||x.program!==a.id||x.seq!==g.sequence||
      o.card!==x.card||o.target!=null)throw Error("Foreign stock payment");
    r.menu.push(x.card);
  }
  return r;
}

function shape(s:Frame){
  const w=windowOf(s),p=s.people[s.owner],a=gatherFor(p?.general);
  if(!natural(w.clock)||!natural(w.rng)||w.rng>=4294967296||!valid(w.pending)||!valid(w.menu)||
    !Object.hasOwn(w,"note")||!unique(w.spent)||w.spent.some(id=>{
      const b=stockById(id);
      return b?.stockRule!=="exchange"||!s.people.some(t=>t.general===b.versionKey);
    })||w.response&&!(s.prompt===5&&([1,3,4].includes(s.demand)||s.borrowUse)))return false;
  if(!s.people.some(t=>watchesStock(t.general))&&(w.rng||w.clock||w.response))return false;
  if(w.pending.length&&(!a||a.repeat[1]!==2||!s.flags.includes(a.key)||s.flags.includes(repeatMark(a))))return false;
  for(const b of stockPrograms){
    if(b.stockRule==="exchange"){
      if(s.flags.includes(limitMark(b))&&(!w.spent.includes(b.id)||p?.general!==b.versionKey))return false;
      if(s.flags.includes(b.key)!==(p?.general===b.versionKey&&w.spent.includes(b.id)))return false;
    }else if((markCount(s,b.key)>1||markCount(s,repeatMark(b))>1)||
      (s.flags.includes(b.key)||s.flags.includes(repeatMark(b)))&&b!==a)return false;
  }
  if(!w.program)return !w.menu.length;
  return !!a&&w.program===a.id&&w.menu.length>0&&s.prompt===2&&s.count===w.menu.length+1&&
    stockReady(s,p,a)&&same(w.menu,discardableHand(s,s.owner,s.owner));
}

// Reconstruct the complete cost and deterministic search without mutating
// a game or replaying the producer's sampling and movement functions.
export function searchTrace(owner:number,draw:readonly number[],rng:number,groups:readonly number[]){
  const pile=[...draw],got:number[]=[],moves:Frame["transfers"]=[];
  for(const f of groups){
    const pool=pile.filter(id=>stackGroup(catalog[id][1])===f);
    if(!pool.length)continue;
    rng=(Math.imul(rng,1664525)+1013904223)>>>0;
    const id=pool[Math.floor(rng*pool.length/4294967296)],i=pile.indexOf(id);
    for(let j=pile.length-1;j>=i;j--)moves.push({id:pile[j],src:deck,dst:table,bottom:false});
    for(let j=i+1;j<pile.length;j++)moves.push({id:pile[j],src:table,dst:deck,bottom:false});
    moves.push({id,src:table,dst:hand(owner),bottom:false});
    pile.splice(i,1);
    got.push(id);
  }
  return {pile,rng,got,moves};
}
function receipt(s:Frame,t:Frame,a:StockProgram,choice:number){
  const w=windowOf(s),v=windowOf(t),n=v.note,h=s.owner,p=s.people[h];
  if(!n||n.program!==a.id||n.owner!==h||n.turn!==s.turn||!natural(n.seq)||n.seq!==w.clock+1||n.seq>v.clock||
    n.before!==w.rng||!stockReady(s,p,a))return false;
  const cost=(id:number,src:number)=>({id,src,dst:trash,bottom:false});
  const price=a.stockRule==="exchange"?[...p.hand,...p.equipment]:[w.menu[choice]];
  if(!valid(price)||!same(price,n.paid))return false;
  const moves=price.flatMap(id=>{
    if(p.hand.includes(id))return [cost(id,hand(h))];
    const cargo=catalog[id][4]==="treasure"?p.storage.map(x=>cost(x,stored(h))):[];
    return [...cargo,cost(id,gear(h))];
  });
  const groups=a.stockRule==="exchange"?price.map(()=>stockClass(a.take[2])):otherGroups(a,catalog[price[0]][1]);
  const path=searchTrace(h,s.draw,w.rng,groups);
  if(!same(path.got,n.got)||path.rng!==n.after||n.stop!==moves.length+path.moves.length||
    a.stockRule==="exchange"&&n.got.length!==price.length)return false;
  if(![...moves,...path.moves].every((m,i)=>{
    const x=t.transfers[i];
    return x&&x.id===m.id&&x.src===m.src&&x.dst===m.dst&&!x.bottom;
  }))return false;
  const received=t.transfers.filter(m=>m.src===table&&m.dst===hand(h)).map(m=>m.id);
  return same(received,n.got)&&(t.transfers.length!==n.stop||v.rng===n.after&&same(t.draw,path.pile));
}
export function stockMatches(s:Frame,t:Frame,c:Command){
  if(!shape(s)||!shape(t))return false;
  const p=windowOf(s),q=windowOf(t),h=s.owner,u=s.people[h],stay=s.turn===t.turn;
  const skill=c.kind===1?searchByKey(c.name):undefined;
  const exchange=skill?.stockRule==="exchange"?skill:undefined;
  const gather=gatherFor(u?.general);
  if(p.clock>q.clock||!same(q.spent,exchange?[...p.spent,exchange.id].sort((a,b)=>a-b):p.spent)||
    !stay&&q.pending.length)return false;
  if(skill&&(s.prompt!==3||c.actor!==h||!stockReady(s,u,skill)))return false;
  if(exchange){
    if(p.program||q.program||!receipt(s,t,exchange,0)||!q.note)return false;
    if(stay&&markCount(t,limitMark(exchange))!==extraLimit(exchange,q.note.got.map(id=>catalog[id][0])))return false;
  }else{
    if(stay&&stockPrograms.some(a=>a.stockRule==="exchange"&&markCount(t,limitMark(a))!==markCount(s,limitMark(a))))return false;
    if(skill){
      if(p.program||q.program!==skill.id||!stay||s.owner!==t.owner||t.transfers.length||q.rng!==p.rng||
        !same(q.menu,discardableHand(s,h,h)))return false;
    }else if(q.program)return false;
    if(p.program){
      if(!gather||!stay||s.owner!==t.owner||c.actor!==h||c.kind!==0||!natural(c.choice)||c.choice>p.menu.length)return false;
      if(c.choice<p.menu.length){
        const again=s.flags.includes(repeatMark(gather));
        return receipt(s,t,gather,c.choice)&&!!q.note&&t.flags.includes(gather.key)&&
          t.flags.includes(repeatMark(gather))===again&&same(q.pending,needsUse(gather,again,q.note.got));
      }
      if(t.transfers.length||p.rng!==q.rng)return false;
    }
    if(q.note)return false;
  }
  if(!stay)return true;
  if(!gather)return !q.pending.length;
  const use=p.pending.length>0&&s.actor===h&&s.phase===3&&u.life===0&&visible(s,u,h).includes(gather.key)&&
    (c.kind===2||c.kind===6&&p.response);
  const next=use?keepStock(p.pending,c.costs):p.pending;
  const unlocked=use&&!next.length;
  return same(next,q.pending)&&t.flags.includes(gather.key)===(!unlocked&&s.flags.includes(gather.key))&&
    t.flags.includes(repeatMark(gather))===(unlocked||s.flags.includes(repeatMark(gather)));
}
