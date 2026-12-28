import type {Game} from "../engine/model.ts";
import {chooseBotAction,perspective} from "../engine/index.ts";
import {mouCao,suitMask,suits} from "../engine/abilities/h4b-mou-cao-binding.ts";
export function mouCaoDecision(g:Game,initial:number,approve:boolean,positive:boolean){
 const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor];
 const i=v.candidates.findIndex(h=>h.versionKey===mouCao.versionKey);
 if(g.draft&&i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
 if(q.kind==="pick"){
  const choose=(n:number)=>v.actions.find(a=>a.type==="choose"&&a.index===n)!;
  if(q.title==="奸雄 · 初始治世")return choose(initial);
  if(q.title==="奸雄 · 收回牌并摸牌")return choose(approve?q.options.length-2:q.options.length-1);
  if(q.title==="奸雄 · 移去治世")return choose(approve?0:1);
  if(q.title==="清正 · 获得治世")return choose(approve&&initial!==0?0:1);
  if(q.title==="护驾 · 转移伤害")return choose(approve?0:q.options.length-1);
  if(q.title==="清正 · 选择完整花色"){
   if(!approve)return choose(q.options.length-1);
   const options=q.options.flatMap((o,i)=>{const e=o.steps[0];return e?.kind==="mouCao"&&e.stage==="qingPay"?
      [{i,count:p.hand.filter(id=>suitMask(e.mask).includes(g.scenario.cards[id].suit)).length}]:[]});
   options.sort((a,b)=>positive?b.count-a.count:a.count-b.count);
   return choose(options[0].i);
  }
  if(q.title==="清正 · 选择其他角色"){
   const opts=q.options.map((o,i)=>({i,count:g.players[o.target!].hand.length})).sort((a,b)=>positive?a.count-b.count:b.count-a.count);
   return choose(opts[0].i);
  }
  if(q.title==="清正 · 查看手牌并弃置完整花色"){
   const opts=q.options.flatMap((o,i)=>{const e=o.steps[0];return e?.kind==="mouCao"&&e.stage==="qingSuit"?
    [{i,count:g.players[e.target].hand.filter(id=>g.scenario.cards[id].suit===suits[e.suit]).length}]:[]});
   opts.sort((a,b)=>positive?a.count-b.count:b.count-a.count);return choose(opts[0].i);
  }
 }
 return chooseBotAction(v);
}
