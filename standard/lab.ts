/** Headless skill bench. Explicit seats and the same 162 physical cards,
 * never an additional portrait, lobby selection or network mode. */
import { roster,trials } from "../engine/generated.ts";
import type { General,Scenario } from "../engine/cards.ts";
import { pack } from "./pack.ts";
import { sealScenario, definePack, actOn, sequence, askOwner, loadGeneralPack } from "../engine/ruleset/pack.ts";
import { copySubscriptions } from "../engine/ruleset/copy.ts";
import type { Rule } from "../engine/ruleset/language.ts";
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
  {id:105,title:"飞影",bindTo:{skill:{name:"飞影"}},point:"@distance",
    requireAll:[{isTarget:{who:"owner"}}],replace:{add:{n:1}}},
  {id:104,title:"马术",bindTo:{general:{name:"庞德"}},point:"@distance",
    requireAll:[{isActor:{who:"owner"}}],replace:{add:{n:-1}}},
  {id:103,title:"急援",bindTo:{general:{name:"伊籍"}},point:"濒死",
    body:askOwner(sequence(actOn("announce"),actOn({draw:{who:"actor",n:1}})))},
];
const additions=JSON.parse(definePack(extra));
// Existing data-driven skills also need the selected ability, never
// a second identity or every power of the borrowed character.
const transferable:Record<number,string>={1:"闭月",2:"集智",3:"连营",4:"枭姬",6:"英姿",7:"英姿",8:"马术",
  101:"义从",102:"义从",103:"急援"};
const basePack=loadGeneralPack();
const original:Rule[]=[...basePack.rules,...additions.rules];
// A named subscription still requires the ability under 夺锐 or enhanced
// 完杀. Keep the original pack bytes for tables without either general.
const titles:Record<number,string>={...transferable,104:"马术"};
const guarded=original.map((r):Rule=>titles[r.id]?{...r,requireAll:[...r.requireAll,
  {hasSkill:{who:"owner",name:titles[r.id]}}]}:r);
function buildPack(masked:boolean,restricted:boolean,raid:boolean) {
  const rules=[...(restricted?guarded:original)],labels=[...basePack.labels,...additions.labels];
  function add(offset:number,name:string) {
    const copies=copySubscriptions(original,offset,{general:{name}},transferable);
    rules.push(...copies);
    labels.push(...copies.map(r=>({id:r.id,title:transferable[r.id-offset],description:""})));
  }
  if(masked)add(200,"左慈");
  if(raid)add(400,"张辽·神");
  return JSON.stringify({version:1,rules,labels});
}
const rulePacks=[false,true].map(masked=>[
  buildPack(masked,false,false),buildPack(masked,true,false),buildPack(masked,true,true),
]);

export function laboratory(list:readonly string[],options:{teams?:readonly number[];captain?:number}={}):Scenario {
  if(list.length<2 || list.length>10 || new Set(list).size!==list.length ||
      (options.teams && options.teams.length!==list.length) ||
      (options.captain!==undefined && !Object.hasOwn(list,options.captain)))throw Error("Invalid lab formation");
  const seats=list.map((name,i)=>{
    const general=names.get(name);
    if(!general)throw Error("Unknown binding "+name);
    return {team:options.teams?.[i]??i,general,maxHp:general.hp};
  });
  const packs=rulePacks[Number(list.includes("左慈"))];
  return sealScenario({id:"skill-bench-1",seats,training:{captain:options.captain??null},
    cards:pack,initialHand:4,drawCount:2,attackLimit:1,baseRange:1,
    rulePack:packs[list.includes("张辽·神")?2:list.includes("司马懿·神")?1:0]});
}
