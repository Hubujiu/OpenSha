import { aliases } from "../generated.ts";
import type { Game } from "../model.ts";
import type { Library, Query, View } from "./language.ts";
import { listens, modify, quota, snapshot, resolveQuery } from "./core.ts";

export type Face={name:string;family?:string};
type Payment={card:number;materials?:readonly number[]};
export type Entry="use"|"recast"|"respond"|"save";

export function decide(book:Library,view:View,point:Query,actor:number,target:number|null,face:Face,amount:number,lo:number,hi:number) {
  return modify(book,view,{point,actor,target,name:face.name,family:face.family??"",amount,card:null},lo,hi).result;
}

/** All slash faces share one usage pool. A caller supplies the finite
 * allowance and native equipment/training grant after removing its costs.
 * The boolean query may grant or revoke unlimited use; numeric rules then
 * narrow that allowance without conflating infinity with 65535. */
export function cardAllowance(book:Library,view:View,actor:number,face:Face,base:number,native=false) {
  const granted=decide(book,view,"@unlimitedUse",actor,null,face,+native,0,1)===1;
  const limit=quota(book,view,{point:"@cardUsable",actor,target:null,name:face.name,
    family:face.family??"",amount:base,card:null},granted).result;
  return {limit,granted};
}

/** One lazy public snapshot per menu. No private card IDs, state changes
 * or cached outcomes across revisions. A virtual face is subject to its
 * own gate in addition to the gate on each original card. */
export function permission(book:Library,actor:number,read:()=>View,physical:(id:number)=>Face) {
  let view:View|undefined;
  const pass=(point:Query,c:Face)=>!listens(book,point) ||
    decide(book,view??=read(),point,actor,null,{name:c.name,family:c.family},1,0,1)===1;
  return (kind:Entry,card:Face,cost:Payment)=>{
    if(listens(book,"@canPay")){
      const ids=cost.materials??[cost.card];
      for(const id of ids)if(!pass("@canPay",physical(id)))return false;
    }
    if(kind==="use")return pass("@canUse",card);
    if(kind==="recast")return pass("@canRecast",card);
    return pass("@canRespond",card) && (kind!=="save"||pass("@canSave",card)) &&
      (card.name!=="无懈可击" || pass("@canCounter",card));
  };
}
export function permissions(g:Game,actor:number){
  if(!hasPolicy(g.rules.rules))return;
  return permission(g.rules.rules,actor,()=>snapshot(g),id=>g.scenario.cards[id]);
}
export function hasPolicy(book:Library) {
  return listens(book,"@canUse") || listens(book,"@canPay") || listens(book,"@canRespond") ||
    listens(book,"@canSave") || listens(book,"@canCounter") || listens(book,"@canRecast");
}

/** Restrictions on a single owner's public ability or chosen face.
 * No hidden cards belonging to another player are inspected. */
export function allowed(g:Game,actor:number,point:"@canUse"|"@canGift"|"@canReplace",card:Face) {
  const book=g.rules.rules;
  return !listens(book,point) || !!decide(book,snapshot(g),point,actor,null,card,1,0,1);
}
export function canGift(g:Game,actor:number,id:number){
  return allowed(g,actor,"@canGift",g.scenario.cards[id]);
}
export function counterable(g:Game,actor:number,target:number|null,c:Face,judging=false) {
  const point=judging?"@counterableJudge":"@counterable";
  return !listens(g.rules.rules,point) || !!resolveQuery(g,{point,actor,target,name:c.name,
    family:c.family??"",amount:1,card:null},0,1);
}

export function aliasOf(book:Library,v:View,actor:number,card:Face):string {
  const index=decide(book,v,"@cardName",actor,null,card,0,0,aliases.length);
  return aliases[index-1]??card.name;
}
export function hasHandRules(book:Library){
  return listens(book,"@ignoredHand") || listens(book,"@discardable");
}
export function discardPlan(book:Library,v:View,actor:number,hand:readonly number[],base:number,read:(id:number)=>Face,
  ignored?:(id:number)=>boolean,protectedCard?:(id:number)=>boolean) {
  const choices:number[]=[];
  let exempt=0;
  for(const id of hand){
    const c=read(id);
    if(ignored?.(id)||decide(book,v,"@ignoredHand",actor,null,c,0,0,1))exempt++;
    else if(!protectedCard?.(id)&&decide(book,v,"@discardable",actor,null,c,1,0,1))choices.push(id);
  }
  return {choices,allowance:Math.max(base+exempt,hand.length-choices.length)};
}

export function rangeModified(book:Library){
  return listens(book,"@inRange") || listens(book,"@targetInRange");
}
export function inRange(book:Library,v:View,actor:number,target:number,face:Face,slash:boolean,base:boolean) {
  if(slash && listens(book,"@inRange"))
    base=!!decide(book,v,"@inRange",actor,target,{name:""},+base,0,1);
  return !listens(book,"@targetInRange")?base:!!decide(book,v,"@targetInRange",actor,target,face,+base,0,1);
}

/** A blind hand operation has no visible card identity. Only the owner
 * and public zone may influence the question whether it can be chosen. */
export function canTake(g:Game,actor:number,target:number,obtain:boolean,id:number|null) {
  const point=obtain?"@canGain":"@canDiscard";
  if(!listens(g.rules.rules,point))return true;
  const c=id==null?{name:"",family:""}:g.scenario.cards[id];
  return !!decide(g.rules.rules,snapshot(g),point,actor,target,{name:c.name,family:c.family},1,0,1);
}
