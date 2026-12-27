import * as jiang from "./abilities/msgs-13374.ts";
import {def} from "./zones.ts";
export function init(g,i){return {...jiang.startJiang(i),serial:0};}
export function phase(g,i,s){
  if(g.turn.seat===i && g.turn.phase==="play")jiang.jiangPhase(g,s);
}
export function choices(g,i,s,list){
  return g.prompt?.actor===i?list.filter(a=>jiang.jichouAllowed(g,s,g.prompt,a)):list;
}
function give(g,i,s,say){
  const t=g.players.find(p=>p.seat!==i && p.life==="alive");
  const cards=g.players[i].hand.filter(id=>s.names.includes(g.scenario.cards[id].name));
  if(t && cards.length)say(jiang.jiangGive(g,s,i,g.revision,t.seat,cards),"急筹");
}
const preferred=["无中生有","决斗","过河拆桥","顺手牵羊","火攻","铁索连环","南蛮入侵"];
function pick(g,s,skill){
  const uses=jiang.jiangChoices(g,s,skill);
  for(const name of preferred){
    const u=uses.find(x=>def(g,x).name===name);
    if(u)return u;
  }
}
export function play(g,i,s,say){
  if(g.turn.seat!==i || g.prompt?.kind!=="play")return;
  give(g,i,s,say);
  const u=pick(g,s,"急筹");
  if(!u)return;
  g.prompt=null;
  g.stack.push({kind:"resume"});
  say(jiang.jichou(g,s,i,g.revision,u),"急筹");
}
export function step(g,i,s,say,e){
  if(e.kind!=="afterDamage" || e.reaction || e.actor!==i)return;
  const chosen=pick(g,s,"机论")??"draw";
  say(jiang.jilun(g,s,++s.serial,i,g.revision,e,chosen),"机论");
}
