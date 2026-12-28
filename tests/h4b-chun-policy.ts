import type {Game} from "../engine/model.ts";
import {chooseBotAction,perspective} from "../engine/index.ts";
import {distance} from "../engine/rules.ts";
import {chunHero,chunSkill,chunRange} from "../engine/abilities/h4b-chun-binding.ts";
export function chunDecision(g:Game,kind:"both"|"slash"|"range"|"none",accept:boolean,enable=true){
  const q=g.prompt!,v=perspective(g,q.actor),p=g.players[q.actor];
  const i=v.candidates.findIndex(h=>h.versionKey===chunHero.versionKey);
  if(g.draft&&i>=0)return v.actions.find(a=>a.type==="choose"&&a.index===i)!;
  if(q.kind==="pick"&&q.title.startsWith("缮甲 · 弃置牌")){
    const wanted=kind==="both"?["装备"]:kind==="slash"?["锦囊","延时","装备"]:kind==="range"?["基本","装备"]:["基本","锦囊","延时","装备"];
    const opts=q.options.map((o,i)=>({o,i,f:g.scenario.cards[o.card!].family??""}));
    const seen=q.options[0]?.steps[0],chosen=seen?.kind==="chun"&&seen.stage==="pay"?seen.selected.slice(0,-1).map(id=>g.scenario.cards[id].family):[];
    const must=kind==="slash"&&!chosen.includes("锦囊")&&!chosen.includes("延时")?["锦囊","延时"]:
      (kind==="range"||kind==="none")&&!chosen.includes("基本")?["基本"]:
      kind==="none"&&!chosen.includes("锦囊")&&!chosen.includes("延时")?["锦囊","延时"]:[];
    const best=opts.find(x=>must.includes(x.f))??opts.find(x=>wanted.includes(x.f))??opts[0];
    return v.actions.find(a=>a.type==="choose"&&a.index===best.i)!;
  }
  if(q.kind==="pick"&&q.title==="缮甲 · 使用一张杀")
    return v.actions.find(a=>a.type==="choose"&&a.index===(accept?0:q.options.length-1))!;
  if(q.kind==="play"&&p.general?.versionKey===chunHero.versionKey){
    if(g.turn.flags.includes(chunRange)){
      const remote=v.actions.find(a=>a.type==="play"&&a.target!==null&&
        ["顺手牵羊","兵粮寸断"].includes(g.scenario.cards[a.card].name)&&distance(g,p.seat,a.target,a.card)>1);
      if(remote)return remote;
    }
    const equip=v.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card].effect.kind==="equipment");
    if(equip&&(!g.turn.flags.includes(chunSkill.key)||p.chunLost!==3))return equip;
    const a=v.actions.find(a=>a.type==="activate"&&a.name===chunSkill.key);
    if(a&&enable)return a;
    if(!enable&&a)return chooseBotAction({...v,actions:v.actions.filter(x=>x!==a)});
  }
  return chooseBotAction(v);
}
