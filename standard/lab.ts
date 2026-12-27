/** Headless skill bench. Explicit seats and the same 162 physical cards,
 * never an additional portrait, lobby selection or network mode. */
import { basePack,roster,trials } from "../engine/generated.ts";
import type { General,Scenario } from "../engine/cards.ts";
import { pack } from "./pack.ts";
import { sealScenario, definePack, actOn, sequence, askOwner } from "../engine/ruleset/pack.ts";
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
const rulePack=JSON.stringify({version:1,rules:[...basePack.rules,...additions.rules],
  labels:[...basePack.labels,...additions.labels]});

// Existing data-driven skills also need the selected ability, never
// a second identity or every power of the borrowed character.
const transferable:Record<number,string>={1:"闭月",2:"集智",3:"连营",4:"枭姬",6:"英姿",7:"英姿",8:"马术",
  101:"义从",102:"义从",103:"急援"};
const original:Rule[]=[...basePack.rules,...additions.rules];
const copies=copySubscriptions(original,200,{general:{name:"左慈"}},transferable);
const maskedPack=JSON.stringify({version:1,rules:[...original,...copies],labels:[
  ...basePack.labels,...additions.labels,...copies.map(r=>({id:r.id,title:transferable[r.id-200],description:""}))]});

// An original subscription follows the printed owner only while the skill
// is available. The borrower has a separate set of per-turn markers.
function seizurePack(masked:boolean) {
  const titles:Record<number,string>={...transferable,104:"马术"};
  const guarded=original.map((r):Rule=>titles[r.id]?{...r,requireAll:[...r.requireAll,
    {hasSkill:{who:"owner",name:titles[r.id]}}]}:r);
  const taken=copySubscriptions(original,400,{general:{name:"张辽·神"}},transferable);
  const book=JSON.parse(masked?maskedPack:rulePack);
  return JSON.stringify({version:1,rules:[...guarded,...masked?copies:[],...taken],labels:[
    ...book.labels,...taken.map(r=>({id:r.id,title:transferable[r.id-400],description:""}))]});
}
const seizedPack=seizurePack(false),bothPacks=seizurePack(true);

export function laboratory(list:readonly string[],options:{teams?:readonly number[];captain?:number}={}):Scenario {
  if(list.length<2 || list.length>10 || new Set(list).size!==list.length ||
      (options.teams && options.teams.length!==list.length) ||
      (options.captain!==undefined && !Object.hasOwn(list,options.captain)))throw Error("Invalid lab formation");
  const seats=list.map((name,i)=>{
    const general=names.get(name);
    if(!general)throw Error("Unknown binding "+name);
    return {team:options.teams?.[i]??i,general,maxHp:general.hp};
  });
  const masked=list.includes("左慈"),raid=list.includes("张辽·神");
  return sealScenario({id:"skill-bench-1",seats,training:{captain:options.captain??null},
    cards:pack,initialHand:4,drawCount:2,attackLimit:1,baseRange:1,
    rulePack:raid?(masked?bothPacks:seizedPack):(masked?maskedPack:rulePack)});
}
