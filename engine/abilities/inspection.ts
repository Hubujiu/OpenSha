import {claimProcessing} from "../atomic/apply.ts";
import type { Seat } from "../cards.ts";
import type { Game,Option,Player } from "../model.ts";
import { has } from "./loadout.ts";
import {deck,discard,move,processCard,table} from "../movement.ts";
import { drawCount } from "../ruleset/core.ts";
import {detach,emit,pick,settle,takeTop} from "../zones.ts";
import { drawN,flag,label,omit,others,show,targetOption } from "./jobs.ts";
import { witness } from "./patterns.ts";

export type Inspection={kind:"inspection";actor:Seat} & (
  {name:"涉猎"|"攻心"} |
  {name:"分色";cards:readonly number[];picked:readonly number[]} |
  {name:"观看";target:Seat} |
  {name:"展示"|"弃置"|"置顶";target:Seat;card:number}
);

export function gather(g:Game,p:Player) {
  if(!has(p,"涉猎") || !g.drawPile.length && !g.discardPile.length)return false;
  const actor=p.seat;
  pick(g,actor,"涉猎",[
    {label:"亮出五张",priority:1,steps:[show(actor,"涉猎"),{kind:"inspection",actor,name:"涉猎"}]},
    {label:"正常摸牌",steps:[drawN(actor,drawCount(g))]},
  ]);
  return true;
}

export function privateHand(g:Game,p:Player) {
  return p.hand.map(id=>label(g,id)).join("、");
}

export function inspection(g:Game,e:Inspection) {
  const {actor}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "涉猎":{
      const cards:number[]=[];
      for(let n=0;n<5;n++){
        const card=takeTop(g);
        if(card==null)break;
        processCard(g,card,deck);
        cards.push(card);
        emit(g,{type:"reveal",actor,card});
      }
      if(cards.length)g.stack.push({kind:"inspection",name:"分色",actor,cards,picked:[]});
      break;
    }
    case "分色":{
      const {cards,picked}=e,suit=(id:number)=>g.scenario.cards[id].suit;
      const selected=picked.map(suit),left=cards.filter(c=>!selected.includes(suit(c)));
      if(left.length){
        pick(g,actor,"涉猎 · 已取 "+selected.join(""),left.map(card=>({
          label:label(g,card),card,priority:["桃","无中生有"].includes(g.scenario.cards[card].name)?2:0,
          steps:[{...e,picked:[...picked,card]}],
        })));
        return;
      }
      witness(g,{skill:"涉猎",actor,target:actor,cards,picked,face:"",bonus:0});
      for(const id of cards){
        if(!picked.includes(id)){settle(g,id);continue}
        claimProcessing(g,p.seat,id,"required");
      }
      break;
    }
    case "攻心":{
      const options=others(g,p).filter(t=>t.hand.length).map(t=>targetOption(t,[
        flag("攻心"),show(actor,"攻心"),{kind:"inspection",actor,name:"观看",target:t.seat}],
        t.team===p.team?-1:2));
      if(options.length)pick(g,actor,"攻心 · 选择角色",[...options,omit]);
      break;
    }
    case "观看":{
      const t=g.players[e.target],opts:Option[]=[];
      const cards=t.hand.slice();
      for(const card of cards)if(g.scenario.cards[card].suit==="♥"){
        opts.push({label:label(g,card),card,priority:1,steps:[{...e,name:"展示",card}]});
      }
      pick(g,actor,"攻心 · "+privateHand(g,t),[...opts,omit]);
      break;
    }
    case "展示":
      emit(g,{type:"reveal",actor:e.target,card:e.card});
      pick(g,actor,"攻心 · "+label(g,e.card),[
        {label:"弃置",priority:1,steps:[{...e,name:"弃置"}]},
        {label:"置于牌堆顶",steps:[{...e,name:"置顶"}]},
      ]);
      break;
    case "弃置":case "置顶":{
      const t=g.players[e.target],id=e.card;
      witness(g,{skill:"攻心",actor,target:e.target,cards:[id],picked:[],face:e.name,bonus:0});
      const source=detach(g,t,id);
      if(e.name==="弃置"){
        discard(g,id,source);
        emit(g,{type:"discard",actor:t.seat,card:id});
      }else{
        move(g,id,source,table);
        move(g,id,table,deck);
        g.drawPile.push(id);
      }
      break;
    }
  }
}
