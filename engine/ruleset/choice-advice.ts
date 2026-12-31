import {publicSkills} from "../abilities/loadout.ts";
import {actionProgram} from "../atomic/actions.ts";
import {eventRules} from "../atomic/events.ts";
import {threat} from "../bot-policy.ts";
import type {Effect,Option,Prompt} from "../model.ts";
import {useTimings} from "../model.ts";
import type {Perspective} from "../view.ts";
import {def} from "../zones.ts";
import type {Program} from "./language.ts";

// Recognize an optional public refill. Other commands (e.g. a one-shot
// mark, damage, or an independent decision) may interrupt the cycle.
function refill(body:Program,actor:number,target:number|null):number|undefined{
  if(body==="skip")return 0;
  if("seq" in body){
    const a=refill(body.seq.first,actor,target),b=refill(body.seq.rest,actor,target);
    return a===undefined||b===undefined?undefined:a+b;
  }
  if("branch" in body){
    const a=refill(body.branch.yes,actor,target),b=refill(body.branch.no,actor,target);
    return a===undefined||b===undefined?undefined:Math.max(a,b);
  }
  if(!("act" in body))return;
  const op=body.act.effect;
  if(op==="announce")return 0;
  if(!("draw" in op))return;
  const {who,n}=op.draw;
  if(typeof who==="object"?who.seat.index===actor:who!=="target"||target===actor)return n;
}

function targetWeight(v:Perspective,o:Option){
  const first=o.steps[0],last=o.steps.at(-1),self=v.players[v.viewer];
  if(first?.kind==="selectSkill"&&first.actor===v.viewer&&first.targets.at(-1)===o.target&&
      !self.general?.portable&&publicSkills(self).includes(first.name))
    return actionProgram(first.name)?.ai.preference??0;
  if(first?.kind!=="logSkill"||first.actor!==v.viewer)return 0;
  if(last?.kind==="attack"&&last.source===v.viewer&&last.target===o.target&&
      last.card===self.equipment.weapon)return 1;
  if(last?.kind==="target"&&last.use.checkedRedirect&&last.use.target===o.target&&
      !self.general?.portable&&o.steps.some(s=>s.kind==="discard"&&s.actor===v.viewer&&s.card===o.card)){
    const origin=first.origin;
    const sources=eventRules(publicSkills(self),"targeted").filter(r=>
      (!origin||r.key===origin.versionKey+"/"+origin.skillId)&&
      r.body.some(op=>op[0]==="choose"&&op[3][0]==="cardSeat"));
    if(sources.length===1)return sources[0].preference??0;
  }
  return 0;
}

/** Only the deciding seat gets these numeric weights. The option steps,
 * payment material, future commands and parent never enter Perspective. */
export function choiceAdvice(v:Perspective,q:Extract<Prompt,{kind:"pick"}>,parent?:Effect){
  if(q.actor!==v.viewer||!v.actions.length)return;
  const discarding=v.turn.seat===v.viewer&&v.turn.phase==="discard"&&v.players[v.viewer].limit===0;
  const removal=parent?.kind==="time"&&parent.point===useTimings[9]&&parent.use.actor===v.viewer&&
    v.turn.round>=10&&def(v,parent.use).effect.kind==="remove"?parent.use:undefined;
  const weights=q.options.map(o=>{
    const first=o.steps[0];
    if(discarding&&first?.kind==="bus"&&first.frame.op==="answer"){
      const {event,key,body}=first.frame;
      if(key.owner===v.viewer&&event.actor===v.viewer&&event.point==="失去最后手牌后"&&
          refill(body,v.viewer,event.target))return -(o.priority??0)-1;
    }
    if(removal&&first?.kind==="take"&&first.actor===v.viewer&&first.target===removal.target&&first.card!==null){
      const gear=v.players[first.target].equipment;
      if(gear.armor===first.card)return 4;
      if(gear.treasure===first.card)return 2;
    }
    if(o.target==null)return 0;
    const weight=targetWeight(v,o);
    return weight?weight*threat(v,o.target):0;
  });
  if(weights.some(n=>n!==0))return weights;
}
