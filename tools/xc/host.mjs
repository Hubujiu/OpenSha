import assert from "node:assert/strict";
import {bind,hero} from "./abilities/xc.ts";
import {muzhen} from "./abilities/xc-muzhen.ts";
import {guying} from "./abilities/xc-guying.ts";
export {prepare} from "./abilities/xc-guying.ts";
import {owned} from "./abilities/jobs.ts";
export function open(g){
  const p=g.players.find(p=>p.general?.versionKey===hero.versionKey);
  if(p)assert.ok(bind(g,p.seat));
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
  if(q.title!==title)return false;
  const choice=q.options[index].choice;
  g.prompt={kind:"play",actor:q.actor};
  if(choice){
    assert.ok(muzhen(g,q.actor,g.sequence,choice));
    offer(g,q.actor);
  }
  return true;
}
export function after(g,e){
  if(!g.xc || g.turn.seat===g.xc.owner || !["resolveReply","discard","take","settle"].includes(e.kind))return;
  const id=g.transfers.at(-1)?.id;
  guying(g,g.turn.seat,g.sequence,id,"give");
}
