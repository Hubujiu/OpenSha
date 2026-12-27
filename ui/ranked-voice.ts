// Verify against the same approved queue and eligibility checks as media.
// This diagnostic returns availability only, never an audio playback claim.
import type {Perspective} from "../engine/view.ts";
import {pilotSpeech} from "./hero-voice.ts";

export function rankedVoices(view:Perspective,after:number){
  const key=view.scenario.ranked?.versionKey;
  if(!key || view.contest?.key!=="pairs")return [];
  const queue=pilotSpeech();
  queue.reset(view.scenario.id,after);
  const matches=queue.observe(view,after);
  return matches.flatMap(({seq,available,address})=>{
    const event=view.events.find(e=>e.seq===seq);
    if(event?.type!=="skill" || !event.origin || address.versionKey!==key)return [];
    return [{seq,actor:event.actor,origin:event.origin,available}];
  });
}
