import * as f from "./abilities/msgs-1659.ts";
import { resolveEffect } from "./effects.ts";
export function init(g,i){return {...f.startFa(i),serial:0}}
export function draw(g,i,s,say){
  const actor=g.players.find(p=>p.seat!==i && p.life==="alive")?.seat;
  if(actor==null)return false;
  const open=f.xuanhuo(g,s,f.fa.xuanhuo,g.revision,actor);
  if(!open?.replace)return false;
  say(open.address,"眩惑");
  f.designate(g,s,i,g.revision,f.targets(g,s)[0]??null);
  // Each recipient uses only their own response menu. After the first
  // launch the verifier chooses the other branch on later offers.
  if(!s.launch && f.slashMenu(g,s,actor).length){
    const result=f.answer(g,s,actor,g.revision,0);
    if(!result?.steps.length)throw Error("Missing 眩惑 declaration");
    s.launch=true;
    g.stack.push(...result.steps.reverse());
    return true;
  }
  const result=f.answer(g,s,actor,g.revision,null);
  if(!result?.batch)throw Error("Unresolved 眩惑");
  const reward=f.thanks(g,s,f.fa.enyuan,result.batch,true);
  if(reward){say(reward.address,"恩怨");resolveEffect(g,reward.step)}
  return true;
}
function next(g,i,s,say){
  if(!s.debt)return;
  const source=s.debt.source;
  const cue=f.resent(g,s,i,g.revision,true);
  if(!cue)return;
  say(cue,"恩怨");
  const payment=f.repay(g,s,source,g.revision,f.giftMenu(g,s,source)[0]??null);
  if(!payment)throw Error("Unresolved 恩怨");
  if(payment.kind==="gift")s.gift=true;
  if(payment.kind==="loseHp")s.loss=true;
  if(s.debt)g.stack.push({kind:"h210Enyuan"});
  g.stack.push(payment);
}
export function before(g,i,s,say,e){
  if(e.kind!=="h210Enyuan")return false;
  g.stack.pop();
  next(g,i,s,say);
  return true;
}
export function step(g,i,s,say,e){
  if(e.kind==="afterDamage" && !e.reaction &&
    f.injury(g,s,f.fa.enyuan,++s.serial,e.actor,e.source,e.amount))next(g,i,s,say);
  if(e.kind==="gift" && e.target===i && e.cards.length>=2){
    const end=g.transfers.length;
    const r=f.thanks(g,s,f.fa.enyuan,{source:e.actor,from:end-e.cards.length,end},true);
    if(r){say(r.address,"恩怨");g.stack.push(r.step)}
  }
}
