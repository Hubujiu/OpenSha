/** Headless skill bench. Explicit seats and the same 162 physical cards,
 * never an additional portrait, lobby selection or network mode. */
import { basePack,roster,trials } from "../engine/generated.ts";
import type { General,Scenario } from "../engine/cards.ts";
import { pack } from "./pack.ts";
import { sealScenario, definePack, actOn, sequence, askOwner } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { probes } from "./probes.ts";

export const standardActors:readonly General[]=[...roster,...trials];
export const actors:readonly General[]=[...standardActors,...probes];
const names=new Map(actors.map(h=>[h.name,h]));
const extra:Definition[]=[
  {id:101,title:"义从",bindTo:{general:{name:"公孙瓒"}},point:"@distance",
    requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:-1}}},
  {id:102,title:"义从",bindTo:{general:{name:"公孙瓒"}},point:"@distance",
    requireAll:[{isTarget:{who:"owner"}},{hpAtMost:{who:"owner",n:2}}],replace:{add:{n:1}}},
  {id:104,title:"马术",bindTo:{general:{name:"庞德"}},point:"@distance",
    requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:-1}}},
  {id:103,title:"急援",bindTo:{general:{name:"伊籍"}},point:"濒死",
    body:askOwner(sequence(actOn("announce"),actOn({draw:{who:"actor",n:1}})))},
];
const additions=JSON.parse(definePack(extra));
const rulePack=JSON.stringify({version:1,rules:[...basePack.rules,...additions.rules],
  labels:[...basePack.labels,...additions.labels]});

export function laboratory(list:readonly string[],options:{teams?:readonly number[];captain?:number}={}):Scenario {
  if(list.length<2 || list.length>10 || new Set(list).size!==list.length ||
      (options.teams && options.teams.length!==list.length) ||
      (options.captain!==undefined && !Object.hasOwn(list,options.captain)))throw Error("Invalid lab formation");
  const seats=list.map((name,i)=>{
    const general=names.get(name);
    if(!general)throw Error("Unknown binding "+name);
    return {team:options.teams?.[i]??i,general,maxHp:general.hp};
  });
  return sealScenario({id:"skill-bench-1",seats,training:{captain:options.captain??null},
    cards:pack,initialHand:4,drawCount:2,attackLimit:1,baseRange:1,rulePack});
}
