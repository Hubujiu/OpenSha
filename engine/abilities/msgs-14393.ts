import type {Game,Player,Use} from "../model.ts";
import {deck,discard,move,receive,table} from "../movement.ts";
import {detach,emit,randomIndex,remove} from "../zones.ts";
import {has} from "./loadout.ts";
import {canTake} from "../ruleset/permissions.ts";
const v="msgs-14393-classic";
export const louGui={versionKey:v,name:"势娄圭",hp:3,faction:"魏",gender:"男",
  skills:[v+"/sk-14394",v+"/sk-14395"]} as const;
type Board=Game & {lou14393?:readonly number[]};
function ready(g:Game,p:Player,i:0|1){
  const h=p?.general;
  return !!g.scenario.identity && !g.draft && !g.result && g.turn.seat===p?.seat && g.turn.phase==="play" &&
    p.life==="alive" && !!h && "versionKey" in h && h.versionKey===v && has(p,louGui.skills[i]);
}
function cue(g:Game,actor:number,i:0|1,branchId:string){
  const origin={versionKey:v,skillId:i?"sk-14395":"sk-14394",sourceId:"printed" as const,branchId};
  emit(g,{type:"skill",actor,name:i?"急御":"灌沙",...{origin}});
}
// Private pile search with a complete ledger. Restore skipped cards in
// reverse removal order. Never shuffle the waste on a miss.
export function pickPile(g:Game,actor:number,matches:(id:number)=>boolean){
  const ids=g.drawPile.filter(matches);
  if(!ids.length)return;
  const id=ids[randomIndex(g,ids.length)],rest=g.drawPile.splice(g.drawPile.indexOf(id)+1);
  for(let i=rest.length-1;i>=0;i--)move(g,rest[i],deck,table);
  remove(g.drawPile,id);move(g,id,deck,table);
  for(const x of rest){move(g,x,table,deck);g.drawPile.push(x)}
  receive(g,g.players[actor],id,table);
  return id;
}
const group=(g:Game,id:number)=>g.scenario.cards[id].family==="延时"?"锦囊":g.scenario.cards[id].family;
export function sandCards(g:Game,p:Player){
  if(!ready(g,p,0) || p.spent?.includes(louGui.skills[0]))return [];
  const pool=[...p.hand,...Object.values(p.equipment)];
  return g.drawPile.filter(i=>group(g,i)==="基本").length>=pool.length?pool:[];
}
export function guansha(g:Game,actor:number,seq:number,accept:boolean){
  const p=g.players[actor],cards=sandCards(g,p);
  if(!accept || seq!==g.sequence || !cards.length)return false;
  p.spent=[...p.spent??[],louGui.skills[0]];
  cue(g,actor,0,"replace");
  for(const id of cards)discard(g,id,detach(g,p,id,id===cards[0]));
  const names=new Set(cards.map(()=>g.scenario.cards[pickPile(g,actor,i=>group(g,i)==="基本")!].name));
  for(const _ of names)g.turn.flags.push("guansha/14393");
  return true;
}
export function louCosts(g:Board,p:Player){
  if(!ready(g,p,1) || g.turn.flags.includes(louGui.skills[1]))return [];
  return p.hand.filter(id=>canTake(g,p.seat,p.seat,false,id));
}
const second=louGui.skills[1]+"/second";
export function jiyu14393(g:Board,actor:number,seq:number,id:number|null){
  const p=g.players[actor];
  if(id==null || seq!==g.sequence || !louCosts(g,p).includes(id))return false;
  const repeat=g.turn.flags.includes(second);
  g.turn.flags.push(louGui.skills[1]);
  cue(g,actor,1,repeat?"repeat":"first");
  discard(g,id,detach(g,p,id));emit(g,{type:"discard",actor,card:id});
  const gains:number[]=[];
  for(const kind of ["基本","锦囊","装备"])if(kind!==group(g,id)){
    const next=pickPile(g,actor,i=>group(g,i)===kind);
    if(next!=null)gains.push(next);
  }
  if(!repeat && gains.length)g.lou14393=gains;
  return true;
}
export function used14393(g:Board,u:Pick<Use,"actor"|"materials"|"card">){
  if(!g.lou14393 || !ready(g,g.players[u.actor],1) || !g.turn.flags.includes(louGui.skills[1]))return;
  const ids=u.materials??[u.card];
  g.lou14393=g.lou14393.filter(i=>!ids.includes(i));
  if(!g.lou14393.length){
    delete g.lou14393;
    g.turn.flags=g.turn.flags.filter(f=>f!==louGui.skills[1]);
    g.turn.flags.push(second);
  }
}
