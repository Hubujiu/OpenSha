import { expect, test } from "nsh/test";
import { encode, trySubmit } from "../engine/match.ts";
import { authorize, certify, command, project } from "../engine/kernel.ts";
import { act, createGame } from "../engine/game.ts";
import { fallback, legalActions } from "../engine/rules.ts";
import { identity } from "../standard/identity.ts";
import { localDecision } from "../ui/session.ts";
import { choose, end, equip, hero, pass, play, respond, setup, take } from "./position.ts";

test("wrong seat, stale action and forged card keep the exact match and save", () => {
  const state = setup([["杀"]]);
  const match = {state, moves:[]};
  const snapshot = JSON.stringify(state);
  const save = encode(match);
  const valid = fallback(state)!;
  for (const a of [{...valid,at:valid.at-1}, {...valid,actor:1},
    {type:"play" as const,at:state.revision,actor:0,target:1,card:999}]) {
    const outcome = trySubmit(match,a);
    expect(outcome.accepted).toBe(false);
    expect(outcome.match).toBe(match);
    expect(encode(outcome.match)).toBe(save);
    expect(JSON.stringify(state)).toBe(snapshot);
  }
  const ok = trySubmit(match,valid);
  expect(ok.accepted).toBe(true);
  expect(ok.match.moves).toHaveLength(1);
  expect(trySubmit(ok.match,valid).accepted).toBe(false);
});

test("callback extensions cannot enter a game or receive a state reference", () => {
  let ran = false;
  const bad = {...identity(5),triggers:[{layer:"general",owner:0,point:"end",
    resolve(){ ran = true; throw new Error("content must not run"); }}]};
  expect(()=>createGame(bad,1)).toThrow();
  expect(ran).toBe(false);
  expect(()=>createGame({...identity(5),rulePack:bad.triggers as unknown as string},1)).toThrow();
});

test("an unrecorded transfer is rejected below the content boundary", () => {
  const state = setup([[],["桃"]]);
  const input = fallback(state)!;
  const before = project(state), after = project(act(state,input));
  after.people[0].hand.push(after.people[1].hand.pop()!);
  expect(()=>certify(before,after,command(input))).toThrow();
});

test("a failed state check cannot publish a partially resolved turn", () => {
  const state = setup([["桃"]]);
  state.drawPile.push(state.players[0].hand[0]);
  const m = {state,moves:[]}, snapshot = JSON.stringify(state);
  const outcome = localDecision(m,fallback(state)!);
  expect(outcome.accepted).toBe(false);
  expect(outcome.match).toBe(m);
  expect(JSON.stringify(state)).toBe(snapshot);
});

test("the lower gate independently rejects an invalid payment, target and budget", () => {
  const state = setup([["杀","闪"]]);
  const s = project(state);
  const a = legalActions(state).find(a=>a.type === "play" && a.target === 1)!;
  const c = command(a);
  const t = project(act(state,a));
  authorize(s,c);
  certify(s,t,c);
  expect(()=>authorize(s,{...c,targets:[2]})).toThrow();
  expect(()=>authorize(s,{...c,targets:[0]})).toThrow();
  expect(()=>authorize(s,{...c,targets:[],costs:[state.players[0].hand[1]]})).toThrow();
  expect(()=>certify(s,{...t,modes:[],usage:s.usage},c)).toThrow();
  expect(()=>certify(s,{...t,transfers:[]},c)).toThrow();
});

test("normal turn must visit discard, end and then enter the next owner's turn in order", () => {
  const state = setup([]);
  const s = project(state), t = project(end(state));
  const c = command(fallback(state)!);
  expect(t.ticks.map(e=>[e.kind,e.value])).toEqual([[2,4],[2,5],[0,1],[2,0],[2,1],[2,2],[2,3]]);
  certify(s,t,c);
  expect(()=>certify(s,{...t,ticks:t.ticks.slice(1)},c)).toThrow();
  expect(()=>certify(s,{...t,ticks:[...t.ticks].reverse()},c)).toThrow();
});

test("empty stock recycles only the waste and pays an uninterrupted draw", () => {
  const g = setup([["无中生有"]]);
  g.discardPile.push(...g.drawPile.splice(0));
  const drawTwo = legalActions(g).find(a=>a.type === "play")!;
  const cost = g.players[0].hand[0];
  const n = act(g,drawTwo);
  expect(n.players[0].hand).toHaveLength(2);
  expect(n.players[0].hand.includes(cost)).toBe(false);
  expect(n.discardPile).toEqual([cost]);
  const changes = n.transfers;
  const recycled = changes.filter(m=>m.src===1);
  expect(recycled).toHaveLength(161);
  const drawn = changes.filter(m=>m.src===0);
  expect(drawn.map(m=>m.id)).toEqual(recycled.slice(-2).reverse().map(m=>m.id));
  const b = project(g), t = project(n), c = command(drawTwo);
  certify(b,t,c);
  const first = changes.findIndex(m=>m.src===1);
  const outOfOrder = [...changes];
  [outOfOrder[first],outOfOrder[first+1]]=[outOfOrder[first+1],outOfOrder[first]];
  expect(()=>certify(b,{...t,transfers:outOfOrder},c)).toThrow();
  const early = [...changes];
  const [card] = early.splice(early.indexOf(drawn[0]),1);
  early.splice(first+1,0,card);
  expect(()=>certify(b,{...t,transfers:early},c)).toThrow();
  expect(()=>certify(b,{...t,draw:[...t.draw].reverse()},c)).toThrow();
});

test("ending play cannot reopen the play prompt at a newer revision", () => {
  const g = setup([["闪","杀"]]);
  const s = project(g), c = command(fallback(g)!);
  const stuck = { ...s,revision:s.revision+1,modes:[],bonuses:0,transfers:[],ticks:[],initialOrder:[] };
  expect(()=>certify(s,stuck,c)).toThrow();
  expect(end(g).turn.number).toBe(g.turn.number+1);
});

test("the discard countdown pays exactly one chosen hand card until the excess is gone", () => {
  const g = setup([["杀","闪","桃","杀","闪","杀","杀","杀"]]);
  let current = end(g);
  const original = [...g.players[0].hand];
  for (const debt of [3,2,1]) {
    expect(current.prompt).toMatchObject({kind:"discard",actor:0,count:debt});
    const action = legalActions(current)[1];
    expect(action.type).toBe("discard");
    const after = act(current,action);
    original.splice(1,1);
    expect(after.players[0].hand).toEqual(original);
    const s = project(current), t = project(after);
    expect(()=>certify(s,{...t,prompt:4,count:debt,turn:s.turn,phase:4},command(action))).toThrow();
    current = after;
  }
  expect(current.turn.number).toBe(g.turn.number+1);
  expect(current.players[0].hand).toHaveLength(5);
});

test("克己 permits a single choice, declining it must start discarding, using 杀 removes the choice", () => {
  const g = setup([["杀","闪","桃","杀","闪","杀","杀"]]);
  hero(g,0,"吕蒙");
  const wait = end(g);
  expect(project(wait).phaseWindow).toEqual({request:[100016,4],answer:[]});
  const skipped = choose(wait,0), paid = choose(wait,1);
  expect(skipped.turn.number).toBe(g.turn.number + 1);
  expect(paid.prompt).toMatchObject({kind:"discard",actor:0,count:2});
  expect(()=>certify(project(wait),project(skipped),command(legalActions(wait)[1]))).toThrow();
  expect(()=>certify(project(g),project(paid),command(fallback(g)!))).toThrow();
  const slash = legalActions(g).find(a=>a.type === "play" && a.target === 1)!;
  const after = play(g,"杀",1);
  expect(()=>certify(project(g),{...project(after),flags:[]},command(slash))).toThrow();
  expect(end(after).prompt).toMatchObject({kind:"discard",count:1});
});

test("a decisive death permits cleanup but cannot silently advance a phase", () => {
  const g = setup([["决斗"],["杀"]]);
  g.players[0].hp = 1;
  const q = play(g,"决斗",1), won = respond(q,"杀");
  const s = project(q), t = project(won);
  const c = command(legalActions(q).find(a=>a.type === "respond")!);
  expect(won.result).toBe("反贼");
  expect(won.deaths).toHaveLength(1);
  expect(won.deaths[0].start).toBe(won.deaths[0].stop);
  const late = {kind:2,value:t.phase+1};
  certify(s,t,c);
  expect(()=>certify(s,{...t,ticks:[...t.ticks,late],phase:late.value},c)).toThrow();
  expect(()=>certify(s,{...t,deaths:[]},c)).toThrow();
});

test("three reward cards can cross a reshuffle and the payment cannot be silently shortened", () => {
  const g = setup([["杀","闪"]]);
  g.players[1].hp = 1;
  g.discardPile.push(...g.drawPile.splice(1));
  const n = play(g,"杀",1);
  const d = n.deaths[0], changes = n.transfers.slice(d.start,d.stop);
  expect(d.credit).toBe(0);
  expect(changes.filter(m=>m.src===0)).toHaveLength(3);
  expect(changes.some(m=>m.src===1 && m.dst===0)).toBe(true);
  const c = command(legalActions(g).find(a=>a.type==="play" && a.target===1)!);
  expect(()=>certify(project(g),{...project(n),deaths:[{...d,stop:d.stop-1}]},c)).toThrow();
  expect(()=>certify(project(g),{...project(n),deaths:[{...d,credit:null}]},c)).toThrow();
});

test("a reward cannot fabricate cards when both draw and discard piles run out", () => {
  const g = setup([["杀"]]);
  g.players[1].hp = 1;
  g.players[3].hand.push(...g.drawPile.splice(1));
  let n = play(g,"杀",1);
  while (n.prompt?.kind === "rescue") n = pass(n);
  expect(n.players[0].hand).toHaveLength(1);
  expect(n.deaths[0].stop-n.deaths[0].start).toBe(1);
});

test("the lord's penalty accounts for stored cards without touching judgement cards", () => {
  const g = setup([["杀","闪"]]);
  g.players[2].hp = 1;
  equip(g,0,"木牛流马");
  equip(g,0,"麒麟弓");
  g.players[0].storage.push(take(g,"杀"));
  g.players[0].delays.push({card:take(g,"乐不思蜀"),source:1});
  const n = play(g,"杀",2);
  const r = n.deaths[0];
  expect(r.stop-r.start).toBe(4);
  expect(n.players[0].delays).toEqual(g.players[0].delays);
  expect(n.players[0].storage).toHaveLength(0);
  const c = command(legalActions(g).find(a=>a.type==="play" && a.target===2)!);
  expect(()=>certify(project(g),{...project(n),deaths:[{...r,stop:r.stop-1}]},c)).toThrow();
});
