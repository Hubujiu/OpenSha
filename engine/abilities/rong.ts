import type {Effect,Game,Option,Player} from "../model.ts";
import {publicName} from "../rules.ts";
import {emit,pick} from "../zones.ts";
import {has} from "./loadout.ts";
import {omit,label} from "./jobs.ts";
import {rongKey,rongSkills,zhangNi} from "./rong-binding.ts";
import {wurong} from "./h2/wurong.ts";
import {recordClassicShizhi} from "./classic-zhangni-shizhi.ts";

export type RongChoice={
  kind:"rong";actor:number;target:number;order?:"镇压"|"安抚";reply?:"反抗"|"归顺";take?:number|"hand";
};

function announce(g:Game,actor:number,index:number,branchId:string){
  const {id,title}=rongSkills[index];
  emit(g,{type:"skill",actor,name:title,origin:{versionKey:zhangNi,skillId:id,sourceId:"printed",branchId}});
}

export function recordShizhi(g:Game,p:Player,id:number,as?:string,materials?:readonly number[]){
  recordClassicShizhi(g,p,id,as,materials);
  if(g.scenario.identity && p.general?.versionKey===zhangNi && p.hp===1 && !materials &&
    g.scenario.cards[id].name==="闪" && (as==="杀" || as==="火杀"))announce(g,p.seat,1,"base");
}

function targets(g:Game,p:Player){
  return g.players.filter(t=>t!==p && t.life==="alive");
}
export function rongReady(g:Game,p:Player){
  return !!g.scenario.identity && p.general?.versionKey===zhangNi && has(p,rongKey) &&
    g.turn.phase==="play" && g.turn.seat===p.seat && p.life==="alive" &&
    !g.turn.flags.includes(rongKey) && targets(g,p).length>0;
}
export function rongMenu(g:Game,actor:number){
  const p=g.players[actor];
  if(!rongReady(g,p))throw Error("Invalid Wurong owner");
  const options:Option[]=targets(g,p).map(t=>({label:publicName(t),target:t.seat,
    steps:[{kind:"rong",actor,target:t.seat}]}));
  pick(g,actor,"怃戎 · 选择角色",[...options,omit]);
}

// The order stays in the private continuation. Both replies have the same
// labels and priority regardless of the first player's decision.
export function resolveRong(g:Game,e:RongChoice){
  const {actor,target,order,reply,take}=e;
  const p=g.players[actor],q=g.players[target];
  if(!rongReady(g,p) || !targets(g,p).includes(q))throw Error("Invalid Wurong target");
  if(!order)return pick(g,actor,"怃戎 · 密选",[
    {label:"镇压",steps:[{...e,order:"镇压"}]},
    {label:"安抚",steps:[{...e,order:"安抚"}]},omit,
  ]);
  if(!reply)return pick(g,target,"怃戎 · 密选",[
    {label:"反抗",steps:[{...e,reply:"反抗"}]},
    {label:"归顺",steps:[{...e,reply:"归顺"}]},
  ]);
  if(order==="镇压" && reply==="归顺" && take===undefined){
    const options:Option[]=[...Object.values(q.equipment),...q.delays.map(d=>d.card)].map(card=>({
      label:label(g,card),card,steps:[{...e,take:card}],
    }));
    if(q.hand.length)options.unshift({label:"手牌",steps:[{...e,take:"hand"}]});
    if(options.length)return pick(g,actor,"怃戎 · 获得一张牌",options);
  }
  const skips=g.rongSkips?.slice()??[];
  const result=wurong(g,{actor,versionKey:zhangNi,turn:g.turn.number,openingRevision:g.revision},
    skips,g.revision,target,order,reply,take);
  if(!result)throw Error("Invalid Wurong resolution");
  g.rongSkips=skips;
  g.rongResult={target,branch:result.branch};
  g.turn.flags.push(rongKey);
  announce(g,actor,0,result.branch);
  g.stack.push(...result.after.slice().reverse());
}
