import { enqueueEffects, insertEffects } from "../atomic/stack.ts";
import {atom} from "../atomic/commands.ts";
import type { Game,Option,Player,Use } from "../model.ts";
import type { Seat } from "../cards.ts";
import { has,publicName,seatOrder } from "../rules.ts";
import { pick } from "../zones.ts";
import { rule } from "../vm.ts";
import { drawN,flag,label,offer,omit,others,owned,show,targetOption,wounds } from "./jobs.ts";

export type Counsel={kind:"counsel";actor:Seat} & (
  {name:"审时"} |
  {name:"察看"|"赠牌"|"赏功";target:Seat} |
  {name:"阳"|"阴"|"核验";target:Seat;card:number}
);

export function canAdvise(g:Game,p:Player){
  return has(p,"审时") && !p.yin && !g.turn.flags.includes("审时") && !!owned(p).length &&
    g.players.some(q=>q!==p && q.life==="alive");
}

export function recommend(g:Game,u:Use,t:Player){
  if(u.advised || t.seat===u.actor || !has(t,"荐降") || t.life!=="alive")return false;
  const seats=seatOrder(g,g.turn.seat),min=Math.min(...seats.map(s=>g.players[s].hand.length));
  const options=seats.filter(s=>g.players[s].hand.length===min).map(s=>
    targetOption(g.players[s],[show(t.seat,"荐降"),drawN(s,1)],t.team===g.players[s].team?1:-1));
  if(!options.length)return false;
  enqueueEffects(g,{kind:"target",use:{...u,advised:true}});
  pick(g,t.seat,"荐降",[...options,omit]);
  return true;
}

function shortage(t:Player){return rule("refill",4,4,t.hand.length)}
function gifts(g:Game,p:Player,targets:Player[],which:"阳"|"阴"){
  const opts:Option[]=[];
  for(const t of targets)for(const card of owned(p)){
    const actor=p.seat,target=t.seat;
    opts.push({target,card,label:label(g,card)+" → "+publicName(t),priority:t.team===p.team?-1:1,
      steps:which==="阳"?[show(actor,"审时"),flag("审时"),{kind:"counsel",actor,name:which,target,card}]:
        [{kind:"counsel",actor,name:which,target,card}]});
  }
  return opts;
}

export function counsel(g:Game,e:Counsel){
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive" || !has(p,"审时"))return;
  switch(e.name){
    case "审时":{
      const pool=others(g,p),most=Math.max(...pool.map(t=>t.hand.length));
      const opts=gifts(g,p,pool.filter(t=>t.hand.length===most),"阳");
      if(opts.length)pick(g,actor,"审时 · 阳",[...opts,omit]);
      break;
    }
    case "阳":
      p.yin=true;
      enqueueEffects(g,{...wounds(actor,e.target),counsel:true},
        atom.gift(actor,e.target,[e.card]));
      break;
    case "赏功":{
      if(g.players[e.target].life!=="dead")break;
      const options=seatOrder(g,actor).filter(i=>shortage(g.players[i])>0).map(i=>
        targetOption(g.players[i],[drawN(i,shortage(g.players[i]))],p.team===g.players[i].team?1:-1));
      if(options.length)pick(g,actor,"审时 · 补至四张",[...options,omit]);
      break;
    }
    case "察看":
      if(p.yin && owned(p).length && g.players[e.target].life==="alive")
        offer(g,actor,"审时",[{...e,name:"赠牌"}]);
      break;
    case "赠牌":{
      const t=g.players[e.target],opts=gifts(g,p,[t],"阴");
      // A pick title is visible only to its actor. No card name is
      // written into events or a public player mark.
      const hand=t.hand.map(id=>label(g,id)).join("、")||"空手";
      if(opts.length)pick(g,actor,"审时 · 对方手牌 "+hand,opts);
      break;
    }
    case "阴":{
      p.yin=false;
      // Keep this private receipt on the stack until this very turn
      // closes. A concealed gift must never appear in a public Turn.
      const end=g.stack.findLastIndex(job=>job.kind==="closeOrders");
      if(end<0)throw Error("Missing turn boundary for counsel");
      insertEffects(g,end+1,{...e,name:"核验"});
      enqueueEffects(g,atom.gift(actor,e.target,[e.card]));
      break;
    }
    case "核验":{
      const t=g.players[e.target],n=shortage(p);
      if(n && owned(t).includes(e.card))enqueueEffects(g,drawN(actor,n));
      break;
    }
  }
}
