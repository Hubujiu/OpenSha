import {compiledQueries} from "../skill-dsl/installed.ts";
export {compiledQueries};
import {matchesQuery} from "../skill-dsl/queries.ts";
import type {CompiledQuery,QueryPoint,QueryFacts} from "../skill-dsl/queries.ts";
import type {Card,Suit} from "../cards.ts";
import type {Player} from "../model.ts";
import {has} from "../abilities/loadout.ts";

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
// The fan changes an ordinary attack after its material has been paid.
// A forced attack is a use. An answer to a duel is only a response.
export function fanConversion(weapon:string|undefined, face:string, converted:boolean,
    window:{reviewed?:boolean;using:boolean;spent:boolean}){
  if(weapon!=="朱雀羽扇")return false;
  if(!window.reviewed)return face==="杀";
  return window.using && !window.spent && (face==="杀" || converted);
}
// Direct Slash only. Old recordings sampled the hand before evasion.
// Reviewed games sample it once when damage begins, after all responses.
export function gudingBonus(weapon:string|undefined, hand:number, reviewed:boolean|undefined,
    point:"attack"|"hit") {
  return Number(weapon==="古锭刀" && hand===0 && point===(reviewed?"hit":"attack"));
}
export function prohibits(owner:SkillOwner,face:string,shape:QueryFacts["shape"],hand:number) {
  return querySkills(owner,"prohibit",{face,shape,hand:hand===0?"empty":"nonempty"}).length>0;
}
export function unboundedRange(owner:SkillOwner,face:string,trick:boolean) {
  return querySkills(owner,"unlimitedRange",{face,shape:trick?"trick":"other"}).length>0;
}
export function responseRule(owner:SkillOwner,request:"duel"|"evade"){
  let rule:CompiledQuery|undefined;
  for(const row of querySkills(owner,"responseCount",{request})){
    if(Number(row.value)>Number(rule?.value??1))rule=row;
  }
  return rule;
}
export function responseCount(owner:SkillOwner,request:"duel"|"evade"){
  return Number(responseRule(owner,request)?.value??1);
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
