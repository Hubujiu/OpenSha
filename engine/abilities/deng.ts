import type {Game,Option,Phase} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,owned,targetOption} from "./jobs.ts";
import {answerB,bindB,choicesB,pactB,revealB} from "./h108b.ts";
import {canTake} from "../ruleset/permissions.ts";
import {pilotMode} from "../contest/pilot.ts";

export const deng="msgs-2797-classic";
export type DengEffect={kind:"deng"} & (
  {stage:"pact";target:number;card:number|null} |
  {stage:"reveal";target:number} |
  {stage:"return"|"give";ids:number[]}
);
export function dengPhase(g:Game,phase:Phase){
  const actor=g.turn.seat,p=g.players[actor];
  if(!pilotMode(g,deng) || p.general?.versionKey!==deng ||
      phase!=="play" && phase!=="discard" || phase==="discard" && p.hand.length<2)return;
  if(!g.h108b && !bindB(g,actor,deng,g.scenario.id))throw Error("Deng binding");
  const opts:Option[]=[];
  for(const t of g.players){
    if(t===p || t.life!=="alive" || !owned(t).length)continue;
    const target=t.seat;
    if(phase==="discard")opts.push(targetOption(t,[{kind:"deng",stage:"reveal",target}]));
    else for(const card of [...(t.hand.length?[null]:[]),...Object.values(t.equipment)]){
      if(canTake(g,actor,target,true,card))opts.push(targetOption(t,[{kind:"deng",stage:"pact",target,card}],
        1,(t.general?.name??target+1)+" · "+(card===null?"手牌":label(g,card))));
    }
  }
  if(opts.length)pick(g,actor,phase==="play"?"急盟":"率言",[...opts,omit]);
}
export function dengStep(g:Game,e:DengEffect){
  const b=g.h108b!.binding;
  if(e.stage==="pact" && !pactB(g,b,b.owner,g.sequence,e))throw Error("Illegal pact");
  if(e.stage==="reveal" && !revealB(g,b,b.owner,g.sequence,e.target))throw Error("Illegal reveal");
  const pending=g.h108b!.pending;
  if(!pending)return;
  const q=choicesB(g,b,pending.actor);
  if(!q || q.kind!=="give" && q.kind!=="return")throw Error("Missing gift");
  const ids="ids" in e?e.ids:[];
  if(ids.length===q.count){
    if(!answerB(g,b,q.actor,q.seq,ids))throw Error("Invalid gift");
    return;
  }
  const stage=q.kind;
  pick(g,q.actor,(stage==="give"?"率言":"急盟")+" · 交给"+g.players[q.target].general?.name+
    " ("+(ids.length+1)+"/"+q.count+")",q.options.filter(i=>!ids.includes(i)).map(card=>({
    label:label(g,card),card,steps:[{kind:"deng",stage,ids:[...ids,card]}],
  })));
}
