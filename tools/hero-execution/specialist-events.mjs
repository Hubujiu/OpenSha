// Event and action programs predate qualified announcements. Check the
// chosen continuation against the installed instruction and its actual
// effect. Declines and preliminary selections are deliberately excluded.
import {deck,hand,table} from "../../engine/movement.ts";

function announced({steps,owner,cue}){
  const log=steps[0];
  return log?.kind==="logSkill"&&log.actor===owner&&log.name===cue.name&&
    log.origin?.branchId===cue.origin?.branchId&&log.origin?.skillId===cue.origin?.skillId;
}

export function actionResult(x){
  const {a,step,steps,owner,after,hit,paid,sent,draw}=x;
  if(a.body[0][0]==="chooseSuit"){
    if(step?.kind!=="programStep"||step.id!==a.id||!step.answer||step.actor!==owner||
      a.body[step.pc]?.[0]!=="sampleHand")return;
    const target=step.targets[0];
    if(hit("reveal",target,e=>sent(owner,hand(target),e.card)))return {kind:"sample-transfer",target};
    return;
  }
  if(!announced(x)||x.action.actor!==owner)return;
  const cost=steps.find(s=>s.kind==="payment"),gift=steps.find(s=>s.kind==="gift");
  if(a.cards.pay==="discard"&&!(cost?.actor===owner&&cost.cards.length>=a.cards.min&&paid(owner,cost.cards)))return;
  if(a.cards.pay==="give"&&gift?.actor===owner&&gift.cards.length&&gift.cards.every(i=>sent(owner,hand(gift.target),i)))
    return {kind:"give",target:gift.target,count:gift.cards.length};
  for(const [op,,amount] of a.body){
    if(op==="loseHp"&&!hit("loseHp",owner,e=>e.amount===amount))return;
    if(op==="draw"){
      const count=amount==="selected"?cost.cards.length:amount;
      if(draw(owner,count))return {kind:"paid-draw",count};
    }
    if(op==="heal"){
      const target=steps.find(s=>s.kind==="heal"&&hit("heal",s.actor,e=>e.amount===s.amount))?.actor;
      if(target!=null)return {kind:"paid-recovery",target,count:cost.count};
    }
    if(op==="duel"){
      const d=steps.find(s=>s.kind==="duel"),q=after.prompt;
      if(d&&q?.kind==="duel"&&q.actor===d.target&&q.source===d.source)
        return {kind:"paid-duel",target:d.target};
    }
  }
}

function taken({sent,hit,owner},s){
  return s.kind==="take"&&s.actor===owner&&s.obtain&&sent(s.target,hand(owner),s.card)&&
    hit("take",owner,e=>e.target===s.target&&e.obtain&&e.card===s.card);
}
function claimed({before,owner,route},s,judged){
  const v=before.events.at(-1);
  return s.kind==="gain"&&s.actor===owner&&before.resolving.includes(s.card)&&route(table,hand(owner),s.card)&&
    (!judged||v?.actor===owner&&(v.type==="judge"&&v.card===s.card||v.type==="judgement"&&v.revealed===s.card));
}
function judged({a,owner,judge},s){
  const j=s.judge;
  return s.kind==="judgeStart"&&j.actor===owner&&j.reason==="event"&&j.cursor.id===a.id&&
    j.cursor.actor===owner&&!!judge(owner);
}

export function silentEvent(x){
  const {a,owner,before,step,steps}=x;
  if(steps.length!==1||a.body[0][0]!=="choose")return;
  const [op,subject]=a.body[0][5][0]??[];
  if(op==="take"&&subject==="source"&&taken(x,step)){
    const damage=before.events.at(-1);
    if(damage?.type==="damage"&&damage.actor===owner&&damage.source===step.target)
      return {kind:"take-from-source",target:step.target};
  }
  if(op==="claim"&&subject==="judgement"&&claimed(x,step,true))return {kind:"claim-judgment"};
  if(op==="judge"&&judged(x,step)&&step.judge.attack?.source===owner)
    return {kind:"attack-judgment",target:step.judge.attack.target};
}

function recorded({a,owner,step:s,branch,hit,draw,sent,to}){
  if(s?.kind!=="recordReply"||s.id!==a.id||s.actor!==owner||s.target==null)return;
  const {target}=s;
  if(a.record[1]==="actualDamage"&&branch==="take"&&
    to.acquisitions.some(r=>r.seq===s.hit.seq&&r.actor===owner&&r.target===target+1&&
      sent(target,hand(owner),r.card-1)&&hit("reveal",owner,e=>e.card===r.card-1)))
    return {kind:"damage-acquisition",target};
  if(a.record[1]==="discardLoss"&&branch==="shield"&&hit("shield",target,e=>e.amount===1)&&
    to.shieldGrants.some(r=>r.owner===owner&&r.target===target+1&&r.turn===s.turn))
    return {kind:"shield",target};
  if(a.record[1]==="closing"&&branch==="base"&&to.handSettlements.some(r=>
    r.target===target&&r.orderTurn===s.turn&&r.closing===owner&&r.delta>0&&!r.expired&&draw(target,r.delta)))
    return {kind:"settled-hand-order",target};
}

const lowered={judge:"judgeStart",take:"take",claim:"gain",pay:"discard",turnBonus:"flag",
  arrangeTop:"stars",distribute:"distribute",draw:"draw"};

export function eventResult(x){
  const {a,owner,steps,next,hit,draw,paid,branch,before,after}=x;
  if(a.point==="recorded")return recorded(x);
  if(!announced(x)||x.action.actor!==owner)return;
  const s=steps[1],body=a.body[0][0]==="choose"?a.body[0][5]:undefined;
  if(!s||body?.[0]?.[0]!=="announce"||body[0][1]!==branch||s.kind!==lowered[body[1]?.[0]])return;
  if(s.kind==="judgeStart"&&judged(x,s))return {kind:"event-judgment"};
  if(s.kind==="take"&&taken(x,s))return {kind:"take",target:s.target};
  if(s.kind==="gain"&&claimed(x,s,a.point==="judged"))return {kind:"claim-resolving"};
  if(s.kind==="discard"&&s.actor===owner&&paid(owner,[s.card])){
    const u=steps[2]?.use,q=after.prompt;
    if(u?.checkedRedirect&&u.target!==owner&&q?.kind==="evade"&&q.actor===u.target&&q.attack.card===u.card&&
      before.events.some(e=>e.type==="play"&&e.actor===u.actor&&e.target===owner&&e.card===u.card))
      return {kind:"paid-redirection",target:u.target};
  }
  if(s.kind==="flag"&&s.name===a.key&&next.flags.includes(a.key)&&steps[2]?.kind==="draw"&&draw(owner,steps[2].count))
    return {kind:"turn-bonus",count:steps[2].count};
  if(s.kind==="stars"&&s.actor===owner&&s.title===a.key||s.kind==="distribute"&&s.actor===owner&&s.allocation?.id===a.id){
    const count=s.look??s.count;
    if(count>0&&next.transfers.filter(t=>t.src===deck&&t.dst===table).length===count)
      return {kind:s.kind==="stars"?"survey":"distribution",count};
  }
  if(s.kind==="draw"&&draw(s.actor,s.count)&&steps[2]?.id===a.id){
    if(branch==="base"&&steps[2].kind==="eventTurnOver"&&hit("flip",owner))return {kind:"draw-turn-over",count:s.count};
    if(branch==="draw")return {kind:"event-draw",target:s.actor,count:s.count};
  }
}
