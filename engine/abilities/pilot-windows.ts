import {renSkill} from "./h4b-ren.ts";
import {statusChange} from "../status.ts";
import {emit} from "../zones.ts";
import {drawN} from "./jobs.ts";
import {haoOffer} from "./h4b-hao.ts";
import {haoHero} from "./h4b-hao-binding.ts";
import {startRaid} from "./raid-window.ts";
import {startLoyalty} from "./loyalty-window.ts";
import type {Game,Player,Option} from "../model.ts";
import type {Slot} from "../cards.ts";
import {owned,label,targetOption} from "./jobs.ts";
import {spent} from "./filters.ts";
import {arm,compare,declare,beginMuster,ownerPhase,reward} from "./msgs-3670.ts";
import {ballot,commandHero,loyalty,raid,ming,musterSkill,owner,publish} from "./pilot-contract.ts";

type Stage={stage:"jushou"|"jushouFlip"}|{stage:"decline"}|{stage:"show";card:number}|{stage:"duel"|"muster";target:number}|
  {stage:"answer";target:number;card:number}|{stage:"arm";target:number;pending:Slot[];turn:number}|
  {stage:"reward";reward:number;turn:number};
export type PilotEffect={kind:"pilot";actor:number}&Stage;
const job=(actor:number,e:Stage):PilotEffect=>({kind:"pilot",actor,...e});

export function pilotPhase(g:Game,p:Player,phase:"start"|"play"|"end"|"finish"){
  if(phase==="finish"){
    if(g.commandHero)ownerPhase(g,g.commandHero,"finish");
    return;
  }
  if(phase==="end" && owner(g,p,renSkill)){
    ballot(g,renSkill,p.seat,"摸三张并翻面",[{label:"发动",priority:1,steps:[job(p.seat,{stage:"jushou"})]}],true);return;
  }
  if(phase==="end"&&p.general?.versionKey===haoHero.versionKey)return haoOffer(g,p);
  if(phase==="play" && owner(g,p,raid))return startRaid(g,p.seat);
  if(phase==="play" && owner(g,p,loyalty))return startLoyalty(g,p.seat);
  if(!owner(g,p,ming))return;
  const actor=p.seat;
  const s=g.commandHero??={versionKey:commandHero,actor};
  if(phase==="start")return ownerPhase(g,s,"start");
  if(phase==="end"){
    ownerPhase(g,s,"end");
    const options=owned(p).map(card=>({label:label(g,card),card,priority:1,steps:[job(actor,{stage:"show",card})]}));
    if(options.length)ballot(g,ming,actor,"展示一张牌",options,true);
    return;
  }
  if(!s.shown || s.shown.opened!==undefined)return;
  ownerPhase(g,s,"play");
  if(s.shown.opened===undefined)return;
  const options=g.players.filter(t=>t!==p && t.life==="alive" && t.hand.length)
    .map(t=>targetOption(t,[job(actor,{stage:"duel",target:t.seat})]));
  if(!options.length){compare(g,s,g.sequence,null);return}
  g.stack.push({kind:"resume"});
  ballot(g,ming,actor,"选择拼点角色",[...options,{label:"放弃",steps:[job(actor,{stage:"decline"})]}]);
}

const vacancies=(g:Game)=>g.players.filter(t=>t.life==="alive" && Object.keys(t.equipment).length<5);
export function canMuster(g:Game,p:Player){
  return owner(g,p,musterSkill) && g.turn.phase==="play" && !spent(p,musterSkill.key) && vacancies(g).length>0;
}
export function musterMenu(g:Game,actor:number){
  if(!canMuster(g,g.players[actor]))throw Error("Invalid muster");
  ballot(g,musterSkill,actor,"选择装备角色",vacancies(g).map(t=>
    targetOption(t,[job(actor,{stage:"muster",target:t.seat})])),true);
}

export function pilotStep(g:Game,e:PilotEffect){
  const {actor}=e,p=g.players[actor],s=g.commandHero;
  if(e.stage==="jushou"){
    if(!owner(g,p,renSkill)||g.turn.phase!=="end")throw Error("Expired 据守");
    publish(g,actor,renSkill,"base");
    g.stack.push({kind:"pilot",actor,stage:"jushouFlip"},drawN(actor,3));return;
  }
  if(e.stage==="jushouFlip"){
    if(!owner(g,p,renSkill)||g.turn.phase!=="end")throw Error("Expired 据守 flip");
    statusChange(g,p,"jushou",0);emit(g,{type:"flip",actor,active:p.faceDown});return;
  }
  if(!s || actor!==s.actor || !owner(g,p,ming))throw Error("Missing command owner");
  switch(e.stage){
    case "decline":compare(g,s,g.sequence,null);break;
    case "show":
      if(!declare(g,s,g.sequence,e.card))throw Error("Invalid reveal");
      break;
    case "duel":{
      const target=e.target,q=g.players[target];
      if(s.shown?.opened!==g.sequence || q===p)throw Error("Expired duel");
      const options:Option[]=q.hand.map(card=>({label:label(g,card),card,
        priority:g.scenario.cards[card].rank,steps:[job(actor,{stage:"answer",target,card})]}));
      ballot(g,ming,target,"选择拼点牌",options);
      break;
    }
    case "answer":{
      const result=compare(g,s,g.sequence,{target:e.target,other:e.card});
      if(!result)throw Error("Invalid comparison");
      if(typeof result!=="string")g.stack.push(job(actor,{stage:"reward",turn:result.turn,reward:result.reward}));
      break;
    }
    case "reward":reward(g,{...e});break;
    case "muster":{
      if(!canMuster(g,p))throw Error("Muster unavailable");
      const pending=beginMuster(g,s,g.sequence,e.target);
      if(!pending)throw Error("Invalid equipment target");
      g.stack.push(job(actor,{stage:"arm",...pending}));
      break;
    }
    case "arm":{
      // Insert the continuation below every window opened by this item.
      const ticket={target:e.target,turn:e.turn,pending:e.pending.slice()};
      const index=g.stack.length;
      if(arm(g,ticket) && ticket.pending.length)g.stack.splice(index,0,job(actor,{stage:"arm",...ticket}));
      break;
    }
  }
}
