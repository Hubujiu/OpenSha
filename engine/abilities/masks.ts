import { enqueueEffects } from "../atomic/stack.ts";
import {maskPool as pool,maskOptions as options} from "./acquisition.ts";
import type { Seat } from "../cards.ts";
import type { Game,Option,Player } from "../model.ts";
import { pick,randomIndex } from "../zones.ts";
import { has } from "./loadout.ts";
import { announce } from "./jobs.ts";
import { trainingLoadout } from "./loadout-policy.ts";
import { printedAbility } from "./training.ts";

const plan=trainingLoadout.masks;

/** Use only the compiled roster. No user labels, callback strings or
 * special entitlements are transferable. Indices never leave owner view. */
export type MaskBook={
  owner:Seat;cards:readonly number[];owed:number;
  window:"开局"|"回合开始"|"回合结束"|null;
};
export type Mask={kind:"mask";actor:Seat} & (
  {name:"开局"|"回合开始"|"回合结束"} |
  {name:typeof plan.gain;left:number;gain?:boolean} |
  {name:"保留"} |
  {name:"亮出";id:number;skill:string}
);

function available(g:Game) {
  const occupied=g.scenario.seats.map(p=>p.general?.name);
  return pool.map((_,i)=>i).filter(i=>!g.masks!.cards.includes(i) &&
    !occupied.includes(pool[i].name) && options(i).length);
}
function add(g:Game,ids:readonly number[]) {
  const m=g.masks!;
  g.masks={...m,cards:[...m.cards,ids[randomIndex(g,ids.length)]]};
}

export function openingMasks(g:Game) {
  if(!g.scenario.training)return;
  const p=g.players.find(q=>printedAbility(g.scenario.seats[q.seat],plan.collect) && has(q,plan.collect));
  if(!p)return;
  g.masks={owner:p.seat,cards:[],owed:0,window:null};
  for(let i=0;i<plan.opening;i++)add(g,available(g));
  enqueueEffects(g,{kind:"mask",actor:p.seat,name:"开局"});
}

export function invite(g:Game,p:Player,damage:number) {
  const book=g.masks;
  if(!book || book.owner!==p.seat || p.silenced)return;
  g.masks={...book,owed:book.owed+damage};
  enqueueEffects(g,{kind:"mask",name:plan.gain,actor:p.seat,left:damage});
}

export function maskSnapshot(g:Game){
  const m=g.masks;
  if(!m)return null;
  const p=g.players[m.owner],hero=p.general!;
  return {...m,name:p.mask?.name??"",skill:p.mask?.skill??"",faction:hero.faction,gender:hero.gender};
}

export function masksLegal(g:Game,t:Game){
  const a=g.masks,b=t.masks;
  if(!a || !b)return !a && !b;
  if(a.owner!==b.owner || !a.cards.every((key,j)=>b.cards[j]===key))return false;
  const p=g.players[a.owner],q=t.players[a.owner],base=g.scenario.seats[a.owner].general!;
  if(!g.scenario.training || !printedAbility(g.scenario.seats[a.owner],plan.collect) ||
    !q.general || q.general.name!==base.name || q.general.hp!==base.hp || q.general.versionKey!==undefined ||
    q.general.portable!==undefined || !Number.isSafeInteger(b.owed) || b.owed<0)return false;
  const x=p.mask,y=q.mask;
  if(b!==a){
    const paid=t.changes[a.owner].reduce((sum,d)=>sum+(d.kind===0?d.amount:0),0);
    if(b.cards.length+b.owed>a.cards.length+a.owed+paid ||
      b.cards.length!==new Set(b.cards).size ||
      b.cards.some(i=>!pool[i] || g.scenario.seats.some(s=>s.general?.name===pool[i].name)))return false;
  }
  if(b.window && t.prompt?.actor!==a.owner)return false;
  if(q.silenced)return !y && q.general===base;
  if(!y || y!==x && (!a.window || g.prompt?.actor!==a.owner))return false;
  const id=b.cards.find(id=>pool[id].name===y.name);
  if(id==null)return false;
  const hero=revealable(id,y.skill);
  return !!hero && q.general.gender===hero.gender && q.general.faction===hero.faction &&
    q.general.skills.length===base.skills.length+1 && q.general.skills.at(-1)===y.skill &&
    base.skills.every((skill,i)=>q.general!.skills[i]===skill);
}

export function revealable(id:number,skill:string) {
  return options(id).includes(skill)?pool[id]:undefined;
}

export function privateMasks(m:MaskBook) {
  return m.cards.map(id=>({name:pool[id].name,skills:options(id)}));
}

export function dropMask(g:Game,p:Player) {
  if(g.masks?.owner!==p.seat)return;
  p.general=g.scenario.seats[p.seat].general;
  delete p.mask;
}

export function maskPriority(skill:string,start:boolean,p:Pick<Player,"hp"|"maxHp">){
  for(const row of plan.scores){
    const keys:readonly string[]=row.keys;
    if(keys.includes(skill) && (!row.wounded || p.hp<p.maxHp))return start?row.start:row.end;
  }
  return 0;
}

export function mask(g:Game,e:Mask) {
  const {actor}=e,p=g.players[actor],book=g.masks;
  if(!book || actor!==book.owner || !g.scenario.training || !printedAbility(g.scenario.seats[actor],plan.collect))
    throw Error("Mask collection missing");
  if(e.name===plan.gain){
    if(!e.left)return;
    if(p.life!=="alive" || !has(p,plan.gain)){
      g.masks={...book,owed:book.owed-e.left};
      return;
    }
    const ids=available(g);
    if(!ids.length){g.masks={...book,owed:book.owed-e.left};return}
    if(e.gain===undefined){
      pick(g,actor,plan.gain+" · 余 "+e.left+" 次",[
        {label:"获得"+plan.collect,priority:plan.gainPriority,steps:[{...e,gain:true}]},
        {label:"放弃",steps:[{...e,gain:false}]},
      ]);
      return;
    }
    g.masks={...book,owed:book.owed-1};
    if(e.gain){
      add(g,ids);
      announce(g,actor,plan.gain);
    }
    if(e.left>1)enqueueEffects(g,{kind:"mask",actor,name:plan.gain,left:e.left-1});
    return;
  }
  if(p.life!=="alive" || !has(p,plan.collect))return;
  if(e.name==="保留" || e.name==="亮出"){
    if(!book.window)throw Error("No active declaration window");
    g.masks={...book,window:null};
    if(e.name==="保留")return;
    const hero=revealable(e.id,e.skill),base=g.scenario.seats[actor].general!;
    if(!hero || !book.cards.includes(e.id))throw Error("Unavailable mask");
    p.mask={name:hero.name,skill:e.skill};
    p.general=Object.freeze({...base,gender:hero.gender,faction:hero.faction,
      skills:Object.freeze([...base.skills,e.skill])});
    announce(g,actor,plan.collect);
    return;
  }
  const choices:Option[]=[],start=e.name!=="回合结束";
  for(const id of book.cards)for(const skill of options(id)){
    const hero=pool[id];
    if(p.mask?.name===hero.name && p.mask.skill===skill)continue;
    choices.push({label:hero.name+" · "+skill,priority:maskPriority(skill,start,p),
      steps:[{kind:"mask",actor,name:"亮出",id,skill}]});
  }
  if(p.mask)choices.push({label:"保留",priority:maskPriority(p.mask.skill,start,p)+plan.retainBonus,steps:[{kind:"mask",actor,name:"保留"}]});
  g.masks={...book,window:e.name};
  pick(g,actor,plan.collect+" · "+e.name,choices);
}
