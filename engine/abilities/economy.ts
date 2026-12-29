import {applyHeal,claimProcessing} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import { gather } from "./inspection.ts";
import type { Seat } from "../cards.ts";
import type { Game,Player,Effect,Option } from "../model.ts";
import { emit,pick,takeTop,remove } from "../zones.ts";
import { deck,processCard,discard,receive,table,trash } from "../movement.ts";
import { has,publicName } from "../rules.ts";
import { drawCount } from "../ruleset/core.ts";
import { isCaptain } from "./filters.ts";
import { rule } from "../vm.ts";
import { drawN,flag,job,offer,omit,others,owned,show,targetOption } from "./jobs.ts";
import { exchange,pay } from "./payment.ts";

export type Economy={kind:"economy";actor:Seat} & (
  {name:"好施"|"再起"|"放逐"} |
  {name:"缔盟";first?:Seat} |
  {name:"交换";left:Seat;right:Seat} |
  {name:"行殇"|"收取";cards:number[]} |
  {name:"颂威";target:Seat}
);

const gap=(a:Player,b:Player)=>rule("exchangeCost",a.hand.length,b.hand.length);
function partners(g:Game,p:Player,a:Player){
  const stock=owned(p).length;
  return others(g,p).filter(b=>b!==a && gap(a,b)<=stock);
}
export function canExchange(g:Game,p:Player){
  return has(p,"缔盟") && !g.turn.flags.includes("缔盟") && others(g,p).some(a=>partners(g,p,a).length);
}

export function specialDraw(g:Game,p:Player){
  if(gather(g,p))return true;
  const actor=p.seat;
  if(has(p,"庸肆")){
    const factions=new Set(g.players.filter(t=>t.life!=="dead").map(t=>t.general?.faction));
    g.stack.push(drawN(actor,factions.size),show(actor,"庸肆"));
    return true;
  }
  if(has(p,"双雄")){
    pick(g,actor,"双雄",[
      {label:"判定并获得判定牌",priority:p.hand.length>=3?1:-1,
        steps:[show(actor,"双雄"),{kind:"judgeStart",judge:{actor,reason:"双雄"}}]},
      {label:"正常摸牌",steps:[drawN(actor,drawCount(g))]},
    ]);
    return true;
  }
  if(has(p,"再起") && p.hp<p.maxHp){
    pick(g,actor,"再起",[
      {label:"亮出牌堆顶的牌",priority:1,steps:[show(actor,"再起"),{kind:"economy",name:"再起",actor}]},
      {label:"正常摸牌",steps:[drawN(actor,drawCount(g))]},
    ]);
    return true;
  }
  if(has(p,"好施")){
    const n=drawCount(g);
    pick(g,actor,"好施",[
      {label:"多摸两张",priority:p.hand.length+n<4?2:0,
        steps:[show(actor,"好施"),drawN(actor,n+2),{kind:"economy",name:"好施",actor}]},
      {label:"正常摸牌",steps:[drawN(actor,n)]},
    ]);
    return true;
  }
  return false;
}

function distribute(g:Game,p:Player) {
  const n=p.hand.length,k=Math.floor(n/2);
  if(!rule("halfShare",n,k))return;
  const candidates=others(g,p),min=Math.min(...candidates.map(t=>t.hand.length));
  const opts=candidates.filter(t=>t.hand.length===min).map(t=>targetOption(t,[
    {...pay(p.seat,"好施",k,[],false),to:t.seat}
  ],t.team===p.team?2:0));
  pick(g,p.seat,"好施 · 指定受赠者",opts);
}

function recoverDraw(g:Game,p:Player){
  // First reserve all cards. No rejected heart may be shuffled back
  // into the very reveal that discarded it.
  const ids:number[]=[];
  for(let n=p.maxHp-p.hp+1;n>0;n--){
    const id=takeTop(g);
    if(id===null)break;
    processCard(g,id,deck);
    ids.push(id);
    emit(g,{type:"reveal",actor:p.seat,card:id});
  }
  let hearts=0;
  for(const id of ids){
    if(g.scenario.cards[id].suit==="♥"){remove(g.resolving,id);discard(g,id,table);hearts++}
    else claimProcessing(g,p.seat,id,"required");
  }
  if(hearts)applyHeal(g,atom.heal(p.seat,hearts));
}

export function salute(g:Game,actor:Seat) {
  const i=g.scenario.training?.captain;
  if(i==null || i===actor || g.players[actor].general?.faction!=="魏")return;
  if(has(g.players[i],"颂威") && isCaptain(g,g.players[i]))g.stack.push({kind:"economy",actor,name:"颂威",target:i});
}

export function inherit(g:Game,victim:Player) {
  const cards=owned(victim);
  if(!cards.length)return;
  for(const p of g.players)if(p!==victim && p.life==="alive" && has(p,"行殇"))
    g.stack.push({kind:"economy",actor:p.seat,name:"行殇",cards});
}

export function recoverCards(g:Game,p:Player,cards:readonly number[]) {
  for(const id of cards){
    if(!g.discardPile.includes(id))continue;
    remove(g.discardPile,id);
    receive(g,p,id,trash);
  }
}

export function economy(g:Game,e:Economy) {
  const {actor,name}=e,p=g.players[actor];
  if(p.life==="dead")return;
  switch(e.name){
    case "再起": recoverDraw(g,p);break;
    case "好施": distribute(g,p);break;
    case "颂威":
      if(g.players[e.target].life==="alive")offer(g,actor,name,[drawN(e.target,1)],g.players[e.target].team===p.team?2:-1);
      break;
    case "行殇":{
      const cards=e.cards.filter(id=>g.discardPile.includes(id));
      if(cards.length)offer(g,actor,name,[{kind:"economy",actor,name:"收取",cards}]);
      break;
    }
    case "收取":recoverCards(g,p,e.cards);break;
    case "放逐":{
      const options=others(g,p).map(t=>targetOption(t,[
        show(actor,name),drawN(t.seat,p.maxHp-p.hp),job(t.seat,"翻面"),
      ],(p.team===t.team)===t.faceDown?2:0));
      if(options.length)pick(g,actor,name,[...options,omit]);
      break;
    }
    case "缔盟":{
      const options:Option[]=[];
      if(e.first===undefined){
        for(const t of others(g,p))if(partners(g,p,t).length)
          options.push(targetOption(t,[{...e,first:t.seat}]));
      }else{
        const a=g.players[e.first];
        for(const b of partners(g,p,a)){
          const n=gap(a,b);
          const tail:Effect[]=[flag(name),show(actor,name),{kind:"economy",actor,name:"交换",left:a.seat,right:b.seat}];
          options.push(targetOption(b,[pay(actor,name,n,tail)],1,publicName(b)+" · 弃"+n+"张"));
        }
      }
      if(options.length)pick(g,actor,name,[...options,omit]);break;
    }
    case "交换":exchange(g,g.players[e.left],g.players[e.right]);break;
    default:e satisfies never;
  }
}
