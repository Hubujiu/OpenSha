import { enqueueEffects } from "../atomic/stack.ts";
import type { Seat } from "../cards.ts";
import { isBlack } from "../cards.ts";
import type { Game,Option,Player } from "../model.ts";
import { has,publicName,seatOrder,threatens } from "../rules.ts";
import { pick } from "../zones.ts";
import { deposit,swapDeposits } from "./deposits.ts";
import { printed } from "./filters.ts";
import { discardOne,drawN,flag,label,omit,others,owned,show,targetOption,wounds } from "./jobs.ts";

export type Writ={kind:"writ";actor:Seat} & (
  {name:"明任"|"易任"|"贞良"|"答礼"} |
  {name:"托付";card:number} |
  {name:"转换";yin:boolean}
);

export function openingWrits(g:Game){
  for(const p of g.players.slice().reverse())if(has(p,"明任")){
    const actor=p.seat;
    enqueueEffects(g,{kind:"writ",name:"明任",actor},drawN(actor,2),show(actor,"明任"));
  }
}
function like(g:Game,p:Player,card:number){
  const ref=p.fields?.[0];
  return ref!==undefined && isBlack(printed(g,p,card))===isBlack(printed(g,p,ref));
}
export function canPledge(g:Game,p:Player) {
  return has(p,"贞良") && !p.yin && !g.turn.flags.includes("贞良") &&
    owned(p).some(id=>like(g,p,id) && others(g,p).some(t=>threatens(g,p,t.seat,id)));
}

/** Queue the reaction below the resolution of the use or reply. Recheck
 * the orientation when popped, after any intervening decisions. */
export function afterPledge(g:Game,p:Player,ids:readonly number[]){
  if(g.turn.seat!==p.seat && p.yin && has(p,"贞良") && ids.length && ids.every(id=>like(g,p,id)))
    enqueueEffects(g,{kind:"writ",actor:p.seat,name:"答礼"});
}

export function writ(g:Game,e:Writ){
  const actor=e.actor,p=g.players[actor];
  if(p.life!=="alive")return;
  const opts:Option[]=[];
  switch(e.name){
    case "明任":case "易任":
      if(!has(p,"明任") || !p.hand.length)return;
      for(const card of p.hand)opts.push({card,label:label(g,card),steps:[{kind:"writ",name:"托付",actor,card}]});
      if(e.name==="易任")opts.push(omit);
      pick(g,actor,e.name==="易任"?"明任 · 替换":"明任 · 选择任",opts);
      break;
    case "托付":
      if(p.fields?.length)swapDeposits(g,p,[e.card],[p.fields[0]]);
      else deposit(g,p,p,[e.card]);
      break;
    case "贞良":
      for(const card of owned(p))if(like(g,p,card)){
        for(const t of others(g,p))if(threatens(g,p,t.seat,card)){
          opts.push({label:label(g,card)+" → "+publicName(t),card,target:t.seat,priority:t.team===p.team?-1:1,
            steps:[show(actor,e.name),flag(e.name),{kind:"writ",actor,name:"转换",yin:true},
              discardOne(actor,card),wounds(actor,t.seat)]});
        }
      }
      if(opts.length)pick(g,actor,"贞良 · 阳",[...opts,omit]);
      break;
    case "答礼":
      if(!p.yin || !has(p,"贞良"))return;
      for(const i of seatOrder(g,actor))opts.push(targetOption(g.players[i],[
        show(actor,"贞良"),{kind:"writ",actor,name:"转换",yin:false},drawN(i,1)],
        p.team===g.players[i].team?1:-1));
      pick(g,actor,"贞良 · 阴",[...opts,omit]);
      break;
    case "转换":p.yin=e.yin;break;
  }
}
