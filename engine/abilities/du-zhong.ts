import type {Game,Option,Phase,Player,DamageEffect} from "../model.ts";
import {pick} from "../zones.ts";
import {label,omit,targetOption} from "./jobs.ts";
import {andong,bountyCards,canAndong,claim3776,claimable,duJi,post3776,preview3776,recover3776} from "./msgs-3776.ts";
import {canPaiyi,canZili,paiyi,quanji,store263,zhongHui,zili} from "./msgs-263.ts";

export type DZStep={kind:"dz"} & (
  {stage:"answer"|"inspect"|"prevent"|"take"|"reward";hit:DamageEffect;card?:number} |
  {stage:"play"|"prepare"|"post"|"draw"|"heal";actor:number;target?:number} |
  {stage:"quan"|"drawOne"|"store";actor:number;seq:number;point:number;card?:number} |
  {stage:"expel";actor:number;card:number;target:number}
);
export function dzPhase(g:Game,phase:Phase){
  const actor=g.turn.seat,p=g.players[actor];
  if(phase==="play" && bountyCards(g,actor).length || phase==="prepare" && canZili(g,p))
    g.stack.push({kind:"dz",stage:phase,actor});
}
export function dzDeath(g:Game,p:Player){recover3776(g,p)}
export function dzBefore(g:Game,hit:DamageEffect){
  if(!canAndong(g,hit))return false;
  pick(g,hit.target,"安东",[
    {label:"令伤害来源选择",priority:2,steps:[{kind:"dz",stage:"answer",hit}]},
    {label:"放弃",steps:[{kind:"applyDamage",hit,after:"prevent"}]}]);
  return true;
}
export function dzAfter(g:Game,hit:DamageEffect,amount:number){
  const p=g.players[hit.target];
  if(p.general?.versionKey===zhongHui.versionKey){
    const event=g.events.findLast(e=>e.type==="damage" && e.actor===p.seat);
    if(event)for(let i=amount-1;i>=0;i--)
      g.stack.push({kind:"dz",stage:"quan",actor:p.seat,point:i,seq:event.seq});
  }
  if(hit.slash && hit.source!=null && g.players.some(t=>t.general?.versionKey===duJi.versionKey))
    g.stack.push({kind:"dz",stage:"reward",hit});
}
export function dzCan(g:Game,p:Player){return canPaiyi(g,p)}
export function dzActivate(g:Game,p:Player){
  if(!dzCan(g,p))return false;
  const opts:Option[]=[];
  for(const card of p.fields??[])for(const t of g.players)if(t.life==="alive")
    opts.push({...targetOption(t,[{kind:"dz",stage:"expel",actor:p.seat,card,target:t.seat}],t===p?1:2),
      card,label:label(g,card)+" → "+(t.general?.name??t.seat+1)});
  pick(g,p.seat,"排异 · 移去一张权",[...opts,omit]);
  return true;
}

export function dzStep(g:Game,e:DZStep){
  if(g.result || g.draft)return;
  switch(e.stage){
    case "answer":{
      const {hit}=e;
      if(!canAndong(g,hit)){g.stack.push({kind:"applyDamage",hit,after:"prevent"});break}
      pick(g,hit.source!,"安东 · 选择",[
        {label:"令杜畿查看手牌并获得红桃",steps:[{...e,stage:"inspect"}]},
        {label:"防止伤害，红桃不计入上限",steps:[{...e,stage:"prevent"}]}]);
      break;
    }
    case "inspect":{
      const {hit}=e;
      const cards=preview3776(g,hit,hit.target);
      pick(g,hit.target,"安东 · 查看手牌",[{label:cards.map(id=>label(g,id)).join("、")||"没有手牌",
        steps:[{...e,stage:"take"}]}]);
      break;
    }
    case "take":
    case "prevent":{
      const {hit}=e;
      if(e.stage==="take")g.stack.push({kind:"applyDamage",hit,after:"prevent"});
      andong(g,hit,hit.source!,g.sequence,e.stage==="take"?"inspect":"prevent");
      break;
    }
    case "play":{
      if(!bountyCards(g,e.actor).length)break;
      const opts=g.players.filter(p=>p.seat!==e.actor && p.life==="alive")
        .map(p=>targetOption(p,[{...e,stage:"post",target:p.seat}]));
      if(opts.length)pick(g,e.actor,"应势 · 选择其他角色",[...opts,omit]);
      break;
    }
    case "post":post3776(g,e.actor,g.sequence,e.target??null);break;
    case "reward":{
      if(e.card!=null){claim3776(g,e.hit,g.sequence,e.hit.source!,e.card);break}
      const opts:Option[]=claimable(g,e.hit).map(card=>({card,label:label(g,card),priority:1,steps:[{...e,card}]}));
      if(opts.length)pick(g,e.hit.source!,"应势 · 获得一张酬",[...opts,omit]);
      break;
    }
    case "quan":{
      const p=g.players[e.actor];
      if(p.life!=="alive" || p.concealed || p.silenced)break;
      pick(g,e.actor,"权计",[{label:"摸一张并置权",priority:2,steps:[{...e,stage:"drawOne"}]},omit]);
      break;
    }
    case "drawOne":{
      if(!quanji(g,e.actor,e.seq,e.point,true))break;
      const opts:Option[]=g.players[e.actor].hand.map(card=>({card,label:label(g,card),steps:[
        {...e,stage:"store",seq:g.sequence,card}]}));
      if(opts.length)pick(g,e.actor,"权计 · 选择手牌",opts);
      break;
    }
    case "store":store263(g,e.actor,e.seq,e.card!);break;
    case "prepare":{
      const p=g.players[e.actor];
      if(!canZili(g,p))break;
      const opts:Option[]=[{label:"摸两张",steps:[{...e,stage:"draw"}]}];
      if(p.hp<p.maxHp)opts.push({label:"回复一点体力",steps:[{...e,stage:"heal"}]});
      pick(g,e.actor,"自立",opts);
      break;
    }
    case "heal":
    case "draw":zili(g,e.actor,g.sequence,e.stage);break;
    case "expel":paiyi(g,e.actor,g.sequence,e.card,e.target);break;
  }
}
