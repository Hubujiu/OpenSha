import { enqueueEffects } from "../atomic/stack.ts";
import {applyFlag,discardOwned} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
/** Four-suit commitment shared by a personal sacrifice and a private
 * two-hand inspection. All material is selected before the first loss. */
import type { Seat } from "../cards.ts";
import type { Game,Player,Option,Effect } from "../model.ts";
import { has,publicName,seatOrder } from "../rules.ts";
import {pick} from "../zones.ts";
import { spendOnce } from "./filters.ts";
import { privateHand } from "./inspection.ts";
import { witness } from "./patterns.ts";
import { announce,drawN,flag,healOne,label,loseOne,omit,others,show,targetOption } from "./jobs.ts";

export type Four={kind:"four";actor:Seat} & (
  {name:"业炎"|"魄袭"|"琴音"} |
  {name:"花色";target:Seat;cards:readonly number[]} |
  {name:"分配"|"点火";cards:readonly number[];hits:readonly Seat[]}
);

const suit=(g:Game,id:number)=>g.scenario.cards[id].suit;
const complete=(g:Game,ids:readonly number[])=>new Set(ids.map(id=>suit(g,id))).size===4;

function debit(g:Game,owner:Player,other:Player,cards:readonly number[]) {
  if(!complete(g,cards) || cards.length!==4 ||
      cards.some(id=>!owner.hand.includes(id) && !other.hand.includes(id)))throw Error("Four different suits required");
  const seen=new Set<Seat>();
  for(const card of cards){
    const p=owner.hand.includes(card)?owner:other;
    discardOwned(g,p.seat,card,!seen.has(p.seat));
    seen.add(p.seat);
  }
}

function chooseSuits(g:Game,p:Player,target:Seat,cards:readonly number[]){
  const actor=p.seat,t=g.players[target],attack=p===t,all=attack?p.hand:[...t.hand,...p.hand];
  if(cards.length===4){
    if(attack){enqueueEffects(g,{kind:"four",actor,name:"分配",cards,hits:[]});return}
    const own=cards.filter(id=>p.hand.includes(id));
    witness(g,{skill:"魄袭",actor,target,cards,picked:own,face:"",bonus:own.length});
    if(!own.length)enqueueEffects(g,atom.loseMaxHp(actor,1));
    if(own.length===1)applyFlag(g,atom.flag("魄袭停牌"));
    if(own.length===3)enqueueEffects(g,healOne(actor));
    if(own.length===4)enqueueEffects(g,drawN(actor,4));
    debit(g,p,t,cards);
    return;
  }
  const opts:Option[]=[],used=cards.map(id=>suit(g,id));
  if(complete(g,all))for(const card of all){
    if(used.includes(suit(g,card)))continue;
    const mine=p.hand.includes(card);
    opts.push({card,label:(attack?"":mine?"自己 · ":publicName(t)+" · ")+label(g,card),priority:mine?1:2,
      steps:[{kind:"four",actor,name:"花色",target,cards:[...cards,card]}]});
  }
  pick(g,actor,(attack?"业炎 · 四花色":"魄袭 · "+privateHand(g,t))+" · "+used.join(""),[...opts,omit]);
}

function allocate(g:Game,p:Player,cards:readonly number[],hits:readonly number[]){
  const actor=p.seat,opts:Option[]=[];
  const ignite=(ids:readonly number[]):Four=>({kind:"four",actor,name:"点火",cards,hits:ids});
  const heavy=cards.length>0;
  for(const t of g.players)if(t.life==="alive" && !hits.includes(t.seat)){
    const next=heavy && !hits.length?[t.seat,t.seat]:[...hits,t.seat];
    opts.push(targetOption(t,[next.length===3?ignite(next):{kind:"four",actor,name:"分配",cards,hits:next}],
      t.team===p.team?-1:2));
  }
  if(hits.length){
    if(heavy)opts.push({label:"集中三点",priority:3,steps:[ignite([...hits,hits[0]])]});
    opts.push({label:"确定 "+hits.length+" 点",priority:1,steps:[ignite(hits)]});
  }
  pick(g,actor,(heavy?"业炎 · 集中":"业炎 · 分散")+" · "+hits.length+"/3",[...opts,omit]);
}

function ignite(g:Game,p:Player,cards:readonly number[],hits:readonly number[]){
  const actor=p.seat;
  const heavy=new Set(hits).size<hits.length;
  if(!hits.length || hits.length>3 || heavy!==(cards.length===4))throw Error("Invalid fire distribution");
  spendOnce(p,"业炎");
  announce(g,actor,"业炎");
  const order=seatOrder(g,g.turn.seat);
  witness(g,{skill:"业炎",actor,target:hits[0],cards,picked:hits,face:"火",bonus:heavy?3:0});
  for(const target of order.reverse())if(hits.includes(target))
    enqueueEffects(g,atom.damage(actor,target,hits.filter(s=>s===target).length,"fire",true));
  // Effects are committed, so a fatal sacrifice cannot cancel them.
  if(heavy){
    enqueueEffects(g,atom.loseHp(actor,3));
    debit(g,p,p,cards);
  }
}

export function four(g:Game,e:Four){
  const {actor}=e,p=g.players[actor];
  if(p.life!=="alive")return;
  switch(e.name){
    case "琴音":{
      if(!has(p,e.name) || (g.turn.compulsory??0)<2)return;
      const all=seatOrder(g,actor);
      const group=(action:(i:Seat)=>Effect)=>[show(actor,"琴音"),...all.map(action)];
      pick(g,actor,"琴音",[
        {label:"各回复一点体力",priority:p.hp<=1?2:0,steps:group(healOne)},
        {label:"各失去一点体力",priority:p.hp>1?1:-1,steps:group(loseOne)},omit]);
      break;
    }
    case "业炎":{
      const opts:Option[]=[{label:"分散",priority:1,steps:[{kind:"four",actor,name:"分配",cards:[],hits:[]}]}];
      if(complete(g,p.hand))opts.push({label:"集中",priority:p.hp>3?2:-1,
        steps:[{kind:"four",actor,name:"花色",target:actor,cards:[]}]});
      pick(g,actor,"业炎",[...opts,omit]);
      break;
    }
    case "魄袭":{
      const list=others(g,p).filter(t=>t.hand.length).map(t=>targetOption(t,[show(actor,e.name),flag(e.name),
        {kind:"four",actor,name:"花色",target:t.seat,cards:[]}],t.team===p.team?-1:t.hand.length));
      if(list.length)pick(g,actor,e.name,[...list,omit]);
      break;
    }
    case "花色":chooseSuits(g,p,e.target,e.cards);break;
    case "分配":allocate(g,p,e.cards,e.hits);break;
    case "点火":ignite(g,p,e.cards,e.hits);break;
  }
}
