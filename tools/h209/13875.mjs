import {startJing,jiejian,jingEnd,redirect,zujin,zujinChoices} from "./abilities/msgs-13875.ts";
import {def} from "./zones.ts";
export function init(g,i){return {...startJing(i),serial:0};}
export function phase(g,i,s,say){
  if(g.turn.seat!==i || g.turn.phase!=="prepare")return;
  const p=g.players[i],card=p.hand[0];
  const t=g.players.find(t=>t.life==="alive" && t.seat!==i && s.marked[t.seat]===undefined);
  if(card!=null && t)say(jiejian(g,s,i,g.revision,t.seat,[card]),"节谏");
}
export function before(g,i,s,say,e){
  if(e?.kind==="next" || e?.kind==="start"){
    const a=jingEnd(g,s,g.turn.seat);
    if(a)say(a,"节谏");
    return g.stack.at(-1)!==e;
  }
  if(e?.kind!=="target" || e.use.target==null)return;
  const u=e.use,c=def(g,u);
  // Restrict automatic acceptance to a single-target slash or duel.
  if(c.effect.kind!=="challenge" && !(c.effect.kind==="attack" && c.effect.aim==="other"))return;
  const r=redirect(g,s,++s.serial,u,1+(u.extra?.length??0),true);
  if(!r)return;
  e.use=r.use;
  say(r.address,"节谏");
  return g.stack.at(-1)!==e;
}
export function choices(g,i,s,list){
  return [...zujinChoices(g,s),...list];
}
export function beforeAction(g,i,s,say,a){
  if(i!==a.actor || !a.as)return;
  const addr=zujin(g,s,a);
  if(addr)say(addr,"阻进");
}
