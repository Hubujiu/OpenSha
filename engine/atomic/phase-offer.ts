import {phases} from "../model.ts";
import type {Game,Phase,Option} from "../model.ts";
import type {Frame,Command} from "../kernel.ts";
import type {CompiledQuery} from "../skill-dsl/queries.ts";
import {skipPhase} from "./queries.ts";
import {atom} from "./commands.ts";
import {visible} from "../intent.ts";
import {sameData} from "../same-data.ts";

const discard=phases.indexOf("discard");

function choices(actor:number,query:CompiledQuery,phase:Phase):Option[]{
  const step={kind:"phase",phase,checked:true,query:query.id} as const;
  return [
    {label:"跳过弃牌",priority:2,steps:[atom.announce(actor,query.key),{kind:"skip",phase},step]},
    {label:"弃牌",steps:[{...step}]},
  ];
}
export function offerSkip(g:Game,query:CompiledQuery){
  const actor=g.turn.seat;
  if(g.prompt||query.point!=="skipPhase")throw Error("Invalid phase query");
  g.prompt={kind:"pick",actor,title:query.key,options:choices(actor,query,"discard")};
}

// Observe the actual phase boundary, after all selected steps have run.
// A replay may otherwise conflate the two branches when there is no debt.
export function recordPhase(g:Game,phase:Phase,checked:boolean,program:number){
  const actor=g.turn.seat;
  if(!checked||phase!=="discard"||g.phaseAnswer||g.players[actor]?.life!=="alive"||
     skipPhase(g.players[actor],g.turn.flags,phase)?.id!==program)throw Error("Expired phase query");
  g.phaseAnswer=[program,phases.indexOf(phase),actor,Number(!g.turn.skipped.includes(phase))];
}

export function phaseWindow(g:Game):{request:number[];answer:number[]}{
  const q=g.prompt,answer=g.phaseAnswer?.slice()??[];
  if(q?.kind!=="pick"||!q.options.some(o=>o.steps.some(e=>e.kind==="phase"&&
     (e.query!==undefined||g.scenario.identity&&e.phase==="discard"&&e.checked))))return {request:[],answer};
  const actor=g.turn.seat,a=skipPhase(g.players[actor],g.turn.flags,"discard");
  if(!a||actor!==q.actor||g.turn.phase!=="play"||g.turn.skipped.includes("discard")||
    q.options.length!==2||!choices(actor,a,"discard").every(({steps},i)=>{
      const o=q.options[i];
      return o.card===undefined&&o.target===undefined&&sameData(o.steps,steps);
    }))throw Error("Invalid phase query menu");
  return {request:[a.id,discard],answer};
}

export function phaseRequest(s:Frame){
  const p=s.people[s.actor];
  const query=p&&skipPhase(visible(s,p,s.actor),s.flags,"discard");
  return query?[query.id,discard]:[];
}
export const asking=(s:Frame)=>s.phaseWindow.request.length>0;
export function phaseAnswer(s:Frame,c:Command){
  return asking(s)?[...s.phaseWindow.request,s.actor,c.choice]:[];
}
export function phaseStep(s:Frame,t:Frame,c:Command){
  return Array.isArray(t.phaseWindow?.request)&&sameData(t.phaseWindow.answer,phaseAnswer(s,c))&&
    (!asking(s)||c.kind===0&&c.actor===s.actor&&c.choice<2)&&
    (!asking(t)||s.turn<t.turn||s.phase<3||c.kind===4&&sameData(t.phaseWindow.request,phaseRequest(s)));
}
