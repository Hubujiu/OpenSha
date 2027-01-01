import { enqueueEffects } from "./stack.ts";
import {sampleCard} from "./sampling.ts";
import {deliverOwned} from "./materials.ts";
import {atom} from "./commands.ts";
import {actionPrograms} from "../skill-dsl/installed.ts";
export {actionPrograms};
import type {ActionProgram,Amount,Instruction,Participant} from "../skill-dsl/actions.ts";
import {duelCandidates,duelPair,pairedDuel} from "../skill-dsl/actions.ts";
import {cost} from "../abilities/payment.ts";
import {has} from "../abilities/loadout.ts";
import {printed} from "../abilities/filters.ts";
import {canGift} from "../ruleset/permissions.ts";
import {canInstigate,item,publicName,shownGeneral} from "../rules.ts";
import {pip} from "../cards.ts";
import type {Suit} from "../cards.ts";
import type {Effect,Game,Option,Player} from "../model.ts";
import {emit,pick} from "../zones.ts";
import {responseCount} from "./queries.ts";
import {rule} from "../vm.ts";

const byKey=new Map(actionPrograms.map(p=>[p.key,p]));
export const actionProgram=(key:string)=>byKey.get(key);
const byId=new Map(actionPrograms.map(p=>[p.id,p]));
type Cursor=Extract<Effect,{kind:"selectSkill"}>;
type Selection={actor:number;targets:number[];cards:number[]};
export type ProgramStep=Selection & {kind:"programStep";id:number;pc:number;answer?:Suit};

function materials(g:Game,p:Player,a:ActionProgram){
  if(a.cards.max===0)return [];
  const owned=a.cards.from==="hand"?p.hand:[...p.hand,...Object.values(p.equipment)];
  return a.cards.pay==="give"?owned.filter(id=>canGift(g,p.seat,id)):owned;
}

function targets(g:Game,p:Player,a:ActionProgram,previous:readonly number[]){
  const b=a.targets;
  if(previous.length>=b.count)return [];
  const seats=g.players.filter(t=>t.life==="alive" &&
    (!b.other||t!==p) && (!b.injured || t.hp<t.maxHp) &&
    (b.gender==="any" || shownGeneral(t)?.gender===b.gender) &&
    (!b.freeTreasure || t===p || t.equipment.treasure==null&&!t.disabled?.includes("treasure")));
  const duel=pairedDuel(a);
  if(!duel)return seats.filter(t=>!previous.includes(t.seat));
  return duelCandidates(duel,seats,previous.map(i=>g.players[i]),
    (source,target)=>canInstigate(g,p.seat,source.seat,target.seat,b.gender));
}

function allowed(g:Game,p:Player,a:ActionProgram){
  return p.life==="alive" && !g.turn.flags.includes(a.key) &&
    (a.order==="equipment"?item(g,p,"treasure")===a.key:has(p,a.key)) &&
    p.hand.length>=a.minHand;
}

export function availableActions(g:Game,p:Player,group:ActionProgram["order"]){
  return actionPrograms.filter(a=>a.order===group && allowed(g,p,a) &&
    materials(g,p,a).length>=a.cards.min && (!a.targets.count || targets(g,p,a,[]).length)).map(a=>a.key);
}

/** The same constraints are checked again on every private continuation.
 * Menu entries contain only selections. No state or RNG is consumed here. */
export function selectionState(a:ActionProgram,pool:readonly number[],seats:readonly number[],
  cards:readonly number[],chosen:readonly number[]){
  const limit=a.cards.max==="all"?pool.length:a.cards.max;
  if(new Set(cards).size!==cards.length || cards.some(id=>!pool.includes(id)) ||
     cards.length>limit || new Set(chosen).size!==chosen.length || chosen.length>a.targets.count ||
     chosen.length>0 && cards.length<a.cards.min)throw Error("Stale skill selection");
  const enough=cards.length>=a.cards.min;
  return {
    cards:!chosen.length&&cards.length<limit?pool.filter(id=>!cards.includes(id)):[],
    targets:enough&&chosen.length<a.targets.count?seats.filter(i=>!chosen.includes(i)):[],
    confirm:enough&&chosen.length===a.targets.count,
  };
}

function subject(s:Selection,k:Participant){
  const i=k==="owner"?s.actor:s.targets[k==="target"?0:1];
  if(i==null)throw Error("Unavailable program participant");
  return i;
}

// The cursor contains only the installed program id, the next offset and
// bound values. No client-supplied effect or JS continuation can be executed.
function continuation(a:ActionProgram,s:Selection,pc:number,answer?:Suit):ProgramStep {
  return {kind:"programStep",id:a.id,pc,actor:s.actor,targets:s.targets.slice(),cards:s.cards.slice(),
    ...(answer?{answer}:{})};
}

export function progressIndex(flags:readonly string[],marks:readonly string[],increment:number) {
  const previous=marks.findLastIndex(key=>flags.includes(key))+1;
  const count=Math.min(marks.length,previous+increment);
  return {flag:count>previous?marks[count-1]:null,crossed:!!rule("cross",previous,increment,marks.length)};
}

function lower(g:Game,a:ActionProgram,s:Selection,body:readonly Instruction[],pc=0):Effect[]{
  const out:Effect[]=[];
  const seat=(k:Participant)=>subject(s,k);
  const amount=(n:Amount)=>n==="selected"?s.cards.length:n;
  for(let i=pc;i<body.length;i++){
    const op=body[i];
    switch(op[0]){
      case "draw":out.push(atom.draw(seat(op[1]),amount(op[2])));break;
      case "heal":out.push(atom.heal(seat(op[1]),amount(op[2])));break;
      case "loseHp":out.push(atom.loseHp(seat(op[1]),amount(op[2])));break;
      case "damage":
        out.push(atom.damage(seat(op[1]),seat(op[2]),op[3],op[4],false));break;
      case "duel":{
        const [source,target]=duelPair(op,seat("target"),seat("second"));
        out.push(atom.duel(source,target,responseCount(g.players[source],"duel")));break;
      }
      case "progress":{
        const next=progressIndex(g.turn.flags,op[1],s.cards.length);
        if(next.flag)out.push(atom.flag(next.flag));
        if(next.crossed)out.push(...lower(g,a,s,op[2]));
        break;
      }
      default:
        if(a.body!==body)throw Error("Suspension outside installed body");
        return [...out,continuation(a,s,i)];
    }
  }
  return out;
}

export function runProgram(g:Game,s:ProgramStep){
  const a=byId.get(s.id);
  if(!a || !Number.isSafeInteger(s.pc) || !a.body[s.pc] ||
    !["chooseSuit","sampleHand"].includes(a.body[s.pc][0]) ||
    (s.pc>0 && a.body[s.pc-1][0]==="chooseSuit"? !["♠","♥","♣","♦"].includes(s.answer??""):s.answer!==undefined) ||
    !g.players[s.actor] || s.targets.length!==a.targets.count || new Set(s.targets).size!==s.targets.length ||
    s.targets.some(i=>!g.players[i] || a.targets.other && i===s.actor))
    throw Error("Invalid program continuation");
  const seat=(k:Participant)=>subject(s,k);
  const who=(k:Participant)=>g.players[seat(k)];
  let card:number|undefined;
  for(let pc=s.pc;pc<a.body.length;pc++){
    const op=a.body[pc];
    switch(op[0]){
      case "chooseSuit":{
        const suits=["♠","♥","♣","♦"] as const;
        pick(g,seat(op[1]),a.key+" · "+op[2],suits.map(suit=>({
          label:suit,steps:[continuation(a,s,pc+1,suit)],
        })));
        return;
      }
      case "sampleHand":{
        card=sampleCard(g,seat(op[1]),"sampleHand");
        if(card===undefined)return;
        break;
      }
      case "moveCard":{
        if(card===undefined||!who(op[1]).hand.includes(card))throw Error("Missing sampled card");
        deliverOwned(g,seat(op[1]),seat(op[2]),"handCards",[card]);break;
      }
      case "revealCard":
        if(card===undefined || !who(op[1]).hand.includes(card))throw Error("Missing reveal card");
        emit(g,{type:"reveal",actor:seat(op[1]),card});break;
      case "differentSuit":
        if(card===undefined || !s.answer)throw Error("Missing suit evidence");
        if(printed(g,who(op[1]),card).suit!==s.answer)enqueueEffects(g,...lower(g,a,s,op[2]).reverse());
        break;
      default:enqueueEffects(g,...lower(g,a,s,a.body,pc).reverse());return;
    }
  }
}

function commit(a:ActionProgram,g:Game,e:Cursor):Effect[]{
  const {actor,name,cards,targets:[target]}=e;
  const steps:Effect[]=[atom.announce(actor,name)];
  if(a.once)steps.push(atom.flag(name));
  switch(a.cards.pay){
    case "discard":steps.push(cost(actor,name,cards));break;
    case "give":steps.push(atom.gift(actor,target,cards));break;
    case "store":steps.push(atom.store(actor,cards[0],target));break;
  }
  return [...steps,...lower(g,a,e,a.body)];
}

export function selectAction(g:Game,e:Cursor){
  const a=byKey.get(e.name);
  if(!a)return false;
  const {actor,name,cards,targets:chosen}=e,p=g.players[actor];
  if(!p || !allowed(g,p,a))throw Error("Expired action authority");
  for(let i=0;i<chosen.length;i++){
    if(!targets(g,p,a,chosen.slice(0,i)).some(t=>t.seat===chosen[i]))throw Error("Expired target");
  }
  const seats=targets(g,p,a,chosen).map(t=>t.seat);
  const menu=selectionState(a,materials(g,p,a),seats,cards,chosen);
  const options:Option[]=[];
  for(const card of menu.cards){
    const c=g.scenario.cards[card];
    options.push({label:pip(c)+" "+c.name,card,priority:cards.length>=a.cards.min?-1:1,
      steps:[{...e,cards:[...cards,card]}]});
  }
  for(const target of menu.targets){
    options.push({label:target===actor?"自己":publicName(g.players[target]),target,priority:target===actor?5:2,
      steps:[{...e,targets:[...chosen,target]}]});
  }
  if(menu.confirm)options.push({label:"发动"+name,priority:4,steps:commit(a,g,e)});
  options.push({label:"取消",priority:-2,steps:[]});
  // Only the actor can see the current cursor. Its preview never grants a
  // payment or exposes the effect program waiting behind confirmation.
  const selected=g.scenario.identity?.reviewed && (cards.length || chosen.length)
    ? {cards:cards.slice(),targets:chosen.slice()} : undefined;
  pick(g,actor,name+(cards.length?" · 已选 "+cards.length+" 张":""),options,selected);
  return true;
}
