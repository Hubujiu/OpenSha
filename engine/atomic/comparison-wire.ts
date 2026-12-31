import {challengeById,randomCost,prevention} from "../skill-dsl/challenge-book.ts";
import type {Game,Effect} from "../model.ts";
import type {Frame} from "../kernel.ts";

// Historic channel numbers and prompt names are a serialization detail.
// The runtime keeps one program-bound transaction with a private first card.
type Slot=1|2;
const tags={
  1:{target:"compareTarget",owner:"compareOwner",peer:"comparePeer"},
  2:{target:"compareTarget2",owner:"compareOwner2",peer:"comparePeer2"},
} as const;
const channel=(id:number)=>challengeById(id)?.compare?.channel;
function projectSlot(g:Game,first:Effect|undefined,slot:Slot){
  const q=g.prompt,j=g.comparison;
  const current=first?.kind==="challenge"&&channel(first.id)===slot&&first.stage!=="choose"?first:undefined;
  const pending=j?.pending&&channel(j.pending.id)===slot?j.pending:undefined;
  const outcome=j?.outcome&&channel(j.outcome.id)===slot?j.outcome:undefined;
  const stage=current?.stage;
  if(q?.kind==="pick"&&current){
    const {actor,id,turn}=current;
    if(actor!==g.turn.seat||turn!==g.turn.number||q.options.some((o,i)=>{
      if(stage==="target"&&i===q.options.length-1)return o.steps.length!==0;
      const e=o.steps[0];
      if(o.steps.length!==1||e?.kind!=="challenge"||e.id!==id||e.turn!==turn||e.actor!==actor||e.stage!==stage)return true;
      if(e.stage==="target")return e.target!==o.target||e.price!==0||e.card!==undefined;
      return !pending||pending.owner!==actor||pending.target!==e.target||
        e.first!==pending.first||e.card!==o.card;
    }))throw Error("Invalid private comparison menu");
  }
  return {
    tag:stage?tags[slot][stage]:"",
    targets:stage==="target"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>o.target!):[],
    cards:(stage==="owner"||stage==="peer")&&q?.kind==="pick"?q.options.map(o=>o.card!):[],
    pending:pending?[{owner:pending.owner,target:pending.target,first:(pending.first??-1)+1}]:[],
    results:outcome?[{owner:outcome.owner,target:outcome.target,cards:outcome.cards,ranks:outcome.ranks,
      winner:(outcome.winner??-1)+1,loser:(outcome.loser??-1)+1}]:[],
    rng:current&&stage==="peer"&&randomCost(challengeById(current.id)!)?g.rng:0,
  };
}
export function comparisonWire(g:Game,first:Effect|undefined){
  const a=projectSlot(g,first,1),b=projectSlot(g,first,2),j=g.comparison;
  if((j?.pending&&!a.pending.length&&!b.pending.length)||(j?.outcome&&!a.results.length&&!b.results.length)||
      j?.wards?.some(w=>{
        const plan=challengeById(w.id);
        return !plan||!prevention(plan)||plan.versionKey!==g.players[w.owner]?.general?.versionKey||
          w.owner===w.source||!g.players[w.source]||!w.opened||w.opened>g.turn.number;
      }))
    throw Error("Unknown comparison evidence");
  return {
    tag:a.tag||b.tag,
    first:{compareTargets:a.targets,compareCards:a.cards,comparePending:a.pending,compareResults:a.results},
    second:{comparison2Targets:b.targets,comparison2Cards:b.cards,comparison2Pending:b.pending,comparison2Results:b.results,
      sourceWards:j?.wards?.map(({owner,source,opened})=>({owner,source,opened}))??[],
      prevented:j?.prevented??[],expiredWards:j?.expired??[]},
    random:{sampledDiscards:j?.discard?[j.discard]:[],comparisonSeed:b.rng},
  };
}

export function comparisonView({pilot:p}:Frame,slot:Slot){
  const names=tags[slot];
  const stage=p.tag===names.target?"target":p.tag===names.owner?"owner":p.tag===names.peer?"peer":"";
  return slot===1?
    {stage,targets:p.compareTargets,cards:p.compareCards,pending:p.comparePending,results:p.compareResults,rng:0}:
    {stage,targets:p.comparison2Targets,cards:p.comparison2Cards,pending:p.comparison2Pending,results:p.comparison2Results,rng:p.comparisonSeed};
}
export const effectsView=({pilot:p}:Frame)=>({
  wards:p.sourceWards,prevented:p.prevented,expired:p.expiredWards,discard:p.sampledDiscards,
});
