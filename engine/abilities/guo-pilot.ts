import {pilotMode} from "../contest/pilot.ts";
import type {Game,Action,Option} from "../model.ts";
import {pick} from "../zones.ts";
import {publicName} from "../rules.ts";
import {label,omit} from "./jobs.ts";
import {guo,bique} from "./guo-binding.ts";
import {bindGuo,viewBique,biqueChoice,giftBique,refillBique,returnZhongchun,zhongchunChoices,zhongchunUses,useZhongchun} from "./msgs-17464.ts";

export type GuoStep={kind:"guo"} & (
  {stage:"view";target:number}|{stage:"gift"|"send";ids:number[]}|
  {stage:"refill";yes:boolean}|{stage:"return";card:number|null}|{stage:"use";action:Action|null});
export function startGuo(g:Game){
  if(!pilotMode(g,guo) || g.guo)return;
  const p=g.players.find(t=>t.general?.versionKey===guo);
  if(p)g.guo=bindGuo(guo,p.seat);
}
export function guoMenu(g:Game,actor:number){
  const options:Option[]=g.players.filter(t=>t.seat!==actor && t.life==="alive").map(t=>({
    label:publicName(t),target:t.seat,steps:[{kind:"guo",stage:"view",target:t.seat}]}));
  pick(g,actor,"裨阙 · 查看手牌",[...options,omit]);
}
function gift(g:Game,ids:number[]){
  const s=g.guo!,q=biqueChoice(g,s,s.actor);
  if(q?.kind!=="gift")throw Error("Expired Bique");
  const options:Option[]=q.eligible.filter(id=>!ids.includes(id)).map(card=>({
    label:label(g,card),card,steps:[{kind:"guo",stage:"gift",ids:[...ids,card]}]}));
  options.push({label:ids.length?"交给对方 "+ids.length+" 张":"不给牌",steps:[{kind:"guo",stage:"send",ids}]});
  if(ids.length)options.push({label:"放弃赠牌",steps:[{kind:"guo",stage:"send",ids:[]}]});
  pick(g,s.actor,"裨阙 · 对方手牌 "+q.hand.map(id=>label(g,id)).join(" "),options);
}
export function guoEnd(g:Game){
  const s=g.guo;
  if(!s)return;
  const options:Option[]=zhongchunChoices(g,s,s.actor).map(card=>({
    label:label(g,card),card,steps:[{kind:"guo",stage:"return",card}]}));
  if(options.length)pick(g,s.actor,"忠纯 · 归还弃牌",[...options,{label:"放弃",steps:[{kind:"guo",stage:"return",card:null}]}]);
}
export function resolveGuo(g:Game,e:GuoStep){
  const s=g.guo!,at=g.revision,actor=s.actor;
  switch(e.stage){
    case "view":
      if(!viewBique(g,s,at,e.target))throw Error("Invalid Bique");
      g.turn.flags.push(bique);
      return gift(g,[]);
    case "gift":return gift(g,e.ids);
    case "send":{
      if(!giftBique(g,s,at,actor,e.ids))throw Error("Invalid gift");
      const q=biqueChoice(g,s,actor);
      if(q?.kind==="refill")pick(g,actor,"裨阙 · 补牌",[true,false].map(yes=>({
        label:yes?"摸 "+q.count+" 张":"放弃",steps:[{kind:"guo",stage:"refill",yes}]})));
      return;
    }
    case "refill":refillBique(g,s,at,actor,e.yes);return;
    case "return":{
      if(!returnZhongchun(g,s,at,e.card))return;
      const seat=g.turn.seat;
      const options:Option[]=zhongchunUses(g,s,seat).map(action=>({
        label:action.type==="play"?[label(g,action.card),action.target,action.extra].join(" "):"",
        steps:[{kind:"guo",stage:"use",action}]}));
      pick(g,seat,"忠纯 · 立即使用",[...options,{label:"放弃",steps:[{kind:"guo",stage:"use",action:null}]}]);
      return;
    }
    case "use":if(!useZhongchun(g,s,at,g.turn.seat,e.action?{...e.action,at}:null))throw Error("Expired use");return;
  }
}
