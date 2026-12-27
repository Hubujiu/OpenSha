import {fall} from "./identity.ts";
import * as song from "./abilities/msgs-5366.ts";
import { resolveEffect } from "./effects.ts";

export function init(g,i){return song.startSong(i)}
export function start(g,i,s,say){say(song.treasury(g,s,song.song.yijin),"亿金")}
export function before(g,i,s,say,e){
  if(e.kind==="phase" && song.skipNext(g,s,e.phase) && !g.turn.skipped.includes(e.phase))
    g.turn.skipped.push(e.phase);
  if(e.kind==="next" || e.kind==="start"){
    const heal=song.closeTurn(g,s);
    if(heal){g.stack.push(heal);return true}
  }
}
export function phase(g,i,s,say){
  const cost=song.phaseStart(g,s);
  if(cost)resolveEffect(g,cost);
  if(g.turn.seat!==i || g.turn.phase!=="play")return;
  const target=g.players.find(p=>p.seat!==i && p.life==="alive" && !song.heldBy(s,p.seat));
  const item=["通神","厚任","拥蔽","金迷","贾凶","膴仕"].find(name=>s.reserve.includes(name));
  if(target && item)say(song.grant(g,s,song.song.yijin,g.revision,target.seat,item),"亿金");
}
export function step(g,i,s,say,e){
  if(e.kind==="start" && e.seat===i){
    const death=song.turnStart(g,s,song.song.yijin);
    if(death){say(death.address,"亿金");fall(g,g.players[i],death.source,true);}
  }
  if(e.kind==="phaseBody" && e.phase==="draw" && !g.prompt){
    const count=song.modifiers(g,s,g.turn.seat).extraDraw;
    if(count)resolveEffect(g,{kind:"draw",actor:g.turn.seat,count});
  }
}
export function play(g,i,s,say){
  if(i!==g.turn.seat || g.prompt?.kind!=="play")return;
  const others=g.players.filter(p=>p.seat!==i && p.life==="alive");
  if(others.length<2)return;
  const r=song.guanzong(g,s,song.song.guanzong,g.revision,[others[0].seat,others[1].seat]);
  if(!r)return;
  say(r.address,"惯纵");
  g.prompt=null;
  g.stack.push({kind:"resume"},r.step);
}
export function handDelta(g,i,s,p){return song.modifiers(g,s,p.seat).handDelta}
export function preHp(g,i,s,say,e,amount){return amount>0 && song.prevents(s,e.target,e.nature)}
