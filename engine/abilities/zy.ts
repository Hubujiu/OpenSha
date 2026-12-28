import type {Game,Prompt,Use,Option} from "../model.ts";
import {discard,move,receive,gear,delay,stored} from "../movement.ts";
import {detach,emit,pick,def} from "../zones.ts";
import {has,muted} from "./loadout.ts";
import {owned} from "./jobs.ts";
import {printed} from "./filters.ts";
import {heal} from "../damage.ts";
import {rule} from "../vm.ts";
import {slots} from "./slots.ts";

export const hero={name:"宗预",versionKey:"msgs-3683-classic",gender:"男" as const,hp:3,revision:41803,faction:"蜀" as const,skills:[]};
type Stage="target"|"first"|"second"|"reward"|"guard";
type Request={owner:number,actor:number,stage:Stage,target:number,first?:number,use?:Use};
type Pending=Request & {seq:number,turn:number,revision:number};
export type Board=Game & {zy?:Pending,zyPrepared?:number};
type Menu=Extract<Prompt,{kind:"pick"}>;
const titles={target:"直辩 · 选择对手",first:"直辩 · 选牌",second:"直辩 · 应辩",reward:"直辩 · 胜出",guard:"御严 · 交牌或取消"};
function valid(g:Board,i:number,skill:string){
  const p=g.players[i],h=p?.general;
  return !!h && "versionKey" in h && h.versionKey===hero.versionKey && "revision" in h && h.revision===41803 &&
    h.name===hero.name && h.gender==="男" && h.hp===3 && h.faction==="蜀" && !h.skills.length && !h.portable?.length &&
    p.life==="alive" && !p.concealed && !muted(p) && p.withheld!==skill && !g.result && !g.draft &&
    !!g.scenario.identity && !g.scenario.contest && !g.scenario.training;
}
function cue(g:Board,r:Request,branchId:string){
  const guard=r.stage==="guard",name=guard?"御严":"直辩";
  const origin={versionKey:hero.versionKey,skillId:guard?"sk-3688":"sk-3687",sourceId:"printed",branchId};
  const e={type:"skill" as const,name,actor:r.owner,target:r.target,origin};
  emit(g,e);
}
function field(g:Game,i:number,j:number){
  const p=g.players[i],t=g.players[j];
  const ids=slots.flatMap(k=>p.equipment[k]==null && !p.disabled?.includes(k) && t.equipment[k]!=null?[t.equipment[k]!]:[]);
  for(const d of t.delays)if(!p.delays.some(x=>def(g,x).name===def(g,d).name) && !has(p,"谦节"))ids.push(d.card);
  return ids;
}
function relocate(g:Game,i:number,j:number,id:number){
  const p=g.players[i],t=g.players[j],slot=slots.find(k=>t.equipment[k]===id);
  if(!slot){
    const d=t.delays.find(x=>x.card===id)!;
    move(g,id,detach(g,t,id),delay(i));
    p.delays.push(d);
    return;
  }
  if(slot==="treasure"){
    for(const c of t.storage)move(g,c,stored(j),stored(i));
    p.storage=t.storage;
    t.storage=[];
  }
  move(g,id,detach(g,t,id),gear(i));
  p.equipment[slot]=id;
}
function options(g:Board,r:Request):Option[]{
  const {actor,owner,target,stage,use}=r,p=g.players[owner],t=g.players[target],a=g.players[actor];
  const pass={label:"放弃",steps:[]};
  const cardOption=(card:number):Option=>({card,label:g.scenario.cards[card].name+" "+printed(g,a,card).rank,steps:[]});
  if(!valid(g,owner,stage==="guard"?"御严":"直辩") || t.life!=="alive")return [];
  if(stage==="guard"){
    if(!use || use.target!==owner || actor!==use.actor || use.as!=null || use.materials || use.judging ||
      !g.resolving.includes(use.card) || a.hp<=p.hp || actor===owner)return [];
    const c=g.scenario.cards[use.card];
    if(c.effect.kind!=="attack" || c.effect.aim!=="other")return [];
    return [...owned(a).filter(id=>printed(g,a,id).rank>c.rank).map(cardOption),{label:"取消此目标",steps:[]}];
  }
  if(g.turn.seat!==owner || g.turn.phase!=="prepare")return [];
  if(stage==="reward"){
    const list:Option[]=[];
    for(const card of field(g,owner,target)){
      const name=g.scenario.cards[card].name;
      list.push({card,label:"移动 "+name,steps:[]});
      if(p.hp<p.maxHp)list.push({card,label:"背水 "+name,steps:[]});
    }
    if(p.hp<p.maxHp)list.push({label:"回复",steps:[]});
    return [...list,pass];
  }
  if(!p.hand.length)return [];
  if(stage==="target"){
    const list=g.players.filter(b=>b!==p && b.life==="alive" && b.hand.length && !has(b,"谦节"))
      .map(b=>({target:b.seat,label:"座位 "+(b.seat+1),steps:[]}));
    return list.length?[...list,pass]:[];
  }
  if(!t.hand.length || has(t,"谦节") || (stage==="second" && !p.hand.includes(r.first!)))return [];
  return a.hand.map(cardOption);
}
function ask(g:Board,r:Request){
  const opts=options(g,r);
  if(!opts.length || g.prompt || g.zy)return false;
  g.zy={...r,seq:g.sequence,turn:g.turn.number,revision:g.revision};
  pick(g,r.actor,titles[r.stage],opts);
  return true;
}
export function prepare(g:Board,owner:number){
  const e=g.events.at(-1);
  if(e?.type!=="phase" || e.phase!=="prepare" || e.actor!==owner || e.turn!==g.turn.number || e.seq!==g.sequence)return false;
  if(g.zyPrepared===e.seq || !ask(g,{owner,target:owner,actor:owner,stage:"target"}))return false;
  g.zyPrepared=e.seq;
  return true;
}
export function guard(g:Board,use:Use){
  return !("zyPaid" in use) && use.target!=null && ask(g,{owner:use.target,actor:use.actor,target:use.actor,stage:"guard",use});
}
export function answer(g:Board,q:Menu,index:number){
  const r=g.zy;
  if(!r || g.prompt || r.actor!==q.actor || r.seq!==g.sequence || r.turn!==g.turn.number || r.revision+1!==g.revision ||
     q.title!==titles[r.stage] || !Number.isSafeInteger(index) || !q.options[index] ||
     JSON.stringify(q.options)!==JSON.stringify(options(g,r)))return false;
  const {stage,owner,target,actor}=r,p=g.players[owner],t=g.players[target],o=q.options[index],id=o.card;
  delete g.zy;
  if(stage==="guard"){
    cue(g,r,id==null?"cancel":"give");
    if(id!=null){
      const use={...r.use!,zyPaid:true};
      g.stack.push({kind:"target",use});
      receive(g,p,id,detach(g,t,id));
    }
    return true;
  }
  if(stage==="target"){
    if(o.target==null)return true;
    const next={owner,target:o.target,actor,stage:"first" as const};
    cue(g,next,"compare");
    return ask(g,next);
  }
  if(stage==="first")return ask(g,{owner,target,actor:target,stage:"second",first:id});
  if(stage==="second"){
    const first=r.first!,won=rule("rankWin",printed(g,p,first).rank,printed(g,t,id!).rank);
    emit(g,{type:"reveal",actor:owner,card:first});
    emit(g,{type:"reveal",actor:target,card:id!});
    discard(g,first,detach(g,p,first));
    discard(g,id!,detach(g,t,id!));
    if(!won){
      cue(g,r,"loss");
      g.stack.push({kind:"loseHp",target:owner,amount:1});
      return true;
    }
    return ask(g,{owner,target,actor:owner,stage:"reward"});
  }
  if(o.label==="放弃")return true;
  const both=o.label.startsWith("背水");
  cue(g,r,both?"both":id!=null?"move":"heal");
  if(id!=null)relocate(g,owner,target,id);
  if(both || id==null)heal(g,p,1);
  if(both && !g.turn.skipped.includes("draw"))g.turn.skipped.push("draw");
  return true;
}
