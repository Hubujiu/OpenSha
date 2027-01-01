import { expect,test } from "nsh/test";
import { chooseBotAction } from "../engine/bot.ts";
import { act,createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { encode,newMatch,restore,submit } from "../engine/match.ts";
import { distance,has,legalActions,seatOrder } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { contest } from "../standard/contest.ts";
import type { Contest } from "../engine/contest/types.ts";
import { activate,fixture,hurt } from "./lab.ts";
import { choose,end,equip,pass,play,respond,take } from "./position.ts";

const factions=["factions","openFactions","mixedFactions","adaptive"] as const;
const lands=["魏","蜀","吴","群"] as const;

// Retain actual picks, teams and all 162 cards. The selected seeds reach
// the play phase without skill prompts, keeping the test positions small.
function table(key:Contest){
  let g=createGame(contest(key),key==="openFactions"?6:42);
  while(g.draft || g.prompt?.kind==="pick" && g.prompt.title==="置换起手牌")g=choose(g);
  if(g.prompt?.kind!=="play")throw Error(key);
  for(const p of g.players)g.drawPile.push(...p.hand.splice(0));
  checkState(g);
  return g;
}

test("factions draft two disjoint rows in reverse order, with only mixed deputies crossing teams",()=>{
  for(const key of factions){
    const scenario=contest(key),open=key==="openFactions",mixed=key==="mixedFactions";
    let m=newMatch(scenario,42);
    const first=m.state.first,seats=seatOrder(m.state,first);
    const visible=perspective(m.state,first).players;
    expect(visible.filter(p=>p.team!==-1)).toHaveLength(open?8:1);
    if(open)expect(seats.map(s=>visible[s].team)).toEqual([0,1,2,3,0,1,2,2]);
    const order=[...seats,...seats.slice().reverse()];
    const primary=new Set<string>(),deputy=new Set<string>();
    let same=false,cross=false;
    for(const [i,actor] of order.entries()){
      const g=m.state,p=g.players[actor],offers=perspective(g,actor).candidates;
      expect(g.prompt).toEqual({kind:"draft",actor});
      expect(perspective(g,(actor+1)%8).candidates).toHaveLength(0);
      if(i<8){
        expect([2,3].includes(offers.length)).toBe(true);
        primary.add(offers[0].name);
      }else{
        if(mixed)expect(offers).toHaveLength(2);
        for(const h of offers){
          expect(primary.has(h.name)||deputy.has(h.name)).toBe(false);
          deputy.add(h.name);
          if(h.faction===lands[p.team])same=true;
          else cross=true;
        }
      }
      if(i<8 || !mixed)expect(offers.every(h=>h.faction===lands[p.team])).toBe(true);
      m=submit(m,legalActions(g)[0]);
      if(i===7 || i===15)expect(restore(scenario,encode(m)).state).toEqual(m.state);
    }
    expect(same).toBe(true);
    expect(cross).toBe(mixed);
    const g=m.state;
    expect(g.players.map(p=>p.team).sort()).toEqual([0,0,1,1,2,2,2,3]);
    expect(g.events.filter(e=>e.type==="draw" && e.turn===0 && e.amount===4)).toHaveLength(8);
    expect(perspective(g,first).players.filter(p=>p.general && p.partner)).toHaveLength(open?8:1);
    for(const p of g.players){
      expect(p.general!.faction).toBe(lands[p.team]);
      expect(p.maxHp).toBe(Math.floor((p.general!.hp+p.partner!.hp)/2));
      expect(p.partner!.skills.every(s=>p.general!.skills.includes(s))).toBe(true);
    }
  }
});

test("a skipped first turn reveals both generals before skipping any phases and pays no reveal bonus",()=>{
  for(const key of ["factions","adaptive","mixedFactions"] as const){
    const g=table(key),[first,next]=seatOrder(g,g.first);
    const p=g.players[next],skill=p.general!.skills[0];
    expect(perspective(g,first).players[next].team).toBe(-1);
    expect(perspective(g,next).players[next].partner).toEqual(p.partner);
    expect(has(p,skill)).toBe(false);
    p.faceDown=true;
    const ending=end(g);
    // In these drafts the first seat has 吕蒙 as deputy in the same-faction variants.
    if(key!=="mixedFactions"){
      expect(ending.prompt).toMatchObject({kind:"pick",title:"克己",actor:first});
      expect(perspective(ending,first).players[next].team).toBe(-1);
    }
    const n=key==="mixedFactions"?ending:choose(ending,1);
    const shown=perspective(n,first).players[next];
    expect(shown).toMatchObject({general:p.general,partner:p.partner,team:p.team,handSize:0});
    expect(has(n.players[next],skill)).toBe(true);
    const logs=n.events.filter(e=>"actor" in e && e.actor===next && e.turn===2);
    expect(logs.slice(0,3).map(e=>e.type)).toEqual(["turn","skill","flip"]);
    expect(logs.filter(e=>e.type==="skip")).toHaveLength(6);
  }
});

test("faction death counts hidden teammates, spares delays on a friendly kill and stops before final rewards",()=>{
  for(const key of factions){
    const g=table(key),actor=g.first,p=g.players[actor];
    const friends=g.players.filter(q=>q.team===p.team).map(q=>q.seat);
    const ally=friends.find(s=>s!==actor)!;
    const enemies=g.players.filter(q=>q.team!==p.team);
    const target=enemies.find(q=>q.team===(p.team===0?2:0))!;
    const hit=fixture(g,hurt(target.seat,actor,8));
    expect(hit.players[actor].hand).toHaveLength(enemies.filter(q=>q.team===target.team).length);
    expect(perspective(hit,actor).players[target.seat].partner).toEqual(target.partner);
    expect(hit.result).toBe(null);
    expect(fixture(g,hurt(target.seat,null,8)).players[actor].hand).toHaveLength(0);

    const final=fixture(g,hurt(ally,null,8),...enemies.map((q,i)=>hurt(q.seat,i===enemies.length-1?actor:null,8)));
    expect(final.result).toBe(p.team);
    expect(final.winners).toEqual(friends);
    expect(final.players[actor].hand).toHaveLength(0);
    expect(perspective(final,actor).players.every(q=>q.general && q.partner && q.team!==-1)).toBe(true);
    expect(legalActions(final)).toHaveLength(0);

    p.hand.push(take(g,"杀"));
    equip(g,actor,"诸葛连弩");
    p.delays.push({card:take(g,"闪电"),source:actor});
    const penalty=fixture(g,hurt(ally,actor,8)).players[actor];
    expect(penalty.hand).toHaveLength(0);
    expect(penalty.equipment).toEqual({});
    expect(penalty.delays).toEqual(p.delays);
  }
});

test("adaptive rewards the last material once per seat per turn, on use or response but not discard",()=>{
  const g=table("adaptive"),[actor,target]=seatOrder(g,g.first);
  const p=g.players[actor],q=g.players[target],first=take(g,"杀");
  p.hand.push(first);
  expect(fixture(g,{kind:"discard",actor,card:first}).players[actor].hand).toHaveLength(0);
  p.hand.push(take(g,"杀"));
  q.hand.push(take(g,"闪"));
  equip(g,actor,"诸葛连弩");
  g.drawPile.push(take(g,"闪"));
  let n=respond(play(g,"杀",target),"闪");
  expect(n.players[actor].hand).toHaveLength(1);
  expect(n.players[target].hand).toHaveLength(1);
  n=respond(play(n,"杀",target),"闪");
  expect(n.players[actor].hand).toHaveLength(1);
  expect(n.players[target].hand).toHaveLength(0);
  expect(n.events.flatMap(e=>e.type==="skill" && e.name==="应变"?[e.actor]:[]).sort()).toEqual([actor,target].sort());
  n=end(n);
  if(n.prompt?.kind==="pick" && n.prompt.title==="裸衣")n=choose(n,1);
  expect(n.turn.seat).toBe(target);
  n.drawPile.push(...n.players[target].hand.splice(0));
  n.players[target].hand.push(take(n,"八卦阵"));
  expect(play(n,"八卦阵").players[target].hand).toHaveLength(1);

  const normal=table("factions");
  normal.players[normal.first].hand.push(take(normal,"八卦阵"));
  expect(play(normal,"八卦阵").players[normal.first].hand).toHaveLength(0);
});

test("grid teams, private benches, paired wing turns and a free-for-all opening use different layouts",()=>{
  for(const key of ["chess","chessLeader","chessWing","melee"] as const){
    const grid=key!=="melee",leader=key==="chessLeader",wing=key==="chessWing";
    let g=createGame(contest(key),42);
    const seats=seatOrder(g,g.first),v=perspective(g,g.first);
    expect(seats.map(s=>v.players[s].team)).toEqual(grid?[0,1,0,1,0,1]:[0,1,2,3,4,5]);
    expect(v.contest!.leaders).toEqual(leader?seats.slice(0,2):[]);
    expect(v.contest!.cells.length?seats.map(s=>v.contest!.cells[s]):[]).toEqual(grid?[5,9,10,14,15,19]:[]);
    expect(g.contest!.order).toEqual(wing?[0,1,2,4,3,5].map(i=>seats[i]):seats);
    expect(g.draft!.order).toEqual(wing?[...seats,...seats.slice().reverse()]:seats);
    while(g.draft){
      expect(legalActions(g)).toHaveLength(g.players[g.prompt!.actor].general?2:3);
      g=choose(g);
    }
    for(const [i,s] of seats.entries()){
      const p=g.players[s],own=perspective(g,s);
      expect(p.hp).toBe(p.general!.hp+Number(leader && i<2));
      expect(own.players.every(q=>!!q.general && !q.partner)).toBe(true);
      expect(own.contest!.bench).toEqual(g.contest!.benches[s]);
      expect(own.contest!.reserveCounts).toEqual(seats.map(()=>Number(wing)));
    }
    if(leader){
      const [a,b]=seats.slice(-2),before=g.players[a].hand,keep=g.players[b].hand;
      expect(g.prompt).toMatchObject({kind:"pick",actor:a,title:"置换起手牌"});
      g=choose(g,1);
      expect(g.players[a].hand).toHaveLength(4);
      expect(g.players[a].hand.some(id=>before.includes(id))).toBe(false);
      expect(g.prompt).toMatchObject({kind:"pick",actor:b,title:"置换起手牌"});
      g=choose(g);
      expect(g.players[b].hand).toEqual(keep);
    }
    expect(g.prompt).toEqual({kind:"play",actor:g.first});
    expect(g.players[g.first].hand).toHaveLength(grid?6:5);
    expect(distance(g,seats[0],seats[1])).toBe(grid?4:1);
    expect(legalActions(g).some(a=>a.type==="activate" && a.name==="行军")).toBe(grid);
  }
});

test("cancel preserves a march, a committed turn around a corner spends it",()=>{
  const g=table("chess"),actor=g.first;
  const menu=activate(g,"行军");
  if(menu.prompt?.kind!=="pick")throw Error("missing march");
  const options=menu.prompt.options;
  expect(options.filter(o=>o.cell!=null).every(o=>o.priority!>0)).toBe(true);
  const cancel=choose(menu,options.findIndex(o=>o.label==="放弃"));
  expect(cancel.contest!.cells).toEqual(g.contest!.cells);
  const moved=choose(activate(cancel,"行军"),options.findIndex(o=>o.cell===1));
  expect(moved.contest!.cells[actor]).toBe(1);
  expect(legalActions(moved).some(a=>a.type==="activate" && a.name==="行军")).toBe(false);
});

test("a captain ends the game before a reward, a regular fighter does not, and allies keep their cards",()=>{
  for(const key of ["chess","chessLeader","chessWing"] as const){
    const g=table(key),[actor,enemy,ally,wing]=seatOrder(g,g.first);
    g.players[actor].hand.push(take(g,"杀"));
    const same=fixture(g,hurt(ally,actor,8));
    expect(same.result).toBe(null);
    expect(same.players[actor].hand).toEqual(g.players[actor].hand);
    const kill=fixture(g,hurt(wing,actor,8));
    expect(kill.players[actor].hand).toHaveLength(2);
    expect(kill.result).toBe(null);
    const captain=fixture(same,hurt(enemy,actor,8));
    expect(captain.result).toBe(key==="chessLeader"?0:null);
    expect(captain.players[actor].hand).toHaveLength(key==="chessLeader"?1:2);
    if(key==="chessLeader")expect(captain.winners).toEqual(g.players.filter(p=>p.team===0).map(p=>p.seat));
  }
});

test("wing reserves wait off-board, reenter the closest free cell and then borrow a living ally's reserve",()=>{
  const g=table("chessWing"),seats=seatOrder(g,g.first);
  const [actor,donor,,,blocker,victim]=seats;
  const cells=g.contest!.cells;
  cells[victim]=13;
  cells[blocker]=19;
  const old=g.players[victim],next=g.contest!.benches[victim][0];
  old.hand.push(take(g,"闪"));
  equip(g,victim,"青釭剑");
  old.linked=true;
  let n=fixture(g,hurt(victim,actor,8),hurt(victim,actor));
  expect(n.contest!.entering[victim]).toEqual(next);
  expect(n.players[victim]).toMatchObject({life:"dead",hand:[],equipment:{},linked:false});
  expect(n.events.filter(e=>e.type==="damage")).toHaveLength(1);
  expect(perspective(n,actor).contest!.entering[victim]).toBe(true);
  expect(perspective(n,actor).players[victim].general).toEqual(old.general);
  n=end(n);
  // E4 is occupied, E3 is taken, D4 and E5 are tied. D4 is earlier.
  expect(n.contest!.cells[victim]).toBe(18);
  expect(n.players[victim]).toMatchObject({general:next,hp:next.hp,equipment:{},life:"alive"});
  expect(n.players[victim].hand).toHaveLength(4);
  const reserve=n.contest!.benches[donor][0];
  n=fixture(n,hurt(victim,null,8));
  while(n.prompt?.kind==="rescue")n=pass(n);
  expect(n.contest!.entering[victim]).toEqual(reserve);
  expect(n.contest!.benches[donor]).toHaveLength(0);
});

test("three queued fighters still contest the board, whereas ordinary elimination settles immediately",()=>{
  for(const key of ["chessWing","chess","melee"] as const){
    const g=table(key),actor=g.first,enemies=g.players.filter(p=>p.team!==g.players[actor].team);
    const n=fixture(g,...enemies.map((p,i)=>hurt(p.seat,i===enemies.length-1?actor:null,8)));
    expect(enemies.every(p=>n.players[p.seat].life==="dead")).toBe(true);
    expect(n.players[actor].hand).toHaveLength(key==="chessWing"?1:0);
    if(key==="chessWing"){
      expect(n.result).toBe(null);
      expect(n.contest!.entering.filter(Boolean)).toHaveLength(3);
      const menu=activate(n,"行军"),v=perspective(menu,actor);
      if(v.prompt?.kind!=="pick")throw Error("missing march");
      const options=v.prompt.options;
      expect(JSON.parse(JSON.stringify(options))).toEqual(options);
      expect(options.filter(o=>o.cell!=null).every(o=>Number.isFinite(o.priority) && o.priority!<0)).toBe(true);
      const skip=options.findIndex(o=>o.label==="放弃");
      expect(chooseBotAction(v)).toMatchObject({type:"choose",index:skip});
      let next=end(choose(menu,skip));
      expect(next.players.every(p=>p.life==="alive")).toBe(true);
      expect(new Set(next.contest!.cells).size).toBe(6);
      while(next.prompt?.kind==="pick")next=act(next,chooseBotAction(perspective(next,next.prompt.actor)));
      for(const p of next.players)next.drawPile.push(...p.hand.splice(0));
      const victims=enemies.filter(p=>p.seat!==next.turn.seat);
      const depleted=fixture(next,...victims.map(p=>hurt(p.seat,null,8)));
      expect(depleted.result).toBe(null);
      expect(depleted.contest!.entering.every(e=>e===null)).toBe(true);
      expect(fixture(depleted,hurt(next.turn.seat,null,8)).result).toBe(0);
    }else{
      expect(n.result).toBe(0);
      expect(n.winners).toHaveLength(key==="chess"?3:1);
      const early=fixture(g,hurt(enemies[0].seat,actor,8));
      expect(early.result).toBe(null);
      expect(early.players[actor].hand).toHaveLength(1);
    }
  }
});
