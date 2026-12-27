import {bindHu,guard,prevent,recover,pay} from "./abilities/msgs-13511.ts";
export function init(g,i){
  return {hu:bindHu(g.players[i].general.versionKey,i),serial:0};
}
export function start(g,i,s,say){
  const target=g.players.find(p=>p.seat!==i&&p.life==="alive")?.seat;
  const cue=guard(g,s.hu,g.revision,target??null);
  if(cue)say(cue,"义烈");
}
export function preHp(g,i,s,say,e,amount){
  const cue=prevent(g,s.hu,++s.serial,e.target,amount);
  if(cue)say(cue,"义烈");
  return !!cue;
}
export function step(g,i,s,say,e){
  if(e.kind!=="afterDamage"||e.reaction)return;
  const cue=recover(g,s.hu,++s.serial,e.source,e.actor,e.amount);
  if(cue)say(cue,"义烈");
}
export function phase(g,i,s,say){
  const cue=pay(g,s.hu);
  if(cue)say(cue,"义烈");
}
