import {yieldBetweenActions} from "./yield.ts";
import { test,expect } from "nsh/test";
import { createGame, act } from "../engine/game.ts";
import type { Game,Effect } from "../engine/model.ts";
import { legalActions,distances } from "../engine/rules.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { checkState } from "../engine/invariants.ts";
import { perspective } from "../engine/view.ts";
import { contest, modes } from "../standard/contest.ts";
import { auction,settleBids } from "../engine/contest/auction.ts";
import { automatic,layoutIndex,lineup,load,serialize,startTable } from "../standard/archive-session.ts";
import { planFor } from "../engine/contest/types.ts";
import type { Contest } from "../engine/contest/types.ts";
import { gridDistance,reachable } from "../engine/contest/events.ts";
import { contenders,raceScores } from "../engine/contest/verdict.ts";
import { locations } from "../engine/contest/check.ts";
import { choose,end,play,run,take,respond } from "./position.ts";

const auto=(g:Game)=>act(g,chooseBotAction(perspective(g,g.prompt!.actor)));
function deal(key:Contest,seed=1){
  let g=createGame(contest(key),seed);
  while(g.draft)g=auto(g);
  return g;
}
function position(key:Contest,seed=1){
  let g=deal(key,seed);
  while(g.prompt?.kind!=="play" && g.revision<60)g=auto(g);
  if(g.prompt?.kind!=="play" || g.resolving.length)throw Error(key);
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  g.discardPile=[];
  for(const p of g.players){
    p.hand=[];
    p.general={...p.general!,skills:[]};
    p.shield=0;
  }
  checkState(g);
  return g;
}
function inject(g:Game,...steps:Effect[]){
  const actor=g.turn.seat;
  return choose({...g,prompt:{kind:"pick",actor,title:"fixture",options:[{label:"start",steps:[...steps,{kind:"resume"}]}]}});
}
const hurt=(target:number,source:number|null,damage=1):Effect=>({kind:"damage",target,source,damage,nature:"normal",spread:false});
const activate=(g:Game,name:string)=>run(g,a=>a.type==="activate" && a.name===name,name);

test("each generated formation conserves its deck, priority, roster and reserves",()=>{
  expect(new Set(modes).size).toBe(modes.length);
  for(const key of modes){
    const plan=planFor(key);
    const g=deal(key);
    checkState(g);
    expect(locations(g).length).toBe(key==="tandem"?157:162);
    expect(g.players.map(p=>p.team).sort()).toEqual([...plan.teams].sort());
    expect(g.players.every(p=>!!p.partner===plan.partner)).toBe(true);
    expect(g.contest!.benches.every(row=>row.length===plan.bench)).toBe(true);
    const current=g.prompt!.actor;
    expect(legalActions(g).length>0).toBe(true);
    expect(perspective(g,(current+1)%g.players.length).actions.length).toBe(0);
  }
});

test("shared 1-2-2-1 picks never disclose the three private offers or the final pair",()=>{
  let g=createGame(contest("tandem"),42);
  const first=g.first,second=1-first;
  const all=new Set([...g.draft!.shared!,...g.draft!.pool.flat()].map(h=>h.name));
  expect(all.size).toBe(12);
  for(const [i,actor] of [second,first,first,second,second,first].entries()){
    const v=perspective(g,actor);
    expect(v.contest!.bidding).toBe(true);
    expect(v.candidates).toHaveLength(6-i);
    expect(perspective(g,1-actor).candidates).toHaveLength(0);
    const h=v.candidates[0];
    g=choose(g);
    expect(g.draft!.pool[actor].includes(h)).toBe(true);
    expect(g.draft!.shared!.includes(h)).toBe(false);
  }
  expect(g.draft!.pool.map(row=>row.length)).toEqual([6,6]);
  g=choose(g,5);
  expect(perspective(g,first).players[second].general).toBe(undefined);
  while(g.draft)g=choose(g);
  for(const p of g.players){
    expect(p.maxHp).toBe(Math.floor((p.general!.hp+p.partner!.hp)/2));
    expect(p.partner!.skills.every(s=>p.general!.skills.includes(s))).toBe(true);
  }
});

test("明忠 offers six, then shows only the loyalist and assigns three disjoint offers per seat",()=>{
  let g=createGame(contest("court"),53);
  expect(legalActions(g)).toHaveLength(6);
  g=choose(g,5);
  const v=perspective(g,g.prompt!.actor);
  expect(v.players[g.first].role).toBe("忠臣");
  expect(v.players[g.first].general).toEqual(g.players[g.first].general);
  expect(new Set(g.draft!.pool.flat().map(h=>h.name)).size).toBe(21);
  expect(g.draft!.pool.flat().includes(g.players[g.first].general!)).toBe(false);
  expect(v.players.filter(p=>!!p.role)).toHaveLength(2);
});

test("hidden faction skills, distances, eligibility and target labels cannot identify a general",()=>{
  const g=position("factions");
  const actor=g.turn.seat;
  const other=(actor+1)%8;
  const p=g.players[actor];
  p.general={...p.general!,skills:["仁德","离间"]};
  p.hand.push(take(g,"杀"));
  const before=perspective(g,actor);
  expect(before.players.filter(x=>x.general)).toHaveLength(1);
  expect(before.players.filter(x=>x.partner)).toHaveLength(1);
  expect(before.actions.some(a=>a.type==="activate" && a.name==="离间")).toBe(false);
  const old=g.players[other].general!;
  const changed={...old,gender:old.gender==="男"?"女" as const:"男" as const,skills:["马术","空城"]};
  g.players[other].general=changed;
  expect(perspective(g,actor)).toEqual(before);
  const q=choose(activate(g,"仁德")).prompt;
  expect(q?.kind==="pick" && q.options.every(o=>!o.label.includes(old.name))).toBe(true);
});

test("same hit queues both generals' reactions and traces damage once",()=>{
  const g=position("pairs"), source=g.first, target=(source+1)%4;
  g.players[source].hand.push(take(g,"杀"),take(g,"酒"));
  const t=g.players[target];t.general={...t.general!,skills:["奸雄","反馈","刚烈"]};
  let n=play(g,"杀",target);
  expect(n.prompt).toMatchObject({kind:"pick",title:"奸雄"});
  n=choose(n);
  expect(n.prompt).toMatchObject({kind:"pick",title:"反馈"});
  n=choose(n);
  expect(n.prompt).toMatchObject({kind:"pick",actor:source,title:"连营"});
  n=choose(n,1);
  expect(n.prompt).toMatchObject({kind:"pick",title:"刚烈"});
  n=choose(n,1);
  expect(n.players[target].hand).toHaveLength(2);
  expect(n.trace.filter(x=>x.point==="伤害后")).toHaveLength(1);
});

test("a queued relay fighter does not answer hits or inherit zones from the departing fighter",()=>{
  const g=position("relay"), target=1-g.first;
  const old=g.players[target];
  old.hp=1;old.linked=old.faceDown=true;
  old.hand.push(take(g,"闪"));
  const [next]=g.contest!.benches[target];
  let n=inject(g,hurt(target,g.first),hurt(target,g.first));
  expect(n.players[target].life).toBe("dead");
  expect(n.players[target].hand).toHaveLength(0);
  expect(n.contest!.entering[target]).toEqual(next);
  expect(n.result).toBe(null);
  expect(n.events.filter(e=>e.type==="damage")).toHaveLength(1);
  n=end(n);
  expect(n.players[target]).toMatchObject({life:"alive",hp:next.hp,linked:false,faceDown:false});
  expect(n.players[target].general!.name).toBe(next.name);
  expect(n.contest!.entering[target]).toBe(null);
});

test("shared reserves use the casualty's own queue first, then their ally's, then end",()=>{
  let g=position("reserves");
  const actor=g.first, enemy=(actor+1)%4, friend=(actor+2)%4;
  for(const s of [enemy,friend]){
    const next=g.contest!.benches[s][0];
    g.players[enemy].hp=1;
    g=inject(g,hurt(enemy,actor));
    expect(g.contest!.entering[enemy]?.name).toBe(next.name);
    expect(g.contest!.benches[s].length).toBe(0);
    g.players[actor].hp=g.players[actor].maxHp=9;
    g=end(g);
    while(g.prompt?.kind!=="play")g=auto(g);
    for(const p of g.players)g.drawPile.push(...p.hand.splice(0));
    if(g.turn.seat===enemy){
      g=end(g);
      while(g.prompt?.kind!=="play")g=auto(g);
      for(const p of g.players)g.drawPile.push(...p.hand.splice(0));
    }
  }
  g.players[enemy].hp=1;
  g=inject(g,hurt(enemy,actor));
  expect(g.result).toBe(g.players[actor].team);
  expect(g.winners).toHaveLength(2);
  expect(legalActions(g)).toHaveLength(0);
});

test("captain defeat ends the match before a queued heal or other retaliation",()=>{
  for(const key of ["command","banner","crossing"] as const){
    const g=position(key);
    const [ally,enemy]=g.contest!.leaders;
    const n=inject(g,hurt(enemy,ally,12),{kind:"heal",actor:enemy,amount:20},hurt(ally,enemy,10));
    expect(n.result).toBe(0);
    expect(n.players[ally].life).toBe("alive");
    expect(n.winners).toHaveLength(g.players.length/2);
    expect(n.events.at(-1)?.type).toBe("result");
  }
});

test("treasure theft draws once for each teammate but only scores on a new round",()=>{
  const g=position("race");
  const actor=g.first, victim=(actor+1)%8;
  const c=g.contest!;c.tokens.fill(0);c.tokens[actor]=3;c.tokens[victim]=2;
  const n=inject(g,hurt(victim,actor));
  expect(raceScores(n)).toEqual([4,1,0,0]);
  expect(n.players[actor].hand).toHaveLength(1);
  expect(n.players[(actor+4)%8].hand).toHaveLength(1);
  expect(n.result).toBe(null);
  expect(contenders(n,true)).toEqual([0]);
  expect(contenders(n,false)).toHaveLength(4);
});

test("landlord pays two distinct hand cards for exactly one delayed trick",()=>{
  const g=position("landlord"), p=g.players[g.first];
  p.hand.push(take(g,"杀"),take(g,"酒"));
  p.delays.push({card:take(g,"闪电"),source:p.seat},{card:take(g,"乐不思蜀"),source:1});
  const first=inject(g,{kind:"clearDelay",actor:p.seat,cards:[]});
  const costs=choose(choose(first));
  const cancel=choose(costs,2);
  expect(cancel.players[p.seat].delays).toHaveLength(2);
  expect(cancel.players[p.seat].hand).toHaveLength(2);
  const reacted=choose(costs,0);
  expect(reacted.prompt).toMatchObject({kind:"pick",title:"连营"});
  const done=choose(reacted,0);
  expect(done.players[p.seat].hand).toHaveLength(1);
  expect(done.players[p.seat].delays).toHaveLength(1);
  expect(done.discardPile).toHaveLength(3);
});

test("stratagem rage and 无双 combine to require three consecutive evades",()=>{
  const g=position("stratagem"), p=g.players[g.first],t=g.players[(g.first+1)%6];
  g.turn.round=2;g.contest!.rage[p.seat]=1;
  p.general={...p.general!,skills:["无双"]};
  p.hand.push(take(g,"杀"));
  for(let i=0;i<3;i++)t.hand.push(take(g,"闪"));
  let n=play(activate(g,"蓄锐"),"杀",t.seat);
  for(const left of [3,2,1]){
    expect(n.prompt).toMatchObject({kind:"evade",attack:{needed:left}});
    n=respond(n,"闪");
  }
  expect(n.players[t.seat].hp).toBe(t.hp);
  expect(n.players[t.seat].hand).toHaveLength(0);
  expect(n.contest!.rage[p.seat]).toBe(0);
});

test("the grid has walls, collision, path blocking and a single move per turn",()=>{
  const g=position("chess"), actor=g.first, cells=g.contest!.cells;
  expect(gridDistance(4,5)).toBe(5);
  const old=cells[actor], candidates=reachable(g,actor);
  expect(candidates.every(i=>!cells.includes(i) && gridDistance(old,i)<=2)).toBe(true);
  const n=choose(activate(g,"行军"));
  expect(n.contest!.cells[actor]).toBe(candidates[0]);
  expect(legalActions(n).some(a=>a.type==="activate" && a.name==="行军")).toBe(false);
  const t=(actor+1)%6;
  expect(distances(n)(actor,t)).toBe(gridDistance(candidates[0],cells[t]));
  cells[actor]=0;cells[(actor+1)%6]=1;cells[(actor+2)%6]=5;
  expect(reachable(g,actor)).toEqual([]);
});

// Each complete match needs its own NSH synchronous execution budget.
for(const [key,seed] of [["squads",77],["stratagem",136],["triad",77],["relay",9]] as const){
  test(`regression for allied prompts, concealed spies and relay deaths: ${key} seed ${seed} finishes`,async()=>{
    let g=createGame(contest(key),seed);
    while(g.prompt && g.revision<2000){
      g=auto(g);
      if(g.revision%32===0)await yieldBetweenActions();
    }
    expect(g.result!==null).toBe(true);
    checkState(g);
  });
}

test("all ascending bid histories settle uniquely, never continue after three and persist",()=>{
  function visit(xs:number[]) {
    const round=auction(xs);
    if(!round.done) {
      for(const n of round.choices)visit([...xs,n]);
    } else {
      expect(round.host).toBe(xs.indexOf(Math.max(...xs)));
      expect(round.firstCards).toBe(7-Math.max(1,...xs));
      expect(round.choices).toHaveLength(0);
    }
  }
  visit([]);
  for(const bad of [[4],[-1],[3,0],[2,1],[1,1],[0,0,0,0],[1.1]])
    expect(()=>auction(bad)).toThrow();
  expect(settleBids(3,()=>{throw Error("unnecessary bot bid")})).toMatchObject({host:0,firstCards:4});
  const index=6+lineup.indexOf("auction");
  for(let n=0;n<=3;n++) {
    let m=startTable(index,18,n);
    while(m.state.draft)m=automatic(m);
    const bids=auction(m.state.contest!.offers);
    expect(m.state.first).toBe(bids.host);
    const first=m.state.events.find(e=>e.type==="draw");
    expect(first).toMatchObject({actor:bids.host,amount:bids.firstCards});
    const saved=serialize(m), restored=load(saved);
    expect(layoutIndex(restored.state.scenario)).toBe(index);
    expect(serialize(restored)).toBe(saved);
    if(n===3)expect(()=>load(saved.replace("auction-3","auction-2"))).toThrow();
  }
});

test("siege shares three charges across the allied pair and a fourth, lethal hit forfeits",()=>{
  const g=position("siege"), a=(g.first+1)%3,b=(g.first+2)%3;
  const n=inject(g,hurt(a,b,3),hurt(b,a),hurt(a,b));
  expect(n.players[a].hp).toBe(g.players[a].hp);
  expect(n.players[b].hp).toBe(g.players[b].hp);
  expect(n.contest!.bonds).toBe(0);
  const outside=inject(g,hurt(a,g.first));
  expect(outside.contest!.bonds).toBe(3);
  expect(outside.players[a].hp).toBe(g.players[a].hp-1);
  const loss=inject(n,hurt(a,b,9));
  expect(loss.contest!.betrayal).toEqual([b,a]);
  expect(loss.result).toBe(0);
  expect(loss.winners).toEqual([g.first]);
});

test("siege attrition ignores armor on the fifteenth round only",()=>{
  for(const round of [14,15]) {
    const g=position("siege");
    g.turn.round=round;
    g.players[g.first].shield=2;
    const n=end(g);
    expect(n.players[g.first].hp).toBe(g.players[g.first].hp-Number(round===15));
    expect(n.players[g.first].shield).toBe(2);
  }
});

test("alliance exchange is cancellable before payment and must give back the same count",()=>{
  const g=position("allies"), lord=g.first, target=(lord+1)%3;
  g.players[lord].hand=[take(g,"桃"),take(g,"闪")];
  g.players[target].hand=[take(g,"杀"),take(g,"酒")];
  const start=activate(g,"强易");
  expect(choose(start,2).contest!.exchanges).toHaveLength(0);
  let n=choose(start,1);
  for(let i=0;i<4;i++)n=choose(n);
  expect(n.contest!.exchanges).toEqual([target]);
  expect(n.players[target].hand).toEqual(g.players[lord].hand);
  expect(n.players[lord].hand.slice().sort()).toEqual(g.players[target].hand.slice().sort());
  expect(legalActions(n).some(a=>a.type==="activate" && a.name==="强易")).toBe(false);
  checkState(n);
});

test("pact blocks a whole damage event once and declining keeps the charge",()=>{
  const g=position("pact"), s=g.first, t=(s+1)%3;
  const q=inject(g,hurt(s,t,2));
  expect(q.prompt).toMatchObject({kind:"pick",actor:s,title:"守契 · 抵挡本次伤害"});
  const shield=choose(q), accept=choose(q,1);
  expect(shield.players[s].hp).toBe(g.players[s].hp);
  expect(shield.contest!.bonds).toBe(0);
  expect(accept.players[s].hp).toBe(g.players[s].hp-2);
  expect(accept.contest!.bonds).toBe(1);
  expect(inject(shield,hurt(s,t)).players[s].hp).toBe(g.players[s].hp-1);
});

test("pact support costs one matching card and stacks with wine exactly once",()=>{
  const g=position("pact",7), t=g.first,a=(t+1)%3,b=(t+2)%3;
  g.turn.seat=g.turn.anchor=a;
  g.contest!.cursor=1;
  g.prompt={kind:"play",actor:a};
  g.players[a].hand=[take(g,"杀"),take(g,"酒"),take(g,"闪")];
  g.players[b].hand=[take(g,"杀"),take(g,"闪")];
  const q=play(play(g,"酒"),"杀",t);
  expect(q.prompt).toMatchObject({kind:"pick",actor:b});
  const defended=choose(q);
  expect(defended.prompt).toMatchObject({kind:"pick",actor:t});
  const hit=choose(defended,1);
  expect(hit.players[t].hp).toBe(g.players[t].hp-3);
  expect(hit.players[b].hand).toHaveLength(1);
  expect(hit.turn.attacks).toBe(1);
  expect(hit.discardPile).toHaveLength(3);
  const declined=choose(choose(q,1),1);
  expect(declined.players[t].hp).toBe(g.players[t].hp-2);
  expect(declined.players[b].hand).toHaveLength(2);
});

test("pact round eleven converts natural peaches on attack and defense, never rescue",()=>{
  const g=position("pact"), s=g.first,t=(s+1)%3;
  g.players[s].hp--;
  const id=take(g,"桃");
  g.players[s].hand.push(id,take(g,"兵粮寸断"));
  g.players[t].hand.push(take(g,"桃"),take(g,"兵粮寸断"));
  g.turn.round=10;
  expect(legalActions(g).some(a=>a.type==="play" && a.card===id && !a.as)).toBe(true);
  g.turn.round=11;
  expect(legalActions(g).some(a=>a.type==="play" && a.card===id && !a.as)).toBe(false);
  const n=play(g,"杀",t);
  expect(n.prompt).toMatchObject({kind:"evade",actor:t});
  expect(respond(n,"闪").players[t].hp).toBe(g.players[t].hp);
  expect(inject(g,hurt(t,s,g.players[t].hp)).players[t].life).toBe("dead");
});

test("open, mixed and adaptive formations honor the primary kingdom without leaking hidden partners",()=>{
  const open=deal("openFactions");
  expect(open.players.every(p=>p.general!.faction===p.partner!.faction)).toBe(true);
  expect(perspective(open,0).players.every(p=>p.general && p.partner)).toBe(true);
  const mixed=deal("mixedFactions");
  expect(mixed.players.some(p=>p.general!.faction!==p.partner!.faction)).toBe(true);
  const v=perspective(mixed,mixed.first);
  expect(v.players.every(p=>p.seat===mixed.first || (!p.general && !p.partner && p.team===-1))).toBe(true);
  const g=position("adaptive",4), p=g.players[g.first];
  p.hp--;
  p.hand=[take(g,"桃")];
  const n=play(g,"桃");
  expect(n.events.filter(e=>e.type==="skill" && e.name==="应变")).toHaveLength(1);
  expect(n.turn.flags.includes("应变-"+p.seat)).toBe(true);
});

test("a chess replacement deploys on a free tile when its home has been occupied",()=>{
  const g=position("chessWing"), s=g.first, victim=(s+1)%6;
  const initial=g.contest!.cells[victim];
  const killed=inject(g,hurt(victim,s,10));
  expect(killed.contest!.entering[victim]!==null).toBe(true);
  killed.contest!.cells[s]=initial;
  const n=end(killed);
  expect(n.players[victim].life).toBe("alive");
  expect(n.contest!.cells[s]).toBe(initial);
  expect(gridDistance(n.contest!.cells[victim],initial)).toBe(1);
  expect(new Set(n.contest!.cells).size).toBe(6);
});

test("late-round attrition has a grace period, increases to three and resets on deployment",()=>{
  for(const round of [20,21,22,23,50]) {
    const g=position("surge"), p=g.players[g.first];
    g.turn.round=round;
    expect(end(g).players[g.first].hp).toBe(p.hp-Math.min(3,Math.max(0,round-20)));
  }
  const g=position("streak");
  g.turn.round=23;
  g.contest!.lastDeployment=11;
  expect(end(g).players[g.first].hp).toBe(g.players[g.first].hp);
  const queued=inject(g,hurt(1-g.first,g.first,8));
  const arrived=end(queued);
  expect(arrived.contest!.lastDeployment).toBe(23);
});

for(const [key,seed] of [["surge",297],["surge",692],["surge",1133],["streak",158]] as const) {
  test(key+" seed "+seed+" terminates through play without a forced draw",async()=>{
    let g=createGame(contest(key),seed), rng=seed;
    while(g.prompt && g.revision<1800) {
      const v=perspective(g,g.prompt.actor);
      rng=(Math.imul(22695477,rng)+1)>>>0;
      const random=seed===1133 && (rng>>>30)===0;
      if(random)rng=(Math.imul(22695477,rng)+1)>>>0;
      g=act(g,random?v.actions[Math.floor(rng/2**32*v.actions.length)]:chooseBotAction(v));
      // NSH applies its two-second budget to each synchronous JS call.
      if(g.revision%32===0)await yieldBetweenActions();
    }
    expect(typeof g.result).toBe("number");
    checkState(g);
  });
}
