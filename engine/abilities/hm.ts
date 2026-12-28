export const hero={name:"花鬘",versionKey:"msgs-1124-classic",gender:"女" as const,hp:4,revision:35761,faction:"蜀" as const,skills:[]};
import type {Game,Option,Prompt,Use} from "../model.ts";
import type {Card} from "../cards.ts";
import type {Price} from "./filters.ts";
import type {Invasion} from "./invasion.ts";
import {owned} from "./jobs.ts";
import {muted} from "./loadout.ts";
import {canTake} from "../ruleset/permissions.ts";
import {threatens} from "../rules.ts";
import {discard} from "../movement.ts";
import {emit,draw,pick,detach} from "../zones.ts";
import {commit} from "../use.ts";

type Menu=Extract<Prompt,{kind:"pick"}>;
export type Board=Game & {
  hm?:{actor:number,seat:number,turn:number,revision:number,seq:number},
  hmClock?:number,hmDisabled?:number,hmEnd?:number
};
export function owner(g:Board,name:string){
  if(g.draft || g.result || !g.scenario.identity || g.scenario.training || g.scenario.contest)return;
  return g.players.find(p=>{
    const h=p.general;
    return h && "versionKey" in h && h.versionKey===hero.versionKey && "revision" in h && h.revision===35761 &&
      h.name===hero.name && h.hp===4 && h.faction==="蜀" && h.gender==="女" && !h.skills.length &&
      !h.portable?.length && p.life==="alive" && !p.concealed && !muted(p) && p.withheld!==name;
  });
}
const ids={"象阵":"sk-1143","芳踪":"sk-1145","嬉战":"sk-1146"};
function cue(g:Board,actor:number,name:keyof typeof ids,branchId:string,target:number){
  const origin={versionKey:hero.versionKey,sourceId:"printed",skillId:ids[name],branchId};
  const e={type:"skill" as const,actor,name,target,origin};
  emit(g,e);
}
export function immune(g:Board,u:Use){
  const p=owner(g,"象阵");
  if(!p || p.seat!==u.target || (u.as??g.scenario.cards[u.card].name)!=="南蛮入侵")return false;
  cue(g,p.seat,"象阵","immune",u.actor);
  return true;
}
// The continuation belongs to the specific use, not the previous raid.
export function reward(g:Board,e:Invasion){
  const p=owner(g,"象阵"),source=g.players[e.source];
  if(!p || !source || !e.dealt || !e.victims.length || !e.victims.every(i=>g.players[i] && i!==p.seat))return false;
  cue(g,p.seat,"象阵","draw",e.source);
  draw(g,p,1);
  if(source.life==="alive")draw(g,source,1);
  return true;
}
export function barred(g:Board,actor:number,target:number,c:Card,cost?:Price){
  const e=c.effect;
  if(!["attack","invasion","challenge","fireAttack"].includes(e.kind) && !(e.kind==="delay" && e.lightning))return false;
  if(actor===target || g.hmDisabled===g.turn.number)return false;
  const p=owner(g,"芳踪");
  return !!p && (actor===p.seat || target===p.seat) && threatens(g,g.players[actor],target,cost);
}
export function end(g:Board,actor:number){
  const p=owner(g,"芳踪");
  if(!p || p.seat!==actor || g.turn.seat!==actor || g.turn.phase!=="end" ||
    g.turn.skipped.includes("end") || g.hmDisabled===g.turn.number || g.hmEnd===g.turn.number)return false;
  g.hmEnd=g.turn.number;
  const n=g.players.filter(x=>x.life!=="dead").length-p.hand.length;
  if(n<=0)return false;
  cue(g,actor,"芳踪","refill",actor);
  draw(g,p,n);
  return true;
}
const effects={"♠":["酒","wine"],"♥":["无中生有","draw"],"♣":["铁索连环","chain"],"♦":["火杀","fire"]} as const;
function options(g:Board,i:number):Option[]{
  const list:Option[]=owned(g.players[i]).filter(id=>canTake(g,i,i,false,id)).map(card=>{
    const c=g.scenario.cards[card];
    return {card,label:c.suit+c.name+" → "+effects[c.suit][0],steps:[]};
  });
  list.push({label:"失去一点体力",steps:[]});
  return list;
}
export function opening(g:Board){
  const p=owner(g,"嬉战"),seat=g.turn.seat,t=g.players[seat],e=g.events.at(-1);
  if(!p || p.seat===seat || t.life!=="alive" || t.faceDown || g.hm || g.prompt || g.hmClock===g.turn.number ||
     e?.type!=="turn" || e.actor!==seat || e.seq!==g.sequence || e.turn!==g.turn.number)return false;
  g.hmClock=g.turn.number;
  g.hm={actor:p.seat,seat,turn:g.turn.number,revision:g.revision,seq:g.sequence};
  pick(g,p.seat,"嬉战",options(g,p.seat));
  return true;
}
export function answer(g:Board,q:Menu,index:number){
  const r=g.hm,p=owner(g,"嬉战");
  if(!p || !r || g.prompt || q.actor!==p.seat || r.actor!==p.seat || r.seat!==g.turn.seat ||
    r.turn!==g.turn.number || r.seq!==g.sequence || r.revision+1!==g.revision || q.title!=="嬉战" ||
    !Number.isSafeInteger(index) || !q.options[index] || JSON.stringify(q.options)!==JSON.stringify(options(g,p.seat)))return false;
  const id=q.options[index].card;
  delete g.hm;
  if(id==null){
    cue(g,p.seat,"嬉战","loss",r.seat);
    g.stack.push({kind:"loseHp",target:p.seat,amount:1});
    return true;
  }
  const [as,branch]=effects[g.scenario.cards[id].suit];
  discard(g,id,detach(g,p,id,true,"discard"));
  emit(g,{type:"discard",actor:p.seat,card:id});
  g.hmDisabled=g.turn.number;
  cue(g,p.seat,"嬉战",branch,r.seat);
  // No second payment. The printed id anchors the virtual use, never its materials.
  const actor=branch==="wine"?r.seat:p.seat,target=branch==="draw"?p.seat:r.seat;
  commit(g,{actor,target,as,card:id,materials:[]},false);
  return true;
}
