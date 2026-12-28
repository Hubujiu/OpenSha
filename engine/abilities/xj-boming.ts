// 许靖 2584 / 博名 2689 @43286. Called immediately before popping next.
// Choices are indexed against a regenerated private menu, never caller steps.
import {has} from "./loadout.ts";
import type {Action,Option,Prompt} from "../model.ts";
import {legalActions,seatOrder} from "../rules.ts";
import {commit} from "../use.ts";
import {draw,emit,pick} from "../zones.ts";
import {active,announce,type Board} from "./xj.ts";

type Menu=Extract<Prompt,{kind:"pick"}>;
type Window=NonNullable<NonNullable<Board["xj"]>["bm"]>;
type Play=Extract<Action,{type:"play"}>;
const title={reveal:"博名 · 展示手牌",draw:"博名 · 选择摸牌角色",use:"博名 · 使用手牌"};

function plays(g:Board,actor:number){
  // The ending player's play-phase slash count is not a limit on this use.
  const probe:Board={...g,turn:{...g.turn,attacks:0},prompt:{kind:"play",actor}};
  return legalActions(probe).filter((a):a is Play=>a.type==="play" &&
    !a.materials && !a.as && g.players[actor].hand.includes(a.card));
}
function menu(g:Board,actor:number,w:Window):Option[]{
  const list:Option[]=[];
  if(w.stage==="reveal")list.push({label:"展示全部手牌",steps:[]});
  if(w.stage==="draw")for(const p of g.players){
    if(p.life==="alive" && !w.seats.includes(p.seat))
      list.push({target:p.seat,label:"选择座位 "+p.seat,steps:[]});
  }
  if(w.stage==="use")for(const a of plays(g,actor)){
    const targets=a.target===null?"":" → "+[a.target,...a.extra??[]].join("、");
    const effect=g.scenario.cards[a.card].effect;
    // Expose the real follow-up slash to the identity usage ledger. The
    // verified pick handler commits it once without an ordinary phase debit.
    const slash=effect.kind==="attack" && effect.limited;
    list.push({card:a.card,...(a.target===null?{}:{target:a.target}),
      label:g.scenario.cards[a.card].name+targets,steps:slash?[{kind:"launch",use:{actor,card:a.card,target:a.target,extra:a.extra}}]:[]});
  }
  list.push({label:w.stage==="draw"?"结束选择":"取消",steps:[]});
  return list;
}
function open(g:Board,stage:Window["stage"],count:number,seats:number[]=[]){
  const s=g.xj!;
  const w={stage,seq:g.sequence,turn:g.turn.number,count,seats,hand:g.players[s.owner].hand.slice()};
  const options=menu(g,s.owner,w);
  if(options.length===1)return;
  s.bm=w;
  pick(g,s.owner,title[stage],options);
}
export function offerBoming(g:Board):boolean{
  const s=g.xj;
  if(!s || g.prompt || !active(g,s.owner) || !has(g.players[s.owner],"msgs-2584-classic/sk-2689") || g.stack.at(-1)?.kind!=="next" ||
    s.bm || s.offered===g.turn.number || s.gained!==g.turn.number ||
    !g.players[s.owner].hand.length)return false;
  s.offered=g.turn.number;
  open(g,"reveal",0);
  return true;
}

export function pickBoming(g:Board,q:Menu,index:number):boolean{
  const s=g.xj,w=s?.bm;
  if(!s || !w || !has(g.players[s.owner],"msgs-2584-classic/sk-2689") || g.prompt || q.actor!==s.owner || q.title!==title[w.stage] ||
     !active(g,s.owner) || g.stack.at(-1)?.kind!=="next" || w.turn!==g.turn.number ||
     s.offered!==w.turn || s.gained!==w.turn || w.seq!==g.sequence ||
     !Number.isSafeInteger(index) || index<0 || index>=q.options.length)return false;
  const p=g.players[s.owner];
  if(p.hand.length!==w.hand.length || p.hand.some((id,i)=>id!==w.hand[i]) ||
     JSON.stringify(q.options)!==JSON.stringify(menu(g,s.owner,w)))return false;
  const stop=index===q.options.length-1;
  delete s.bm;
  if(w.stage==="reveal"){
    if(stop)return true;
    const count=w.hand.filter(id=>s.previous?.includes(id)).length;
    announce(g,s.owner,2689,"reveal");
    for(const card of w.hand)emit(g,{type:"reveal",actor:s.owner,card});
    s.previous=w.hand;
    open(g,count?"draw":"use",count);
  }else if(w.stage==="draw"){
    const seats=stop?w.seats:[...w.seats,q.options[index].target!];
    const order=seatOrder(g,g.turn.seat).filter(i=>g.players[i].life==="alive");
    if(!stop && seats.length<Math.min(w.count,order.length)){
      open(g,"draw",w.count,seats);
      return true;
    }
    let drew=0;
    for(const i of order)if(seats.includes(i)){
      const before=g.players[i].hand.length;
      draw(g,g.players[i],1);
      if(g.players[i].hand.length>before)drew++;
    }
    if(drew)announce(g,s.owner,2689,"draw");
    if(drew===w.count)open(g,"use",w.count);
  }else if(!stop){
    const a=plays(g,s.owner)[index];
    announce(g,s.owner,2689,"use");
    commit(g,{actor:s.owner,card:a.card,target:a.target,extra:a.extra},false);
  }
  return true;
}
