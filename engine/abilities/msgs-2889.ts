import type {Action,Game} from "../model.ts";
import {aliases} from "../generated.ts";
import {distance,has} from "../rules.ts";
import {draw,emit} from "../zones.ts";

const versionKey="msgs-2889-classic",jiao=versionKey+"/sk-2918",dan=versionKey+"/sk-2919";
export const guo2889={versionKey,name:"郭皇后",gender:"女",faction:"魏",hp:3,skills:[jiao,dan]} as const;
type State=Game & {edict?:{actor:number;card:number;writer:number;turn:number};decreeLevel?:number};
function owns(g:Game,a:number,key:string){
  const p=g.players[a],h=p?.general;
  return !!g.scenario.identity && !g.draft && g.result===null && p?.life==="alive" &&
    h?.name===guo2889.name && "versionKey" in h && h.versionKey===versionKey && has(p,key);
}
function publish(g:Game,actor:number,key:string,branchId:string){
  const origin={versionKey,sourceId:"printed" as const,skillId:key===jiao?"sk-2918":"sk-2919",branchId};
  emit(g,{type:"skill",actor,name:key===jiao?"矫诏":"殚心",...{origin}});
}
export function writers(g:State,actor:number){
  if(!owns(g,actor,jiao) || actor!==g.turn.seat || g.turn.phase!=="play" ||
     g.turn.flags.includes(jiao) || !g.players[actor].hand.length)return [];
  if(g.decreeLevel===2)return [actor];
  const others=g.players.filter(t=>t.life==="alive" && t.seat!==actor).map(t=>t.seat);
  const nearest=Math.min(...others.map(t=>distance(g,actor,t)));
  return others.filter(t=>distance(g,actor,t)===nearest);
}
export function reveal2889(g:State,actor:number,revision:number,card:number|null,writer:number){
  if(g.prompt || revision!==g.revision || card===null || !writers(g,actor).includes(writer) ||
    !g.players[actor].hand.includes(card))return false;
  g.turn.flags.push(jiao);
  g.edict={actor,writer,card,turn:g.turn.number};
  emit(g,{type:"reveal",actor,card});
  return true;
}
export function names2889(g:State,viewer:number){
  const w=g.edict;
  if(!w || viewer!==w.writer || w.turn!==g.turn.number || !owns(g,w.actor,jiao) ||
     !g.players[w.actor].hand.includes(w.card))return [];
  return aliases.filter(name=>g.scenario.cards.some(c=>c.name===name &&
    (c.family==="基本" || !!g.decreeLevel && c.family==="锦囊")));
}
export function declare2889(g:State,writer:number,revision:number,name:string){
  const w=g.edict;
  if(g.prompt || revision!==g.revision || !w || !names2889(g,writer).some(k=>k===name))return false;
  delete g.edict;
  g.turn.flags.push("jiao/"+w.actor+"/"+w.card+"/"+name);
  publish(g,w.actor,jiao,writer===w.actor?"self":"nearest");
  return true;
}
function marked(g:Game,a:number,id:number,name:string|undefined){
  return name && a===g.turn.seat && g.turn.flags.includes("jiao/"+a+"/"+id+"/"+name);
}
// Conversions are supplied by the regular materials dispatcher. Apply the
// no-self restriction to the resolved declaration, never the natural face.
export function allowed2889(g:Game,a:Action){
  if((a.type!=="play" && a.type!=="respond") || !marked(g,a.actor,a.card,a.as))return true;
  if(a.type==="respond")return g.prompt?.kind!=="rescue" || g.prompt.target!==a.actor;
  if(a.target===a.actor || a.extra?.includes(a.actor))return false;
  const face=g.scenario.cards.find(c=>c.name===a.as);
  return a.target!==null || face?.effect.kind==="invasion" ||
    face?.effect.kind==="attack" && face.effect.aim==="allOthers";
}
export function used2889(g:Game){
  const e=g.events.at(-1);
  if((e?.type==="play" || e?.type==="respond") && marked(g,e.actor,e.card,e.as))
    publish(g,e.actor,jiao,"use");
}
export function danWindow(g:State){
  const e=g.stack.at(-1);
  if(e?.kind==="afterDamage" && !e.reaction && e.amount>0 && !("danDone" in e) && owns(g,e.actor,dan))
    return {actor:e.actor,level:g.decreeLevel??0};
}
export function danxin(g:State,actor:number,revision:number,choice:"draw"|"upgrade"|null){
  const w=danWindow(g),e=g.stack.at(-1);
  if(g.prompt || revision!==g.revision || w?.actor!==actor || e?.kind!=="afterDamage" ||
    choice==="upgrade" && w.level>=2)return false;
  g.stack[g.stack.length-1]={...e,...{danDone:true}};
  if(!choice)return false;
  if(choice==="draw"){publish(g,actor,dan,"draw");draw(g,g.players[actor],1)}
  else {g.decreeLevel=w.level+1;publish(g,actor,dan,w.level?"author":"trick")}
  return true;
}
