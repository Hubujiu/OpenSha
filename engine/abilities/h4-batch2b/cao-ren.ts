import {ownPhase,skill} from "./context.ts";
import type {Window} from "./context.ts";
export const jushou=skill("msgs-1990-classic","sk-1991","据守");
// Classic only: the existing engine offer(draw 3, turn over) can be reused
// once the exact version ID is bound. The boundary version is different.
export function accept(w:Window,accepted:boolean,revision:number){
  return ownPhase(w,jushou,"end")&&accepted===true&&revision===w.revision?
    {draw:3,flip:true as const}:null;
}
