import {accountOwner,parityAction} from "./training.ts";
import type { Action,Game } from "../model.ts";
import { gear,stored,trash } from "../movement.ts";
import { has,seatOrder } from "../rules.ts";
import { spent } from "./filters.ts";

const same=(xs:readonly number[],ys:readonly number[])=>xs.length===ys.length && xs.every((x,i)=>x===ys[i]);

/** Reconstruct the decision from the option, without interpreting captions.
 * Selecting a partial line is still cost free. */
function authorized(g:Game,t:Game,a:Action){
  const d=t.stratagem;
  const step=a.type==="choose" && g.prompt?.kind==="pick"?
    g.prompt.options[a.index].steps.find(e=>e.kind==="strategy"):undefined;
  const p=g.players[a.actor],marks=p.strategy??0;
  if(!step)return !d;
  const is=(kind:NonNullable<Game["stratagem"]>["kind"],targets:readonly number[])=>
    d?.kind===kind && d.actor===p.seat && g.turn.seat===p.seat && g.turn.phase==="play" &&
    p.life==="alive" && same(targets,d.targets);
  const live=seatOrder(g,a.actor).filter(i=>g.players[i].life==="alive");
  switch(step.name){
    case "首击":return has(p,"摧克") && live.includes(step.target) &&
      is(parityAction(marks).wire,[step.target]);
    case "齐攻":return has(p,"摧克") && marks>7 && live.length>1 && is("齐攻",live.filter(i=>i!==a.actor));
    case "绽火":case "列阵":{
      const linked=live.filter(i=>g.players[i].linked);
      const selected=linked.filter(i=>step.chosen.includes(i));
      return has(p,"绽火") && !spent(p,"绽火") && selected.length>0 && selected.length<=marks &&
        selected.length===step.chosen.length && (step.name==="列阵" || selected.length===marks ||
          selected.length===linked.length?is("绽火",selected):!d);
    }
    case "点火":return g.fireline?.actor===p.seat && g.fireline.next===g.fireline.targets.length &&
      g.fireline.targets.includes(step.target) && live.includes(step.target) && is("点火",[step.target]);
    default:return !d;
  }
}

// The prefix records when each seat lost its entire equipment zone.
// Cargo goes to waste before its treasure. Reactions may interrupt
// between two seats, so do not count cards at the end of the step.
function stripped(g:Game,t:Game){
  const d=t.stratagem,b=d?.kind==="绽火"?{actor:d.actor,targets:d.targets,next:0}:g.fireline;
  const offsets=t.disarms??[];
  if(!b)return !t.fireline && !offsets.length;
  if(d?.kind==="绽火" && offsets[0]!==0)return false;
  let next=b.next,end=0;
  for(const k of offsets){
    const i=b.targets[next++],p=g.players[i];
    if(!p || !Number.isSafeInteger(k) || k<end || k>t.transfers.length)return false;
    const inside=(zone:number)=>zone===gear(i) || zone===stored(i);
    let n=Object.keys(p.equipment).length+p.storage.length;
    for(let j=0;j<k;j++){
      const m=t.transfers[j];
      n+=Number(inside(m.dst))-Number(inside(m.src));
    }
    end=k+n;
    if(end>t.transfers.length || t.transfers.slice(k,end).some(m=>!inside(m.src) || m.dst!==trash))return false;
  }
  if(d?.kind==="点火")return !t.fireline;
  if(!t.fireline)return next===b.targets.length &&
    (t.players[b.actor].life==="dead" || b.targets.every(i=>t.players[i].life==="dead"));
  return b.actor===t.fireline.actor && next===t.fireline.next && same(b.targets,t.fireline.targets);
}

export function strategyValid(g:Game,t:Game,a:Action){
  if(!authorized(g,t,a) || !stripped(g,t))return false;
  const d=t.stratagem;
  for(const [i,p] of g.players.entries()){
    const q=t.players[i],before=p.strategy??0,after=q.strategy??0;
    if(!Number.isSafeInteger(after) || after<0)return false;
    if(!accountOwner(g,p,"flame")){
      if(before || after)return false;
      continue;
    }
    const burned=d?.kind==="绽火" && d.actor===i;
    if((!spent(p,"绽火") && spent(q,"绽火"))!==burned)return false;
    if(q.silenced || q.life==="dead"){
      if(after)return false;
      continue;
    }
    const base=burned || d?.kind==="齐攻" && d.actor===i?0:before;
    const earned=(t.settledHits??[]).reduce((n,h)=>n+h.amount*(Number(h.source===i)+Number(h.target===i)),0);
    // 缠怨 may switch on or off between two hits in the same step.
    if(after<base || after>base+earned || !p.resent && !q.resent && after!==base+earned)return false;
  }
  return true;
}
