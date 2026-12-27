import {expect,test} from "nsh/test";
import {act,checkState,createGame,legalActions,perspective} from "../engine/index.ts";
import {attackBudget} from "../engine/contest/events.ts";
import {auction} from "../engine/contest/auction.ts";
import {contest} from "../standard/contest.ts";
import {activate,fixture,hurt} from "./lab.ts";
import {choose,end,play,take} from "./position.ts";

const modes=["landlord","allies","auction","pact","siege","warlord"] as const;
type Mode=typeof modes[number];

function deal(key:Mode,seed=41){
  let g=createGame(contest(key),seed);
  while(g.draft)g=act(g,legalActions(g)[0]);
  return g;
}

// Keep every physical card and the actual turn order. Empty the hands
// so rewards, death and damage are independent of rescue cards.
function position(key:Mode){
  const g=deal(key);
  expect(g.prompt?.kind).toBe("play");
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

test("coalition openings give only the host the stated cards, health, armor and attack quota",()=>{
  for(const key of modes)for(const seed of [3,17,41,79]){
    const g=deal(key,seed),c=g.contest!,host=g.players[g.first];
    const n=key==="warlord"?4:3;
    const draws=g.events.filter(e=>e.type==="draw");
    expect(c.leaders).toEqual([g.first]);
    expect(c.visible.every(Boolean)).toBe(true);
    expect(g.players).toHaveLength(n);
    expect(c.benches.every(row=>!row.length)).toBe(true);
    const expected=key==="pact"?4+Number(host.general!.hp>=4)+Number(host.partner!.hp>=4):
      key==="auction"?7-Math.max(1,...c.offers):key==="warlord"?4:5;
    expect(draws[0]).toMatchObject({actor:g.first,amount:expected});
    if(key==="auction")expect(auction(c.offers)).toMatchObject({done:true,host:g.first});
    for(const [i,p] of g.players.entries()){
      const base=key==="pact"?Math.floor((p.general!.hp+p.partner!.hp)/2):p.general!.hp;
      expect(!!p.partner).toBe(key==="pact");
      expect(p.maxHp).toBe(base+(i===g.first?(key==="warlord"?4:1):0));
      expect(p.shield).toBe(Number(i===g.first && (key==="allies" || key==="siege")));
      expect(p.team).toBe(Number(i!==g.first));
      if(i!==g.first)expect(draws.find(e=>e.type==="draw" && e.actor===i)).toMatchObject({amount:4});
      expect(attackBudget({...g,turn:{...g.turn,seat:i}})).toBe(1+Number(i===g.first && key!=="pact" && key!=="warlord"));
    }
    checkState(g);
  }
});

test("pact drafts two generals in reverse order without publishing private offers or a partial pair",()=>{
  let g=createGame(contest("pact"),41);
  for(const actor of [0,1,2,2,1,0]){
    const viewer=(actor+1)%3;
    expect(g.prompt?.actor).toBe(actor);
    expect(perspective(g,actor).candidates).toHaveLength(g.players[actor].general?2:3);
    const other=perspective(g,viewer);
    expect(other.candidates).toEqual([]);
    expect(other.actions).toEqual([]);
    expect(other.players[actor].general).toBe(undefined);
    expect(other.players[actor].partner).toBe(undefined);
    g=choose(g);
  }
  expect(perspective(g,0).players.every(p=>p.general && p.partner)).toBe(true);
});

test("warlord takes two normal turns per rotation, skips a fallen challenger and wins only at elimination",()=>{
  const g=position("warlord"),host=g.first,a=(host+1)%4,b=(host+2)%4,c=(host+3)%4;
  expect(g.contest!.order).toEqual([host,a,b,host,c]);
  let next=fixture(g,hurt(a,host,12));
  expect(next.result).toBe(null);
  for(const seat of [b,host,c,host]){
    next=end(next);
    expect(next.turn.seat).toBe(seat);
    expect(next.turn.extra).toBe(false);
  }
  expect(next.turn.round).toBe(2);
  const last=fixture(g,hurt(a,host,12),hurt(b,host,12));
  expect(last.result).toBe(null);
  expect(fixture(last,hurt(c,host,12)).winners).toEqual([host]);
  const lost=fixture(g,hurt(host,a,12));
  expect(lost.result).toBe(1);
  expect(lost.winners.includes(host)).toBe(false);
  expect(lost.winners).toHaveLength(3);
});

test("allied support after a death follows the mode and the siege round, and never precedes victory",()=>{
  for(const [key,round,reward] of [
    ["landlord",1,true],["allies",1,true],["auction",1,true],
    ["siege",2,true],["siege",3,false],["pact",1,false],
  ] as const){
    const g=position(key),host=g.first,a=(host+1)%3,b=(host+2)%3;
    g.turn.round=round;
    g.players[b].hp--;
    const after=fixture(g,hurt(a,host,12));
    expect(after.result).toBe(null);
    if(reward){
      expect(after.prompt).toMatchObject({kind:"pick",title:"同伴阵亡",actor:b});
      expect(choose(after,0).players[b].hand).toHaveLength(2);
      expect(choose(after,1).players[b].hp).toBe(g.players[b].maxHp);
      expect(choose(after,2).players[b].hand).toHaveLength(0);
    }else expect(after.prompt?.kind).toBe("play");
    const win=fixture(g,hurt(host,a,12));
    if(key!=="pact")expect(win).toMatchObject({result:1,prompt:null});
    else expect(choose(win,1)).toMatchObject({result:1,prompt:null});
  }
});

test("siege starts its first-attack bonus in round three and grants no bonus to the second slash",()=>{
  for(const round of [2,3]){
    const g=position("siege"),host=g.first,a=(host+1)%3,b=(host+2)%3;
    g.turn.round=round;
    g.players[host].hand=[take(g,"杀"),take(g,"杀")];
    const next=play(play(g,"杀",a),"杀",b);
    expect(next.players[a].hp).toBe(g.players[a].hp-1-Number(round===3));
    expect(next.players[b].hp).toBe(g.players[b].hp-1);
    expect(next.turn.attacks).toBe(2);
  }
});

test("alliance supply is private, cancellable, and limited to one physical card per turn",()=>{
  const g=position("allies"),host=g.first,a=(host+1)%3,b=(host+2)%3;
  const next=end(g);
  expect(next.prompt).toMatchObject({kind:"play",actor:a});
  const menu=activate(next,"协力");
  expect(perspective(menu,host).prompt).toMatchObject({title:"选择中",options:[]});
  const skip=choose(menu,next.players[a].hand.length);
  expect(skip.players[b].hand).toEqual([]);
  const done=choose(activate(skip,"协力"));
  expect(done.players[b].hand).toEqual([next.players[a].hand[0]]);
  expect(legalActions(done).some(x=>x.type==="activate" && x.name==="协力")).toBe(false);
  expect(perspective(done,host).players[b].handSize).toBe(1);
  checkState(done);
});
