import type {Effect,Game,Option} from "../model.ts";
import type {Frame,Command} from "../kernel.ts";
import type {GiftAction} from "../skill-dsl/gifts.ts";
import {absentNames,giftFlag,giftFor,giftKey,payRanks,refillCount,trackedGift} from "../skill-dsl/gift-book.ts";
import {giftMaterials,giftReady,giftTargets,visible} from "../intent.ts";
import {catalog} from "../generated.ts";
import {gear,hand} from "../movement.ts";
import {sameData} from "../same-data.ts";
import {isPhase} from "./gift-phase.ts";
import {orderedDraws,routed} from "./physical-cost.ts";

type Stage="cards"|"target"|"view"|"gift"|"refill";
type Ticket={id:number;stage:Stage;other:number;paid:number[];shown:number[];menu:number[][]};
const confirm=catalog.length;
const label=(stage?:Stage)=>stage==="view"?"inspectTarget":stage==="gift"?"batchGift":stage==="refill"?"optionalRefill":"";
const action=(e?:Effect)=>e?.kind==="donate"&&(e.stage==="cards"||e.stage==="target"||
  e.stage==="view"||e.stage==="gift"||e.stage==="send"||e.stage==="refill")?e:undefined;

// An option must bind the same owner, duplicate-free prefix and destination
// as its siblings. Only a final empty continuation cancels a public price.
function projectOption(w:Omit<Ticket,"menu">,owner:number,o:Option,last:boolean){
  const e=action(o.steps[0]),{stage,id,other,paid}=w;
  if(!o.steps.length&&last&&stage!=="gift"&&stage!=="refill"&&o.card===undefined&&o.target===undefined)return [];
  if(!e||o.steps.length!==1||owner!==e.owner||id!==e.id)throw Error("Mixed gift action");
  if(stage==="view"||stage==="target"){
    if((e.stage==="view"&&stage==="view"||e.stage==="target"&&stage==="target"&&sameData(e.cards,paid))&&
        o.card===undefined&&e.target===o.target)return [e.target];
  }else if(!("target" in e)||e.target===other){
    if((e.stage==="cards"&&stage==="cards"||e.stage==="gift"&&stage==="gift")&&
        o.target===undefined&&o.card!==undefined&&sameData(e.cards,[...paid,o.card]))return [o.card];
    if(o.card===undefined&&o.target===undefined){
      if(stage==="gift"&&e.stage==="send"){
        if(last&&!e.cards.length)return [];
        if(!last&&paid.length&&sameData(paid,e.cards))return [confirm];
      }
      if(stage==="refill"&&e.stage==="refill"&&e.yes===!last&&sameData(e.cards,paid))
        return e.yes?[1]:[];
    }
  }
  throw Error("Invalid gift continuation");
}
export function giftActionChoice(g:Game,first:Effect|undefined):Ticket|undefined{
  const q=g.prompt,e=action(first);
  if(q?.kind!=="pick")return;
  if(!e){
    if(q.options.some(o=>o.steps.some(x=>action(x))))throw Error("Mixed gift action");
    return;
  }
  const p=g.players[e.owner],a=giftFor(p?.general?.versionKey);
  if(!a||e.id!==a.id||e.owner!==q.actor||e.owner!==g.turn.seat||g.turn.phase!=="play")
    throw Error("Invalid gift owner");
  const stage=e.stage==="send"?"gift":e.stage;
  const other=e.stage==="view"||e.stage==="cards"||e.stage==="target"?0:e.target;
  const paid=e.stage==="view"?[]:e.stage==="cards"||e.stage==="gift"?e.cards.slice(0,-1):e.cards.slice();
  const shown=stage==="gift"?[...g.players[other].hand]:[];
  const w={id:e.id,stage,other,paid,shown};
  const menu=q.options.map((o,i)=>projectOption(w,e.owner,o,i+1===q.options.length));
  return {...w,menu};
}
export const giftActionTag=(w?:Ticket)=>label(w?.stage);
export function actionTicket(s:Frame){
  const w=s.pilot.giftChoice;
  return w&&!isPhase(w)?w:undefined;
}

const rank=(id:number)=>catalog[id][3],face=(id:number)=>catalog[id][0];
const optional=(xs:number[])=>[...xs.map(i=>[i]),[]];

// Rebuild every legal option independently of the host's offered list.
// The inspection tests each material against the same pre-delivery hand.
function build(s:Frame,a:GiftAction,stage:Stage,other=0,paid:number[]=[]):Ticket|undefined{
  const p=s.people[s.owner],id=a.id;
  if(!p||p.general!==a.versionKey||p.life!==0||s.owner!==s.actor||s.phase!==3||s.prompt!==2||
    !visible(s,p,s.owner).includes(a.key)||new Set(paid).size!==paid.length)return;
  const pool=giftMaterials(s,p,a),recipients=giftTargets(s,a);
  if(stage==="gift"||stage==="refill"){
    const t=s.people[other];
    if(a.target!=="inspectOther"||!t||t.life!==0||other===s.owner||!s.flags.includes(giftFlag(a,other)))return;
    if(stage==="refill"){
      if(!paid.length||paid.some(i=>!t.hand.includes(i)))return;
      return {id,stage,other,paid,shown:[],menu:[[1],[]]};
    }
    const shown=t.hand,mask=absentNames(pool.map(face),shown.map(face));
    const eligible=pool.filter((_,i)=>mask[i]);
    if(!paid.every(i=>eligible.includes(i)))return;
    const available=eligible.filter(i=>!paid.includes(i));
    return {id,stage,other,paid,shown,menu:optional(paid.length?[...available,confirm]:available)};
  }
  if(other||!recipients.length||paid.some(i=>!pool.includes(i)))return;
  if(a.target==="inspectOther"){
    if(stage!=="view"||paid.length)return;
    return {id,stage,other,paid,shown:[],menu:optional(recipients)};
  }
  if(stage!=="cards"&&stage!=="target")return;
  const sum=a.payment[0]==="rankSum";
  const left=sum?a.payment[2]-paid.reduce((n,i)=>n+rank(i),0):1-paid.length;
  if(left<0)return;
  if(!left)return {id,stage:"target",other,paid,shown:[],menu:optional(recipients)};
  const remaining=pool.filter(i=>!paid.includes(i));
  const mask=sum?payRanks(remaining.map(rank),left):remaining.map(()=>true);
  const usable=remaining.filter((_,i)=>mask[i]);
  if(usable.length)return {id,stage:"cards",other,paid,shown:[],menu:optional(usable)};
}
function bound(s:Frame,w:Ticket|undefined){
  return w?s.pilot.tag===label(w.stage)&&s.count===w.menu.length:
    !["inspectTarget","batchGift","optionalRefill"].includes(s.pilot.tag);
}
function privateStep(s:Frame,t:Frame){
  return !t.transfers.length&&sameData(t.people,s.people.map(p=>({...p,changes:[],edits:[]})));
}
function delivered(s:Frame,t:Frame,a:GiftAction,paid:number[],target:number){
  const used=routed(s,t,s.owner,target,paid);
  if(used<=0||a.delivery==="batch"&&used!==t.transfers.length)return false;
  const gifts=t.transfers.filter(m=>m.dst===hand(target)&&(m.src===hand(s.owner)||m.src===gear(s.owner)));
  const p=s.people[target],q=t.people[target];
  return sameData(gifts.map(m=>m.id),paid)&&
    q?.hp===(a.reward[0]==="heal"?Math.min(p.hp+a.reward[2],p.cap):p.hp);
}
export function giftActionMatches(s:Frame,t:Frame,c:Command){
  const w=actionTicket(s),v=actionTicket(t);
  if(!bound(s,w)||!bound(t,v)||t.pilot.giftRefill!==(w?.stage==="refill"?c.choice===0:undefined))return false;
  const launch=c.kind===1?giftKey(c.name):undefined;
  if(!launch&&!w)return !v&&sameData(s.turn===t.turn?s.flags.filter(trackedGift):[],t.flags.filter(trackedGift));
  const p=s.people[s.owner],a=launch??giftFor(p?.general);
  if(!p||!a||s.owner!==c.actor||s.owner!==s.actor||s.owner!==t.owner||s.turn!==t.turn||
    t.phase!==3||t.actor!==s.owner)return false;
  const opens=(stage:Stage,other=0,paid:number[]=[])=>!!v&&sameData(v,build(t,a,stage,other,paid));
  const same=sameData(t.flags,s.flags),keep=same&&privateStep(s,t);
  if(launch)return !w&&s.prompt===3&&giftReady(s,p,a)&&keep&&opens(a.target==="inspectOther"?"view":"cards");
  if(!w||c.kind!==0||!sameData(w,build(s,a,w.stage,w.other,w.paid)))return false;
  const row=w.menu[c.choice];
  if(!row)return false;
  const [i]=row,close=!v&&t.prompt===3&&t.pilot.tag==="";
  if(w.stage==="refill"){
    const count=i===1?Math.min(refillCount(w.paid.map(face),p.hand.length),s.draw.length+s.discard.length):0;
    const shuffle=count>s.draw.length?s.discard.length:0;
    return close&&same&&t.transfers.length===count+shuffle&&orderedDraws(t,Array(count).fill(s.owner));
  }
  if(!row.length)return keep&&close;
  const charged=()=>sameData(t.flags,[...s.flags,giftFlag(a,i)]);
  if(w.stage==="view")return charged()&&privateStep(s,t)&&opens("gift",i);
  if(w.stage==="target")return close&&charged()&&delivered(s,t,a,w.paid,i);
  if(w.stage==="gift"&&i===confirm)return same&&delivered(s,t,a,w.paid,w.other)&&opens("refill",w.other,w.paid);
  return keep&&opens(w.stage,w.other,[...w.paid,i]);
}
