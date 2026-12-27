import {natural,ownPhase,owns,skill} from "./context.ts";
import type {Window} from "./context.ts";
export const shensu=skill("msgs-14396-classic","sk-14402","神速");
export const zhengzi=skill("msgs-14396-classic","sk-14401","整辎");
export type Choice=1|2|3;
export type Phase="judge"|"draw"|"play"|"discard";
export type Slash="杀"|"火杀"|"雷杀";
const phases:Record<Choice,readonly Phase[]>={1:["judge","draw"],2:["draw","play"],3:["play","discard"]};
const valid=(c:number):c is Choice=>c===1||c===2||c===3;
export type Plan=Readonly<{owner:number;turn:number;choices:readonly Choice[];next:number;previous:number|null;skip:readonly Phase[];flip:boolean}>;
export function plan(w:Window,turn:number,choices:readonly number[]):Plan|null{
  if(!ownPhase(w,shensu,"start")||!natural(turn)||choices.some(c=>!valid(c))||
    new Set(choices).size!==choices.length)return null;
  const kinds=choices as readonly Choice[],skip=kinds.flatMap(c=>phases[c]);
  return {owner:w.owner,turn,choices:kinds.slice(),next:0,previous:null,skip:[...new Set(skip)],flip:new Set(skip).size!==skip.length};
}
export type Target=Readonly<{seat:number;alive:boolean;legal:readonly Slash[]}>;
export function slashChoices(w:Window,s:Plan,turn:number,targets:readonly Target[]){
  const c=s.choices[s.next];
  if(!ownPhase(w,shensu,"start")||w.owner!==s.owner||turn!==s.turn||c===undefined)return [];
  return targets.filter(t=>t.alive&&t.seat!==s.owner&&t.seat!==s.previous).flatMap(t=>
    t.legal.filter(k=>["杀","火杀","雷杀"].includes(k)).map(slash=>({target:t.seat,slash,unanswerable:c!==1,noDistance:true,counted:false})));
}
export function resolveSlash(w:Window,s:Plan,turn:number,targets:readonly Target[],target:number,slash:Slash){
  const choice=slashChoices(w,s,turn,targets).find(x=>x.target===target&&x.slash===slash);
  return choice?{choice,state:{...s,next:s.next+1,previous:target}}:null;
}
export type Damage=Readonly<{source:number|null;target:number;turn:number;revision:number;amount:number}>;
export type Credit=Readonly<{owner:number;turn:number;lastRevision:number;total:number}>;
export function record(s:Credit,revision:number,damage:readonly Damage[]){
  if(revision!==s.lastRevision+1||damage.some(d=>d.revision!==revision||!natural(d.amount)||d.amount===0))return null;
  return {...s,lastRevision:revision,total:s.total+damage.filter(d=>d.source===s.owner&&d.turn===s.turn).reduce((n,d)=>n+d.amount,0)};
}
export function restoreChoice(w:Window,s:Credit,turn:number,hp:number,accepted:boolean){
  return ownPhase(w,zhengzi,"end")&&owns(w,zhengzi)&&w.owner===s.owner&&turn===s.turn&&
    natural(hp)&&hp>0&&s.total>=hp&&accepted?{heal:1,faceUp:true,unlink:true}:null;
}
