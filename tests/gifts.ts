import {perspective} from "../engine/index.ts";
import type {Game} from "../engine/model.ts";
import {decide07} from "./h207.ts";

export function giftDecision(g:Game,key:string,policy=0){
  const v=perspective(g,g.prompt!.actor);
  if(key==="msgs-2828-classic" && v.players[v.viewer].general?.versionKey===key){
    if(policy===2 && v.prompt?.kind==="pick" && v.prompt.title==="秉清 · 弃置一张牌"){
      if(g.revision===14)return v.actions.at(-1)!;
      return v.actions[0];
    }
    if(v.prompt?.kind==="pick" && v.prompt.title==="秉清 · 弃置一张牌")return v.actions.at(-2)!;
    if(v.prompt?.kind==="play"){
      const suits=g.suitTrack?.turn===g.turn.number?g.suitTrack.suits:[];
      const fresh=v.actions.find(a=>a.type==="play" && !suits.includes(g.scenario.cards[a.card].suit));
      if(fresh)return fresh;
    }
  }
  const activate=v.actions.find(a=>a.type==="activate" && a.name.startsWith(key+"/"));
  if(policy===1 && key==="msgs-2762-classic"){
    const target=v.players.find(p=>p.seat!==v.viewer && p.life==="alive" && p.hp<p.maxHp);
    if(activate && !target)return decide07(g,key);
    if(v.prompt?.kind==="pick" && v.prompt.title==="资援 · 交给"){
      const index=v.prompt.options.findIndex(o=>o.target===target?.seat);
      if(index<0)throw Error("Missing injured recipient");
      return v.actions[index];
    }
  }
  if(activate)return activate;
  if(v.prompt?.kind==="pick" && /^(抚蛮|资援|秉清)/.test(v.prompt.title))return v.actions[0];
  return decide07(g,key);
}
