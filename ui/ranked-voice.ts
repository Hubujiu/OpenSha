import type {Perspective} from "../engine/view.ts";
import {voiceCatalog} from "./hero-voice.ts";

// Only approved, bundled recordings may enter this catalog. None are
// available for these revisions. Never fall back to names or card calls.
const resolve=voiceCatalog([]);
export function rankedVoices(view:Perspective,after:number){
  const key=view.scenario.ranked?.versionKey;
  if(!key || view.contest?.key!=="pairs")return [];
  return view.events.flatMap(event=>{
    if(event.seq<=after || event.type!=="skill" || !event.origin)return [];
    const {origin,actor,seq}=event;
    const hero=view.players[actor]?.general;
    if(origin.versionKey!==key || origin.sourceId!=="printed" || hero?.versionKey!==key ||
       !hero.skills.includes(key+"/"+origin.skillId))return [];
    const clip=resolve({matchId:view.scenario.id,seq,visibility:"public",committed:true,
      address:{kind:"skill",...origin}});
    return [{seq,actor,origin,clip}];
  });
}
