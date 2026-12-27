import { isBlack } from "../cards.ts";
import type { Game, Phase, Player } from "../model.ts";
import { seatOrder } from "../rules.ts";
import { canTake } from "../ruleset/permissions.ts";
import { draw, emit } from "../zones.ts";
import { releaseCamp } from "./camp.ts";
import { withdrawScars } from "./defiance.ts";
import { isCaptain, printed, spendOnce, spent } from "./filters.ts";
import { announce, discardOne, drawN, healOne, loseOne } from "./jobs.ts";
import { dropRage, muted } from "./loadout.ts";
import { dropMask } from "./masks.ts";
import { cost, payment } from "./payment.ts";
import { returnSkill } from "./seizure.ts";
import { clearSky } from "./weather.ts";

// Native adapter for the face-up scenario dispatcher. Bind once on the trusted
// side. Keep this state with that scenario, never in a public player payload.
export const qiLiuHong = {
  versionKey:"msgs-14010-classic",
  skillIds:["sk-14023","sk-14024","sk-14025","sk-14026","sk-14027"],
} as const;
export type Court = {
  versionKey:string;
  owner:number;
  favorite?:number;
  answered?:number;
  levy?:{turn:number; count:number; ownDraw?:number};
};

function current(g:Game,s:Court,seq:number) {
  return s.versionKey===qiLiuHong.versionKey && !g.result && g.sequence===seq &&
    seq!==(s.answered??-1) && g.players[s.owner]!==undefined;
}
function open(p:Player) {
  return p.life==="alive" && !p.concealed && !muted(p);
}
function starts(g:Game,actor:number,phase:Phase) {
  const e=g.events[g.events.length-1];
  return g.turn.phase===phase && g.turn.seat===actor && e?.type==="phase" &&
    e.seq===g.sequence && e.turn===g.turn.number && e.actor===actor && e.phase===phase;
}
function decline(s:Court,seq:number) {
  s.answered=seq;
  return "declined" as const;
}

// sk-14023. Only the server assembles this array of sealed replies. Do not
// reveal any card until every eligible seat has supplied exactly one.
export function debate(g:Game,s:Court,seq:number,votes:readonly {actor:number;card:number}[]|null) {
  const actor=s.owner;
  if(!current(g,s,seq) || !open(g.players[actor]) || !starts(g,actor,"prepare"))return;
  if(votes===null)return decline(s,seq);
  const seats=seatOrder(g,actor).filter(i=>i!==actor && g.players[i].life==="alive");
  const voters=seats.filter(i=>g.players[i].hand.length);
  if(!voters.length || voters.length!==votes.length)return;
  const cards=new Map(votes.map(v=>[v.actor,v.card]));
  if(!voters.every(i=>cards.has(i) && g.players[i].hand.includes(cards.get(i)!)))return;
  const reds=voters.filter(i=>!isBlack(printed(g,g.players[i],cards.get(i)!)));
  const result=2*reds.length===voters.length?"tie":2*reds.length>voters.length?"red":"black";
  const unanimous=reds.length===0 || reds.length===voters.length;
  announce(g,actor,"朝争");
  for(const i of voters)emit(g,{type:"reveal",actor:i,card:cards.get(i)!});
  // Empty hands express no opinion but still belong to the convened group.
  if(unanimous)g.stack.push(drawN(actor,seats.length));
  if(result!=="tie")for(const i of reds.reverse())g.stack.push(result==="red"?healOne(i):loseOne(i));
  return {result,unanimous};
}

// sk-14024. Grant ownership is separate from the immutable printed general.
export function favor(g:Game,s:Court,seq:number,target:number|null) {
  const p=g.players[s.owner];
  if(!current(g,s,seq) || !open(p) || g.turn.seat!==p.seat || g.turn.phase!=="play" ||
    g.prompt?.kind!=="play" || g.prompt.actor!==p.seat || spent(p,"甚宠") || s.favorite!=null ||
    target===null || target===p.seat || g.players[target]?.life!=="alive")return false;
  spendOnce(p,"甚宠");
  s.favorite=target;
  announce(g,p.seat,"甚宠");
  return true;
}

export function revoke(g:Game,s:Court) {
  if(s.versionKey!==qiLiuHong.versionKey || g.players[s.owner]?.life!=="dead" || s.favorite==null)return false;
  const p=g.players[s.favorite];
  delete s.favorite;
  if(!p || p.life==="dead")return false;
  // Same persistent native suppression as 断肠, without fabricating its death credit.
  announce(g,s.owner,"甚宠");
  dropMask(g,p);
  withdrawScars(g,p);
  clearSky(g,p);
  releaseCamp(g,p);
  delete p.strategy;
  dropRage(p);
  delete p.resent;
  p.silenced=true;
  if(p.general?.skills.includes("夺锐"))returnSkill(g,p.seat);
  if(p.hand.length)payment(g,cost(p.seat,"甚宠",p.hand));
  return true;
}

function granted(g:Game,s:Court,actor:number) {
  return s.versionKey===qiLiuHong.versionKey && !g.result && s.favorite===actor &&
    g.players[s.owner]?.life!=="dead" && open(g.players[actor]);
}

// sk-14026. Validate both private payments and the public delayed card atomically.
export function purge(g:Game,s:Court,seq:number,choice:{hand:number[];delay:number}|null) {
  const actor=g.turn.seat,p=g.players[actor];
  if(!current(g,s,seq) || !granted(g,s,actor) || !starts(g,actor,"judge") ||
    p.noJudge || p.pressure || !p.delays.length || p.hand.length<2)return;
  if(!choice)return decline(s,seq);
  const {hand,delay}=choice;
  if(hand.length!==2 || hand[0]===hand[1] || !hand.every(c=>p.hand.includes(c)) ||
    !p.delays.some(d=>d.card===delay) || ![...hand,delay].every(c=>canTake(g,actor,actor,false,c)))return;
  announce(g,actor,"飞扬");
  payment(g,{...cost(actor,"飞扬",hand),after:[discardOne(actor,delay)]});
  return "paid";
}

// sk-14027. Apply this query to the play-phase limit, not to the number used.
export function extraSlash(g:Game,s:Court,actor:number) {
  return g.turn.seat===actor && g.turn.phase==="play" && granted(g,s,actor)?1:0;
}
export function privilege(g:Game,s:Court,seq:number) {
  const actor=g.turn.seat;
  if(!current(g,s,seq) || !granted(g,s,actor) || !starts(g,actor,"prepare"))return false;
  announce(g,actor,"跋扈");
  draw(g,g.players[actor],1);
  return true;
}

const subject=(p:Player,owner:number)=>p.seat!==owner && p.life==="alive" &&
  !p.concealed && p.general?.faction==="群";
const lord=(g:Game,p:Player)=>open(p) && (p.role==="主公" || isCaptain(g,p));

// sk-14025. The active subject, not the lord, decides whether to draw.
// Remember the resulting event so it cannot recursively trigger the same skill.
export function levyDraw(g:Game,s:Court,seq:number,accept:boolean) {
  const e=g.events[g.events.length-1],turn=g.turn.number;
  if(!current(g,s,seq) || !lord(g,g.players[s.owner]) || g.turn.phase==="draw" ||
    e?.type!=="draw" || e.seq!==seq || e.turn!==turn || e.amount<=0 || e.actor!==g.turn.seat ||
    !subject(g.players[e.actor],s.owner))return;
  const limit=s.levy?.turn===turn?s.levy:{turn,count:0};
  if(limit.count>=2 || limit.ownDraw===seq)return;
  if(!accept)return decline(s,seq);
  announce(g,s.owner,"聚敛");
  draw(g,g.players[e.actor],1);
  // A refill can emit shuffle before draw. Bind to the actual committed sequence.
  s.levy={turn,count:limit.count+1,ownDraw:g.sequence};
  return "draw";
}

export function collect(g:Game,s:Court,seq:number,accept:boolean) {
  const actor=s.owner;
  if(!current(g,s,seq) || !lord(g,g.players[actor]) || !starts(g,actor,"end"))return;
  if(!accept)return decline(s,seq);
  const seats=seatOrder(g,actor).filter(i=>subject(g.players[i],actor) &&
    g.players[i].hand.length && canTake(g,actor,i,true,null));
  if(!seats.length)return;
  announce(g,actor,"聚敛");
  for(const target of seats.reverse())g.stack.push({kind:"take",actor,target,card:null,obtain:true});
  return "collect";
}
