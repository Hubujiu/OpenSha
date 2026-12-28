import type {Game,Player,DamageEffect,Option} from "../model.ts";
import {mouCao,mouJian,mouQing,mouHu,suits,suitMask} from "./h4b-mou-cao-binding.ts";
import {has} from "./loadout.ts";
import {detach,draw,emit,pick,remove} from "../zones.ts";
import {discard,receive,table} from "../movement.ts";
import {label,targetOption} from "./jobs.ts";

export type MouCaoStep={kind:"mouCao";actor:number}&(
 {stage:"init";marks:number} |
 {stage:"recoverOffer";ticket:number} |
 {stage:"recover";ticket:number;cards:readonly number[];draw:number} | {stage:"recoverDecline";ticket:number} |
 {stage:"reduceOffer"} | {stage:"reduce"} |
 {stage:"qingPay";mask:number} | {stage:"qingTarget";paid:readonly number[]} |
 {stage:"qingLook";paid:readonly number[];target:number} |
 {stage:"qingSuit";paid:readonly number[];target:number;suit:number} |
 {stage:"qingGainOffer"} | {stage:"qingGain"} |
 {stage:"guard";hit:DamageEffect;target:number|null});
const owns=(g:Game,p:Player,s:typeof mouJian)=>!!g.scenario.identity&&!g.draft&&
 p.general?.versionKey===mouCao.versionKey&&p.life==="alive"&&!p.concealed&&has(p,s.key);
const marks=(p:Player)=>p.mouMarks??0;
const emitSkill=(g:Game,p:Player,s:typeof mouJian,branchId:string)=>{
 if(!owns(g,p,s))throw Error("Invalid mou Cao origin");
 emit(g,{type:"skill",actor:p.seat,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:"printed",branchId}});
};
const omit={label:"放弃",steps:[]};
const otherHands=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive"&&t.hand.length);
const wei=(g:Game,p:Player)=>g.players.filter(t=>t!==p&&t.life==="alive"&&t.general?.faction==="魏");
const suitsIn=(g:Game,p:Player)=>suits.flatMap((s,i)=>p.hand.some(id=>g.scenario.cards[id].suit===s)?[i]:[]);
function costs(g:Game,p:Player){
 const live=suitsIn(g,p);
 return Array.from({length:15},(_,i)=>i+1).filter(n=>suitMask(n).length===3-marks(p)&&
  suitMask(n).every(s=>live.includes(suits.indexOf(s))));
}
function discardAll(g:Game,p:Player,ids:readonly number[]){
 if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!p.hand.includes(id)))throw Error("Invalid full suit payment");
 for(const card of ids){discard(g,card,detach(g,p,card,card===ids[0]));emit(g,{type:"discard",actor:p.seat,card});}
}
export function mouCaoOpening(g:Game){
 const p=g.players.find(t=>owns(g,t,mouJian));
 if(g.turn.number!==1||!p||p.mouMarks!==undefined)return false;
 pick(g,p.seat,"奸雄 · 初始治世", [0,1,2].map(marks=>({label:"获得"+marks+"个治世",priority:marks,
  steps:[{kind:"mouCao",actor:p.seat,stage:"init",marks}]})));
 return true;
}
export function mouCaoAfter(g:Game,p:Player,ticket:number|undefined){
 if(ticket!==undefined)g.stack.push({kind:"mouCao",actor:p.seat,stage:"recoverOffer",ticket});
}
function consume(g:Game,id:number,reason:"accept"|"decline"|"empty"|"dead"|"suppressed"){
 if(!g.mouTickets?.some(t=>t.id===id))throw Error("Missing damage ticket");
 g.mouTickets=g.mouTickets.filter(t=>t.id!==id);(g.mouConsumed??=[]).push({id,reason});
}
export function mouCaoPlay(g:Game,p:Player){
 if(!owns(g,p,mouQing)||g.turn.seat!==p.seat||!otherHands(g,p).length)return false;
 const options=costs(g,p);
 if(!options.length)return false;
 g.stack.push({kind:"resume"});
 pick(g,p.seat,"清正 · 选择完整花色",options.map<Option>(mask=>({label:suitMask(mask).join(" "),priority:1,
  steps:[{kind:"mouCao" as const,actor:p.seat,stage:"qingPay" as const,mask}]})).concat([omit]));
 return true;
}
export function mouCaoBefore(g:Game,hit:DamageEffect){
 const p=g.players[hit.target];
 if(!owns(g,p,mouHu)||p.role!=="主公"||p.mouGuardRound===g.turn.round||!wei(g,p).length)return false;
 const opts:Option[]=wei(g,p).map(t=>targetOption(t,[{kind:"mouCao",actor:p.seat,stage:"guard",hit,target:t.seat}]));
 opts.push({label:"放弃",steps:[{kind:"mouCao",actor:p.seat,stage:"guard",hit,target:null}]});
 pick(g,p.seat,"护驾 · 转移伤害",opts);return true;
}
export function mouCaoStep(g:Game,e:MouCaoStep){
 const p=g.players[e.actor],actor=p.seat;
 if(e.stage==="init"){
  if(!owns(g,p,mouJian)||g.turn.number!==1||p.mouMarks!==undefined||![0,1,2].includes(e.marks))throw Error("Invalid initial 治世");
  p.mouMarks=e.marks;if(e.marks)emitSkill(g,p,mouJian,"initial");return;
 }
 if(e.stage==="guard"){
  if(!owns(g,p,mouHu)||p.role!=="主公"||p.mouGuardRound===g.turn.round||e.hit.target!==actor)
    throw Error("Expired 护驾");
  if(e.target!==null){
   if(!wei(g,p).some(t=>t.seat===e.target))throw Error("Invalid 魏 transfer");
   p.mouGuardRound=g.turn.round;emitSkill(g,p,mouHu,"base");
  }
  g.stack.push({kind:"applyDamage",hit:{...e.hit,target:e.target??actor},after:"redirect"});return;
 }
 if(e.stage==="recoverDecline"){consume(g,e.ticket,"decline");return;}
 if(e.stage==="recoverOffer"||e.stage==="recover"||e.stage==="reduceOffer"||e.stage==="reduce"){
  if(!owns(g,p,mouJian)){if(e.stage==="recoverOffer"||e.stage==="recover")consume(g,e.ticket,p.mountedSilence && p.life==="alive"?"suppressed":"dead");return;}
  const n=marks(p);
  if(e.stage==="recoverOffer"){
    const ticket=g.mouTickets?.find(t=>t.id===e.ticket);
    if(!ticket)throw Error("Missing 奸雄 damage ticket");
    const ids=ticket.cards.filter(id=>g.resolving.includes(id));
    if(!n&&!ids.length){consume(g,e.ticket,"empty");return;}
    const draws=n?Array.from({length:n},(_,i)=>i+1):[0];
    pick(g,actor,"奸雄 · 收回牌并摸牌",draws.map<Option>(draw=>({label:"获得结算牌并摸"+draw+"张",priority:draw+1,
     steps:[{kind:"mouCao" as const,actor,stage:"recover" as const,ticket:e.ticket,cards:ids,draw}]})).concat([{label:"放弃",steps:[{kind:"mouCao",actor,stage:"recoverDecline",ticket:e.ticket}]}]));return;
  }
  if(e.stage==="recover"){
    if(n?e.draw<1||e.draw>n:e.draw!==0)throw Error("Invalid 奸雄 draw");
    if(new Set(e.cards).size!==e.cards.length||e.cards.some(id=>!g.resolving.includes(id)))throw Error("Invalid 奸雄 material");
    const ticket=g.mouTickets?.find(t=>t.id===e.ticket);
    if(!ticket||e.cards.some(id=>!ticket.cards.includes(id)))throw Error("Unattributed material");
    consume(g,e.ticket,"accept");
    emitSkill(g,p,mouJian,"reclaim");
    g.stack.push({kind:"mouCao",actor,stage:"reduceOffer"});
    for(const id of e.cards){remove(g.resolving,id);receive(g,p,id,table);}
    if(e.draw)draw(g,p,e.draw);return;
  }
  if(e.stage==="reduceOffer"){
   if(n)pick(g,actor,"奸雄 · 移去治世",[{label:"移去1个",priority:1,steps:[{kind:"mouCao",actor,stage:"reduce"}]},omit]);return;
  }
  if(!n)throw Error("No 治世 to remove");
  p.mouMarks=n-1;emitSkill(g,p,mouJian,"remove");return;
 }
 if(!owns(g,p,mouQing)||g.turn.seat!==actor||g.turn.phase!=="play")return;
 if(e.stage==="qingPay"){
  if(!costs(g,p).includes(e.mask)||!otherHands(g,p).length)throw Error("Invalid 清正 suit cost");
  const ids=p.hand.filter(id=>suitMask(e.mask).includes(g.scenario.cards[id].suit));
  emitSkill(g,p,mouQing,"base");
  g.stack.push({kind:"mouCao",actor,stage:"qingTarget",paid:ids});discardAll(g,p,ids);return;
 }
 if(e.stage==="qingTarget"){
  const ts=otherHands(g,p);
  if(ts.length)pick(g,actor,"清正 · 选择其他角色",ts.map(t=>targetOption(t,
    [{kind:"mouCao",actor,stage:"qingLook",paid:e.paid,target:t.seat}])));
  return;
 }
 if(e.stage==="qingLook"){
  const t=g.players[e.target];
  if(!otherHands(g,p).includes(t))throw Error("Invalid 清正 target");
  pick(g,actor,"清正 · 查看手牌并弃置完整花色",suitsIn(g,t).map(suit=>({
    label:suits[suit]+" "+t.hand.filter(id=>g.scenario.cards[id].suit===suits[suit]).map(id=>label(g,id)).join("、"),
    priority:1,steps:[{kind:"mouCao",actor,stage:"qingSuit",paid:e.paid,target:e.target,suit}]})));return;
 }
 if(e.stage==="qingSuit"){
  const t=g.players[e.target];
  if(!otherHands(g,p).includes(t)||!suitsIn(g,t).includes(e.suit))throw Error("Invalid 清正 chosen suit");
  const ids=t.hand.filter(id=>g.scenario.cards[id].suit===suits[e.suit]);
  g.stack.push({kind:"mouCao",actor,stage:"qingGainOffer"});
  discardAll(g,t,ids);
  if(ids.length<e.paid.length){emitSkill(g,p,mouQing,"damage");g.stack.push({kind:"damage",source:actor,target:t.seat,damage:1,nature:"normal",spread:false});}
  return;
 }
 if(e.stage==="qingGainOffer"){
  if(marks(p)<2&&owns(g,p,mouJian))pick(g,actor,"清正 · 获得治世",[{label:"获得1个",priority:1,steps:[{kind:"mouCao",actor,stage:"qingGain"}]},omit]);return;
 }
 if(marks(p)>=2||!owns(g,p,mouJian))throw Error("Invalid 清正 mark gain");
 p.mouMarks=marks(p)+1;emitSkill(g,p,mouQing,"mark");
}
