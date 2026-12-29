import { enqueueEffects } from "./stack.ts";
import {suspend} from "./continuations.ts";
import {announceSkill,claimProcessing,recoverDiscard} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Response,Reply,Attack,Option,Use,Player} from "../model.ts";
import type {TransferPlan,TransferOp,TransferBranch} from "../skill-dsl/transfers.ts";
import type {Flow,CaptureFacts,Allocation} from "../skill-dsl/transfer-book.ts";
import {transferAt,transferById,allocations,allocationMoves} from "../skill-dsl/transfer-book.ts";
import {catalogHero} from "../../content/hero-catalog.ts";
import {inIdentityPool,ruleEdition} from "../../content/identity-pool.ts";
import {has} from "../abilities/loadout.ts";
import {owned} from "../abilities/jobs.ts";
import {def,emit,pick} from "../zones.ts";
import {hand,gear,stored,table,trash} from "../movement.ts";
import {attackRange,distance,responses,publicName} from "../rules.ts";
import {allowed,canGift} from "../ruleset/permissions.ts";
import {canEquip} from "./records.ts";
import {prohibits} from "./queries.ts";

type GiftStep={kind:"giftOffer";id:number;owner:number}&(
  | {stage:"accept";use:Use}
  | {stage:"give";target:number}
  | {stage:"transfer"|"reveal"|"equip";target:number;card:number});
export type PhysicalReply={actor:number;dodge:number;defender:number;attack:Attack;seq:number;as?:string;materials?:number[]};
export type TransferStep=GiftStep|
  {kind:"replyAllocation";id:number;receipt:PhysicalReply;recipient:number}|
  {kind:"finishCapture";card:number;id:number}|{kind:"chooseAllocation";id:number;choice?:Allocation};

type Capture={seq:number;slash:Use;targets:number[];responses:{actor:number;dodge:Use}[];virtual:boolean;invalid:number[]};
export type UseRecord={
  id:number;window:{actor:number;turn:number;quota?:number;boost?:boolean;increment?:number};
  ban:{turn:number;actor:number;cards:number[]};pending:Capture[];
};
function program<T extends TransferPlan["trigger"]>(stage:T,g:Game,p:Player){
  const v=p?.general,h=transferAt(stage,v?.versionKey);
  if(!h||!v||!g.scenario.identity||g.draft||g.result!==null||p.life!=="alive"||!has(p,h.key)||
    !inIdentityPool(g.scenario,h.versionKey))return;
  const expected=catalogHero(h.versionKey).general;
  if(v.name!==expected.name||("revision" in v?v.revision:undefined)!==expected.revision)return;
  if(stage!=="targeted"&&(g.turn.seat!==p.seat||g.turn.phase!=="play"))return;
  return h;
}
function find<K extends TransferOp[0]>(b:TransferBranch,k:K){
  return b.body.find((op):op is Extract<TransferOp,readonly [K,...unknown[]]>=>op[0]===k);
}
function title(a:TransferPlan,s=a.prompt){return a.title+(s?" · "+s:"");}
function cue(g:Game,actor:number,a:TransferPlan,b:TransferBranch){
  const branchId=find(b,"announce")![1];
  announceSkill(g,atom.announce(actor,a.title,{versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),
    sourceId:"printed",branchId}));
}
function decline(a:TransferPlan):Option{return {label:a.decline,steps:[]};}
const priority=(p:number)=>p?{priority:p}:{};

export function targetRadius(owner:number,source:number,target:number,d:number,limit:number){
  return target!==source&&(owner===target||d<=limit);
}
export function offersGift(g:Game,seat:number,u:Use){
  const a=program("targeted",g,g.players[seat]),t=u.target;
  if(!a||!g.scenario.cards[u.card]||t===null||g.players[t]?.life!=="alive")return false;
  const effect=def(g,u).effect;
  return effect.kind===a.on&&effect.aim==="other"&&targetRadius(seat,u.actor,t,distance(g,seat,t),a.limit);
}
export function targetedGifts(g:Game,u:Use){
  const p=g.players.find(p=>offersGift(g,p.seat,u));if(!p)return;
  const a=program("targeted",g,p)!,b=a.branches[0];
  pick(g,p.seat,title(a),[{label:b.label,...priority(b.priority),
    steps:[{kind:"giftOffer",id:a.id,stage:"accept",owner:p.seat,use:u}]},decline(a)]);
}
function gifts(g:Game,b:TransferBranch,owner:number,target:number){
  const p=g.players[owner],op=find(b,"giveOther");
  if(!op||g.result!==null||owner===target||p?.life!=="alive"||g.players[target]?.life!=="alive")return [];
  return (op[1]==="owned"?owned(p):p.hand).filter(id=>canGift(g,owner,id));
}
function runGift(g:Game,s:GiftStep){
  const {owner,id}=s,a=transferById("targeted",id),b=a.branches[0];
  if(g.players[owner]?.general?.versionKey!==a.versionKey)throw Error("Foreign gift instruction");
  if(s.stage==="accept"){
    if(!offersGift(g,owner,s.use))throw Error("Expired target offer");
    const target=s.use.target!;
    cue(g,owner,a,b);
    if(owner!==target)enqueueEffects(g,{kind:"giftOffer",id,stage:"give",owner,target});
    const draw=find(b,"draw");
    if(draw)enqueueEffects(g,atom.draw(owner,draw[1]));
    return;
  }
  const {target}=s;
  if(s.stage==="give"){
    const cards=gifts(g,b,owner,target);
    if(cards.length)pick(g,owner,title(a,find(b,"giveOther")![2]),cards.map(card=>({
      label:g.scenario.cards[card].name,card,target,steps:[{kind:"giftOffer",id,stage:"transfer",owner,target,card}]})));
    return;
  }
  const {card}=s;
  if(s.stage==="transfer"){
    if(!gifts(g,b,owner,target).includes(card))throw Error("Invalid gift payment");
    if(find(b,"revealCard"))enqueueEffects(g,{...s,stage:"reveal"});
    enqueueEffects(g,atom.gift(owner,target,[card]));return;
  }
  const equip=find(b,"useEquipment");
  const canUse=()=>!!equip&&g.result===null&&g.players[target]?.life==="alive"&&canEquip(g,target,card,true);
  if(s.stage==="reveal"){
    if(!g.players[target]?.hand.includes(card))return;
    emit(g,{type:"reveal",actor:target,card});
    if(equip&&canUse())pick(g,target,title(a,equip[2]),[{label:equip[2],card,...priority(equip[3]),
      steps:[{...s,stage:"equip"}]},decline(a)]);
    return;
  }
  if(!canUse())throw Error("Invalid equipment use");
  enqueueEffects(g,{kind:"launch",use:{actor:target,target:null,card}});
}

function observed(g:Game,r:PhysicalReply,a:Flow<"lastReply">){
  const e=g.events.at(-1),use=r.attack,actor=r.actor;
  if(program("lastReply",g,g.players[actor])!==a||use.source!==actor||use.target!==r.defender||r.defender===actor||
    g.players[r.defender]?.life!=="alive"||e?.type!=="respond"||e.actor!==r.defender||e.seq!==r.seq||e.card!==r.dodge||e.as!==r.as||
    e.turn!==g.turn.number||(e.as??g.scenario.cards[r.dodge]?.name)!==a.reply||
    !(r.materials??[r.dodge]).every(i=>g.resolving.includes(i))||!g.resolving.includes(use.card))return false;
  const face=def(g,use).effect,used=g.events.findLast(x=>x.type==="play"&&x.actor===actor&&x.card===use.card&&x.as===use.as);
  return face.kind===a.on&&face.aim==="other"&&used?.turn===g.turn.number&&used.seq<e.seq&&
    g.stack.some(x=>x.kind==="miss"&&x.attack.source===actor&&x.attack.target===use.target&&x.attack.card===use.card);
}
const liveSeats=(g:Game)=>g.players.filter(p=>p.life==="alive").map(p=>p.seat);
const responseFacts=(g:Game,r:PhysicalReply):CaptureFacts=>({
  actor:r.actor,targets:[r.defender],live:liveSeats(g),use:[],reply:r.materials??[r.dodge],answered:true,
});
export function lastPhysicalReply(g:Game,q:Response,r:Reply|null){
  if(q.kind!=="evade"||!r||r.actor!==q.actor||q.attack.target!==q.actor||
    q.source!==q.attack.source||q.attack.card!==q.card||(q.attack.needed??1)!==1)return false;
  const a=program("lastReply",g,g.players[q.source]);if(!a)return false;
  const current=ruleEdition(g.scenario)===1,costs=r.materials??[r.card];
  if(!current&&(r.as||r.materials)||costs[0]!==r.card||new Set(costs).size!==costs.length)return false;
  const receipt={actor:q.source,dodge:r.card,defender:q.actor,attack:q.attack,seq:g.sequence,
    ...(r.as?{as:r.as}:{}),...(costs.length>1?{materials:costs}:{})};
  const owned=current?[hand(q.actor),gear(q.actor),stored(q.actor)]:[hand(q.actor)];
  if(!observed(g,receipt,a)||!costs.every(id=>{
    const moved=g.transfers.findLast(x=>x.id===id);
    return moved&&owned.includes(moved.src)&&moved.dst===table&&!moved.bottom;
  }))return false;
  const options:Option[]=allocations(a,responseFacts(g,receipt)).map(({index,recipient})=>{
    const b=a.branches[index];
    return {label:b.label+publicName(g.players[recipient]),target:recipient,...priority(b.priority),
      steps:[{kind:"replyAllocation",id:a.id,receipt,recipient}]};
  });
  if(!options.length)return false;
  for(const card of [...costs].reverse())enqueueEffects(g,suspend.settle(card));
  pick(g,q.source,title(a),[...options,decline(a)]);return true;
}
function followups(g:Game,a:number,t:number,rank:number,transferId:number){
  if(a===t||g.players[t]?.life!=="alive"||prohibits(g.players[t],"杀","attack",g.players[t].hand.length))return [];
  const p=g.players[a];
  return responses(g,{kind:"borrow",actor:a,source:a,target:t}).flatMap(x=>{
    if(x.type!=="respond"||x.as||x.materials||!p.hand.includes(x.card)||!allowed(g,a,"@canUse",def(g,x))||
      distance(g,a,t,x.card)>attackRange(g,p,x.card))return [];
    return [{label:def(g,x).name,card:x.card,target:t,...priority(rank),
      steps:[{kind:"launch" as const,transferId,use:{actor:a,target:t,card:x.card}}]}];
  });
}

/** A nested attack owns a separate capture. Leaving discard permanently
 * invalidates a response for that capture, including after a reshuffle. */
export function startCaptures(g:Game,p:Player){
  const a=program("useEnd",g,p);if(!a)return false;
  const turn=g.turn.number,actor=p.seat,ban=g.useRecord?.ban;
  g.useRecord={id:a.id,window:{actor,turn},ban:{actor,turn,cards:ban?.turn===turn?ban.cards.slice():[]},pending:[]};
  return true;
}
export function openCapture(g:Game,u:Use){
  const state=g.useRecord,a=program("useEnd",g,g.players[u.actor]);
  if(!a||!state||state.id!==a.id||state.window.turn!==g.turn.number||state.window.actor!==u.actor||
    def(g,u).effect.kind!==a.on)return;
  const w=state.window;
  if(w.boost){
    u.bonus=(u.bonus??0)+w.increment!;
    w.boost=false;delete w.increment;
  }
  state.pending.push({seq:g.sequence+1,slash:u,targets:[],responses:[],virtual:false,invalid:[]});
  enqueueEffects(g,{kind:"finishCapture",card:u.card,id:a.id});
}
function current(g:Game,actor:number,card:number){
  const top=g.useRecord?.pending.at(-1);
  return top&&top.slash.actor===actor&&top.slash.card===card?top:undefined;
}
export function recordTarget(g:Game,u:Use){
  const r=current(g,u.actor,u.card);
  if(r&&u.target!=null&&!r.targets.includes(u.target))r.targets.push(u.target);
}
export function recordDefense(g:Game,a:Attack,dodge?:Use){
  const r=current(g,a.source,a.card);
  if(!r||!r.targets.includes(a.target))return;
  if(dodge){
    const plan=transferById("useEnd",g.useRecord!.id);
    if(dodge.actor!==a.target||def(g,dodge).name!==plan.reply)throw Error("Foreign response event");
    r.responses.push({actor:a.target,dodge});
  }else r.virtual=true;
}
const costs=(u:Use)=>u.materials??[u.card];
export function receiptCards(g:Game){
  const top=g.useRecord?.pending.at(-1);
  return {slash:top?costs(top.slash).filter(i=>g.resolving.includes(i)):[],
    dodges:top?top.responses.flatMap(d=>costs(d.dodge)).filter(i=>!top.invalid.includes(i)&&g.discardPile.includes(i)):[],
    aims:top?.targets??[]};
}
function recordedFacts(g:Game,r:Capture):CaptureFacts{
  const {slash,dodges,aims}=receiptCards(g);
  return {actor:r.slash.actor,targets:aims,live:liveSeats(g),use:slash,reply:dodges,
    answered:r.responses.length>0||r.virtual};
}
function assign(g:Game,a:TransferPlan,f:CaptureFacts,c:Allocation,state?:UseRecord){
  const {actor}=f,b=a.branches[c.index];
  const moves=allocationMoves(a,f,c),gains:number[]=[];
  for(const m of moves){
    const source=m.from==="reply"&&a.trigger==="useEnd"?trash:table;
    if(!(source===trash?g.discardPile:g.resolving).includes(m.card)||g.players[m.actor]?.life!=="alive")
      throw Error("Unavailable transfer material");
  }
  for(const op of b.body){
    switch(op[0]){
      case "moveSet":
        for(const m of moves)if(m.from===op[1]){
          const source=m.from==="reply"&&a.trigger==="useEnd"?trash:table;
          if(source===trash)recoverDiscard(g,m.actor,m.card,"required");
          else claimProcessing(g,m.actor,m.card,"required");
          if(m.actor===actor)gains.push(m.card);
        }
        break;
      case "announce":cue(g,actor,a,b);break;
      case "banGains":state!.ban.cards.push(...gains);break;
      case "extraUse":state!.window.quota=(state!.window.quota??0)+op[1];break;
      case "boostNext":state!.window.boost=true;state!.window.increment=op[1];break;
      case "followAttack":{
        const list=followups(g,actor,c.recipient,op[3],a.id);
        if(list.length)pick(g,actor,title(a,op[2]),[...list,decline(a)]);
        break;
      }
      default:throw Error("Wrong transfer context");
    }
  }
}
export function runTransfer(g:Game,e:TransferStep){
  if(e.kind==="giftOffer")return runGift(g,e);
  if(e.kind==="replyAllocation"){
    const a=transferById("lastReply",e.id),r=e.receipt;
    const facts=responseFacts(g,r),c=allocations(a,facts).find(c=>c.recipient===e.recipient);
    if(!c||!observed(g,r,a))throw Error("Expired response receipt");
    return assign(g,a,facts,c);
  }
  const state=g.useRecord,r=state?.pending.at(-1),a=transferById("useEnd",e.id);
  if(!state||!r||state.id!==a.id||state.window.actor!==r.slash.actor||state.window.turn!==g.turn.number||
    state.ban.actor!==r.slash.actor||state.ban.turn!==g.turn.number)throw Error("Missing use receipt");
  const f=recordedFacts(g,r),choices=allocations(a,f),p=g.players[f.actor];
  if(e.kind==="finishCapture"){
    if(r.slash.card!==e.card)throw Error("Wrong close order");
    if(!choices.length||program("useEnd",g,p)!==a){state.pending.pop();return;}
    const options:Option[]=choices.map(choice=>{
      const b=a.branches[choice.index],target=choice.recipient;
      return {label:b.label+(target===f.actor?"":publicName(g.players[target])),...priority(b.priority),
        ...target===f.actor?{}:{target},steps:[{kind:"chooseAllocation",id:a.id,choice}]};
    });
    options.push({label:a.decline,steps:[{kind:"chooseAllocation",id:a.id}]});
    pick(g,f.actor,title(a),options);return;
  }
  const c=e.choice;
  if(c&&(program("useEnd",g,p)!==a||!choices.some(x=>x.index===c.index&&x.recipient===c.recipient)))
    throw Error("Invalid receipt destination");
  state.pending.pop();
  if(c)assign(g,a,f,c,state);
}
