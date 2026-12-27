import type {Game} from "../model.ts";
import {deck,receive} from "../movement.ts";
import {randomIndex,remove} from "../zones.ts";
import {announce,drawN,owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {printed} from "./filters.ts";

export const peiXiu={versionKey:"msgs-4367-classic",skillIds:["sk-4369","sk-4368"]} as const;
export type Atlas={versionKey:string;actor:number;previous?:number;lastUseSeq?:number};
const rank=(n:number|undefined):n is number=>n!==undefined && Number.isInteger(n) && n>=1 && n<=13;

// Query before usage limits. This must not spend an action or advance history.
export function scale(s:Atlas,n:number|undefined){
  const p=s.previous;
  const valid=s.versionKey===peiXiu.versionKey && rank(n) && rank(p);
  return {unlimited:valid && n%p===0,draw:valid && p%n===0};
}

// Only call for a committed use (including off-turn use), never for a response
// or preview. A rankless use breaks the comparison chain.
export function atlasUse(g:Game,s:Atlas,useSeq:number,n:number|undefined){
  const p=g.players[s.actor],event=g.events[g.events.length-1];
  if(s.versionKey!==peiXiu.versionKey || !p || p.life!=="alive" || p.concealed ||
    !event || event.seq!==useSeq || event.type!=="play" || event.actor!==s.actor ||
    useSeq<=(s.lastUseSeq??-1))return;
  const result=scale(s,n);
  s.lastUseSeq=useSeq;
  s.previous=rank(n)?n:undefined;
  if(result.draw || result.unlimited)announce(g,s.actor,"行图");
  if(result.draw)g.stack.push(drawN(s.actor,1));
  return result;
}

export function gainRank(g:Game,actor:number,n:number){
  const pool=g.drawPile.filter(id=>g.scenario.cards[id].rank===n);
  if(!pool.length)return;
  const id=pool[randomIndex(g,pool.length)];
  remove(g.drawPile,id);
  receive(g,g.players[actor],id,deck);
}

export function grant(g:Game,s:Atlas,seq:number,cards:readonly number[]){
  const p=g.players[s.actor];
  if(s.versionKey!==peiXiu.versionKey || !p || p.life!=="alive" || p.concealed ||
    g.result || seq!==g.sequence || g.turn.seat!==s.actor || g.turn.phase!=="play" ||
    g.prompt?.kind!=="play" || cards.length<2 || new Set(cards).size!==cards.length ||
    cards.some(c=>!owned(p).includes(c)))return false;
  const sum=cards.reduce((v,c)=>v+printed(g,p,c).rank,0);
  announce(g,s.actor,"爵制");
  payment(g,cost(s.actor,"爵制",cards));
  gainRank(g,s.actor,sum%13 || 13);
  return true;
}
