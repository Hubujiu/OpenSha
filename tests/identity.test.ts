import { expect, test } from "nsh/test";
import { chooseBotAction } from "../engine/bot.ts";
import { createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { encode, newMatch, restoreAsync, submit } from "../engine/match.ts";
import { useTimings } from "../engine/model.ts";
import type { Game } from "../engine/model.ts";
import { distance, legalActions } from "../engine/rules.ts";
import { actOn, sequence, when } from "../engine/ruleset/pack.ts";
import type { Definition } from "../engine/ruleset/pack.ts";
import { perspective } from "../engine/view.ts";
import { generals, identity } from "../standard/identity.ts";
import { pack } from "../standard/pack.ts";

import { can, choose, dead, end, equip, hero, pass, play, respond, run, setup, take } from "./position.ts";

const seat = (index:number) => ({seat:{index}});
const firstTurn = [{turnIs:{n:1}}];

test("identity pack counts and physical faces", () => {
  expect(pack.length).toBe(162);
  expect(["基本", "锦囊", "延时", "装备"].map(f => pack.filter(c => c.family === f).length)).toEqual([85, 43, 7, 27]);
  expect(["杀", "火杀", "雷杀", "闪", "桃", "酒"].map(name => pack.filter(c => c.name === name).length)).toEqual([30, 5, 9, 24, 12, 5]);
  expect(generals.length).toBe(25);
  expect(pack.every(c => c.rank >= 1 && c.rank <= 13)).toBe(true);
});

for (const [n, loyal, rebel, spy] of [[4,1,1,1], [5,1,2,1], [6,1,3,1], [7,2,3,1], [8,2,4,1], [8,2,3,2]]) {
  test(`hidden draft, start, seats and health ${n}/${spy}`, () => {
    const layout = identity(n, spy === 2);
    let g = createGame(layout, 91298);
    const first = g.first;
    const viewer = (first + n - 1) % n;
    expect(g.prompt).toEqual({ kind: "draft", actor: first });
    expect(["主公", "忠臣", "反贼", "内奸"].map(r => g.players.filter(p => p.role === r).length)).toEqual([1,loyal,rebel,spy]);
    expect(perspective(g, viewer).candidates).toHaveLength(0);
    g = choose(g);
    g = choose(g);
    const view = perspective(g, viewer);
    expect(view.players.filter(p => p.role)).toHaveLength(2);
    expect(view.players.filter(p => p.general)).toHaveLength(1);
    expect(view.players[first].role).toBe("主公");
    expect(view.candidates).toHaveLength(3);
    while (g.draft) g = choose(g);
    expect(g.turn.seat).toBe(first);
    expect(new Set(g.players.map(p => p.general?.name)).size).toBe(n);
    expect(g.players[first].hp).toBe(g.players[first].general!.hp + Number(n >= 5));
    const order = Array.from({ length: n }, (_, i) => (first + i) % n);
    expect(g.events.flatMap(e => e.type === "draw" && e.turn === 0 ? [e.actor] : [])).toEqual(order);
    expect(g.events.filter(e => e.type === "draw" && e.turn === 0 && e.amount === 4)).toHaveLength(n);
  });
}

test("use timing sequence is observable and targeting can be cancelled", () => {
  let g = play(setup([["杀"]]), "杀", 1);
  expect(g.trace.map(t => t.point).filter(s => useTimings.some(point => point === s))).toEqual(useTimings);
  const rule: Definition = {id:11,title:"取消目标",bindTo:seat(1),point:"@target",
    requireAll:[{isTarget:{who:"owner"}}],replace:{fix:{n:0}}};
  g = play(setup([["杀"]], [rule]), "杀", 1);
  expect(g.players[1].hp).toBe(4);
  expect(g.resolving).toHaveLength(0);
  expect(g.discardPile).toHaveLength(1);
});

test("seat order precedes general/equipment/card priority; extra turns use a stack", () => {
  const rules: Definition[] = [];
  for (const owner of [3, 0]) for (const layer of ["card", "equipment", "general"] as const) {
    rules.push({id:20+rules.length,title:owner+layer,bindTo:seat(owner),layer,point:"end",
      requireAll:firstTurn,body:actOn("announce")});
  }
  rules.push({id:30,title:"额外回合",bindTo:seat(0),point:"end",requireAll:firstTurn,
    body:sequence(actOn({extraTurn:{who:seat(4)}}),actOn({extraTurn:{who:seat(2)}}))});
  let g = end(setup([], rules));
  expect(g.events.flatMap(e => e.type === "skill" ? [e.name] : [])).toEqual([
    "0general","0equipment","0card","3general","3equipment","3card",
  ]);
  expect(g.turn.seat).toBe(2);
  expect(g.turn.extra).toBe(true);
  g = end(g);
  expect(g.turn.seat).toBe(4);
  g = end(g);
  expect(g.turn).toMatchObject({ seat: 1, extra: false, round: 1 });
});

test("nested dying resolves the newer seat first, then resumes the initial rescue", () => {
  const rule: Definition = {id:31,title:"插入濒死",point:"濒死",bindTo:seat(2),
    requireAll:[{isActor:{who:seat(1)}}],body:actOn({loseHp:{who:"owner",n:1}})};
  let g = setup([["杀", "桃", "桃"]], [rule]);
  g.players[1].hp = g.players[2].hp = 1;
  g = play(g, "杀", 1);
  expect(g.prompt).toMatchObject({ kind: "rescue", target: 2, actor: 0 });
  g = respond(g, "桃");
  expect(g.prompt).toMatchObject({ kind: "rescue", target: 1, actor: 0 });
  g = respond(g, "桃");
  expect(g.players.slice(1, 3).map(p => p.hp)).toEqual([1, 1]);
  expect(g.events.filter(e => e.type === "damage")).toHaveLength(1);
});

test("maximum health zero causes immediate death, without rescue or reward", () => {
  const rule: Definition = {id:32,title:"失去上限",point:"end",bindTo:seat(0),
    body:actOn({loseMaxHp:{who:seat(1),n:4}})};
  const g = end(setup([["桃"]], [rule]));
  expect(g.players[1].life).toBe("dead");
  expect(g.players[0].hand).toHaveLength(1);
  expect(g.events.some(e => e.type === "dying")).toBe(false);
});

test("wine, one attack, evasion and extra attacks via crossbow", () => {
  let g = setup([["酒", "酒", "杀", "诸葛连弩", "雷杀"], ["闪"]]);
  g = play(g, "酒");
  expect(can(g, "酒")).toBe(false);
  g = play(g, "杀", 1);
  expect(g.prompt).toMatchObject({ damage: 2 });
  g = respond(g, "闪");
  expect(can(g, "雷杀")).toBe(false);
  g = play(g, "诸葛连弩");
  g = play(g, "雷杀", 1);
  expect(g.players[1].hp).toBe(3);
  expect(g.turn.attacks).toBe(2);
});

test("horses modify directed distance, range does not waive trick distance", () => {
  let g = setup([["麒麟弓", "赤兔", "杀", "顺手牵羊", "兵粮寸断"], [], ["闪"]]);
  equip(g, 2, "绝影");
  expect(distance(g, 0, 2)).toBe(3);
  g = play(play(g, "麒麟弓"), "赤兔");
  expect(distance(g, 0, 2)).toBe(2);
  expect(distance(g, 0, 4)).toBe(1);
  expect(can(g, "杀", 2)).toBe(true);
  expect(can(g, "兵粮寸断", 2)).toBe(false);
  expect(can(g, "顺手牵羊", 2)).toBe(false);
  hero(g, 0, "黄月英");
  expect(can(g, "兵粮寸断", 2)).toBe(true);
});

test("armor immunity, piercing and fire vulnerability", () => {
  let g = setup([["杀"]]);
  equip(g, 1, "仁王盾");
  expect(play(g, "杀", 1).players[1].hp).toBe(4);
  equip(g, 0, "青釭剑");
  expect(play(g, "杀", 1).players[1].hp).toBe(3);
  g = setup([["火杀"]]);
  equip(g, 1, "藤甲");
  expect(play(g, "火杀", 1).players[1].hp).toBe(2);
});

test("chain follows the active seat, one wave only, separate armor checks", () => {
  let g = setup([["酒", "火杀"]]);
  g.players.forEach(p => { p.linked = true; });
  equip(g, 2, "白银狮子");
  g = play(play(g, "酒"), "火杀", 4);
  expect(g.events.flatMap(e => e.type === "damage" ? [e.actor] : [])).toEqual([4,0,1,2,3]);
  expect(g.players.map(p => p.hp)).toEqual([3,2,3,2,2]);
  expect(g.players.every(p => !p.linked)).toBe(true);
});

test("chain recast, two targets and per-target counter windows", () => {
  let g = setup([["铁索连环", "铁索连环"], ["无懈可击"]]);
  g = run(g, a => a.type === "recast", "recast");
  expect(g.players[0].hand).toHaveLength(2);
  g = play(g, "铁索连环", 1, 2);
  g = respond(g, "无懈可击");
  expect(g.players[1].linked).toBe(false);
  expect(g.players[2].linked).toBe(true);
});

test("lightning transfers on miss, has no killer on hit, and cannot be duplicated", () => {
  let g = setup([["闪电", "闪电"]]);
  g = play(g, "闪电", 0);
  expect(can(g, "闪电")).toBe(false);
  for (let i = 0; i < 4; i++) g = end(g);
  g.drawPile.push(take(g, "桃"));
  g = end(g);
  expect(g.players[1].delays).toHaveLength(1);
  g.players[1].hp = 2;
  const count = g.players[0].hand.length;
  g.drawPile.push(take(g, "杀", "♠", 8));
  g = end(g);
  expect(g.players[1].life).toBe("dead");
  expect(g.players[0].hand.length).toBe(count);
  expect(g.events.some(e => e.type === "damage" && e.source === null && e.amount === 3)).toBe(true);
});

test("delayed counter happens at judgement; replacement then acquisition by distinct skills", () => {
  let g = setup([["乐不思蜀"], ["无懈可击"], ["桃"]]);
  hero(g, 1, "郭嘉");
  hero(g, 2, "司马懿");
  const replacement = g.players[2].hand[0];
  g = play(g, "乐不思蜀", 1);
  expect(g.prompt?.kind).toBe("play");
  g.drawPile.push(take(g, "杀", "♠"));
  g = end(g);
  expect(g.prompt?.kind).toBe("counter");
  g = pass(g);
  expect(g.prompt).toMatchObject({ kind: "pick", actor: 2 });
  g = choose(g);
  expect(g.prompt).toMatchObject({ kind: "pick", actor: 1 });
  g = choose(g);
  expect(g.players[1].hand).toContain(replacement);
  expect(g.turn.seat).toBe(1);
  expect(g.resolving).toHaveLength(0);
});

test("removal and theft select a zone without displaying hidden hands", () => {
  let g = setup([["过河拆桥","顺手牵羊"], ["杀"]]);
  equip(g, 1, "白银狮子");
  g.players[1].hp = 2;
  g = play(g, "过河拆桥", 1);
  g = choose(g, 1);
  expect(g.players[1].hp).toBe(3);
  g = play(g, "顺手牵羊", 1);
  expect(JSON.stringify(perspective(g, 0).prompt)).not.toContain("杀");
  g = choose(g);
  expect(g.players[1].hand.length).toBe(0);
  expect(g.players[0].hand.length).toBe(1);
});

test("borrowed weapon can be surrendered or used without an active attack count", () => {
  let g = setup([["借刀杀人"], ["杀"]]);
  equip(g, 1, "诸葛连弩");
  g = play(g, "借刀杀人", 1, 2);
  const surrender = pass(g);
  expect(surrender.players[1].equipment.weapon).toBeUndefined();
  expect(pack[surrender.players[0].hand[0]].name).toBe("诸葛连弩");
  g = respond(g, "杀");
  expect(g.players[2].hp).toBe(3);
  expect(g.turn.attacks).toBe(0);
});

test("fire attack reveals one card and discards a matching suit", () => {
  let g = setup([["火攻","杀"], ["杀"]]);
  g = play(g, "火攻", 1);
  g = choose(choose(g));
  expect(g.players[1].hp).toBe(3);
  expect(g.players[1].hand).toHaveLength(1);
  expect(g.players[0].hand).toHaveLength(0);
});

test("harvest lets each seat take exactly one revealed card", () => {
  let g = play(setup([["五谷丰登"]]), "五谷丰登");
  for (let i = 0; i < 5; i++) {
    expect(g.market.length).toBe(5-i);
    expect(g.prompt?.actor).toBe(i);
    g = choose(g);
  }
  expect(g.players.every(p => p.hand.length === 1)).toBe(true);
  expect(g.resolving).toHaveLength(0);
});

test("killing a rebel rewards three; lord killing loyalist loses hand and equipment only", () => {
  let g = setup([["杀","闪"]]);
  g.players[1].hp = 1;
  expect(play(g, "杀", 1).players[0].hand).toHaveLength(4);
  equip(g, 0, "麒麟弓");
  g.players[2].hp = 1;
  g.players[0].delays.push({ card: take(g, "乐不思蜀"), source: 1 });
  g = play(g, "杀", 2);
  expect(g.players[0]).toMatchObject({ hand: [], equipment: {} });
  expect(g.players[0].delays).toHaveLength(1);
});

test("terminal death precedes rewards, dead loyalist wins and a rebel wins on lord death", () => {
  let g = setup([["杀"]]);
  dead(g, 2, 3, 4);
  g.players[1].hp = 1;
  g = play(g, "杀", 1);
  expect(g.result).toBe("主忠");
  expect(g.winners).toEqual([0,2]);
  expect(g.players[0].hand).toHaveLength(0);
  g = setup([["决斗"], ["杀"]]);
  g.players[0].hp = 1;
  g = respond(play(g, "决斗", 1), "杀");
  expect(g.result).toBe("反贼");
  expect(g.winners).toEqual([1,3]);
});

test("last spy must outlive all others to win", () => {
  let g = setup([["决斗"], [], [], [], ["杀"]]);
  dead(g, 1, 2, 3);
  g.players[0].hp = 1;
  g = respond(play(g, "决斗", 4), "杀");
  expect(g.result).toBe("内奸");
  expect(g.winners).toEqual([4]);
});

test("instigation cannot open a branch with no legal second target", () => {
  let g = setup([["闪"]]);
  hero(g, 0, "貂蝉"); hero(g, 1, "吕布"); hero(g, 2, "诸葛亮");
  g = run(g, a => a.type === "activate" && a.name === "离间", "离间");
  g = choose(g);
  if (g.prompt?.kind !== "pick") throw new Error("missing first target");
  expect(g.prompt.options.flatMap(o => o.target == null ? [] : [o.target])).toEqual([2]);
  g = choose(choose(choose(g)));
  expect(g.turn.flags).toContain("离间");
});

test("real identity replay across draft and response boundaries", async () => {
  // NSH limits each synchronous JS call to two seconds. Let the host
  // run between batches in both the original and the restored replay.
  const yieldToHost = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  const config = identity(8, true);
  let m = newMatch(config, 76);
  while (m.state.prompt && m.state.revision < 1500) {
    checkState(m.state);
    const v = perspective(m.state, m.state.prompt.actor);
    m = submit(m, chooseBotAction(v));
    if (m.state.revision % 32 === 0) await yieldToHost();
  }
  expect(m.state.result).not.toBeNull();
  const text = encode(m);
  await yieldToHost();
  const restored=await restoreAsync(config, text);
  expect(restored).toEqual(m);
  expect(encode(restored)).toBe(text);
});

test("[hujia] 护驾 can request a second ally for [wushuang] 无双; refusal returns to the lord's own 闪", () => {
  let g = setup([["闪"],["杀"],["闪"],["闪"]]);
  hero(g,0,"曹操"); hero(g,1,"吕布"); hero(g,2,"郭嘉"); hero(g,3,"夏侯惇");
  g = play(end(g), "杀", 0);
  const call = (s: Game) => run(s, a => a.type === "activate" && a.name === "护驾", "护驾");
  g = call(g);
  expect(g.prompt).toMatchObject({ kind: "assist", actor: 2 });
  const refused = pass(pass(g));
  expect(refused.prompt).toMatchObject({ kind: "evade", actor: 0 });
  expect(legalActions(refused).some(a => a.type === "activate")).toBe(false);
  g = respond(g, "闪");
  expect(g.prompt).toMatchObject({ kind: "evade", actor: 0, attack: { needed: 1 } });
  g = respond(call(g), "闪");
  expect(g.players[0].hp).toBe(5);
  expect(g.players[0].hand).toHaveLength(1);
  expect(g.players[2].hand).toHaveLength(0);
  expect(g.players[3].hand).toHaveLength(0);
});

test("[jijiang] 激将 consumes the allied card but counts as the lord's attack", () => {
  let g = setup([[], [], ["火杀"]]);
  hero(g,0,"刘备"); hero(g,2,"赵云");
  g = run(g, a => a.type === "activate" && a.name === "激将", "激将");
  g = choose(g);
  expect(g.prompt).toMatchObject({ kind: "assist", actor: 2 });
  g = respond(g, "火杀");
  expect(g.players[1].hp).toBe(3);
  expect(g.players[2].hand).toHaveLength(0);
  expect(g.turn.attacks).toBe(1);
  expect(g.discardPile.length).toBe(1);
});

test("a weapon spent as [wusheng] 武圣 cannot supply its own range", () => {
  const g = setup([]);
  hero(g,0,"关羽");
  equip(g,0,"麒麟弓");
  expect(can(g,"杀",1)).toBe(true);
  expect(can(g,"杀",2)).toBe(false);
});

test("[liuli] 流离 spends a cost and transfers an incoming attack to a legal seat", () => {
  let g = setup([["杀"],["桃"]]);
  hero(g,1,"大乔"); hero(g,2,"张飞");
  g = play(g,"杀",1);
  g = choose(g);
  expect(g.players[1].hp).toBe(4);
  expect(g.players[1].hand).toHaveLength(0);
  expect(g.players[2].hp).toBe(3);
});

test("八卦阵 red result produces a virtual dodge, black preserves a hand response", () => {
  const g = setup([["杀"],["闪"]]);
  equip(g,1,"八卦阵");
  g.drawPile.push(take(g,"桃"));
  const success = choose(play(g,"杀",1));
  expect(success.players[1].hand.length).toBe(1);
  expect(success.players[1].hp).toBe(4);
  g.drawPile.push(take(g,"杀","♣"));
  expect(choose(play(g,"杀",1)).prompt?.kind).toBe("evade");
});

test("silver spear inserts an attack for an out-of-turn black response", () => {
  let g = setup([["决斗"],["杀"]]);
  equip(g,1,"银月枪");
  g = respond(play(g,"决斗",1),"杀");
  expect(g.prompt).toMatchObject({ kind: "pick", actor: 1 });
  g = choose(g);
  expect(g.players[0].hp).toBe(3);
});

test("treasure moves with its hidden grain and the recipient can use it", () => {
  let g = setup([["杀"]]);
  equip(g,0,"木牛流马");
  g = run(g, a => a.type === "activate" && a.name === "木牛流马", "木牛流马");
  g = choose(choose(choose(g),1));
  expect(perspective(g,0).players[1].stored).toBe(1);
  expect("storage" in perspective(g,0).players[1]).toBe(false);
  g = play(end(g),"杀",0);
  expect(g.players[1].storage).toHaveLength(0);
  expect(g.players[0].hp).toBe(4);
});

test("[kurou] 苦肉 resolves dying and self-only wine before drawing two", () => {
  let g = setup([["酒"],["酒"]]);
  hero(g,0,"黄盖");
  g.players[0].hp = 1;
  g = run(g, a => a.type === "activate" && a.name === "苦肉", "苦肉");
  g = choose(g);
  expect(g.prompt).toMatchObject({ kind: "rescue", actor: 0, source: null });
  const lost = pass(g);
  expect(lost.result).toBe("反贼");
  g = respond(g,"酒");
  expect(g.players[0].hp).toBe(1);
  expect(g.players[0].hand.length).toBe(2);
  expect(g.turn.drank).toBe(false);
  expect(g.events.some(e => e.type === "damage")).toBe(false);
});

test("方天画戟 last hand card has up to three distinct targets", () => {
  let g = setup([["杀"]]);
  equip(g,0,"方天画戟");
  g = run(g,a => a.type === "play" && a.extra?.length === 2,"three targets");
  expect(g.players.map(p => p.hp)).toEqual([5,3,3,3,4]);
  expect(g.discardPile).toHaveLength(1);
});

test("丈八蛇矛 consumes exactly two distinct cards even during a duel", () => {
  let g = setup([["决斗","闪","闪"],["杀"]]);
  equip(g,0,"丈八蛇矛");
  g = respond(play(g,"决斗",1),"杀");
  g = respond(g,"杀");
  expect(g.players[0].hand.length).toBe(0);
  expect(g.discardPile.length).toBe(4);
  expect(g.players[1].hp).toBe(3);
});

test("multi-target cancellation removes one target and its pending timings only", () => {
  const rule: Definition = {id:33,title:"移除第二个目标",point:"@target",bindTo:seat(1),
    requireAll:[{isTarget:{who:seat(2)}}],replace:{fix:{n:0}}};
  const g = play(setup([["铁索连环"]], [rule]), "铁索连环", 1, 2);
  expect(g.players.map(p => p.linked)).toEqual([false,true,false,false,false]);
  expect(g.trace.filter(t => t.point === "指定目标时").map(t => t.target)).toEqual([1,2]);
  expect(g.trace.filter(t => t.point === "成为目标后").map(t => t.target)).toEqual([1]);
  expect(g.discardPile.length).toBe(1);
});

test("pre-effect interruption finishes before any dodge, damage or post-effect skill", () => {
  const triggers: Definition[] = [];
  for (const point of ["使用结算开始时","生效前","生效时","生效后","使用结算结束时"] as const) {
    const low = {hpAtMost:{who:"target" as const,n:3}};
    for (const hp of [3,4]) {
      const log = actOn("announce");
      triggers.push({id:40+triggers.length,title:point+hp,bindTo:seat(1),point,
        body:hp === 3 ? when(low,log) : when(low,"skip",log)});
    }
  }
  let g = play(setup([["杀"], ["闪"]], triggers),"杀",1);
  expect(g.prompt?.kind).toBe("evade");
  expect(g.events.flatMap(e => e.type === "skill" ? [e.name] : [])).toEqual(["使用结算开始时4","生效前4","生效时4"]);
  g = pass(g);
  expect(g.events.flatMap(e => e.type === "skill" ? [e.name] : []).slice(-2)).toEqual(["生效后3","使用结算结束时3"]);
});

test("a cost stays in processing throughout nested counter and [jizhi] 集智 even on an empty deck", () => {
  let g = setup([["无中生有"],["无懈可击"],["无懈可击"]]);
  hero(g,1,"黄月英");
  const root = g.players[0].hand[0], first = g.players[1].hand[0], second = g.players[2].hand[0];
  g.players[4].hand.push(...g.drawPile);
  g.drawPile = [];
  g = respond(play(g,"无中生有"),"无懈可击");
  expect(g.prompt).toMatchObject({ kind:"pick", title:"集智" });
  expect(g.resolving).toEqual([root, first]);
  g = choose(g);
  expect(g.players[1].hand.length).toBe(0);
  expect(g.prompt).toMatchObject({ kind:"counter", actor:2, cancelled:true });
  g = respond(g,"无懈可击");
  expect(g.prompt).toMatchObject({ kind:"counter", actor:4, cancelled:false });
  expect(g.resolving).toEqual([root,first,second]);
  g = pass(g);
  expect(g.resolving.length).toBe(0);
  expect(g.players[0].hand).toHaveLength(2);
  expect(g.trace.filter(e => e.point === "使用结算结束后").map(e => e.card)).toEqual([second,first,root]);
  expect(g.events.flatMap(e => e.type === "cancel" ? [e.card] : [])).toEqual([first]);
});

test("a judgement trigger resolves before replacement and the final result is claimable", () => {
  const rules: Definition[] = [
    {id:50,title:"改判前摸牌",bindTo:seat(1),point:"判定牌生效前",body:actOn({draw:{who:seat(2),n:1}})},
    {id:51,title:"获得判定牌",bindTo:seat(1),layer:"equipment",point:"判定牌生效后",
      body:actOn({takeJudgement:{who:seat(3)}})},
  ];
  let g = setup([["乐不思蜀"]], rules);
  hero(g,2,"司马懿");
  g = play(g,"乐不思蜀",1);
  const replacement = take(g,"桃");
  g.drawPile.push(replacement,take(g,"杀","♣"));
  g = end(g);
  expect(g.prompt).toMatchObject({ kind:"pick", actor:2 });
  expect(g.players[2].hand).toEqual([replacement]);
  g = choose(g);
  expect(g.players[3].hand).toEqual([replacement]);
  expect(g.turn).toMatchObject({ seat:1, phase:"play" });
});

test("[keji] 克己 skips discard before its start trigger, and a slash during play disables it", () => {
  const trig: Definition = {id:52,title:"entered",point:"discard",bindTo:seat(1),body:actOn("announce")};
  let g = setup([["杀","闪","闪","闪","闪","闪","闪"]],[trig]);
  hero(g,0,"吕蒙");
  const skipped = choose(end(g));
  expect(skipped.events.some(e => e.type === "skip" && e.phase === "discard")).toBe(true);
  expect(skipped.events.some(e => e.type === "skill" && e.name === "entered")).toBe(false);
  g = end(play(g,"杀",1));
  expect(g.prompt).toMatchObject({kind:"discard", count:1});
  expect(g.events.some(e => e.type === "skill" && e.name === "entered")).toBe(true);
});

test("[jianxiong] 奸雄 can take all physical cards of a 丈八蛇矛 attack exactly once", () => {
  let g = setup([["闪","闪"]]);
  const cards = [...g.players[0].hand];
  equip(g,0,"丈八蛇矛");
  hero(g,1,"曹操");
  g = choose(play(g,"杀",1));
  expect(g.players[1].hand).toEqual(cards);
  expect(g.discardPile).toHaveLength(0);
  expect(g.resolving).toHaveLength(0);
});

test("losing 白银狮子 through lord penalty still heals, with no reward draw", () => {
  let g = setup([["杀","闪"]]);
  g.players[0].hp = 3;
  g.players[2].hp = 1;
  equip(g,0,"白银狮子");
  equip(g,0,"麒麟弓");
  g = play(g,"杀",2);
  expect(g.players[0]).toMatchObject({ hp:4, equipment:{}, hand:[] });
  expect(g.players[2].life).toBe("dead");
});


test("rescuing with 桃 enters the full use lifecycle before the interrupted slash ends", () => {
  let g = setup([["杀"],[],["桃"]]);
  g.players[1].hp = 1;
  const slash = g.players[0].hand[0], peach = g.players[2].hand[0];
  g = respond(play(g,"杀",1),"桃");
  const timings = g.trace.filter(t => t.card === peach);
  expect(timings.map(t=>t.point)).toEqual(useTimings);
  expect(timings.every(t => t.actor === 2 && t.target === 1)).toBe(true);
  expect(g.trace.filter(t=>t.point==="使用结算结束后").map(t=>t.card)).toEqual([peach,slash]);
  expect(g.players[1].hp).toBe(1);
  expect(g.turn.attacks).toBe(1);
});

test("[lianying] 连营 inserts a private choice before the last dodge leaves processing", () => {
  let g=setup([["杀"],["闪"]]);
  hero(g,1,"陆逊");
  const dodge=g.players[1].hand[0];
  g=respond(play(g,"杀",1),"闪");
  expect(g.prompt).toMatchObject({kind:"pick",actor:1,title:"连营"});
  expect(g.resolving).toContain(dodge);
  expect(g.discardPile).toHaveLength(0);
  g=choose(g);
  expect(g.players[1].hp).toBe(4);
  expect(g.players[1].hand).toHaveLength(1);
  expect(g.discardPile).toContain(dodge);
});

test("AI does not spend [qingnang] 青囊 on the only enemy and may still heal self", () => {
  const g = setup([["闪"]]);
  hero(g,0,"华佗");
  dead(g,2,3,4);
  g.players[1].hp=1;
  expect(legalActions(g).some(a=>a.type==="activate" && a.name==="青囊")).toBe(true);
  expect(chooseBotAction(perspective(g,0)).type).toBe("end");
  g.players[0].hp=2;
  expect(chooseBotAction(perspective(g,0))).toMatchObject({type:"activate",name:"青囊"});
});

test("a bot chooses fire over normal slashes against visible 藤甲", () => {
  const g=setup([["杀","火杀"]]);
  equip(g,1,"藤甲"); dead(g,2,3,4);
  const a=chooseBotAction(perspective(g,0));
  expect(a).toMatchObject({type:"play",target:1,card:g.players[0].hand[1]});
});


test("last wine reserves a use before [lianying] 连营 and becomes active only after that window", () => {
  let g = setup([["酒"]]);
  hero(g,0,"陆逊");
  g = play(g,"酒");
  expect(g.prompt).toMatchObject({kind:"pick",actor:0,title:"连营"});
  expect(g.turn).toMatchObject({drank:true, wine:false, pending:true});
  expect(g.modes).toEqual([0]);
  for (const i of [0,1]) {
    const resolved = choose(g,i);
    expect(resolved.turn).toMatchObject({drank:true, wine:true, pending:false});
    expect(resolved.modes).toEqual([5]);
    expect(resolved.players[0].hand.length).toBe(1-i);
    expect(resolved.prompt).toMatchObject({kind:"play",actor:0});
    expect(end(resolved).turn).toMatchObject({drank:false,wine:false,pending:false});
  }
});
