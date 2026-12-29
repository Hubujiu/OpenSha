import { insertEffects } from "./atomic/stack.ts";
import type {Game} from "./model.ts";
import {phaseHooks} from "../content/phase-hooks.ts";

export type PhaseCursor={kind:"phaseHooks"; point:keyof typeof phaseHooks; actor:number; turn:number; index:number};

/** The next listener is below the entire effect stack of the current
 * listener. After a decision, eligibility is checked again on live state. */
export function visitPhase(g:Game,point:PhaseCursor["point"],index=0,actor=g.turn.seat,turn=g.turn.number){
  const handlers=phaseHooks[point],p=g.players[actor];
  if(turn!==g.turn.number || actor!==g.turn.seat || g.turn.phase!==(point==="opening"?"prepare":"end") ||
     !Number.isSafeInteger(index) || index<0 || index>=handlers.length)throw Error("Expired phase subscription");
  for(let i=index;i<handlers.length;i++){
    if(g.result!==null || p.life!=="alive")return;
    const depth=g.stack.length;
    handlers[i](g,p);
    if(g.prompt || g.stack.length>depth){
      if(i+1<handlers.length && g.result===null)
        insertEffects(g,depth,{kind:"phaseHooks",point,turn,actor,index:i+1});
      return;
    }
  }
}
