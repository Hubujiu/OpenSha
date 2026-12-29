import {announceSkill,claimProcessing} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import {reserveFor} from "../skill-dsl/reserve-book.ts";
import {privateStore} from "../skill-dsl/field-book.ts";
import type { Game,Player,Option } from "../model.ts";
import { label } from "./jobs.ts";
import { has } from "./loadout.ts";
import {detach,emit,pick} from "../zones.ts";
import { spendOnce } from "./filters.ts";
import {attached,move,table} from "../movement.ts";

/** Preserve the exact prefix of the physical transfer ledger at which
 * the three-card prerequisite was used. Cards may move again afterwards. */
export function threshold(g:Game,p:Player,skill:"凿险"|"鸿举") {
  if((p.fields?.length??0)<3 || g.thresholds?.[p.seat]!=null)throw Error("Missing attachment threshold");
  (g.thresholds??={})[p.seat]=g.transfers.length;
  spendOnce(p,skill);
  g.stack.push(atom.loseMaxHp(p.seat,1));
}

/** An attached card is in one expansion slot, never in the hand or
 * a mount's private storage. Both endpoints go through the table. */
export function deposit(g:Game,owner:Player,holder:Player,id:number,first=true){
  move(g,id,detach(g,owner,id,first),table);
  move(g,id,table,attached(holder.seat));
  holder.fields=[...holder.fields??[],id];
  if(!privateFields(holder))emit(g,{type:"reveal",actor:holder.seat,card:id});
}

export function releaseCard(g:Game,holder:Player,id:number){
  if(!holder.fields?.includes(id))throw Error("Missing attached card");
  move(g,id,detach(g,holder,id),table);
  g.resolving.push(id);
}

export function reclaim(g:Game,holder:Player,id:number){
  releaseCard(g,holder,id);
  claimProcessing(g,holder.seat,id,"required");
}

/** Do the exchange only after the complete matching has been selected.
 * An item received in this exchange cannot be offered back as a cost. */
export function swapDeposits(g:Game,p:Player,given:readonly number[],taken:readonly number[]) {
  const both=[...given,...taken];
  if(given.length!==taken.length || both.length!==new Set(both).size ||
    given.some(id=>!p.hand.includes(id)) || taken.some(id=>!p.fields?.includes(id)))
    throw Error("Invalid deposit exchange");
  for(const id of given)deposit(g,p,p,id,id===given[0]);
  for(const id of taken)reclaim(g,p,id);
}

export function privateFields(p:Player){
  return !!p.fields && (privateStore(p.general?.versionKey) || p.general?.skills.includes("七星") || !!reserveFor("closing",p.general?.versionKey));
}

export type Matching={
  kind:"matching";actor:number;skill:"七星"|"鸿举";hand:readonly number[];fields:readonly number[];done?:boolean;
};
export const matchCards=(actor:number,skill:Matching["skill"]):Matching=>({kind:"matching",actor,skill,hand:[],fields:[]});

export function matching(g:Game,e:Matching){
  const {actor,hand,fields,skill}=e,p=g.players[actor];
  if(p.life!=="alive" || !has(p,skill))return;
  if(e.done){
    swapDeposits(g,p,hand,fields);
    if(skill==="鸿举")threshold(g,p,skill);
    else if(hand.length)announceSkill(g,atom.announce(actor,skill));
    return;
  }
  const opts:Option[]=[];
  if(hand.length>fields.length){
    for(const card of p.fields??[])if(!fields.includes(card))
      opts.push({label:label(g,card),card,steps:[{...e,fields:[...fields,card]}]});
    pick(g,actor,skill+(skill==="七星"?" · 选星":" · 选荣"),opts);
    return;
  }
  const finish={...e,done:true};
  if(fields.length<(p.fields?.length??0))for(const card of p.hand)if(!hand.includes(card))
    opts.push({label:label(g,card),card,priority:-1,steps:[{...e,hand:[...hand,card]}]});
  if(opts.length)pick(g,actor,skill+" · 选手牌",[...opts,{label:"完成",steps:[finish]}]);
  else g.stack.push(finish);
}
