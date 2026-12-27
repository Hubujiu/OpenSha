import {h4Heroes,tiandu,yiji,qiangxi,quhu,jieming,owns,tianduChoice,damageWindows,yijiGifts,
  assaultChoices,tigerTargets,tigerVictims,comparison,jiemingTargets,jiemingBonus} from "./h4-c26.ts";
import type {H4Skill,Window} from "./h4-c26.ts";
import type {Game,Player,Option,Effect} from "../model.ts";
import {has} from "./loadout.ts";
import {emit,pick} from "../zones.ts";
import {label,omit,owned,discardOne,drawN,loseOne,wounds} from "./jobs.ts";
import {publicName,threatens} from "../rules.ts";
import {printed} from "./filters.ts";
import {payment,cost} from "./payment.ts";
import {canGift} from "../ruleset/permissions.ts";

type Stage=
  {stage:"envy";card:number}|
  {stage:"yiji"|"jieming";left:number}|
  {stage:"giftMenu";given:number}|
  {stage:"gift";given:number;card:number;target:number}|
  {stage:"jiemingDraw"|"jiemingBonus";target:number}|
  {stage:"assault";target:number;card:number|null}|
  {stage:"duel";target:number;card?:number;other?:number}|
  {stage:"victim";target:number;victim:number};
export type H4Step={kind:"h4";actor:number}&Stage;
const job=(actor:number,e:Stage):H4Step=>({kind:"h4",actor,...e});
function window(g:Game,p:Player,skill:H4Skill):Window{
  return {versionKey:p.general?.versionKey??"",skills:has(p,skill.key)?[skill.key]:[],mode:g.scenario.identity?"identity":g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===skill.versionKey?"ranked":"other",
    revealed:!g.draft && !p.concealed,alive:p.life==="alive" && g.result===null,owner:p.seat,
    actor:g.turn.seat,revision:g.revision,phase:g.turn.phase};
}
function publish(g:Game,actor:number,skill:H4Skill,branchId:string){
  if(!owns(window(g,g.players[actor],skill),skill))throw Error("Invalid H4 skill owner");
  emit(g,{type:"skill",actor,name:skill.title,origin:{versionKey:skill.versionKey,skillId:skill.id,sourceId:"printed",branchId}});
}
const people=(g:Game)=>g.players.map(p=>({seat:p.seat,alive:p.life==="alive"}));
function gifts(g:Game,p:Player,given:number){
  return yijiGifts(window(g,p,yiji),p.hand.filter(id=>canGift(g,p.seat,id)),people(g),given);
}
function assault(g:Game,p:Player) {
  const weapons=owned(p).filter(id=>{
    const effect=g.scenario.cards[id].effect;
    return effect.kind==="equipment" && effect.slot==="weapon";
  });
  const costs=[null,...weapons].map(card=>({card,inRangeAfterCost:g.players.filter(t=>
    threatens(g,p,t.seat,card??undefined)).map(t=>t.seat)}));
  const prefix=qiangxi.key+"-";
  const used=g.turn.flags.filter(f=>f.startsWith(prefix)).map(f=>Number(f.slice(prefix.length)));
  return assaultChoices(window(g,p,qiangxi),people(g),costs,used);
}
function tiger(g:Game,p:Player){
  return tigerTargets(window(g,p,quhu),p.hp,p.hand.length,g.turn.flags.includes(quhu.key),g.players.map(t=>
    ({seat:t.seat,alive:t.life==="alive",hp:t.hp,handCount:t.hand.length,canCompare:!has(t,"谦节")})));
}
function victims(g:Game,t:Player) {
  return tigerVictims(t.seat,g.players.map(q=>({seat:q.seat,alive:q.life==="alive",inRange:threatens(g,t,q.seat)})));
}
export function h4Actives(g:Game,p:Player) {
  if((!g.scenario.identity && !(g.scenario.contest==="pairs" && (g.scenario.ranked?.versionKey===qiangxi.versionKey || g.scenario.ranked?.versionKey===quhu.versionKey))) || !h4Heroes.some(h=>h.versionKey===p.general?.versionKey))return [];
  return [...(assault(g,p).length?[qiangxi.key]:[]),...(tiger(g,p).length?[quhu.key]:[])];
}
export function h4Menu(g:Game,actor:number,name:string) {
  const p=g.players[actor],options:Option[]=[];
  if(name===qiangxi.key){
    for(const {target,card} of assault(g,p))options.push({target,...(card===null?{}:{card}),
      label:(card===null?"失去体力":label(g,card))+" → "+publicName(g.players[target]),priority:card===null?-1:2,
      steps:[job(actor,{stage:"assault",target,card})]});
  }else if(name===quhu.key){
    for(const target of tiger(g,p))options.push({target,label:publicName(g.players[target]),
      steps:[job(actor,{stage:"duel",target})]});
  }else return false;
  if(!options.length)throw Error("H4 activation expired");
  pick(g,actor,name===qiangxi.key?"强袭":"驱虎",[...options,omit]);
  return true;
}
export function h4Judge(g:Game,actor:number,card:number){
  const p=g.players[actor];
  if(tianduChoice(window(g,p,tiandu),actor,card,g.resolving)===null)return false;
  if(g.stack.some(e=>e.kind==="gain" && e.card===card))return false;
  pick(g,actor,"天妒 · "+label(g,card),[{label:"获得判定牌",priority:2,steps:[job(actor,{stage:"envy",card})]},omit]);
  return true;
}
export function h4Damage(g:Game,actor:number,amount:number){
  const p=g.players[actor],y=damageWindows(window(g,p,yiji),yiji,actor,amount),
    j=damageWindows(window(g,p,jieming),jieming,actor,amount);
  if(y)g.stack.push(job(actor,{stage:"yiji",left:y}));
  if(j)g.stack.push(job(actor,{stage:"jieming",left:j}));
}
function giveMenu(g:Game,p:Player,given:number){
  const options:Option[]=gifts(g,p,given).map(({card,target})=>({card,target,
    label:label(g,card)+" → "+publicName(g.players[target]),steps:[job(p.seat,{stage:"gift",given,card,target})]}));
  if(options.length)pick(g,p.seat,"遗计 · 可再分配 "+(2-given)+" 张",[...options,{label:"保留",steps:[]}]);
}
export function h4Step(g:Game,e:H4Step){
  const {actor}=e,p=g.players[actor];
  if(g.result!==null || p.life!=="alive")return;
  switch(e.stage){
    case "envy":
      if(tianduChoice(window(g,p,tiandu),actor,e.card,g.resolving)===null)throw Error("Expired judgement");
      publish(g,actor,tiandu,"base");
      g.stack.push({kind:"gain",actor,card:e.card});break;
    case "yiji":
      if(!owns(window(g,p,yiji),yiji))return;
      if(e.left>1)g.stack.push({...e,left:e.left-1});
      pick(g,actor,"遗计 · 摸两张",[{label:"发动",priority:2,steps:[job(actor,{stage:"giftMenu",given:-1})]},omit]);
      break;
    case "giftMenu":
      if(!owns(window(g,p,yiji),yiji))return;
      if(e.given===-1){
        publish(g,actor,yiji,"draw");
        g.stack.push(job(actor,{stage:"giftMenu",given:0}),drawN(actor,2));break;
      }
      giveMenu(g,p,e.given);break;
    case "gift":
      if(!gifts(g,p,e.given).some(a=>a.card===e.card&&a.target===e.target))throw Error("Expired distribution");
      publish(g,actor,yiji,"gift");
      g.stack.push(job(actor,{stage:"giftMenu",given:e.given+1}),{kind:"gift",actor,target:e.target,cards:[e.card]});break;
    case "jieming":
      if(e.left>1)g.stack.push({...e,left:e.left-1});
      pick(g,actor,"节命 · 令一名角色摸两张",[
        ...jiemingTargets(window(g,p,jieming),people(g)).map(target=>({target,label:publicName(g.players[target]),
          priority:target===actor?2:0,steps:[job(actor,{stage:"jiemingDraw",target})]})),omit]);break;
    case "jiemingDraw":
      if(!jiemingTargets(window(g,p,jieming),people(g)).includes(e.target))throw Error("Expired recipient");
      publish(g,actor,jieming,"draw");
      g.stack.push(job(actor,{stage:"jiemingBonus",target:e.target}),drawN(e.target,2));break;
    case "jiemingBonus":{
      const q=g.players[e.target];
      if(q.life==="alive" && jiemingBonus(window(g,p,jieming),q.hand.length,q.maxHp)){
        publish(g,actor,jieming,"bonus");g.stack.push(drawN(actor,1));
      }break;
    }
    case "assault":{
      if(!assault(g,p).some(a=>a.target===e.target&&a.card===e.card))throw Error("Expired assault");
      publish(g,actor,qiangxi,e.card===null?"hp":"weapon");
      g.turn.flags.push(qiangxi.key+"-"+e.target);
      g.stack.push(wounds(actor,e.target),e.card===null?loseOne(actor):discardOne(actor,e.card));break;
    }
    case "duel":{
      const q=g.players[e.target];
      // Activation has not mutated any state when the first card is picked.
      if(!tiger(g,p).includes(e.target))throw Error("Expired comparison");
      if(e.card===undefined||e.other===undefined){
        const who=e.card===undefined?p:q;
        pick(g,who.seat,"驱虎 · 拼点",who.hand.map(card=>({card,label:label(g,card),priority:printed(g,who,card).rank,
          steps:[e.card===undefined?{...e,card}:{...e,other:card}]})));break;
      }
      if(!p.hand.includes(e.card)||!q.hand.includes(e.other))throw Error("Unowned comparison card");
      g.turn.flags.push(quhu.key);
      const won=comparison(printed(g,p,e.card).rank,printed(g,q,e.other).rank)==="win";
      publish(g,actor,quhu,won?"win":"not-win");
      emit(g,{type:"reveal",actor,card:e.card});emit(g,{type:"reveal",actor:q.seat,card:e.other});
      if(won)g.stack.push(job(actor,{stage:"victim",target:q.seat,victim:-1}));
      else g.stack.push(wounds(q.seat,actor));
      payment(g,cost(actor,quhu.key,[e.card]));payment(g,cost(q.seat,quhu.key,[e.other]));
      break;
    }
    case "victim":{
      const q=g.players[e.target];
      if(q.life!=="alive")return;
      const choices=victims(g,q);
      if(e.victim===-1){
        if(choices.length)pick(g,actor,"驱虎 · 指定受伤者",choices.map(victim=>({target:victim,label:publicName(g.players[victim]),
          steps:[{...e,victim}]})));
      }else{
        if(!choices.includes(e.victim))throw Error("Expired tiger target");
        g.stack.push(wounds(q.seat,e.victim));
      }break;
    }
  }
}
