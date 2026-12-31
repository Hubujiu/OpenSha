import {deck,hand,gear,stored,table} from "../../engine/movement.ts";
import {sameData} from "../../engine/same-data.ts";

// A single command can draw several times for the same seat. Reserve
// every issued card, so opening hands cannot also pay a skill reward.
export function deliveredDraw({events,next},actor,count,at=()=>true){
  if(!(count>0))return false;
  const draws=events.filter(e=>e.type==="draw"&&e.actor===actor);
  if(!draws.some(e=>e.amount===count&&at(e)))return false;
  const moved=next.transfers.filter(m=>m.src===deck&&m.dst===hand(actor)&&!m.bottom);
  return moved.length===draws.reduce((n,e)=>n+e.amount,0);
}

// A changed menu proves the permission was necessary. Independently
// require the chosen use and each payment from its original owner/zone.
export function committedCard({action,cmd,prior,next,events,before}){
  if(action.type!=="play"&&action.type!=="respond")return false;
  const {actor,card,as}=action,q=before.prompt,p=prior.people[actor];
  const play=action.type==="play",use=play||q.kind==="rescue"||q.kind==="borrow";
  const target=play?action.target:q.target;
  if(!events.some(e=>e.actor===actor&&e.card===card&&e.as===as&&
    (use?e.type==="play"&&e.target===target&&sameData(e.extra,action.extra):e.type==="respond")))return false;
  if(!cmd.costs.includes(card)||new Set(cmd.costs).size!==cmd.costs.length)return false;
  return cmd.costs.every(id=>{
    const src=p.hand.includes(id)?hand(actor):p.equipment.includes(id)?gear(actor):
      p.storage.includes(id)?stored(actor):undefined;
    return src!==undefined&&next.transfers.some(m=>m.id===id&&m.src===src&&m.dst===table&&!m.bottom);
  });
}
