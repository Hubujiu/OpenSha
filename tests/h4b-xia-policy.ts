import type {Game} from "../engine/model.ts";
import {chooseBotAction,perspective} from "../engine/index.ts";
import {xiaHero,xiaOptions} from "./h4b-xia-data.ts";
import {distance,attackRange} from "../engine/rules.ts";
export function xiaDecision(g:Game,mask:number,acceptRecover:boolean){
 const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor];
 const i=v.candidates.findIndex(h=>h.versionKey===xiaHero.versionKey);
 if(g.draft&&i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
 if(q.kind==="pick"&&q.title==="神速 · 选择跳过的阶段"){
   const opts=q.options.flatMap((o,i)=>{const e=o.steps[0];return e?.kind==="phaseCost"&&e.stage==="plan"?[{i,mask:e.mask}]:[]});
   const n=mask===0?q.options.length-1:(opts.find(o=>o.mask===mask)??opts.at(-1))!.i;
   return v.actions.find(a=>a.type==="choose"&&a.index===n)!;
 }
 if(q.kind==="pick"&&q.title==="神速 · 选择杀及目标"){
   const option=xiaOptions(g.phasePlan!.mask)[g.phasePlan!.cursor],face=option-1;
   const opts=q.options.flatMap((o,i)=>{
     const e=o.steps[0];if(e?.kind!=="phaseCost"||e.stage!=="attack")return [];
     const target=g.players[e.target],far=distance(g,p.seat,e.target)>attackRange(g,p);
     return [{i,score:(e.face===face?20:0)+(far?5:0)+(target.linked&&e.face!==0?4:0)-target.hp}];
   }).sort((a,b)=>b.score-a.score);
   return v.actions.find(a=>a.type==="choose"&&a.index===opts[0].i)!;
 }
 if(q.kind==="pick"&&q.title==="整辎 · 恢复体力并复原")
   return v.actions.find(a=>a.type==="choose"&&a.index===(acceptRecover?0:1))!;
 return chooseBotAction(v);
}
