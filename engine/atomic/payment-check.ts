import type {Frame,Command} from "../kernel.ts";
import type {Game} from "../model.ts";
import type {PaymentTrack} from "../skill-dsl/progress-book.ts";
import {conversionFor,discountFor,trackFor,discounted,earned} from "../skill-dsl/progress-book.ts";
import {sameData} from "../same-data.ts";
import {material} from "../intent.ts";
import {discardRoute,paidPrefix} from "./physical-cost.ts";
import {table} from "../movement.ts";

// This is the same preparation boundary used to grant and revoke skills.
// An overturned turn consumes slots without entering preparation.
export function prepared(s:Frame,t:Frame,seat:number){
  let owner=s.owner;
  for(const tick of t.ticks){
    if(tick.kind<=1)owner=tick.value;
    if(owner===seat && tick.kind===2 && tick.value===0 && !t.people[seat].edits.some(d=>d.kind===2))return true;
  }
  return false;
}

function bound(w:PaymentTrack,version:string|undefined){
  const plan=conversionFor(version);
  return !!plan&&plan.id===w.program&&Number.isSafeInteger(w.uses)&&w.uses>=0&&
    (w.discount===0||discounted(plan,w));
}
export function paymentView(g:Game):PaymentTrack[]{
  const rows=g.paymentTracks??[];
  if(!rows.every((w,i)=>Number.isSafeInteger(w.owner)&&(!i||rows[i-1].owner<w.owner)&&
      bound(w,g.players[w.owner]?.general?.versionKey)))throw Error("Invalid payment owner or program");
  return rows.filter(w=>w.uses>0).map(w=>({...w}));
}

function shape(s:Frame){
  const rows=s.pilot.paymentTracks;
  return Array.isArray(rows)&&rows.every((w,i)=>!!w&&Number.isSafeInteger(w.owner)&&
    w.uses>0&&(!i||rows[i-1].owner<w.owner)&&bound(w,s.people[w.owner]?.general));
}

// A material use takes the ordinary physical route, with the selected
// item sent to processing and any released cargo sent to discard.
function authority(s:Frame,t:Frame,c:Command){
  if(c.kind!==2&&c.kind!==6||c.choice===0)return true;
  const p=s.people[c.actor];
  if(!p||s.actor!==c.actor||!material(s,p,c))return false;
  const route=c.costs.flatMap(id=>discardRoute(p,c.actor,id).map(m=>m.id===id?{...m,dst:table}:m));
  return paidPrefix(t,route);
}

export function paymentMatches(s:Frame,t:Frame,c:Command){
  if(!shape(s)||!shape(t)||!authority(s,t,c))return false;
  const expected=t.people.flatMap((p,owner)=>{
    const a=conversionFor(p.general);
    if(!a)return [];
    const row=trackFor(s.pilot.paymentTracks,owner,a);
    const paid=c.actor===owner&&c.choice===a.wire.choice&&(c.kind===2||c.kind===6);
    const uses=(row?.uses??0)+Number(paid);
    if(!uses)return [];
    const b=discountFor(a);
    const discount=row?.discount||(b&&earned(uses,b.require[1],prepared(s,t,owner))?b.id:0);
    return [{owner,program:a.id,uses,discount}];
  });
  return sameData(t.pilot.paymentTracks,expected);
}
