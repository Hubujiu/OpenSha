import { enqueueEffects, insertEffects } from "./stack.ts";
import {announceSkill,applyDraw} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Action,Use,Player,Option} from "../model.ts";
import type {Slot} from "../cards.ts";
import type {StagedProgram,Deferred,Equip,Extend} from "../skill-dsl/staged.ts";
import type {Aim} from "../skill-dsl/staged-book.ts";
import {adjusted,rewardRank,dueAt,vacancies,pendingAfter,contracted,firstUse,consumeAim,nextAim,damageReward,
  stagedAt,equipFor,deferredFor,extendFor} from "../skill-dsl/staged-book.ts";
import {emit,pick,def} from "../zones.ts";
import {gear,hand,table} from "../movement.ts";
import {distance,playChoices,publicName,has} from "../rules.ts";
import {commit,zoneOptions} from "../use.ts";
import {printed,spendOnce,spent} from "../abilities/filters.ts";
import {gainMatching} from "./pile.ts";
import {owned,label,targetOption} from "../abilities/jobs.ts";
import {cost,payment} from "../abilities/payment.ts";
import {wonClash} from "../abilities/seizure.ts";
import {gainRank} from "./sets.ts";
import {closingEvent} from "./events.ts";
import {startCaptures} from "./transfers.ts";

export type Bookmark={versionKey:string;actor:number;restricted?:number;
  shown?:{turn:number;card:number;due?:number;opened?:number}};
type Install={target:number;pending:Slot[];turn:number};
type Award={reward:number;actor:number;turn:number};
export type PhaseWindow={versionKey:string;actor:number;turn:number;openingRevision:number;
  closed?:boolean;reduction?:number;useSeq?:number;settled?:boolean};
export type Expansion=PhaseWindow&{cost:number[];card?:number;hit:number;added:Aim[];choices:Aim[]};

type Step={stage:"decline"}|{stage:"show";card:number}|{stage:"duel"|"muster";target:number}|
  {stage:"answer";target:number;card:number}|({stage:"arm"}&Install)|{stage:"reward";reward:number;turn:number}|
  {stage:"price";card?:number;commit?:boolean}|{stage:"aim";use:Use;choice?:Aim;open?:boolean}|
  {stage:"settle";seq:number};
export type StagedEffect={kind:"staged";id:number;actor:number}&Step;
const step=(a:StagedProgram,actor:number,e:Step):StagedEffect=>({kind:"staged",id:a.id,actor,...e});
function ready(g:Game,p:Player){
  return !g.result&&p?.life==="alive"&&!p.concealed&&g.turn.seat===p.seat;
}
function owner(g:Game,p:Player,a:StagedProgram){
  return !!g.scenario.identity&&!g.draft&&ready(g,p)&&p.general?.versionKey===a.versionKey&&has(p,a.key);
}
function permitted(g:Game,i:number,a:StagedProgram){
  const p=g.players[i];
  return g.scenario.identity?owner(g,p,a):ready(g,p);
}
function publish(g:Game,actor:number,a:StagedProgram,branchId:string){
  if(!permitted(g,actor,a))throw Error("Expired program");
  announceSkill(g,atom.announce(actor,a.title,g.scenario.identity?{versionKey:a.versionKey,
    skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed" as const,branchId}:undefined));
}
function menu(g:Game,a:StagedProgram,seat:number,title:string,rows:Option[],cancel=false){
  if(!owner(g,g.players[g.turn.seat],a)||!rows.length||g.players[seat]?.life!=="alive")throw Error("Invalid stage");
  pick(g,seat,a.title+" · "+title,cancel?[...rows,{label:"放弃",steps:[]}]:rows);
}

// A bookmark follows the physical card through equipping it, never through
// a transfer to another seat, disposal or retrieval of an earlier payment.
export function depart(s:Bookmark,card:number,equipping=false){
  if(s.shown?.card===card&&!equipping)delete s.shown;
}
export function watchBookmark(g:Game,id:number,src:number,dst:number){
  const s=g.bookmark;
  if(!s||s.shown?.card!==id)return;
  if(src===gear(s.actor))depart(s,id);
  else if(src===hand(s.actor))depart(s,id,dst===table&&g.scenario.cards[id].family==="装备");
  else if(src===table)depart(s,id,dst===gear(s.actor));
}
export function bookmarkPhase(g:Game,s:Bookmark,point:"start"|"play"|"end"|"finish"){
  if(g.turn.seat!==s.actor)return;
  const m=s.shown,turn=g.turn.number;
  if(point==="end"||point==="finish"){
    if(m?.due===turn)delete s.shown;
    // Closing effects can suspend and may declare a new bookmark. They
    // do not expire the previous comparison's restriction (seed 324).
    if(point==="finish")delete s.restricted;
  }else if(m){
    if(point==="start"&&m.turn<turn)m.due=turn;
    if(point==="play"&&dueAt(m.turn,turn,m.due,m.opened!==undefined))m.opened=g.sequence;
  }
}
export const mayTarget=(g:Game,s:Bookmark,target:number)=>s.restricted!==g.turn.number||s.actor===target;
export function revealOwned(g:Game,s:Bookmark,seq:number,card:number){
  const a=deferredFor(s.versionKey),{actor}=s;
  if(!a||!permitted(g,actor,a)||g.turn.phase!=="end"||seq!==g.sequence||s.shown||
    !owned(g.players[actor]).includes(card))return false;
  s.shown={turn:g.turn.number,card};
  publish(g,actor,a,a.cues[0]);emit(g,{type:"reveal",actor,card});
  return true;
}
const peers=(g:Game,i:number)=>g.players.filter(t=>t.seat!==i&&t.life==="alive"&&t.hand.length&&!has(t,"谦节"));
export function resolveDuel(g:Game,s:Bookmark,seq:number,answer:{target:number;other:number}|null){
  const a=deferredFor(s.versionKey),{shown:m,actor}=s,p=g.players[actor];
  if(!a||!permitted(g,actor,a)||!m||m.due!==g.turn.number||m.opened!==seq||
    seq!==g.sequence||g.turn.phase!=="play"||!owned(p).includes(m.card))return;
  if(!answer){delete s.shown;return "declined"}
  const {target,other}=answer,t=g.players[target],card=m.card;
  if(!peers(g,actor).includes(t)||!t.hand.includes(other))return;
  delete s.shown;
  publish(g,actor,a,a.cues[1]);
  emit(g,{type:"reveal",actor,card});emit(g,{type:"reveal",actor:target,card:other});
  const original=printed(g,p,card).rank,left=adjusted(a,original),right=printed(g,t,other).rank;
  publish(g,actor,a,a.cues[2]);publish(g,actor,a,a.cues[left>right?3:4]);
  payment(g,cost(actor,a.title,[card]));payment(g,cost(target,a.title,[other]));
  if(left<=right){
    if(left<right)wonClash(g,target,actor,[other,card]);
    s.restricted=g.turn.number;
    return "blocked";
  }
  wonClash(g,actor,target,[card,other]);
  const options=zoneOptions(g,actor,target,true,false);
  if(options.length)pick(g,actor,a.title+" · "+a.win[1],options);
  return {reward:rewardRank(a,original),actor,turn:g.turn.number};
}
export function awardRank(g:Game,ticket:Award){
  if(ticket.turn!==g.turn.number||ticket.reward<=0||g.players[ticket.actor].life!=="alive")return;
  const rank=ticket.reward;
  ticket.reward=0;
  gainRank(g,ticket.actor,rank);
}
function openDuel(g:Game,a:Deferred,s:Bookmark){
  const {actor}=s;
  if(!s.shown||s.shown.opened!==undefined)return;
  bookmarkPhase(g,s,"play");
  if(s.shown.opened===undefined)return;
  const rows=peers(g,actor).map(p=>targetOption(p,[step(a,actor,{stage:"duel",target:p.seat})]));
  if(!rows.length){resolveDuel(g,s,g.sequence,null);return}
  enqueueEffects(g,{kind:"resume"});
  menu(g,a,actor,a.duel[2],[...rows,{label:"放弃",steps:[step(a,actor,{stage:"decline"})]}]);
}

const empty=(a:Equip,t:Player)=>vacancies(a,Object.keys(t.equipment),t.disabled);
function eligible(g:Game,a:Equip){return g.players.filter(t=>t.life==="alive"&&empty(a,t).length);}
export function activeInstall(g:Game,p:Player){
  const a=equipFor(p.general?.versionKey);
  if(a&&owner(g,p,a)&&g.turn.phase===a.at&&!spent(p,a.key)&&eligible(g,a).length)return a;
}
export function installMenu(g:Game,actor:number,name:string){
  const a=activeInstall(g,g.players[actor]);
  if(!a||name!==a.key)return false;
  menu(g,a,actor,a.choose[2],eligible(g,a).map(t=>targetOption(t,[step(a,actor,{stage:"muster",target:t.seat})])),true);
  return true;
}
export function reserveSlots(g:Game,s:{versionKey:string;actor:number},seq:number,target:number){
  const a=equipFor(s.versionKey),t=g.players[target],p=g.players[s.actor];
  if(!a||!permitted(g,s.actor,a)||g.turn.phase!==a.at||g.sequence!==seq||spent(p,a.key)||t?.life!=="alive")return;
  const pending=empty(a,t);
  if(!pending.length)return;
  spendOnce(p,a.key);publish(g,s.actor,a,a.cue);
  return {target,pending,turn:g.turn.number};
}
export function installNext(g:Game,q:Install){
  const t=g.players[q.target];
  if(g.result||q.turn!==g.turn.number||t.life!=="alive")return false;
  while(q.pending.length){
    const slot=q.pending[0];
    q.pending=pendingAfter(q.pending,slot);
    if(t.disabled?.includes(slot)||t.equipment[slot]!=null)continue;
    const card=gainMatching(g,t.seat,"slot",slot);
    if(card===undefined)continue;
    commit(g,{actor:t.seat,card,target:t.seat},false);
    return true;
  }
  return false;
}

export function phaseActive(g:Game,w:PhaseWindow,version:string){
  return w.versionKey===version&&g.turn.number===w.turn&&g.turn.phase==="play"&&
    g.turn.seat===w.actor&&g.players[w.actor]?.life==="alive";
}
function offerPrice(g:Game,a:Extend,w:Expansion){
  const actor=w.actor;
  const rows:Option[]=owned(g.players[actor]).filter(id=>!w.cost.includes(id)).map(card=>({
    card,label:label(g,card),steps:[step(a,actor,{stage:"price",card})]}));
  if(w.cost.length)rows.push({label:a.pay[3],steps:[step(a,actor,{stage:"price",commit:true})]});
  rows.push({label:"放弃",steps:[step(a,actor,{stage:"price"})]});
  menu(g,a,actor,a.pay[2]+" "+w.cost.length,rows);
}
export function payRadius(g:Game,w:PhaseWindow,ids:number[]){
  const a=extendFor(w.versionKey);
  if(!a||!phaseActive(g,w,a.versionKey)||!permitted(g,w.actor,a)||w.closed||g.revision!==w.openingRevision)return false;
  const pool=owned(g.players[w.actor]);
  if(new Set(ids).size!==ids.length||ids.some(id=>!pool.includes(id)))return false;
  w.closed=true;
  if(!ids.length)return false;
  payment(g,cost(w.actor,a.title,ids));
  w.reduction=ids.length;
  publish(g,w.actor,a,a.cue);
  return true;
}
export function paidDistance(g:Game,w:PhaseWindow,seat:number){
  const d=distance(g,w.actor,seat);
  return w!==g.expansion&&seat!==w.actor&&phaseActive(g,w,w.versionKey)?contracted(d,w.reduction??0):d;
}
// The ordinary enumerator supplies legal targets before costs and quotas
// are spent. Each armed primary can have several subordinate victims.
function aims(g:Game,a:Extend,u:Use){
  const face=def(g,u).effect,out:Aim[]=[];
  if(face.kind==="draw"||face.kind==="recover"){
    for(const t of g.players)if(t.life==="alive"&&(face.kind==="draw"||t.hp<t.maxHp))out.push({seat:t.seat});
  }else if(u.target!=null){
    const plays:Action[]=[];
    playChoices(g,g.players[u.actor],[{card:u.card,as:u.as,materials:u.materials}],plays,false);
    for(const row of plays)if(row.type==="play"&&row.target!=null&&row.target!==u.target){
      if(face.kind==="borrow")out.push({seat:row.target,victim:row.extra![0]});
      else if(!row.extra&&!u.extra?.includes(row.target))out.push({seat:row.target});
    }
  }
  return out.filter(x=>x.seat!==u.actor&&distance(g,u.actor,x.seat,u.materials??u.card)===a.add[2]);
}
export function captureUse(g:Game,w:PhaseWindow,u:Use,seq:number,targets:number[]=[],legal:readonly number[]=[]){
  const a=extendFor(w.versionKey);
  if(!a||!phaseActive(g,w,a.versionKey)||!permitted(g,w.actor,a)||u.actor!==w.actor)return false;
  const {family,effect}=def(g,u);
  if(!firstUse(a,w.reduction??0,w.useSeq!==undefined,family??""))return false;
  if(targets.length&&(effect.kind==="borrow"||effect.kind==="harvest"||effect.kind==="massHeal"||
    effect.kind==="invasion"||(effect.kind==="attack"||effect.kind==="program")&&effect.aim==="allOthers"))return false;
  if(targets.length>w.reduction!||new Set(targets).size!==targets.length||targets.some(i=>
    i===u.actor||i===u.target||u.extra?.includes(i)||!legal.includes(i)||g.players[i]?.life!=="alive"||
    paidDistance(g,w,i)!==a.add[2]))return false;
  w.useSeq=seq;
  if(targets.length)u.extra=[...u.extra??[],...targets];
  return true;
}
export function expandUse(g:Game,u:Use){
  const w=g.expansion;
  if(!w||!captureUse(g,w,u,g.sequence+1))return;
  const a=extendFor(w.versionKey)!;
  w.card=u.card;
  enqueueEffects(g,step(a,w.actor,{stage:"settle",seq:w.useSeq!}));
  w.choices=aims(g,a,u);
  if(w.choices.length)return step(a,w.actor,{stage:"aim",use:u,open:true});
}
export function settleUse(g:Game,w:Expansion,seq:number,damage:number){
  const a=extendFor(w.versionKey);
  if(!a||!phaseActive(g,w,a.versionKey)||w.useSeq!==seq||w.settled)return false;
  const amount=damageReward(a,damage,!!w.settled);
  // A named cancellation can remove a pending aim step before its menu
  // ever opens. Finishing the use must also retire those candidates.
  w.choices=[];
  w.settled=true;
  if(amount)applyDraw(g,atom.draw(w.actor,amount));
  return true;
}
export function stagedPhase(g:Game,p:Player,phase:"start"|"play"|"end"|"finish"){
  if(phase==="finish"){
    if(g.bookmark)bookmarkPhase(g,g.bookmark,phase);
    return;
  }
  if(phase==="end"&&closingEvent(g,p))return;
  const v=p.general?.versionKey,b=extendFor(v),d=deferredFor(v),actor=p.seat;
  if(phase==="play"&&b&&owner(g,p,b)&&owned(p).length){
    g.expansion={actor,versionKey:b.versionKey,turn:g.turn.number,openingRevision:g.revision,cost:[],hit:0,added:[],choices:[]};
    enqueueEffects(g,{kind:"resume"});
    return offerPrice(g,b,g.expansion);
  }
  if(phase==="play"&&startCaptures(g,p))return;
  if(!d||!owner(g,p,d))return;
  const s=g.bookmark??={versionKey:d.versionKey,actor};
  if(phase==="play")return openDuel(g,d,s);
  bookmarkPhase(g,s,phase);
  if(phase==="end"){
    const rows=owned(p).map(card=>({label:label(g,card),card,priority:d.choose[3],steps:[step(d,actor,{stage:"show",card})]}));
    if(rows.length)menu(g,d,actor,d.choose[2],rows,true);
  }
}

export function runStaged(g:Game,e:StagedEffect,schedule:(g:Game,u:Use,added:Aim[])=>void){
  const {actor}=e,p=g.players[actor],a=stagedAt(e.id);
  if(a.flow==="extend"&&e.stage==="settle"&&!owner(g,p,a))return;
  if(!owner(g,p,a))throw Error("Detached stage owner");
  if(a.flow==="deferred"){
    const s=g.bookmark;
    if(!s||s.actor!==actor||s.versionKey!==a.versionKey)throw Error("Missing bookmark");
    switch(e.stage){
      case "show":
        if(!revealOwned(g,s,g.sequence,e.card))throw Error("Invalid reveal");
        return;
      case "decline":
        if(resolveDuel(g,s,g.sequence,null)!=="declined")throw Error("Expired duel");
        return;
      case "duel":{
        const target=e.target,q=g.players[target];
        if(s.shown?.opened!==g.sequence||!peers(g,actor).includes(q))throw Error("Expired duel");
        menu(g,a,target,a.duel[3],q.hand.map(card=>({label:label(g,card),card,priority:g.scenario.cards[card].rank,
          steps:[step(a,actor,{stage:"answer",target,card})]})));
        return;
      }
      case "answer":{
        const result=resolveDuel(g,s,g.sequence,{target:e.target,other:e.card});
        if(!result)throw Error("Invalid comparison");
        if(typeof result!=="string")enqueueEffects(g,step(a,actor,{stage:"reward",turn:result.turn,reward:result.reward}));
        return;
      }
      case "reward":return awardRank(g,{...e});
    }
  }else if(a.flow==="equip"){
    if(e.stage==="muster"){
      const next=reserveSlots(g,{versionKey:a.versionKey,actor},g.sequence,e.target);
      if(!next)throw Error("Invalid equipment target");
      enqueueEffects(g,step(a,actor,{stage:"arm",...next}));
      return;
    }
    if(e.stage==="arm"){
      const q={target:e.target,turn:e.turn,pending:e.pending.slice()},index=g.stack.length;
      if(installNext(g,q)&&q.pending.length)insertEffects(g,index,step(a,actor,{stage:"arm",...q}));
      return;
    }
  }else{
    const w=g.expansion;
    if(!w||w.actor!==actor||w.versionKey!==a.versionKey)throw Error("Detached expansion");
    if(e.stage==="settle"){
      if(!settleUse(g,w,e.seq,w.hit))throw Error("Wrong use receipt");
      return;
    }
    if(e.stage==="price"){
      if(w.closed||w.openingRevision!==g.revision-1)throw Error("Stale payment");
      w.openingRevision=g.revision;
      if(e.card!=null){
        if(!owned(p).includes(e.card)||w.cost.includes(e.card))throw Error("Invalid payment selection");
        w.cost=[...w.cost,e.card];return offerPrice(g,a,w);
      }
      if(!e.commit){delete g.expansion;return}
      if(!payRadius(g,w,w.cost))throw Error("Invalid cost");
      return;
    }
    if(e.stage==="aim"){
      if(e.use.card!==w.card||w.settled)throw Error("Wrong use");
      if(e.choice){
        w.choices=consumeAim(w.choices,e.choice);
        w.added=[...w.added,e.choice];
      }
      if((e.choice||e.open)&&nextAim(w.added.length,w.reduction!,w.choices.length)){
        const use=e.use;
        const rows:Option[]=w.choices.map(choice=>({
          label:publicName(g.players[choice.seat])+(choice.victim==null?"":" → "+publicName(g.players[choice.victim])),
          target:choice.seat,priority:1,steps:[step(a,actor,{stage:"aim",use,choice})]}));
        rows.push({label:a.add[7],steps:[step(a,actor,{stage:"aim",use})]});
        return menu(g,a,actor,a.add[6],rows);
      }
      w.choices=[];return schedule(g,e.use,w.added);
    }
  }
  throw Error("Stage does not belong to the program");
}
