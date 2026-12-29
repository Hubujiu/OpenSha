import { enqueueEffects } from "../atomic/stack.ts";
import { witness } from "./patterns.ts";
import type { Seat,Suit } from "../cards.ts";
import type { Game,Player,Use } from "../model.ts";
import { printed } from "./filters.ts";
import { has } from "./loadout.ts";
import { pick } from "../zones.ts";
import { announce,drawN } from "./jobs.ts";
import { zoneOptions } from "../use.ts";

const forms:Record<Suit,string>={"♥":"桃","♦":"火杀","♣":"闪","♠":"无懈可击"};
type Price={card:number;as?:string;materials?:number[]};

/** Group by suit before enumerating two-card costs. The ordinary card
 * path remains available, including when the printed face already fits. */
export function dragonForms(g:Game,p:Player,ids:readonly number[],out:Price[]){
  const groups=new Map<Suit,number[]>();
  for(const card of ids){
    const {suit,name}=printed(g,p,card),as=forms[suit];
    const seen=groups.get(suit);
    if(as!==name)out.push({card,as});
    if(seen){
      for(const id of seen)out.push({card:id,as,materials:[id,card]});
      seen.push(card);
    }else groups.set(suit,[card]);
  }
}

export function dragon(g:Game,p:Player,u:Pick<Use,"card"|"as"|"materials">){
  if(!u.as || !has(p,"龙魂"))return false;
  const suit=printed(g,p,u.card).suit;
  if(u.as!==forms[suit] || u.materials?.some(id=>printed(g,p,id).suit!==suit))return false;
  witness(g,{skill:"龙魂",actor:p.seat,target:p.seat,cards:u.materials??[u.card],picked:[],face:u.as,bonus:+(u.materials?.length===2)});
  announce(g,p.seat,"龙魂");
  return u.materials?.length===2;
}

export function blackPair(g:Game,actor:Seat) {
  const current=g.turn.seat;
  if(current===actor || g.players[actor].life==="dead" || g.players[current].life==="dead")return;
  const options=zoneOptions(g,actor,current,false,false);
  if(options.length)pick(g,actor,"龙魂 · 弃置当前回合角色的牌",options);
}

export function brink(g:Game,p:Player){
  if(has(p,"绝境")){
    announce(g,p.seat,"绝境");
    enqueueEffects(g,drawN(p.seat,1));
  }
}
