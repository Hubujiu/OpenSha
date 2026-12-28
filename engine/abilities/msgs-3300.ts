import type {Game} from "../model.ts";
import {statusChange} from "../status.ts";
import {canTake} from "../ruleset/permissions.ts";
import {draw,emit} from "../zones.ts";
import {has} from "./loadout.ts";
import {cost,payment} from "./payment.ts";

const versionKey="msgs-3300-classic",jun=versionKey+"/sk-3301",yu=versionKey+"/sk-3302";
export const man3300={name:"满宠",versionKey,hp:3,gender:"男",faction:"魏",skills:[jun,yu]} as const;
export type ManDecision={actor:number;target:number;skill:string;shown:number[];turn:number};
type Table=Game & {manDecision?:ManDecision};
function ready(g:Table,actor:number,key:string){
  const p=g.players[actor],h=p?.general;
  return !g.manDecision && g.result===null && !g.draft && !!g.scenario.identity && p?.life==="alive" &&
    h?.name===man3300.name && "versionKey" in h && h.versionKey===versionKey && has(p,key);
}
function category(g:Game,id:number){
  const family=g.scenario.cards[id].family;
  return family==="延时"?"锦囊":family;
}
function cue(g:Game,actor:number,key:string,branchId:string){
  const origin={versionKey,skillId:key===jun?"sk-3301":"sk-3302",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:key===jun?"峻刑":"御策",...{origin}});
}
export function junCards(g:Table,actor:number){
  if(!ready(g,actor,jun) || g.turn.seat!==actor || g.turn.phase!=="play" || g.turn.flags.includes(jun) ||
    !g.players.some(p=>p.seat!==actor && p.life==="alive"))return [];
  return g.players[actor].hand.filter(id=>canTake(g,actor,actor,false,id));
}
export function junxing(g:Table,actor:number,revision:number,target:number,cards:number[]|null){
  if(!cards?.length || g.revision!==revision || g.prompt || actor===target || g.players[target]?.life!=="alive")return false;
  const pool=junCards(g,actor);
  if(cards.some(id=>!pool.includes(id)) || new Set(cards).size!==cards.length)return false;
  g.turn.flags.push(jun);
  g.manDecision={actor,target,skill:jun,shown:cards.slice(),turn:g.turn.number};
  payment(g,cost(actor,"峻刑",cards));
  return true;
}
export function yuceCards(g:Table,actor:number){
  const e=g.stack.at(-1);
  if(!ready(g,actor,yu) || e?.kind!=="afterDamage" || e.actor!==actor || e.amount<=0 || e.reaction ||
    "yuceDone" in e || e.source==null || g.players[e.source]?.life!=="alive")return [];
  return g.players[actor].hand.slice();
}
export function yuce(g:Table,actor:number,revision:number,card:number|null){
  const e=g.stack.at(-1),pool=yuceCards(g,actor);
  if(g.prompt || !pool.length || g.revision!==revision || e?.kind!=="afterDamage" || e.source==null ||
     (card!==null && !pool.includes(card)))return false;
  g.stack[g.stack.length-1]={...e,...{yuceDone:true}};
  if(card===null)return false;
  g.manDecision={actor,target:e.source,skill:yu,shown:[card],turn:g.turn.number};
  emit(g,{type:"reveal",actor,card});
  return true;
}
// Only the deciding seat sees its own legal discards. All compared cards
// are already public and the original discard is paid exactly once.
export function replies3300(g:Table,viewer:number){
  const w=g.manDecision;
  if(g.result!==null || !w || w.turn!==g.turn.number || w.target!==viewer || g.players[viewer]?.life!=="alive")return;
  const blocked=new Set(w.shown.map(id=>category(g,id)));
  return {jun:w.skill===jun,count:w.shown.length,cards:g.players[viewer].hand.filter(id=>
    !blocked.has(category(g,id)) && canTake(g,viewer,viewer,false,id))};
}
export function reply3300(g:Table,viewer:number,revision:number,card:number|null){
  const w=g.manDecision,p=g.players[viewer],options=replies3300(g,viewer);
  if(g.prompt || revision!==g.revision || !w || !options || card!==null && !options.cards.includes(card))return false;
  delete g.manDecision;
  if(card!==null){
    payment(g,cost(viewer,options.jun?"峻刑":"御策",[card]));
    cue(g,w.actor,w.skill,"discard");
  }else if(options.jun){
    statusChange(g,p,"manFlip",w.actor);
    emit(g,{type:"flip",actor:viewer,active:p.faceDown});
    draw(g,p,options.count);
    cue(g,w.actor,w.skill,"flip");
  }else{
    g.stack.push({kind:"heal",actor:w.actor,amount:1});
    cue(g,w.actor,w.skill,"heal");
  }
  return true;
}
