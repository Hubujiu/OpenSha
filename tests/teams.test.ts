import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {act,checkState,chooseBotAction,createGame,encode,legalActions,newMatch,perspective,restore,submit} from "../engine/index.ts";
import type {Effect,Game} from "../engine/model.ts";
import {checkContest} from "../engine/contest/check.ts";
import {openingDraw} from "../engine/contest/events.ts";
import {raceScores} from "../engine/contest/verdict.ts";
import type {Contest} from "../engine/contest/types.ts";
import {contest} from "../standard/contest.ts";
import {choose,end,equip,take} from "./position.ts";

const seat=(g:Game,i:number)=>(g.first+i)%g.players.length;
const ring=(g:Game)=>g.players.map((_,i)=>seat(g,i));
const next=(g:Game)=>act(g,chooseBotAction(perspective(g,g.prompt!.actor)));
function deal(key:Contest,seed=41){
  let g=createGame(contest(key),seed);
  while(g.draft)g=act(g,legalActions(g)[0]);
  return g;
}
function playWindow(g:Game){
  for(let i=0;g.prompt && g.prompt.kind!=="play" && i<60;i++)g=next(g);
  if(g.prompt?.kind!=="play" || g.resolving.length)throw Error("Missing play window");
  return g;
}
// Retain the actual draft, initiative, armor and reserves. Isolate team
// rules from hero reactions and rescue cards in the following fixtures.
function position(key:Contest,seed=41){
  const g=playWindow(deal(key,seed));
  g.drawPile=g.scenario.cards.map((_,i)=>i);
  g.discardPile=[];
  for(const p of g.players){
    p.hand=[];
    p.general={...p.general!,skills:[]};
  }
  checkState(g);
  return g;
}
function inject(g:Game,...steps:Effect[]){
  return choose({...g,prompt:{kind:"pick",actor:g.turn.seat,title:"fixture",
    options:[{label:"start",steps:[...steps,{kind:"resume"}]}]}});
}
const hit=(target:number,source:number|null,damage=12):Effect=>
  ({kind:"damage",target,source,damage,nature:"normal",spread:false});

test("teams · thirteen drafts expose only the current seat's offers and deal by relative position",()=>{
  // Team ring, draft requests, number of options, initial hand sizes and first draw.
  const cases:[Contest,string,string,string,string,number][]=[
    ["duel","01","01","33","44",1],
    ["relay","01","100110100101","654321665544","34",2],
    ["tandem","01","1001101001","6543216655","45",2],
    ["surge","01","01","66","44",2],
    ["streak","01","01","33","44",1],
    ["pairs","0110","0123","3333","4445",1],
    ["reserves","0110","01233210","33332222","4444",1],
    ["squads","001110","012345543210","333333222222","444444",1],
    ["command","001110","012345","333333","444444",2],
    ["banner","01101001","01234567","33333333","44444445",2],
    ["crossing","01101001","01234567","33333333","44444444",2],
    ["fort","01111000","01234567","33333333","44444444",2],
    ["race","01230123","01234567","33333333","44444444",2],
  ];
  for(const [key,teams,order,counts,hands,draw] of cases){
    let g=createGame(contest(key),41);
    const seats=ring(g);
    expect(seats.map(i=>g.players[i].team).join("")).toBe(teams);
    for(const [k,s] of [...order].entries()){
      const actor=seats[Number(s)],other=(actor+1)%seats.length;
      const own=perspective(g,actor),viewer=perspective(g,other);
      expect(g.prompt).toMatchObject({actor,kind:"draft"});
      expect(own.candidates).toHaveLength(Number(counts[k]));
      expect(viewer.candidates).toEqual([]);
      expect(viewer.actions).toEqual([]);
      expect(viewer.players[actor].general).toBe(undefined);
      expect(viewer.players[actor].partner).toBe(undefined);
      g=act(g,own.actions[0]);
    }
    expect(g.draft).toBe(null);
    const opening=g.events.flatMap(e=>e.type==="draw"?[e]:[]).slice(0,seats.length);
    expect(opening.map(e=>e.actor)).toEqual(seats);
    expect(opening.map(e=>e.amount).join("")).toBe(hands);
    expect(openingDraw({...g,turn:{...g.turn,number:1}})).toBe(draw);
    expect(openingDraw({...g,turn:{...g.turn,number:2}})).toBe(2);
    expect(perspective(g,g.first).players.every(p=>!!p.general)).toBe(true);
    checkState(g);
  }
});

test("fort · all eight openings alternate for a full round and put armor on opposite sides",async()=>{
  const seeds=[2000,0,100,400,700,1100,1400,1700];
  for(const [first,seed] of seeds.entries()){
    await yieldBetweenActions();
    let g=position("fort",seed);
    expect(g.first).toBe(first);
    const order=[0,1,7,2,6,3,5,4].map(i=>seat(g,i));
    expect(g.contest!.order).toEqual(order);
    expect(ring(g).map(i=>g.players[i].shield)).toEqual([2,0,0,0,2,0,0,0]);
    const protectedSeat=seat(g,4),plain=seat(g,1);
    const paid=inject(g,hit(first,null,1),hit(protectedSeat,null,1),hit(plain,null,1));
    expect(paid.players[first].shield).toBe(1);
    expect(paid.players[protectedSeat].shield).toBe(1);
    expect(paid.players[plain].hp).toBe(g.players[plain].hp-1);
    for(const [i,actor] of order.entries()){
      expect(g.turn).toMatchObject({seat:actor,round:1,extra:false});
      expect(g.players[actor].team).toBe(i%2);
      g=playWindow(end(g));
    }
    expect(g.turn).toMatchObject({seat:first,round:2});
  }
});

test("fort · reject the old same-side armor layout and a reordered round, keep a valid replay",()=>{
  const scenario=contest("fort");
  let m=newMatch(scenario,41);
  for(let i=0;i<12;i++)m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt!.actor)));
  expect(restore(scenario,encode(m)).state).toEqual(m.state);
  const g=m.state,old=[0,1,1,0,0,1,1,0];
  const players=g.players.map(p=>({...p,team:old[(p.seat+8-g.first)%8]}));
  expect(()=>checkContest({...g,players})).toThrow();
  const order=[...g.contest!.order];
  [order[1],order[2]]=[order[2],order[1]];
  expect(()=>checkContest({...g,contest:{...g.contest!,order}})).toThrow();
});

test("fort · losing the armored unit keeps the side alive until its last seat falls",()=>{
  for(const team of [0,1]){
    const g=position("fort");
    const allies=ring(g).filter(i=>g.players[i].team===team);
    const targets=ring(g).filter(i=>g.players[i].team!==team);
    const killer=allies.at(-1)!,armor=targets.find(i=>g.players[i].shield)!;
    const first=inject(g,hit(armor,killer));
    expect(first.result).toBe(null);
    expect(first.players[killer].hand).toHaveLength(0);
    const done=inject(first,...targets.filter(i=>i!==armor).map(i=>hit(i,killer)));
    expect(done.result).toBe(team);
    expect([...done.winners].sort()).toEqual([...allies].sort());
    expect(legalActions(done)).toEqual([]);
  }
});

test("duel and tandem · no substitute on death, only low-HP partners can replace the starting hand",()=>{
  const pair=deal("tandem",3);
  const weak=pair.players.find(p=>p.maxHp===3)!;
  expect(pair.players.some(p=>p.maxHp===4)).toBe(true);
  expect(pair.prompt).toMatchObject({actor:weak.seat,title:"置换起手牌"});
  expect(pair.scenario.cards).toHaveLength(157);
  const changed=choose(pair,1);
  expect(changed.players[weak.seat].hand.every(id=>!weak.hand.includes(id))).toBe(true);
  expect(changed.turn.number).toBe(1);
  for(const k of ["duel","tandem"] as const){
    const g=position(k),victim=seat(g,1);
    const hitOnce=inject(g,hit(victim,g.first,1));
    expect(hitOnce.result).toBe(null);
    const done=inject(hitOnce,hit(victim,g.first));
    expect(done.winners).toEqual([g.first]);
    expect(done.contest!.entering[victim]).toBe(null);
  }
});

test("relay and streak · private queues lose one entry on a fall, only a pending flag is public",()=>{
  for(const k of ["relay","streak"] as const){
    const g=position(k),victim=seat(g,1),count=k==="relay"?2:9;
    const own=perspective(g,victim).contest!,other=perspective(g,g.first).contest!;
    expect(own.bench).toHaveLength(count);
    expect(other.bench.some(h=>own.bench.some(t=>t.name===h.name))).toBe(false);
    const q=inject(g,hit(victim,g.first));
    expect(q.result).toBe(null);
    expect(q.players[victim].life).toBe("dead");
    const seen=perspective(q,g.first).contest!;
    expect(seen.entering[victim]).toBe(true);
    expect(seen.reserveCounts[victim]).toBe(count-1);
    expect(q.contest!.entering[victim]?.name).toBe(own.bench[0].name);
    expect(end(q).players[victim].general?.name).toBe(own.bench[0].name);
    g.contest!.benches[victim]=[];
    expect(inject(g,hit(victim,g.first)).winners).toEqual([g.first]);
  }
});

test("surge · damage carries past three, a refresh is private and only available once, the next reward is at eight",()=>{
  const g=position("surge"),a=g.first,b=seat(g,1);
  expect(g.players.every(p=>p.maxHp===10)).toBe(true);
  const lost=inject(g,{kind:"loseHp",target:b,amount:2});
  expect(lost.contest!.damage).toBe(0);
  const low=inject(g,hit(b,a,2));
  expect(low.contest!.stage).toBe(0);
  const stage=inject(low,hit(b,a,2));
  expect(stage.contest).toMatchObject({damage:4,stage:1});
  expect(perspective(stage,b).prompt).toMatchObject({title:"选择中",options:[]});
  expect(legalActions(stage)).toHaveLength(4);
  const refresh=choose(stage,3);
  expect(legalActions(refresh)).toHaveLength(3);
  const paid=choose(choose(refresh));
  expect(paid.players.map(p=>p.hand.length)).toEqual([2,2]);
  const seven=inject(paid,hit(a,null,3));
  expect(seven.contest!.stage).toBe(1);
  const eight=inject(seven,hit(a,null,1));
  expect(eight.contest).toMatchObject({damage:8,stage:2});
  expect(eight.prompt).toMatchObject({actor:a,title:"烽火 · 择技并摸两张牌"});
  expect(legalActions(eight)).toHaveLength(3);
  expect(legalActions(choose(eight))).toHaveLength(4);
});

test("pairs · a surviving partner can take or decline one card, the second death ends the match",()=>{
  const g=position("pairs"),a=g.first,b=seat(g,1),partner=seat(g,2);
  const q=inject(g,hit(b,a));
  expect(q.prompt).toMatchObject({title:"同伴阵亡",actor:partner});
  expect(choose(q).players[partner].hand).toHaveLength(1);
  const declined=choose(q,1);
  expect(declined.players[partner].hand).toEqual([]);
  expect(declined.players[a].hand).toEqual([]);
  expect(inject(declined,hit(partner,a)).result).toBe(0);
});

test("reserves and squads · a covered kill pays three, friendly fire discards, the uncovered death ends play",()=>{
  for(const key of ["reserves","squads"] as const){
    const g=position(key),a=g.first,b=seat(g,key==="reserves"?1:2),ally=seat(g,key==="reserves"?3:1);
    const q=inject(g,hit(b,a));
    expect(q.players[a].hand).toHaveLength(3);
    expect(q.contest!.entering[b]).toEqual(g.contest!.benches[b][0]);
    expect(q.result).toBe(null);
    g.players[a].hand.push(take(g,"杀"));equip(g,a,"青釭剑");
    const error=inject(g,hit(ally,a));
    expect(error.players[a].hand).toHaveLength(0);
    expect(error.players[a].equipment).toEqual({});
    for(const p of g.players)if(p.team===g.players[b].team)g.contest!.benches[p.seat]=[];
    const final=inject(g,hit(b,a));
    expect(final.result).toBe(0);
    expect(final.players.filter(p=>p.team===1 && p.life==="alive")).toHaveLength(g.players.length/2-1);
    expect(final.players[a].hand).toEqual(g.players[a].hand);
  }
});

test("command, banner and crossing · non-captain rewards and friendly fire differ, captain defeat pays nothing",()=>{
  for(const key of ["command","banner","crossing"] as const){
    const g=position(key),[a,chief]=g.contest!.leaders;
    const [wing,second]=ring(g).filter(i=>i!==a && g.players[i].team===0);
    const rival=ring(g).find(i=>i!==chief && g.players[i].team===1)!;
    for(const p of g.players)expect(p.maxHp).toBe(p.general!.hp+Number([a,chief].includes(p.seat)));
    const loot=take(g,"杀");
    g.players[rival].hand.push(loot);
    const q=inject(g,hit(rival,a));
    expect(q.result).toBe(null);
    if(key==="crossing")expect(q.players[a].hand).toEqual([loot]);
    else expect(q.players[a].hand).toHaveLength(2);
    expect(inject(g,hit(chief,a)).players[a].hand).toEqual([]);
    for(const killer of [a,wing]){
      const t=position(key);
      t.players[killer].hand.push(take(t,"闪"));
      equip(t,killer,"青釭剑");
      const penalty=inject(t,hit(second,killer));
      expect(penalty.players[killer].hand).toHaveLength(key==="command"?3:key==="banner" && killer===wing?1:0);
      expect(!!penalty.players[killer].equipment.weapon).toBe(key==="command" || key==="banner" && killer===wing);
    }
  }
});

test("banner · the last two may redraw once and an outnumbered killer receives the difference",()=>{
  const g=deal("banner"),a=seat(g,6),b=seat(g,7);
  expect(g.prompt).toMatchObject({actor:a,title:"置换起手牌"});
  const kept=choose(g);
  expect(kept.players[a].hand).toEqual(g.players[a].hand);
  expect(kept.prompt).toMatchObject({actor:b,title:"置换起手牌"});
  const changed=choose(kept,1);
  expect(changed.players[b].hand).toHaveLength(5);
  expect(changed.players[b].hand.every(id=>!g.players[b].hand.includes(id))).toBe(true);
  expect(changed.turn.number).toBe(1);
  const battle=position("banner");
  const smaller=inject(battle,hit(a,null),hit(seat(g,3),null));
  expect(inject(smaller,hit(b,g.first)).players[g.first].hand).toHaveLength(4);
});

test("race · only enemy damage takes a single token, four tokens count when the initiative wraps",()=>{
  const g=position("race"),a=g.first,b=seat(g,1),ally=seat(g,4);
  expect(raceScores(g)).toEqual([2,1,1,1]);
  const c=g.contest!;
  c.tokens.fill(0);c.tokens[a]=2;c.tokens[b]=2;c.tokens[ally]=1;
  const friendly=inject(g,hit(ally,a,1));
  expect(friendly.contest!.tokens).toEqual(c.tokens);
  expect(friendly.players[a].hand).toEqual([]);
  let q=inject(g,hit(b,a,2));
  expect(q.contest!.tokens[b]).toBe(1);
  expect(raceScores(q)).toEqual([4,1,0,0]);
  expect(q.players[ally].hand).toHaveLength(1);
  for(let i=0;i<8;i++){
    expect(q.result).toBe(null);
    q=end(q);
    while(q.prompt && q.prompt.kind!=="play")q=next(q);
  }
  expect(q.turn.round).toBe(2);
  expect(q.result).toBe(0);
  expect([...q.winners].sort()).toEqual([a,ally].sort());
});

test("race · tied leaders still send the entire estate to one seat, friendly fire also costs the killer's tokens",()=>{
  const g=position("race"),a=g.first,ally=seat(g,4),b=seat(g,1),c=seat(g,2);
  const tokens=g.contest!.tokens;
  tokens.fill(0);tokens[a]=1;tokens[b]=3;tokens[c]=1;
  const tied=inject(g,hit(b,null));
  expect(tied.contest!.tokens[b]).toBe(0);
  expect(tied.contest!.tokens.map((n,i)=>n-tokens[i]).filter(n=>n>0)).toEqual([3]);
  tokens[b]=2;tokens[c]=0;tokens[ally]=2;
  const mistake=inject(g,hit(ally,a));
  expect(mistake.contest!.tokens[b]).toBe(5);
  expect(mistake.contest!.tokens[a]).toBe(0);
  expect(mistake.players[b].hand).toHaveLength(3);
  expect(mistake.players[seat(g,5)].hand).toHaveLength(3);
  expect(mistake.result).toBe(null);
});

test("command · the fixed commander and wing cycle skips the fallen wing",()=>{
  const g=position("command");
  let full=g;
  for(const offset of [0,2,4,1,5,3]){
    expect(full.turn).toMatchObject({seat:seat(g,offset),round:1});
    full=playWindow(end(full));
  }
  expect(full.turn).toMatchObject({seat:g.first,round:2});
  const short=inject(g,hit(seat(g,2),null));
  expect(playWindow(end(short)).turn).toMatchObject({seat:seat(g,4),round:1});
});
