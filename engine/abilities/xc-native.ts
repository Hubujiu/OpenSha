import type {Game,Player} from "../model.ts";
import {has,muted} from "./loadout.ts";
import {owned,omit,label} from "./jobs.ts";
import {canGift,canTake} from "../ruleset/permissions.ts";
import {detach,emit,equip,pick,randomIndex,remove} from "../zones.ts";
import {discard,gear,hand,processCard,receive,table,trash} from "../movement.ts";
import {commit} from "../use.ts";
import {relocate} from "./maneuvers.ts";
import {xcVersion,xcRevision,xcIdentity,xcHero,guyingKey,muzhenKey} from "./xc-binding.ts";
export type XcPaid=Readonly<{card:number,turn:number,kind:"use"|"response",src:number,at:number}>;
export type XcHeld=Readonly<{card:number,turn:number,kind:"use"|"response"|"discard",src:number,at:number}>;
export type XcState={owner:number,usedTurn:number,debt:number,paid:XcPaid[],held?:XcHeld};
export type XcReceipt=Readonly<{kind:"track"|"hold"|"give"|"return"|"pay"|"clear"|"gift"|"place",actor:number,card:number,target:number,at:number,ids:number[],src:number,turn:number,cursor:number}>;
export type XcStep={kind:"xc",actor:number}&(
 {stage:"compensate",choice:"give"|"return",at:number}|
 {stage:"pay",card:number,at:number}|
 {stage:"giftTarget",at:number}|
 {stage:"giftFirst",target:number,at:number}|
 {stage:"giftSecond",target:number,first:number,at:number}|
 {stage:"giftTake",target:number,first:number,second:number,at:number}|
 {stage:"giftDone",target:number,first:number,second:number,card:number,at:number}|
 {stage:"placeCard",at:number}|
 {stage:"placeTarget",card:number,at:number}|
 {stage:"placeDone",card:number,target:number,at:number});
const exact=(g:Game,p:Player)=>g.scenario.id===xcIdentity&&p.general?.versionKey===xcVersion&&p.general.name===xcHero.name&&
 "revision" in p.general&&p.general.revision===xcRevision&&p.general.hp===4&&p.general.gender==="男"&&p.general.faction==="蜀"&&
 JSON.stringify(p.general.skills)===JSON.stringify([guyingKey,muzhenKey]);
export function bindXc(g:Game,p:Player){
 if(!g.xc&&exact(g,p))g.xc={owner:p.seat,usedTurn:0,debt:0,paid:[]};
}
function active(g:Game,i:number,key:string){
 const p=g.players[i],x=g.xc;
 return x&&x.owner===i&&p&&exact(g,p)&&p.life==="alive"&&!p.concealed&&!muted(p)&&!g.result&&!g.draft&&has(p,key)?x:undefined;
}
const fresh=(g:Game,e:{at:number})=>g.revision===e.at+1;
const source=(i:number,z:number)=>z===hand(i)||z===gear(i);
function receipt(g:Game,kind:XcReceipt["kind"],actor:number,card:number,target:number,ids:number[],src:number){
 g.xcReceipts=[...(g.xcReceipts??[]),{kind,actor,card,target,at:g.revision,ids:ids.slice(),src,turn:g.turn.number,cursor:g.transfers.length}];
}
function announce(g:Game,actor:number,key:string,branch:string){
 emit(g,{type:"skill",actor,name:key===guyingKey?"固营":"睦阵",origin:{versionKey:xcVersion,skillId:key===guyingKey?"sk-2902":"sk-2903",sourceId:"printed",branchId:branch}});
}
export function xcTrack(g:Game,actor:number,ids:readonly number[],kind:"use"|"response"){
 const x=active(g,actor,guyingKey),id=ids[0],m=g.transfers.at(-1);
 if(!x||actor===g.turn.seat||x.usedTurn===g.turn.number||ids.length!==1||!m||m.id!==id||m.dst!==table||!source(actor,m.src))return;
 x.paid=[...x.paid.filter(r=>r.card!==id),{card:id,turn:g.turn.number,kind,src:m.src,at:g.revision}];
 receipt(g,"track",actor,id,g.turn.seat,[],m.src);
}
export function xcMoved(g:Game,id:number,src:number){
 if(src===table&&g.xc?.paid.some(r=>r.card===id))g.xc.paid=g.xc.paid.filter(r=>r.card!==id);
}
const giftPool=(g:Game,i:number)=>owned(g.players[i]).filter(id=>canGift(g,i,id));
export function xcHold(g:Game,card:number,src=table,owner=g.xc?.owner){
 if(owner===undefined||owner===g.turn.seat||g.prompt||g.players[g.turn.seat]?.life!=="alive")return false;
 const x=active(g,owner,guyingKey),p=g.players[owner];
 if(!x||x.held||x.usedTurn===g.turn.number||p.withheld==="固营"||p.withheld===guyingKey)return false;
 const paid=src===table?x.paid.find(r=>r.card===card&&r.turn===g.turn.number):undefined;
 if(src===table?(!paid||!g.resolving.includes(card)):!source(owner,src))return false;
 const options:import("../model.ts").Option[]=[];
 const actor=g.turn.seat,at=g.revision,e=g.scenario.cards[card].effect;
 if(giftPool(g,actor).length)options.push({label:"随机交给一张牌",steps:[{kind:"xc",stage:"compensate",actor,choice:"give",at}]});
 if(e.kind!=="equipment"||!p.disabled?.includes(e.slot))options.push({label:"归还原牌",steps:[{kind:"xc",stage:"compensate",actor,choice:"return",at}]});
 if(!options.length)return false;
 if(src!==table)processCard(g,card,src);
 x.held={card,turn:g.turn.number,kind:paid?.kind??"discard",src:paid?.src??src,at};
 receipt(g,"hold",owner,card,actor,[],x.held.src);
 pick(g,actor,"固营 · 选择补偿",options);
 return true;
}
function pay(g:Game,i:number){
 const x=active(g,i,guyingKey);
 if(!x?.debt||g.turn.seat!==i||g.turn.phase!=="prepare")return;
 const p=g.players[i],cards=owned(p);
 if(!cards.length){
  receipt(g,"clear",i,0,i,[],0);x.debt=0;return;
 }
 pick(g,i,"固营 · 准备弃牌",cards.map(card=>({card,label:label(g,card),steps:[{kind:"xc",actor:i,stage:"pay",card,at:g.revision}]})));
}
export function xcPrepare(g:Game,p:Player){pay(g,p.seat);}
const giftCards=(g:Game,i:number)=>giftPool(g,i);
const giftTargets=(g:Game,i:number)=>g.players.filter(t=>t.seat!==i&&t.life==="alive"&&Object.values(t.equipment).some(id=>canTake(g,i,t.seat,true,id))).map(t=>t.seat);
const placeTargets=(g:Game,i:number,card:number)=>{
 const e=g.scenario.cards[card].effect;
 if(e.kind!=="equipment")return [];
 return g.players.filter(t=>t.seat!==i&&t.life==="alive"&&!t.disabled?.includes(e.slot)&&t.equipment[e.slot]==null).map(t=>t.seat);
};
const places=(g:Game,i:number)=>owned(g.players[i]).filter(card=>placeTargets(g,i,card).length);
const flag=(kind:1|2)=>muzhenKey+"/"+kind;
const ready=(g:Game,i:number,k:1|2)=>active(g,i,muzhenKey)&&g.turn.seat===i&&g.turn.phase==="play"&&!g.turn.flags.includes(flag(k));
export function xcCanMuzhen(g:Game,i:number){
 const p=g.players[i];
 return !p.pressure&&(ready(g,i,1)&&giftCards(g,i).length>=2&&giftTargets(g,i).length>0||ready(g,i,2)&&places(g,i).length>0);
}
export function xcOpen(g:Game,i:number,name:string){
 if(name!==muzhenKey)return false;
 if(!xcCanMuzhen(g,i))throw Error("Invalid Muzhen activation");
 const options:import("../model.ts").Option[]=[];
 if(ready(g,i,1)&&giftCards(g,i).length>=2&&giftTargets(g,i).length)options.push({label:"交两张牌、获得一件装备",steps:[{kind:"xc",actor:i,stage:"giftTarget",at:g.revision}]});
 if(ready(g,i,2)&&places(g,i).length)options.push({label:"置入装备、获得手牌",steps:[{kind:"xc",actor:i,stage:"placeCard",at:g.revision}]});
 pick(g,i,"睦阵 · 选择方式",[...options,omit]);return true;
}
export function xcStep(g:Game,e:XcStep){
 if(!fresh(g,e))throw Error("Expired Xiang Chong choice");
 const i=e.actor,at=g.revision,p=g.players[i];
 if(e.stage==="compensate"){
  const x=g.xc,owner=x?.owner,held=x?.held;
  if(owner===undefined||!held||!active(g,owner,guyingKey)||i!==g.turn.seat||i===owner||held.turn!==g.turn.number||held.at+1!==at||!g.resolving.includes(held.card)||x!.usedTurn===g.turn.number)throw Error("Invalid Guying entitlement");
  const t=g.players[owner],card=held.card,effect=g.scenario.cards[card].effect,pool=giftPool(g,i);
  if(e.choice==="give"&&!pool.length||e.choice==="return"&&effect.kind==="equipment"&&t.disabled?.includes(effect.slot))throw Error("Invalid Guying compensation");
  x!.usedTurn=g.turn.number;x!.debt++;delete x!.held;
  remove(g.resolving,card);
  announce(g,owner,guyingKey,e.choice);
  if(e.choice==="give"){
   discard(g,card,table);const id=pool[randomIndex(g,pool.length)],src=detach(g,p,id);receive(g,t,id,src);
   receipt(g,"give",owner,card,i,[id],src);
  }else{
   receive(g,t,card,table);receipt(g,"return",owner,card,i,[card],table);
   if(effect.kind==="equipment")commit(g,{actor:owner,card,target:null},false);
  }
  return;
 }
 if(e.stage==="pay"){
  const x=active(g,i,guyingKey);
  if(!x?.debt||g.turn.seat!==i||g.turn.phase!=="prepare"||!owned(p).includes(e.card))throw Error("Invalid Guying debt");
  x.debt--;const src=detach(g,p,e.card);discard(g,e.card,src);
  emit(g,{type:"discard",actor:i,card:e.card});
  if(!g.events.some(ev=>ev.turn===g.turn.number&&ev.type==="skill"&&ev.origin?.versionKey===xcVersion&&ev.origin.skillId==="sk-2902"&&ev.origin.branchId==="debt"))announce(g,i,guyingKey,"debt");
  receipt(g,"pay",i,e.card,i,[e.card],src);
  pay(g,i);return;
 }
 const k=e.stage.startsWith("gift")?1:2;
 if(!ready(g,i,k)||p.pressure)throw Error("Invalid Muzhen phase quota");
 const targetOptions=(ids:number[],next:(target:number)=>XcStep)=>ids.map(target=>({label:String(target+1),target,steps:[next(target)]}));
 const cardOptions=(ids:number[],next:(card:number)=>XcStep)=>ids.map(card=>({label:label(g,card),card,steps:[next(card)]}));
 const title="睦阵 · ";
 if(e.stage==="giftTarget"){pick(g,i,title+"选择接收角色",[...targetOptions(giftTargets(g,i),target=>({kind:"xc",actor:i,stage:"giftFirst",target,at})),omit]);return;}
 if(e.stage==="giftFirst"){if(!giftTargets(g,i).includes(e.target))throw Error("Invalid gift target");
  pick(g,i,title+"选择第一张牌",[...cardOptions(giftCards(g,i),first=>({kind:"xc",actor:i,stage:"giftSecond",target:e.target,first,at})),omit]);return;}
 if(e.stage==="giftSecond"){if(!giftCards(g,i).includes(e.first))throw Error("Invalid first gift");
  pick(g,i,title+"选择第二张牌",[...cardOptions(giftCards(g,i).filter(c=>c!==e.first),second=>({kind:"xc",actor:i,stage:"giftTake",target:e.target,first:e.first,second,at})),omit]);return;}
 if(e.stage==="giftTake"){
  if(e.first===e.second||![e.first,e.second].every(c=>giftCards(g,i).includes(c))||!giftTargets(g,i).includes(e.target))throw Error("Invalid gift materials");
  pick(g,i,title+"选择要获得的装备",[...cardOptions(Object.values(g.players[e.target].equipment).filter(c=>canTake(g,i,e.target,true,c)),card=>({kind:"xc",actor:i,stage:"giftDone",target:e.target,first:e.first,second:e.second,card,at})),omit]);return;}
 if(e.stage==="giftDone"){
  const t=g.players[e.target];
  if(e.first===e.second||![e.first,e.second].every(c=>giftCards(g,i).includes(c))||!giftTargets(g,i).includes(e.target)||!Object.values(t.equipment).includes(e.card)||!canTake(g,i,t.seat,true,e.card))throw Error("Invalid Muzhen gift");
  g.turn.flags.push(flag(1));announce(g,i,muzhenKey,"give");
  for(const id of [e.first,e.second])receive(g,t,id,detach(g,p,id,id===e.first));
  receive(g,p,e.card,detach(g,t,e.card));receipt(g,"gift",i,e.card,t.seat,[e.first,e.second],gear(t.seat));return;
 }
 if(e.stage==="placeCard"){pick(g,i,title+"选择装备牌",[...cardOptions(places(g,i),card=>({kind:"xc",actor:i,stage:"placeTarget",card,at})),omit]);return;}
 if(e.stage==="placeTarget"){if(!places(g,i).includes(e.card))throw Error("Invalid place equipment");
  pick(g,i,title+"选择空装备栏角色",[...targetOptions(placeTargets(g,i,e.card),target=>({kind:"xc",actor:i,stage:"placeDone",card:e.card,target,at})),omit]);return;}
 if(e.stage!=="placeDone"||!places(g,i).includes(e.card)||!placeTargets(g,i,e.card).includes(e.target))throw Error("Invalid Muzhen place");
 const t=g.players[e.target],card=e.card,ep=g.scenario.cards[card].effect,src=p.hand.includes(card)?hand(i):gear(i);
 if(ep.kind!=="equipment")throw Error("Expected equipment");
 g.turn.flags.push(flag(2));announce(g,i,muzhenKey,"place");
 if(p.hand.includes(card)){processCard(g,card,detach(g,p,card));equip(g,t,ep.slot,card);emit(g,{type:"reveal",actor:t.seat,card});}
 else relocate(g,p,t,card);
 let ids:number[]=[];
 if(t.hand.length&&canTake(g,i,t.seat,true,null)){const id=t.hand[randomIndex(g,t.hand.length)];receive(g,p,id,detach(g,t,id));ids=[id];}
 receipt(g,"place",i,card,t.seat,ids,src);
}
export function xcProjection(g:Game){
 const x=g.xc;if(!x)return {};
 const q=g.prompt,options=q?.kind==="pick"?q.options:[],step=options.find(o=>o.steps[0]?.kind==="xc")?.steps[0];
 return {xc:{owner:x.owner,usedTurn:x.usedTurn,debt:x.debt,paid:x.paid.slice(),held:x.held??null,receipts:g.xcReceipts??[],
  menu:step?.kind==="xc"?options.map(o=>{const e=o.steps[0];return e?.kind==="xc"?e:null;}):[],
  ...(options.some(o=>o.steps[0]?.kind==="take"&&o.steps[0].xcSingle)?{takeMenu:options.map(o=>{const e=o.steps[0];if(e?.kind!=="take"||!e.xcSingle)throw Error("Mixed direct discard choices");return {actor:e.actor,target:e.target,card:e.card};})}:{})}};
}
