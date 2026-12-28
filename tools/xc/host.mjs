import assert from "node:assert/strict";
import {bind,hero} from "./abilities/xc.ts";
import {muzhen} from "./abilities/xc-muzhen.ts";
import {decision,guying} from "./abilities/xc-guying.ts";
import {prepare as pay} from "./abilities/xc-guying.ts";
import {owned} from "./abilities/jobs.ts";
export function open(g){
  const p=g.players.find(p=>p.general?.versionKey===hero.versionKey);
  if(p)assert.ok(bind(g,p.seat));
}
const payment="固营 · 准备阶段弃牌";
export function prepare(g,i){
  if(g.xc?.owner!==i || !g.xc.debt)return;
  const cards=owned(g.players[i]),count=Math.min(cards.length,g.xc.debt),options=[];
  if(!count){assert.ok(pay(g,i,g.sequence,[]));return}
  function combinations(ids,start){
    if(ids.length===count){
      options.push({label:"弃置 "+ids.join("、"),ids,steps:[]});
      return;
    }
    for(let j=start;j<=cards.length-count+ids.length;j++)combinations([...ids,cards[j]],j+1);
  }
  combinations([],0);
  g.prompt={kind:"pick",actor:i,title:payment,options};
}
const title="睦阵 · 选择交换或放弃";
export function offer(g,i){
  if(g.xc?.owner!==i)return;
  const cards=owned(g.players[i]),options=[];
  function add(choice,label){
    // Validate on a private copy. No outcome or hidden card enters the option.
    const probe=structuredClone({...g,scenario:null});
    probe.scenario=g.scenario;
    if(muzhen(probe,i,g.sequence,choice))options.push({label,target:choice.target,steps:[],choice});
  }
  for(const p of g.players){
    const target=p.seat;
    if(target===i || p.life!=="alive")continue;
    for(const take of Object.values(p.equipment))for(const [j,a] of cards.entries())
      for(const b of cards.slice(j+1))add({kind:1,target,give:[a,b],take},"交出 "+a+"、"+b+" 获得 "+take);
    for(const card of cards)if(g.scenario.cards[card].effect.kind==="equipment")
      add({kind:2,target,card},"置入 "+card);
  }
  if(options.length)g.prompt={kind:"pick",actor:i,title,options:[...options,{label:"放弃",steps:[]}]};
}
export function choose(g,q,index){
  if(q.title===payment){
    assert.ok(pay(g,q.actor,g.sequence,q.options[index].ids));
    return true;
  }
  if(q.title===decision){
    assert.ok(guying(g,q.actor,g.sequence,g.xc.pending.card,q.options[index].branch));
    return true;
  }
  if(q.title!==title)return false;
  const choice=q.options[index].choice;
  g.prompt={kind:"play",actor:q.actor};
  if(choice){
    assert.ok(muzhen(g,q.actor,g.sequence,choice));
    offer(g,q.actor);
  }
  return true;
}
