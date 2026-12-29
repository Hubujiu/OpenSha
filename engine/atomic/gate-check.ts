import type {Frame,Command} from "../kernel.ts";
import type {InterceptAt} from "../skill-dsl/intercepts.ts";
import {catalog} from "../generated.ts";
import {interceptAt} from "../skill-dsl/intercept-book.ts";
import {discardableCards,frameSuit,rangeProfile,visible} from "../intent.ts";
import {discardRoute,orderedDraws,paidPrefix} from "./physical-cost.ts";
import {preparationStage} from "./preparation-view.ts";
import {deck,hand,gear,trash} from "../movement.ts";

type Preparation=InterceptAt<"prepare">;
const plan=(s:Frame)=>interceptAt("prepare",s.people[s.owner]?.general);
const equal=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);

export function preparationCosts(s:Frame,a:Preparation){
  const p=s.people[s.owner],cards=a.body[2][1]==="hand"?p.hand:[...p.hand,...p.equipment];
  return discardableCards(s,s.owner,s.owner,cards);
}
export function preparationTargets(s:Frame,a:Preparation){
  return s.people.flatMap((p,i)=>i!==s.owner&&p.life===0&&
    rangeProfile(s,s.owner,i,[]).d===a.body[3][2]?[i]:[]);
}
function valid(s:Frame){
  const a=plan(s),p=s.pilot,stage=preparationStage(p.tag),paid=p.gatePaid,ban=p.materialBan;
  if(p.gateTurn!==0&&(p.gateTurn!==s.turn||!a))return false;
  if(ban.length&&(!p.gateTurn||ban.length!==2||ban[0]===s.owner||!s.people[ban[0]]||![0,1].includes(ban[1])))return false;
  if(!stage)return !paid.length&&!p.gateMenu.length;
  const owner=s.people[s.owner];
  if(!a||!s.turn||s.result||owner.life!==0||!visible(s,owner,s.owner).includes(a.key)||
    s.actor!==s.owner||s.phase!==0||s.prompt!==2||ban.length||p.awaitingPrepare)return false;
  if(stage==="offer")return !p.gateTurn&&!paid.length&&!p.gateMenu.length&&s.count===2;
  if(p.gateTurn!==s.turn||!s.count||s.count!==p.gateMenu.length)return false;
  if(stage==="pay")return !paid.length&&equal(p.gateMenu,preparationCosts(s,a));
  return paid.length===2&&!!catalog[paid[0]]&&s.discard.includes(paid[0])&&[0,1].includes(paid[1])&&
    equal(p.gateMenu,preparationTargets(s,a));
}

function draw(s:Frame,t:Frame,a:Preparation){
  const n=Math.min(a.body[0][1],s.draw.length+s.discard.length);
  return t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.owner)).length===n&&
    orderedDraws(t,Array<number>(n).fill(s.owner));
}
function paid(s:Frame,t:Frame,id:number){
  const route=discardRoute(s.people[s.owner],s.owner,id);
  return paidPrefix(t,route)&&t.transfers.filter(m=>m.id===id&&m.dst===trash&&[hand(s.owner),gear(s.owner)].includes(m.src)).length===1;
}

export function gateMatches(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t))return false;
  const a=plan(s),p=s.pilot,q=t.pilot,same=s.turn===t.turn;
  const stage=preparationStage(p.tag),next=preparationStage(q.tag);
  if(same&&s.owner!==t.owner||q.gateTurn!==(same?(stage==="offer"?s.turn:p.gateTurn):0))return false;
  if(!stage){
    const opened=t.ticks.some(k=>k.kind===2&&k.value===0)||
      same&&s.phase===0&&p.awaitingPrepare&&!q.awaitingPrepare;
    return equal(q.materialBan,same?p.materialBan:[])&&(!next||next==="offer"&&!!opened);
  }
  if(!a||c.kind!==0||!Number.isSafeInteger(c.choice)||c.choice<0||c.choice>=s.count)return false;
  const settled=next!=="pay"&&next!=="target";
  if(stage==="offer"){
    if(q.materialBan.length)return false;
    if(c.choice===1)return settled;
    if(!draw(s,t,a))return false;
    return !same?settled:next==="pay"||settled&&!preparationCosts(t,a).length;
  }
  const selected=p.gateMenu[c.choice];
  if(selected===undefined)return false;
  if(stage==="pay"){
    if(!paid(s,t,selected)||q.materialBan.length)return false;
    if(next==="target")return same&&equal(q.gatePaid,[selected,frameSuit(s,s.owner,selected)%2]);
    return settled&&(!same||!preparationTargets(t,a).length);
  }
  return settled&&equal(q.materialBan,same?[selected,p.gatePaid[1]]:[]);
}
