import {classicDian,askXun,askWang} from "./abilities/msgs-2217.ts";
import {classicYue,press,answerYue} from "./abilities/msgs-2224.ts";
// Jobs outside the public rule language deal with hidden cards or costs.
// The public interface is still a stamped choice, never an executable hook.
import { cost } from "./abilities/payment.ts";
import { printed } from "./abilities/filters.ts";
import type { Seat } from "./cards.ts";
import { isBlack,pip } from "./cards.ts";
import type { Game,Player,Effect,Option,Use,DamageEffect,Phase } from "./model.ts";
import { rule } from "./vm.ts";
import { deck, processCard } from "./movement.ts";
import { emit, pick, takeBottom } from "./zones.ts";
import { distance,has,publicName,attackRange,seatOrder } from "./rules.ts";

type Personal = "神智"|"恂恂"|"机捷";
type Interaction = "妄尊"|"骁果"|"应战"|"耀武"|"急援"|"狂斧";
type Repeated = "忘隙"|"淑慎";
export type TraitJob = {kind:"trait";actor:Seat} & (
  {name:Personal} | {name:Interaction;target:Seat} |
  {name:Repeated;target:Seat;left:number}
);

const quit:Option={label:"放弃",steps:[]};
const draw=(actor:Seat,count=1):Effect=>({kind:"draw",actor,count});
const announce=(actor:Seat,name:string):Effect=>({kind:"logSkill",actor,name});
const drop=(actor:Seat,card:number):Effect=>({kind:"discard",actor,card});
const heal=(actor:Seat):Effect=>({kind:"heal",actor,amount:1});
const tag=(g:Game,id:number)=>pip(g.scenario.cards[id])+" "+g.scenario.cards[id].name;
const self=(actor:Seat,name:Personal):TraitJob=>({kind:"trait",actor,name});
const pair=(actor:Seat,target:Seat,name:Interaction):TraitJob=>({kind:"trait",actor,target,name});

export function phaseTraits(g:Game,p:Player,phase:Phase){
  const target=p.seat;
  if(phase==="draw" && has(p,"恂恂"))g.stack.push(self(target,"恂恂"));
  if(phase!=="prepare" && phase!=="end")return;
  const name=phase==="prepare"?"妄尊":"骁果";
  for(const seat of seatOrder(g,target).reverse()){
    if(seat!==target && has(g.players[seat],name))g.stack.push(pair(seat,target,name));
  }
  if(phase==="prepare" && has(p,"神智"))g.stack.push(self(target,"神智"));
}

export function healedTraits(g:Game,p:Player,amount:number){
  if(has(p,"淑慎"))g.stack.push({kind:"trait",actor:p.seat,target:p.seat,left:amount,name:"淑慎"});
}

export function damageTraits(g:Game,e:DamageEffect,amount:number){
  const {source,target}=e;
  if(source===null || source===target)return;
  const a=g.players[source], b=g.players[target];
  if(has(b,"忘隙"))g.stack.push({kind:"trait",actor:target,target:source,left:amount,name:"忘隙"});
  if(has(a,"忘隙"))g.stack.push({kind:"trait",actor:source,target,left:amount,name:"忘隙"});
  if(e.slash && g.turn.phase==="play" && g.turn.seat===source && has(a,"狂斧") &&
      !g.turn.flags.includes("狂斧")){
    g.turn.flags.push("狂斧");
    g.stack.push(pair(source,target,"狂斧"));
  }
}

export function beforeDamageTraits(g:Game,e:DamageEffect){
  const {source,target}=e;
  if(!e.slash || source===null || g.players[target].life!=="alive" || !has(g.players[target],"耀武"))return;
  const costs=e.materials??(e.card==null?[]:[e.card]);
  if(costs.length && costs.every(id=>!isBlack(printed(g,g.players[source],id))))g.stack.push(pair(target,source,"耀武"));
}

export function giftTraits(g:Game,actor:Seat,target:Seat){
  if(actor!==target && has(g.players[actor],"急援"))g.stack.push(pair(actor,target,"急援"));
}

export function guardTarget(g:Game,u:Use,t:Player){
  if(u.guarded)return false;
  const next={...u,guarded:true},options:Option[]=[];
  for(const guard of g.players){
    if(guard.life!=="alive" || !has(guard,"同疾"))continue;
    for(const cost of [...t.hand,...Object.values(t.equipment)]){
      const range=attackRange(g,t,cost);
      const d=distance(g,t.seat,guard.seat,cost);
      if(!rule("redirect",guard.seat,u.actor,t.seat,Number(u.chosen?.includes(guard.seat)??false),d,range))continue;
      options.push({label:tag(g,cost)+" → "+publicName(guard),card:cost,target:guard.seat,
        steps:[announce(guard.seat,"同疾"),drop(t.seat,cost),{kind:"target",use:{...next,target:guard.seat}}]});
    }
  }
  if(!options.length)return false;
  pick(g,t.seat,"同疾 · 弃一张牌转移杀",[...options,{label:"保留目标",steps:[{kind:"target",use:next}]}]);
  return true;
}

export function resolveTrait(g:Game,e:TraitJob){
  const {actor,name}=e, owner=g.players[actor];
  if(owner.life==="dead")return;
  if(classicDian(owner)){
    if(name==="恂恂")return askXun(g,owner);
    if(name==="忘隙")return askWang(g,e);
  }
  if(e.name==="骁果" && classicYue(owner))return press(g,owner,e.target);
  if(e.name==="应战" && classicYue(g.players[e.target]))return answerYue(g,owner,e.target);
  if(name!=="应战" && !has(owner,name))return;
  const log=announce(actor,name);
  const offer=(label:string,steps:Effect[],priority=1)=>pick(g,actor,name,[{label,priority,steps:[log,...steps]},quit]);
  switch(e.name){
    case "神智":{
      const n=owner.hand.length;
      if(!n)return;
      const recover=rule("sacrifice",n,owner.hp);
      offer("弃置所有手牌",[
        cost(actor,name,owner.hand),...(recover?[heal(actor)]:[])
      ],recover && owner.hp<owner.maxHp?1:-1);
      return;
    }
    case "恂恂":
      if(g.drawPile.length+g.discardPile.length)offer("观看牌堆顶四张",[
        {kind:"stars",actor,title:name,look:4,keep:2,remaining:[],top:[],bottom:[]}
      ]);
      return;
    case "机捷":{
      const card=takeBottom(g);
      if(card===null)return;
      processCard(g,card,deck,true);
      const options=seatOrder(g,actor).map(target=>{
        const steps:Effect[]=[{kind:"gain",actor:target,card}];
        if(target!==actor && has(owner,"急援"))steps.push(pair(actor,target,"急援"));
        return {label:publicName(g.players[target]),target,steps,priority:target===actor?1:0};
      });
      pick(g,actor,"机捷 · "+tag(g,card),options);
      return;
    }
    case "急援":
      if(g.players[e.target].life!=="dead")offer("令"+publicName(g.players[e.target])+"摸一张牌",[draw(e.target)]);
      return;
    case "淑慎":{
      const options=seatOrder(g,actor).filter(s=>s!==actor).map(target=>{
        const t=g.players[target], count=rule("relief",t.hand.length);
        return {label:publicName(t)+"摸"+count+"张",target,priority:0,steps:[log,draw(target,count)]};
      });
      if(!options.length)return;
      if(e.left>1)g.stack.push({...e,left:e.left-1});
      pick(g,actor,name,[...options,quit]);
      return;
    }
    case "忘隙":
      if(g.players[e.target].life==="dead")return;
      if(e.left>1)g.stack.push({...e,left:e.left-1});
      offer("与"+publicName(g.players[e.target])+"各摸一张",[draw(actor),draw(e.target)]);
      return;
    case "狂斧":
      emit(g,{type:"skill",actor,name});
      g.stack.push(g.players[e.target].hp<owner.hp ? draw(actor,2):{kind:"loseHp",target:actor,amount:1});
      return;
    case "耀武":{
      const p=g.players[e.target];
      if(p.life!=="alive")return;
      const options:Option[]=[{label:"摸一张牌",steps:[log,draw(e.target)]}];
      if(p.hp<p.maxHp)options.push({label:"回复一点",priority:2,steps:[log,heal(e.target)]});
      if(options.length===1)g.stack.push(draw(e.target),log);
      else pick(g,e.target,name,options);
      return;
    }
    case "妄尊":{
      const p=g.players[e.target];
      if(p.life!=="alive")return;
      const count=rule("tribute",owner.hp,p.hp,Number(g.scenario.training?.captain===e.target));
      if(!count)return;
      if(count===2)g.turn.flags.push("妄尊");
      g.stack.push(draw(actor,count),log);
      return;
    }
    case "骁果":{
      if(g.players[e.target].life!=="alive")return;
      const options:Option[]=owner.hand.filter(id=>g.scenario.cards[id].family==="基本").map(card=>({
        label:tag(g,card),card,priority:1,steps:[log,drop(actor,card),pair(e.target,actor,"应战")]}));
      if(options.length)pick(g,actor,name,[...options,quit]);
      return;
    }
    case "应战":{
      const hit:Effect={kind:"damage",source:e.target,target:actor,damage:1,nature:"normal",spread:false};
      const costs=[...owner.hand.filter(id=>g.scenario.cards[id].family==="装备"),...Object.values(owner.equipment)];
      if(!costs.length){g.stack.push(hit);return}
      const options:Option[]=costs.map(card=>({label:tag(g,card),card,priority:1,steps:[drop(actor,card)]}));
      pick(g,actor,"骁果 · 弃置一张装备牌",[...options,{label:"承受一点伤害",steps:[hit]}]);
      return;
    }
    default:e satisfies never;
  }
}
