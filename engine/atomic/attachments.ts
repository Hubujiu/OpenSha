import {sampleCard,blindHand} from "./sampling.ts";
import type {CardId,Seat} from "../cards.ts";
import type {Game,Player} from "../model.ts";
import type {ReserveStock} from "./reserves.ts";
import {attached,deck,discard,move,processCard,receive,table} from "../movement.ts";
import {privateStore} from "../skill-dsl/field-book.ts";
import {reserveFor} from "../skill-dsl/reserve-book.ts";
import {detach,emit,remove,takeTop} from "../zones.ts";
import {permitted} from "./access.ts";
import {registeredContract} from "./commands.ts";
import {checkPrice} from "./materials.ts";

export function privateAttachment(p:Player){
  return privateStore(p.general?.versionKey)||!!reserveFor("closing",p.general?.versionKey);
}

type Sample=readonly ["sampleOwned"]|readonly ["boardChoice",card:CardId|null];
const sampleSizes={sampleOwned:1,boardChoice:2} as const satisfies
  {[K in Sample[0]]:Extract<Sample,readonly [K,...unknown[]]>["length"]};

// The caller may need to publish a skill cue after sampling but before loss.
// An explicit opponent hand id cannot replace an opaque hand choice.
export function selectField(g:Game,seat:Seat,source:Seat,...order:Sample):CardId{
  if(!Object.hasOwn(sampleSizes,order[0])||sampleSizes[order[0]]!==order.length||
     !permitted(g,"recipient",seat)||!permitted(g,"recipient",source))
    throw Error("Invalid attachment selection");
  const p=g.players[source],equipment=Object.values(p.equipment);
  if(order[0]==="boardChoice"&&order[1]!==null){
    const [,id]=order;
    checkPrice(g,source,[id],"owned");
    if(source!==seat&&!equipment.includes(id))throw Error("Private attachment source");
    return id;
  }
  const pool=order[0]==="sampleOwned"?[...p.hand,...equipment]:p.hand;
  if(source===seat||!pool.length)throw Error("Invalid attachment sample");
  checkPrice(g,source,pool,"owned");
  const id=order[0]==="sampleOwned"?sampleCard(g,source,"sampleOwned"):blindHand(g,source);
  if(id===undefined)throw Error("Invalid attachment sample");
  return id;
}

type Notice="reveal"|"silent";
export type Deposit=
  |readonly ["stock",count:number,amount:"exact"|"upTo",notice:Notice]
  |readonly ["owned",source:Seat,cards:readonly CardId[],loss:"each"|"batch",notice:Notice]
  |readonly ["judgment",card:CardId]
  |readonly ["postAll",source:Seat,cards:readonly CardId[]];
const depositSizes={stock:4,owned:5,judgment:2,postAll:3} as const satisfies
  {[K in Deposit[0]]:Extract<Deposit,readonly [K,...unknown[]]>["length"]};

const same=(left:readonly CardId[],right:readonly CardId[])=>
  left.length===right.length&&left.every((id,i)=>id===right[i]);

// Attachments and escrow share a location code. Only a posted, suit-bound
// group can be put in escrow. Ordinary deposits never join that group.
export function put(g:Game,seat:Seat,...order:Deposit):readonly CardId[]{
  if(!Object.hasOwn(depositSizes,order[0])||depositSizes[order[0]]!==order.length)
    throw Error("Invalid attachment authority");
  if(!permitted(g,"recipient",seat))throw Error("Expired attachment holder");
  const holder=g.players[seat];
  registeredContract("deposit");
  if(order[0]==="judgment"){
    const [,id]=order;
    if(!permitted(g,"claim",seat,id)||g.market.includes(id))throw Error("Expired judgment attachment");
    remove(g.resolving,id);
    move(g,id,table,attached(seat));
    holder.fields=[...holder.fields??[],id];
    return [id];
  }
  const notice=order[0]==="stock"?order[3]:order[0]==="owned"?order[4]:"reveal";
  if(notice!=="silent"&&notice!=="reveal"||order[0]!=="postAll"&&notice==="reveal"&&privateAttachment(holder))
    throw Error("Invalid attachment notice");
  if(order[0]==="stock"){
    const [,count,amount]=order;
    if(!Number.isSafeInteger(count)||count<0||amount!=="exact"&&amount!=="upTo")
      throw Error("Invalid attachment count");
    if(amount==="exact"&&count>g.drawPile.length+g.discardPile.length)
      throw Error("Insufficient opening stock");
    // Keep the previous pile visible throughout a simultaneous posting.
    const cards:CardId[]=[];
    for(let i=0;i<count;i++){
      const card=takeTop(g);
      if(card===null)break;
      move(g,card,deck,table);
      move(g,card,table,attached(seat));
      cards.push(card);
      if(notice==="reveal")emit(g,{type:"reveal",actor:seat,card});
    }
    holder.fields=[...holder.fields??[],...cards];
    return cards;
  }
  const [,source,cards]=order;
  checkPrice(g,source,cards,"owned");
  const owner=g.players[source];
  if(order[0]==="postAll"){
    registeredContract("postAll");
    const b=g.reserveStock,a=reserveFor("playStart",owner.general?.versionKey);
    if(!b||!a||b.id!==a.id||b.owner!==source||b.holder!==seat||source===seat||holder.life!=="alive"||
       owner.life!=="alive"||holder.escrow?.length||!cards.length||!same(cards,b.cards)||
       !same(cards,[...owner.hand,...Object.values(owner.equipment)].filter(id=>g.scenario.cards[id].suit===a.put[4])))
      throw Error("Invalid public deposit");
  }else if(order[3]!=="each"&&order[3]!=="batch")throw Error("Invalid attachment loss");
  const each=order[0]==="owned"&&order[3]==="each";
  const selected=cards.slice();
  for(const [i,id] of selected.entries()){
    move(g,id,detach(g,owner,id,each||i===0),table);
    move(g,id,table,attached(seat));
    if(order[0]==="postAll")holder.escrow=[...holder.escrow??[],id];
    else holder.fields=[...holder.fields??[],id];
    if(notice==="reveal")emit(g,{type:"reveal",actor:seat,card:id});
  }
  return selected;
}

export type Release=
  |readonly ["field",card:CardId]
  |readonly ["all"]
  |readonly ["claimOne",recipient:Seat,card:CardId,before:ReserveStock]
  |readonly ["returnOnDeath",before:ReserveStock];
const releaseSizes={field:2,all:1,claimOne:4,returnOnDeath:2} as const satisfies
  {[K in Release[0]]:Extract<Release,readonly [K,...unknown[]]>["length"]};

// The public announcement precedes the actual gain. By that point the
// reservation must have spent exactly the claimed card, or closed on death.
export function release(g:Game,seat:Seat,...order:Release){
  if(!Object.hasOwn(releaseSizes,order[0])||releaseSizes[order[0]]!==order.length)
    throw Error("Invalid release authority");
  permitted(g,"address",seat);
  const holder=g.players[seat];
  if(order[0]==="field"||order[0]==="all"){
    registeredContract("releaseField");
    if(holder.life==="dead")throw Error("Expired attachment holder");
    if(order[0]==="field"){
      const [,id]=order;
      if(!holder.fields?.includes(id)||g.resolving.includes(id))throw Error("Missing attached card");
      processCard(g,id,detach(g,holder,id));
      return;
    }
    const cards=holder.fields??[];
    holder.fields=[];
    for(const id of cards)discard(g,id,attached(seat));
    return;
  }
  registeredContract(order[0]);
  const b=order[0]==="claimOne"?order[3]:order[1];
  const recipient=order[0]==="claimOne"?order[1]:b.owner,after=g.reserveStock;
  if(b.holder!==seat||b.owner===seat||!b.cards.length||new Set(b.cards).size!==b.cards.length||
     !permitted(g,"recipient",recipient)||g.players[recipient].life!=="alive"||
     reserveFor("playStart",g.players[b.owner]?.general?.versionKey)?.id!==b.id)
    throw Error("Invalid public release");
  let cards:readonly CardId[];
  if(order[0]==="claimOne"){
    const id=order[2],left=b.cards.filter(c=>c!==id);
    if(holder.life!=="alive"||!b.cards.includes(id)||!holder.escrow?.includes(id)||
       (left.length ? !after||after.id!==b.id||after.owner!==b.owner||after.holder!==seat||!same(after.cards,left)
                    : after!==undefined))throw Error("Invalid deposit claim");
    cards=[id];
  }else{
    if(holder.life!=="dead"||after!==undefined)throw Error("Invalid deposit return");
    cards=b.cards.filter(id=>holder.escrow?.includes(id));
  }
  for(const id of cards){
    holder.escrow=holder.escrow!.filter(c=>c!==id);
    move(g,id,attached(seat),table);
    receive(g,g.players[recipient],id,table);
  }
}
