import type {Game} from "../model.ts";
import {lose} from "../damage.ts";
import {distance,seatOrder} from "../rules.ts";
import {allowed,canTake} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {detach,emit} from "../zones.ts";
import {discard} from "../movement.ts";
import {forbidden} from "./filters.ts";
import {drawN} from "./jobs.ts";
import {has} from "./loadout.ts";

export const spCaoRen={versionKey:"msgs-3833-classic",skillIds:["sk-3845","sk-3848"],
  name:"SP曹仁",skills:["伪溃","励战"],gender:"男",faction:"魏",hp:4} as const;
type Request={actor:number;revision:number;seq:number;skillId:string};
type FeintGame=Game & {feint3833?:{actor:number;target:number;turn:number;depth:number}};
const used="msgs-3833-classic/sk-3845",rallied="msgs-3833-classic/sk-3848";
const closeTo=(actor:number,target:number,turn:number)=>used+"/"+actor+"/"+target+"/"+turn;

function current(g:Game,d:Request,index:0|1){
  const p=g.players[d.actor];
  return !!g.scenario.identity && !g.contest && g.result===null && !g.draft &&
    g.turn.seat===d.actor && d.seq===g.sequence && d.revision===g.revision &&
    d.skillId===spCaoRen.skillIds[index] && p?.life==="alive" && !!p.general &&
    "versionKey" in p.general && p.general.versionKey===spCaoRen.versionKey && has(p,spCaoRen.skills[index]);
}
function announce(g:Game,actor:number,index:0|1,branchId:string){
  const origin={versionKey:spCaoRen.versionKey,skillId:spCaoRen.skillIds[index],sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:spCaoRen.skills[index],...{origin}});
}

// Dispatcher hook on entry to each play phase, including additional ones.
// Reset only the phase limit. Distance survives until the turn changes.
export function resetFeintPhase(g:Game){
  const frame=g.stack.at(-1);
  if(frame?.kind==="phaseBody" && frame.phase==="play")g.turn.flags=g.turn.flags.filter(f=>f!==used);
}
export function feintDistance(g:Game,from:number,to:number){
  const ordinary=distance(g,from,to);
  return ordinary>0 && Number.isFinite(ordinary) && g.turn.flags.includes(closeTo(from,to,g.turn.number))?1:ordinary;
}

// Cancel before paying. After payment the hand decision is compulsory.
export function beginFeint(g:FeintGame,d:Request,target:number|null){
  const actor=d.actor;
  if(!current(g,d,0) || g.turn.phase!=="play" || g.prompt?.kind!=="play" ||
    g.prompt.actor!==actor || g.turn.flags.includes(used) || g.feint3833)return false;
  if(target===null)return true;
  const t=g.players[target];
  if(actor===target || t?.life!=="alive" || !t.hand.length)return false;
  g.prompt=null;
  g.turn.flags.push(used);
  g.stack.push({kind:"resume"});
  g.feint3833={actor,target,turn:g.turn.number,depth:g.stack.length};
  lose(g,{kind:"loseHp",target:actor,amount:1});
  return true;
}

// The trusted dispatcher pauses before the matching resume, after rescue,
// death and HP-loss subscriptions. Never serialize hand IDs into the event.
function ready(g:FeintGame){
  const w=g.feint3833;
  return w && w.turn===g.turn.number && w.actor===g.turn.seat && g.turn.phase==="play" &&
    g.stack.length===w.depth && g.stack.at(-1)?.kind==="resume" && !g.prompt?w:undefined;
}
export function feintHand(g:FeintGame,viewer:number){
  const w=ready(g);
  if(!w || viewer!==w.actor || g.result!==null || g.players[w.actor].life!=="alive" ||
    g.players[w.target].life!=="alive")return [];
  return g.players[w.target].hand.slice();
}
export function finishFeint(g:FeintGame,d:Request,choice?:number){
  const w=ready(g);
  if(!w || d.actor!==w.actor || d.skillId!==spCaoRen.skillIds[0] || d.seq!==g.sequence ||
    d.revision!==g.revision)return false;
  const {actor,target}=w,t=g.players[target],cards=feintHand(g,actor);
  if(!cards.length){
    delete g.feint3833;
    return true;
  }
  const slash=cards.some(id=>g.scenario.cards[id].name==="闪");
  const payable=cards.filter(id=>canTake(g,actor,target,false,id));
  if(slash || !payable.length){
    if(choice!==undefined)return false;
  }else if(choice===undefined || !payable.includes(choice))return false;
  delete g.feint3833;
  if(slash){
    const card=g.scenario.cards.findIndex(c=>c.name==="杀"),face=g.scenario.cards[card];
    g.turn.flags.push(closeTo(actor,target,g.turn.number));
    if(card>=0 && allowed(g,actor,"@canUse",face) && !forbidden(g,g.players[actor],t,face,[])){
      announce(g,actor,0,"slash");
      commit(g,{actor,target,card,as:"杀",materials:[]},false);
    }
  }else if(choice!==undefined){
    announce(g,actor,0,"discard");
    discard(g,choice,detach(g,t,choice));
    emit(g,{type:"discard",actor:target,card:choice});
  }
  return true;
}

// The end-phase body is the final frame after the phase subscriptions;
// do not consume it here, since wine expiry remains the engine's job.
export function rally(g:Game,d:Request,targets:readonly number[]){
  const frame=g.stack.at(-1);
  if(!current(g,d,1) || g.prompt || g.turn.phase!=="end" || g.turn.skipped.includes("end") ||
    frame?.kind!=="phaseBody" || frame.phase!=="end" || g.turn.flags.includes(rallied) ||
    new Set(targets).size!==targets.length || targets.some(i=>{
      const p=g.players[i];
      return p?.life!=="alive" || p.hp>=p.maxHp;
    }))return false;
  g.turn.flags.push(rallied);
  if(targets.length){
    announce(g,d.actor,1,"base");
    for(const seat of seatOrder(g,d.actor).reverse())if(targets.includes(seat))g.stack.push(drawN(seat,1));
  }
  return true;
}
