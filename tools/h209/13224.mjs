import {bindQueen,blame,expireBird,intercept,punish,yichong} from "./abilities/msgs-13224.ts";
import {useTimings} from "./model.ts";
export function init(g,i){
  return {queen:bindQueen(g.players[i].general.versionKey,i),uses:[],hit:0};
}
export function phase(g,i,s,say){
  expireBird(g,s.queen);
  if(g.turn.seat!==i||g.turn.phase!=="prepare")return;
  // Only public gear/seat information informs the verifier policy.
  const t=g.players.find(p=>p.seat!==i&&p.life==="alive");
  if(!t)return;
  const gear=Object.values(t.equipment)[0];
  const cue=yichong(g,s.queen,g.revision,t.seat,gear==null?"♠":g.scenario.cards[gear].suit);
  if(cue)say(cue,"易宠");
}
export function gainTo(g,i,s,say,p,id){
  const cue=intercept(g,s.queen,p.seat,id);
  if(cue){say(cue,"易宠");return g.players[i];}
}
export function step(g,i,s,say,e){
  expireBird(g,s.queen);
  if(e.kind==="time"&&e.use.actor===i){
    const u=e.use;
    if(e.point===useTimings[1])s.uses.push({use:{...u},targets:[]});
    const k=s.uses.findLastIndex(x=>x.use.card===u.card);
    if(k<0)return;
    const targets=s.uses[k].targets;
    if(e.point===useTimings[4]&&u.target!==null&&!targets.includes(u.target))targets.push(u.target);
    if(e.point===useTimings[11])s.uses.splice(k,1);
  }
  if(e.kind==="afterDamage"&&!e.reaction&&e.actor===i){
    const cue=punish(g,s.queen,++s.hit,i,e.amount,true);
    if(cue)say(cue,"诬诽");
  }
}
export function before(g,i,s,say,e){
  if(e?.kind!=="damage"||e.source!==i||e.card==null)return;
  const active=s.uses.findLast(x=>x.use.card===e.card);
  if(!active)return;
  const result=blame(g,s.queen,active.use,active.targets,e);
  if(!result)return;
  g.stack[g.stack.length-1]=result.effect;
  say(result.address,"诬诽");
  return true;
}
export function death(g,i,s){expireBird(g,s.queen);}
