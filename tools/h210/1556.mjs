import {bindDai,cues,openQianxi,qianxiCosts,payQianxi,qianxiTargets,chooseQianxi,qianxiAllowed} from "./abilities/msgs-1556.ts";
export function init(g,i){return bindDai(g.players[i].general.versionKey,i);}
export function start(g,i,s,say){say(cues.ride,"马术");}
export function phase(g,i,s,say){
  if(g.turn.seat!==i||g.turn.phase!=="prepare")return;
  const cue=openQianxi(g,s,g.revision,true);
  if(!cue)return;
  say(cue,"潜袭");
  const cards=qianxiCosts(g,s,i);
  if(!cards.length)return;
  if(!payQianxi(g,s,g.revision,i,cards[0]))throw Error("Invalid 潜袭 payment");
  const target=qianxiTargets(g,s,true)[0]??null;
  if(!chooseQianxi(g,s,g.revision,i,target,true))throw Error("Invalid 潜袭 target");
}
export function choices(g,i,s,list){return list.filter(a=>qianxiAllowed(g,s,a));}
