import {skillQueries} from "../../content/skill-queries.ts";
import {compileQueries,matchesQuery} from "../skill-dsl/queries.ts";
import type {CompiledQuery,QueryPoint,QueryFacts} from "../skill-dsl/queries.ts";
import type {Card,Suit} from "../cards.ts";
import type {Player} from "../model.ts";
import {has} from "../abilities/loadout.ts";

export const compiledQueries=compileQueries(skillQueries);
const groups=new Map<QueryPoint,CompiledQuery[]>();
for(const row of compiledQueries){
  const group=groups.get(row.point);
  if(group)group.push(row);else groups.set(row.point,[row]);
}

export type SkillOwner=Player|readonly string[];
function active(owner:SkillOwner,key:string){
  return "seat" in owner ? has(owner,key) : owner.includes(key);
}

/** Query only the skill authority of this bearer. A display label or a
 * portable caption alone cannot grant payment or targeting authority. */
export function querySkills(owner:SkillOwner,point:QueryPoint,facts:QueryFacts):CompiledQuery[] {
  const rows=groups.get(point);
  if(!rows)return [];
  return rows.filter(row=>active(owner,row.key)&&matchesQuery(row,facts));
}

const color=(suit:Suit)=>suit==="♥"||suit==="♦"?"red":"black";
export function materialFacts(zone:"hand"|"storage"|"equipment",face:string,attack:boolean,
    suit:Suit,printed:Suit,own:boolean,rescue:boolean):QueryFacts {
  return {zone,face,shape:attack?"attack":"other",suit,color:color(suit),printedColor:color(printed),
    turn:own?"own":"other",window:rescue?"rescue":"other"};
}
export function viewAs(p:Player,id:number,card:Card,physical:Card,own:boolean,rescue:boolean){
  const zone=p.hand.includes(id)?"hand":p.storage.includes(id)?"storage":
    Object.values(p.equipment).includes(id)?"equipment":null;
  if(zone===null)return [];
  return querySkills(p,"viewAs",materialFacts(zone,card.name,card.effect.kind==="attack"&&card.effect.aim==="other",
    card.suit,physical.suit,own,rescue));
}
export function prohibits(owner:SkillOwner,face:string,shape:QueryFacts["shape"],hand:number) {
  return querySkills(owner,"prohibit",{face,shape,hand:hand===0?"empty":"nonempty"}).length>0;
}
export function unboundedRange(owner:SkillOwner,face:string,trick:boolean) {
  return querySkills(owner,"unlimitedRange",{face,shape:trick?"trick":"other"}).length>0;
}
export function responseCount(owner:SkillOwner,request:"duel"|"evade"){
  let count=1;
  for(const row of querySkills(owner,"responseCount",{request}))count=Math.max(count,Number(row.value));
  return count;
}
export function recoveryBonus(p:Player,source:Player,lord:boolean){
  const faction=source.concealed?"hidden":source.general?.faction??"hidden";
  const answers=querySkills(p,"recoveryBonus",{lord:lord?"yes":"no",other:p===source?"no":"yes",faction});
  return answers.reduce((n,row)=>n+Number(row.value),0);
}

export function skipPhase(owner:SkillOwner,flags:readonly string[],phase:"discard"){
  const attacked=flags.includes("usedAttack")?"yes":"no";
  return querySkills(owner,"skipPhase",{phase,attacked})[0];
}
export function recruitment(owner:SkillOwner,lord:boolean,need:"evade"|"slash"|"playSlash"){
  return querySkills(owner,"recruit",{lord:lord?"yes":"no",need})[0];
}

export function retrial(owner:SkillOwner,zone:"hand"|"equipment",black:boolean){
  return querySkills(owner,"retrial",{zone,color:black?"black":"red"})[0];
}
