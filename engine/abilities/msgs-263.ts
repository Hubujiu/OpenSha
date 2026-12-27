import {pilotMode} from "../contest/pilot.ts";
import type {Game,Player} from "../model.ts";
import {attached,discard,move,table} from "../movement.ts";
import {detach,draw,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {healOne,wounds} from "./jobs.ts";

export const zhong="msgs-263-classic";
export const zhongHui={versionKey:zhong,name:"钟会",gender:"男",faction:"魏",hp:4,
  skills:[zhong+"/sk-264",zhong+"/sk-265"]} as const;
export const expelKey=zhong+"/sk-273";
type Authority=Game & {quanPending?:{actor:number;seq:number}};
function ready(g:Game,p:Player,i:0|1){
  const h=p?.general;
  return pilotMode(g,zhong) && g.result===null && !g.draft && p?.life==="alive" && !!h &&
    "versionKey" in h && h.versionKey===zhong && has(p,zhongHui.skills[i]);
}
function announce(g:Game,actor:number,i:0|1|2,branchId:string){
  const origin={versionKey:zhong,skillId:["sk-264","sk-265","sk-273"][i],
    sourceId:i===2?"sk-265" as const:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:["权计","自立","排异"][i],...{origin}});
}
export function bonus263(g:Game,p:Player){
  return ready(g,p,0)?p.fields?.length??0:0;
}
// Exactly one independent offer per resolved point, never at end of play.
// The admission hook supplies the actual loss event and point index.
export function quanji(g:Authority,actor:number,damageSeq:number,point:number,accept:boolean){
  const p=g.players[actor],hit=g.events.find(e=>e.seq===damageSeq);
  if(!ready(g,p,0) || g.quanPending || hit?.type!=="damage" || hit.turn!==g.turn.number || hit.actor!==actor ||
     !Number.isInteger(point) || point<0 || point>=hit.amount || !accept)return false;
  const key=zhongHui.skills[0]+"/"+damageSeq+"/"+point;
  if(g.turn.flags.includes(key))return false;
  g.turn.flags.push(key);
  announce(g,actor,0,"store");
  draw(g,p,1);
  if(p.hand.length)g.quanPending={actor,seq:g.sequence};
  return true;
}
export function store263(g:Authority,actor:number,seq:number,id:number){
  const p=g.players[actor],q=g.quanPending;
  if(!q || q.actor!==actor || seq!==q.seq || !ready(g,p,0) || !p.hand.includes(id))return false;
  delete g.quanPending;
  move(g,id,detach(g,p,id),table);
  move(g,id,table,attached(actor));
  p.fields=[...p.fields??[],id];
  return true;
}
export function canZili(g:Game,p:Player){
  return ready(g,p,1) && g.turn.seat===p.seat && g.turn.phase==="prepare" &&
    !p.spent?.includes(zhongHui.skills[1]) && (p.fields?.length??0)>=3;
}
export function zili(g:Game,actor:number,seq:number,choice:"draw"|"heal"){
  const p=g.players[actor];
  if(seq!==g.sequence || !canZili(g,p) || (choice!=="draw" && choice!=="heal") ||
    choice==="heal" && p.hp>=p.maxHp)return false;
  p.spent=[...p.spent??[],zhongHui.skills[1]];
  announce(g,actor,1,choice);
  g.stack.push({kind:"loseMaxHp",target:actor,amount:1});
  if(choice==="heal")g.stack.push(healOne(actor));
  else draw(g,p,2);
  return true;
}
export function canPaiyi(g:Game,p:Player){
  return ready(g,p,1) && p.spent?.includes(zhongHui.skills[1])===true && p.withheld!==expelKey &&
    g.turn.phase==="play" && g.turn.seat===p.seat && !!p.fields?.length && !g.turn.flags.includes(expelKey);
}
export function paiyi(g:Game,actor:number,seq:number,id:number,target:number|null){
  const p=g.players[actor];
  if(target==null || seq!==g.sequence || !canPaiyi(g,p) || !p.fields?.includes(id) ||
    g.players[target]?.life!=="alive")return false;
  const t=g.players[target];
  g.turn.flags.push(expelKey);
  discard(g,id,detach(g,p,id));
  draw(g,t,2);
  const strike=t.hand.length>p.hand.length;
  announce(g,actor,2,strike?"strike":"supply");
  if(strike)g.stack.push(wounds(actor,target));
  return true;
}
