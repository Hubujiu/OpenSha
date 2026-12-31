import { enqueueEffects, removeEffect } from "./stack.ts";
import {announceSkill,applyDraw,applyFlag} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,GameEvent,Option,Player,Use} from "../model.ts";
import type {Suit} from "../cards.ts";
import {isBlack} from "../cards.ts";
import type {Branch,Family,ReactionProgram,Test,Cancel,Restriction} from "../skill-dsl/reactions.ts";
import {canResolve,distinctStep,drawBranch,familyFlag,mirrorEvent,originalSet,pointBranch,reactionById,
  reactionFor,restricted,suitBranch} from "../skill-dsl/reaction-book.ts";
import {label,omit,targetOption} from "../abilities/jobs.ts";
import {has} from "../abilities/loadout.ts";
import {printed} from "../abilities/filters.ts";
import {canTake} from "../ruleset/permissions.ts";
import {def,pick} from "../zones.ts";

export type Relation={id:number;actor:number;target:number};
export type SuitTrack={actor:number;program:number;turn:number;last:number;suits:Suit[];pending:number[]};
type Choice={target:number;card?:number|null};
type Session={serial:number}|{black:boolean;card:number};
type Stage=
  {stage:"open"}|{stage:"bind";target:number}|
  {stage:"mirror"|"point"|"category";event:GameEvent}|
  {stage:"judge";event:GameEvent;accept:boolean}|
  {stage:"impose";event:GameEvent;family:Family|null}|
  {stage:"target"|"cancel";use:Use}|
  {stage:"offer";session:Session}|{stage:"resolve";session:Session;choice:Choice|null};
export type Release={kind:"reaction";id:number;actor:number;stage:"offer";session:{serial:number}};
export type ReactionStep={kind:"reaction";id:number;actor:number}&Stage;
const step=(a:ReactionProgram,actor:number,x:Stage):ReactionStep=>({kind:"reaction",actor,id:a.id,...x});
function ready(g:Game,p:Player,a:ReactionProgram,selfRescue=false){
  return !!g.scenario.identity&&!g.draft&&g.result===null&&(p.life==="alive"||selfRescue&&p.life==="dying")&&
    p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function announce(g:Game,actor:number,a:ReactionProgram,branchId:string,manual=true){
  const {versionKey,key,title}=a;
  if(manual&&g.reactionNotice!==undefined)throw Error("Repeated reaction announcement");
  announceSkill(g,atom.announce(actor,title,{versionKey,skillId:key.slice(versionKey.length+1),sourceId:"printed",branchId}));
  if(manual)g.reactionNotice=g.sequence;
}
function relation(g:Game,actor:number){
  return g.relations?.find(x=>x.actor===actor);
}
export function linkAtOpening(g:Game){
  for(const p of [...g.players].reverse()){
    const a=reactionFor("opening",p.general?.versionKey);
    if(a&&!relation(g,p.seat)&&ready(g,p,a))enqueueEffects(g,step(a,p.seat,{stage:"open"}));
  }
}
function actual(g:Game,event:GameEvent){
  return event.turn===g.turn.number&&(event.type==="damage"||event.type==="heal")&&event.amount>0&&
    g.events.some(x=>x.seq===event.seq&&x.turn===event.turn&&x.type===event.type&&x.actor===event.actor&&
      x.amount===event.amount&&(event.type!=="damage"||x.type==="damage"&&x.source===event.source));
}
export function healthReactions(g:Game,event:GameEvent){
  if(!g.scenario.identity||(event.type!=="damage"&&event.type!=="heal"))return;
  const actor=event.actor;
  for(const r of g.relations??[]){
    if(r.target===actor)enqueueEffects(g,step(reactionById(r.id),r.actor,{stage:"mirror",event}));
  }
  if(event.type!=="damage")return;
  const v=g.players[actor].general?.versionKey;
  const points=reactionFor("injuredPoint",v),restriction=reactionFor("injured",v);
  if(points)for(let i=0;i<event.amount;i++)enqueueEffects(g,step(points,actor,{stage:"point",event}));
  if(restriction&&event.source!=null)enqueueEffects(g,step(restriction,actor,{stage:"category",event}));
}
function reflect(g:Game,p:Player,a:ReactionProgram,event:GameEvent){
  if(a.on!=="opening"||!ready(g,p,a)||!actual(g,event)||(event.type!=="damage"&&event.type!=="heal"))return;
  const r=relation(g,p.seat),stamp=a.key+"/"+event.seq;
  if(r?.id!==a.id||!mirrorEvent(p.seat,r.target,event.actor,g.turn.flags.includes(stamp)))return;
  applyFlag(g,atom.flag(stamp));
  const harmful=event.type==="damage";
  announce(g,p.seat,a,a.cues[harmful?1:2],false);
  enqueueEffects(g,harmful?atom.damage(null,p.seat,event.amount,"normal",false):atom.heal(p.seat,event.amount));
}

function checkPoint(g:Game,p:Player,a:Test,event:GameEvent,accept?:boolean){
  const actor=p.seat,stamp=a.key+"/"+event.seq,spent=g.turn.flags.filter(f=>f===stamp).length;
  if(!ready(g,p,a)||event.type!=="damage"||actor!==event.actor||!actual(g,event)||
    !canResolve(event.amount,spent,false)){
    if(accept!==undefined)throw Error("Expired judgement");
    return;
  }
  if(accept===undefined){
    const issue=(accept:boolean)=>step(a,actor,{stage:"judge",event,accept});
    pick(g,actor,a.title+" · 是否判定",[
      {label:"判定",priority:2,steps:[issue(true)]},{label:"放弃",steps:[issue(false)]}]);
    return;
  }
  applyFlag(g,atom.flag(stamp));
  if(accept){
    announce(g,actor,a,a.check[2]);
    if(g.drawPile.length||g.discardPile.length)
      enqueueEffects(g,{kind:"judgeStart",judge:{actor,reason:"reaction",reaction:a.id}});
  }
}
export function finishTest(g:Game,actor:number,id:number,card:number){
  const a=reactionById(id);
  if(a.on!=="injuredPoint"||!g.resolving.includes(card)||g.players[actor].general?.versionKey!==a.versionKey)
    throw Error("Missing final judgement");
  const black=isBlack(printed(g,g.players[actor],card));
  // Defer until claims and settlement of the final (possibly replaced) card.
  enqueueEffects(g,step(a,actor,{stage:"offer",session:{black,card}}));
}

const categories={basic:"基本",trick:"锦囊",equipment:"装备"} as const;
const codes={"基本":0,"锦囊":1,"延时":2,"装备":3} as const;
export function blockedMaterial(g:Game,actor:number,id:number){
  const family=g.scenario.cards[id]?.family;
  return !!family&&g.players[actor]?.hand.includes(id)&&restricted(g.turn.flags,g.turn.number,actor,codes[family]);
}
function restrictSource(g:Game,p:Player,a:Restriction,event:GameEvent,family?:Family|null){
  const actor=p.seat,stamp=a.key+"/event/"+event.seq;
  if(!ready(g,p,a)||event.type!=="damage"||event.actor!==actor||!actual(g,event)||event.source==null||
     g.players[event.source]?.life!=="alive"||g.turn.flags.includes(stamp)){
    if(family!==undefined)throw Error("Expired category");
    return;
  }
  const [, ...options]=a.select;
  if(family===undefined){
    const answer=(family:Family|null)=>step(a,actor,{stage:"impose",event,family});
    pick(g,actor,a.title+" · 声明手牌类别",[
      ...options.map((f,i)=>({label:categories[f],priority:i===0?2:1,steps:[answer(f)]})),
      {label:"放弃",steps:[answer(null)]}]);
    return;
  }
  if(family!==null&&!options.includes(family))throw Error("Unknown category");
  applyFlag(g,atom.flag(stamp));
  if(family!==null){
    const flag=familyFlag(a,event.turn,event.source,family);
    if(!g.turn.flags.includes(flag))applyFlag(g,atom.flag(flag));
    announce(g,actor,a,family);
  }
}

// Keep the original target set through cancellations, then remove exactly
// one pending target entry of the authenticated physical use.
function pending(g:Game,p:Player,a:Cancel,u:Use){
  if(!ready(g,p,a)||u.target!==p.seat||u.judging||def(g,u).family!=="锦囊"||
     !originalSet(u.chosen??[],p.seat,a.match[2]))return -1;
  return g.stack.findLastIndex(x=>x.kind==="target"&&x.use.actor===u.actor&&x.use.card===u.card&&
    x.use.target===u.target&&x.use.as===u.as);
}
export function watchTarget(g:Game,use:Use){
  if(use.target==null)return;
  const p=g.players[use.target],a=reactionFor("targeted",p.general?.versionKey);
  if(a&&pending(g,p,a,use)>=0)enqueueEffects(g,step(a,p.seat,{stage:"target",use}));
}
export function recordSuit(g:Game,u:Use):Release|undefined{
  if(!g.scenario.identity||g.turn.seat!==u.actor||g.turn.phase!=="play"||g.turn.skipped.includes("play"))return;
  const p=g.players[u.actor],a=reactionFor("freshSuit",p.general?.versionKey);
  // Committing a self-rescue precedes the actual recovery. Its use belongs
  // to the same phase as its parent. The later offer still requires life.
  if(!a||!ready(g,p,a,!!u.rescuing&&u.target===u.actor))return;
  const track=g.suitTrack?.turn===g.turn.number?g.suitTrack:
    (g.suitTrack={actor:u.actor,program:a.id,turn:g.turn.number,last:-1,suits:[],pending:[]} as SuitTrack);
  if(track.actor!==p.seat||track.program!==a.id)throw Error("Wrong use scope");
  const serial=++track.last,cards=u.materials??[u.card];
  if(cards.length!==1)return;
  const suit=printed(g,p,cards[0]).suit;
  if(!distinctStep(track.suits,suit,cards.length,!!u.judging))return;
  track.suits.push(suit);track.pending.push(serial);
  return {kind:"reaction",id:a.id,actor:p.seat,stage:"offer",session:{serial}};
}

type OptionRow={choice:Choice;priority:number;detail?:string};
function rows(g:Game,p:Player,b:Branch,optional:boolean){
  const op=b[2],actor=p.seat,items:OptionRow[]=[];
  for(const t of g.players){
    if(t.life!=="alive")continue;
    const target=t.seat;
    if(op[0]==="damage"&&target===actor)continue;
    if(op[0]!=="discard"){
      const boost=op[0]==="draw"&&op[3]&&target===relation(g,actor)?.target;
      items.push({choice:{target},priority:boost?3:1});
      continue;
    }
    const add=(card:number|null,zone:string)=>{
      if(!canTake(g,actor,target,false,card))return;
      const detail=card===null?"随机手牌":(optional?zone+" · ":"")+label(g,card);
      items.push({choice:{target,card},detail,priority:!optional&&target===actor?-2:1});
    };
    if(target===actor){
      for(const id of t.hand)if(!blockedMaterial(g,actor,id))add(id,"手牌");
    }else if(t.hand.length)add(null,"");
    for(const id of Object.values(t.equipment))add(id,"装备");
    for(const d of t.delays)add(d.card,"判定");
  }
  return items;
}
function resolve(g:Game,p:Player,a:ReactionProgram,b:Branch,choice:Choice){
  const actor=p.seat,{target,card}=choice,op=b[2];
  if(op[0]==="draw"){
    const reward=drawBranch(b,target===relation(g,actor)?.target);
    announce(g,actor,a,reward.cue);
    enqueueEffects(g,atom.draw(target,reward.count));
  }else if(op[0]==="damage"){
    announce(g,actor,a,b[0]);
    enqueueEffects(g,atom.damage(actor,target,op[2],"normal",false));
  }else{
    if(card===undefined)throw Error("Missing discard choice");
    announce(g,actor,a,b[0]);
    enqueueEffects(g,target===actor&&card!==null&&p.hand.includes(card)?atom.discard(actor,card):
      atom.take(actor,target,card,false));
  }
}
function offer(g:Game,p:Player,a:ReactionProgram,session:Session,choice?:Choice|null){
  const actor=p.seat,track=g.suitTrack;
  let b:Branch|undefined;
  const optional="serial" in session;
  if(optional){
    if(a.on!=="freshSuit"||track?.actor!==actor||track.program!==a.id||track.pending.at(-1)!==session.serial||
       track.turn!==g.turn.number)throw Error("Incorrect use order");
    if(g.turn.phase==="play"&&g.turn.seat===actor)b=suitBranch(a,track.suits.length);
  }else{
    if(a.on!=="injuredPoint")throw Error("Unknown judgement branch");
    b=pointBranch(a,session.black);
  }
  const menu=b&&ready(g,p,a)?rows(g,p,b,optional):[];
  if(b&&menu.length&&choice===undefined){
    const issue=(choice:Choice|null)=>step(a,actor,{stage:"resolve",session,choice});
    const opts:Option[]=menu.map(({choice,priority,detail})=>{
      const t=g.players[choice.target];
      const option=targetOption(t,[issue(choice)],priority);
      if(optional)option.label=String(t.general?.name??t.seat+1);
      if(detail)option.label+=" · "+detail;
      if(!optional&&choice.card!=null)option.card=choice.card;
      return option;
    });
    if(optional)opts.push({...omit,steps:[issue(null)]});
    pick(g,actor,a.title+" · "+b[1],opts);
    return;
  }
  if(optional)track!.pending.pop();
  if(choice===null&&!optional)throw Error("Required target");
  if(!choice)return;
  if(!b||!menu.some(x=>x.choice.target===choice.target&&x.choice.card===choice.card))throw Error("Invalid reaction target");
  resolve(g,p,a,b,choice);
}
export function runReaction(g:Game,e:ReactionStep){
  const actor=e.actor,p=g.players[actor],a=reactionById(e.id);
  if(a.versionKey!==p.general?.versionKey)throw Error("Wrong reaction owner");
  switch(e.stage){
    case "open":
      if(a.on!=="opening"||!ready(g,p,a)||relation(g,actor))return;
      pick(g,actor,a.title+" · 选择其他角色",g.players.filter(t=>t!==p&&t.life==="alive")
        .map(t=>targetOption(t,[step(a,actor,{stage:"bind",target:t.seat})])));
      return;
    case "bind":
      if(a.on!=="opening"||!ready(g,p,a)||g.turn.number!==1||g.turn.phase!=="prepare"||relation(g,actor)||
          e.target===actor||g.players[e.target]?.life!=="alive")throw Error("Invalid linked seat");
      g.relations=[...g.relations??[],{id:a.id,actor,target:e.target}];
      announce(g,actor,a,a.cues[0]);return;
    case "mirror":return reflect(g,p,a,e.event);
    case "point":
    case "judge":
      if(a.on!=="injuredPoint")throw Error("Wrong point event");
      return checkPoint(g,p,a,e.event,e.stage==="judge"?e.accept:undefined);
    case "category":
    case "impose":
      if(a.on!=="injured")throw Error("Wrong source event");
      return restrictSource(g,p,a,e.event,e.stage==="impose"?e.family:undefined);
    case "offer":
    case "resolve":return offer(g,p,a,e.session,e.stage==="resolve"?e.choice:undefined);
    case "target":
    case "cancel":{
      if(a.on!=="targeted")throw Error("Wrong target window");
      const pos=pending(g,p,a,e.use);
      if(e.stage==="target"){
        if(pos>=0)pick(g,actor,a.title+" · "+a.prompt,[
          {label:"发动",priority:1,steps:[step(a,actor,{stage:"cancel",use:e.use})]},omit]);
        return;
      }
      if(pos<0)throw Error("Expired target");
      for(const op of a.body)switch(op[0]){
        case "cancel":removeEffect(g,pos);break;
        case "announce":announce(g,actor,a,op[1]);break;
        case "draw":applyDraw(g,atom.draw(p.seat,op[2]));break;
      }
      return;
    }
  }
}
