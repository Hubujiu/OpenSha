import type {Card} from "../cards.ts";
import {heal} from "../damage.ts";
import type {Game,Use} from "../model.ts";
import {canDuel} from "../rules.ts";
import {allowed} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {draw} from "../zones.ts";
import {eligible,spendOnce,spent} from "./filters.ts";
import {announce} from "./jobs.ts";
import {cost,payment} from "./payment.ts";

export const yuanGaoShun={versionKey:"msgs-16607-classic",skillIds:["sk-16608","sk-16657"]} as const;
type Binding={versionKey:string;actor:number};
type Choice={kind:"duel";target:number}|{kind:"recover"};
export type DecisionPhase=Binding & {
  turn:number;used:Choice["kind"][];
  pending?:{choice:Choice;depth:number;step:"effect"|"discard"};
};
export function decisionPhase(g:Game,b:Binding):DecisionPhase{
  return {...b,turn:g.turn.number,used:[]};
}
function current(g:Game,s:DecisionPhase){
  const p=g.players[s.actor];
  return s.versionKey===yuanGaoShun.versionKey && !g.result && s.turn===g.turn.number &&
    g.turn.seat===s.actor && g.turn.phase==="play" && p?.life==="alive" && !p.concealed;
}
function ready(g:Game,s:DecisionPhase,seq:number){
  return current(g,s) && !s.pending && g.sequence===seq && g.prompt?.kind==="play" &&
    g.prompt.actor===s.actor;
}

// The limited payment doubles as the permanent global rule marker. No new
// field is needed in a legacy Player. Binding comes from the trusted roster.
export function rouse(g:Game,s:DecisionPhase,seq:number,accept:boolean){
  if(!accept || !ready(g,s,seq) || spent(g.players[s.actor],"激刃"))return false;
  spendOnce(g.players[s.actor],"激刃");
  announce(g,s.actor,"激刃");
  return true;
}
export function edgeTarget(g:Game,b:Binding,user:number,target:number,face:Card){
  if(user!==target || b.versionKey!==yuanGaoShun.versionKey || !g.players[b.actor] ||
    !spent(g.players[b.actor],"激刃"))return true;
  return face.effect.kind==="equipment" && face.effect.slot==="weapon";
}

export function damageFace(card:Card){
  const e=card.effect;
  return e.kind==="attack" || e.kind==="challenge" || e.kind==="fireAttack" ||
    e.kind==="invasion" || (e.kind==="delay" && e.then.kind==="damage");
}
function duel(g:Game,actor:number,target:number):Use|undefined{
  const card=g.scenario.cards.findIndex(c=>c.effect.kind==="challenge" && c.name==="决斗");
  const u:Use={actor,target,card,as:"决斗",materials:[]};
  if(card>=0 && target!==actor && g.players[target] && canDuel(g.players[target]) &&
    allowed(g,actor,"@canUse",g.scenario.cards[card]) && eligible(g,u,g.scenario.cards[card],target))return u;
}

// Validate the public target before drawing. The actor cannot inspect the draw
// and then retract the choice. Each branch has an independent phase budget.
export function decideStop(g:Game,s:DecisionPhase,seq:number,choice:Choice|null){
  if(!choice || !ready(g,s,seq) || s.used.includes(choice.kind))return false;
  if(choice.kind==="duel" ? !duel(g,s.actor,choice.target) : choice.kind!=="recover")return false;
  s.used.push(choice.kind);
  s.pending={choice:{...choice},depth:g.stack.length,step:"effect"};
  g.prompt=null;
  announce(g,s.actor,"决止");
  draw(g,g.players[s.actor],1);
  return true;
}

// Internal continuation only. Resume at the saved depth after all draw and
// duel/heal windows close; recompute the hand after responses, not before.
export function resumeStop(g:Game,s:DecisionPhase){
  const q=s.pending;
  if(!q || !current(g,s) || g.prompt || g.stack.length!==q.depth)return;
  const p=g.players[s.actor];
  if(q.step==="effect"){
    q.step="discard";
    if(q.choice.kind==="recover")heal(g,p,1);
    else{
      const use=duel(g,s.actor,q.choice.target);
      if(use)commit(g,use,false);
    }
    return q.choice.kind;
  }
  delete s.pending;
  const damage=q.choice.kind==="recover";
  const ids=p.hand.filter(id=>damageFace(g.scenario.cards[id])===damage);
  if(ids.length)payment(g,cost(s.actor,"决止",ids));
  return "discard";
}
