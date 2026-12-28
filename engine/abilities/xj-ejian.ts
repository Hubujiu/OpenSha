import {has} from "./loadout.ts";
// 许靖 2584@36611, 恶荐 2690@43088. The mark follows a physical card
// only while it remains in the recipient's hand. No id enters the prompt.
import type {Prompt,Use} from "../model.ts";
import {useTimings} from "../model.ts";
import {deck,hand,receive,trash} from "../movement.ts";
import {def,pick,randomIndex,remove} from "../zones.ts";
import {active,announce} from "./xj.ts";
import type {Board} from "./xj.ts";

const title="恶荐 · 选择目标";
function pool(g:Board){
  return [...g.drawPile,...g.discardPile].filter(id=>g.scenario.cards[id].suit==="♠");
}

// Called after the final timing of one use, not after each target. Read the
// actual target list (including all-player effects) from that use's trace.
export function afterTrick(g:Board,u:Use){
  const s=active(g,u.actor),last=g.trace.at(-1);
  if(!s || !has(g.players[u.actor],"msgs-2584-classic/sk-2690") || s.ejian || g.prompt || s.ejianDone===g.sequence || u.judging ||
      !last || last.point!==useTimings[11] || last.actor!==u.actor || last.card!==u.card ||
      last.as!==u.as || last.target!==u.target || !g.scenario.cards[u.card])return false;
  const family=def(g,u).family;
  if(family!=="锦囊" && family!=="延时")return false;
  const start=g.trace.findLastIndex(t=>t.point===useTimings[1] && t.actor===u.actor &&
    t.card===u.card && t.as===u.as);
  if(start<0)return false;
  const targets:number[]=[];
  for(const t of g.trace.slice(start+1)){
    if(t.actor!==u.actor || t.card!==u.card || t.as!==u.as || t.point!==useTimings[2] ||
       t.target==null || targets.includes(t.target) || g.players[t.target]?.life!=="alive")continue;
    targets.push(t.target);
  }
  if(!targets.length || !pool(g).length)return false;
  g.xj={...s,ejian:{seq:g.sequence,revision:g.revision,card:u.card,targets}};
  pick(g,u.actor,title,[...targets.map(target=>({label:"选择座位 "+(target+1),target,steps:[]})),
    {label:"放弃",steps:[]}]);
  return true;
}

export function chooseEjian(g:Board,q:Extract<Prompt,{kind:"pick"}>,index:number){
  const s=active(g,q.actor),r=s?.ejian;
  if(!s || !r || !has(g.players[q.actor],"msgs-2584-classic/sk-2690") || g.prompt || q.title!==title || g.revision!==r.revision+1 ||
     g.sequence!==r.seq || g.transfers.length || !Number.isSafeInteger(index) ||
     index<0 || index>r.targets.length || q.options.length!==r.targets.length+1 ||
     q.options.some((o,i)=>o.target!==r.targets[i] || o.steps.length) ||
     g.trace.at(-1)?.card!==r.card || g.trace.at(-1)?.point!==useTimings[11])return false;
  const next={...s,ejianDone:g.sequence};
  delete next.ejian;
  if(index===r.targets.length){
    g.xj=next;
    return true;
  }
  const seat=r.targets[index],p=g.players[seat],cards=pool(g);
  if(p?.life!=="alive" || !cards.length)return false;
  const id=cards[randomIndex(g,cards.length)],fromDeck=g.drawPile.includes(id);
  remove(fromDeck?g.drawPile:g.discardPile,id);
  const marks=g.players.map((_,i)=>[...s.marks?.[i]??[]]);
  marks[seat].push(id);
  announce(g,q.actor,2690,"grant");
  g.xj={...next,marks,ejianDone:g.sequence};
  receive(g,p,id,fromDeck?deck:trash);
  return true;
}

// Invoke after each atomic operation, including the initiating command.
// Queue the HP loss first, so a dying response precedes the owner's draw.
export function checkLoss(g:Board){
  const s=g.xj;
  if(!s?.marks || g.result)return false;
  const empty:number[]=[];
  let changed=false;
  const marks=s.marks.map((ids,i)=>{
    if(!ids.length)return ids;
    const remaining=ids.filter(id=>!g.transfers.some(m=>m.id===id && m.src===hand(i)));
    if(remaining.length!==ids.length){
      changed=true;
      if(!remaining.length && g.players[i].life!=="dead")empty.push(i);
    }
    return remaining;
  });
  if(!changed)return false;
  g.xj={...s,marks};
  if(!empty.length || !active(g,s.owner) || !has(g.players[s.owner],"msgs-2584-classic/sk-2690"))return false;
  for(const target of empty.reverse()){
    announce(g,s.owner,2690,"loss");
    g.stack.push({kind:"draw",actor:s.owner,count:1},{kind:"loseHp",target,amount:1});
  }
  return true;
}
