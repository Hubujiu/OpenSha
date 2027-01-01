// Interactions beyond the isolated upstream callbacks. Commands go through
// the same public reducer as the app, including all intervening decisions.
import test from "node:test";
import assert from "node:assert/strict";
import {legalActions, perspective} from "../../engine/index.ts";
import {authorize,command,project} from "../../engine/kernel.ts";
import {activate, choices, move, opening, pick, play, position, respond, take} from "./positions.mjs";
import "./classic-mvp.mjs";

const actions = (g,type) => legalActions(g).filter(a => a.type === type);
const has = (g,skill) => actions(g,"activate").some(a => a.name === skill);

test("木牛流马 follows the physical treasure and keeps its cargo private", () => {
  const key="木牛流马";
  const g=position(["关羽","黄盖"],[["杀","顺手牵羊","闪"]]);
  const cart=g.players[0].equipment.treasure=take(g,key);
  const first=g.players[0].hand[0];
  const offer=pick(activate(g,key));
  const kept=pick(pick(offer,0));
  assert(!has(kept,key));
  assert.deepEqual(kept.players[0].storage,[first]);
  const spent=move(kept,"play",a=>a.card===cart && a.as==="杀" && a.target===1);
  assert(!spent.turn.flags.includes(key));
  assert(spent.turn.flags.includes("usedAttack"));
  assert(spent.discardPile.includes(first));
  assert.equal(spent.players[0].equipment.treasure,undefined);
  assert.deepEqual(spent.players[0].storage,[]);

  const passed=pick(pick(offer,1));
  assert(!passed.turn.flags.includes(key));
  for(let seat=0;seat<5;seat++){
    const v=perspective(passed,seat);
    assert.deepEqual(v.storage,seat===1?[first]:[]);
    assert.equal(v.players[1].stored,1);
    assert(!("storage" in v.players[1]));
  }
  const returned=pick(play(passed,"顺手牵羊",1));
  assert(returned.discardPile.includes(first));
  assert.deepEqual(returned.players[1].storage,[]);
  const again=play(returned,key,null);
  assert.equal(again.players[0].equipment.treasure,cart);
  assert(has(again,key));
  const second=pick(pick(pick(activate(again,key)),0));
  assert.deepEqual(second.players[0].storage,[again.players[0].hand[0]]);
  assert.deepEqual(second.turn.flags,[key]);
});

test("朱雀羽扇 uses the declared face, including conversions, and must survive payment", () => {
  for (const hero of ["关羽","赵云"]) {
    for (const stored of [false,true]) {
      const g=position([hero,"黄盖"],[stored?[]:["闪"]]);
      const p=g.players[0],fan=p.equipment.weapon=take(g,"朱雀羽扇");
      if (stored) {
        p.equipment.treasure=take(g,"木牛流马");
        p.storage.push(take(g,"闪"));
      }
      g.players[1].equipment.armor=take(g,"藤甲");
      const id=(stored?p.storage:p.hand)[0];
      const use=as=>move(g,"play",a=>a.card===id && a.as===as && a.target===1);
      assert.equal(use("杀").players[1].hp,g.players[1].hp);
      const fire=use("火杀");
      assert.equal(fire.players[1].hp,g.players[1].hp-2);
      assert.equal(fire.players[0].equipment.weapon,fan);
      assert.equal(fire.turn.attacks,1);
      assert.deepEqual(fire.discardPile,[id]);
      if (hero==="关羽") {
        const fromFan=actions(g,"play").find(a=>a.card===fan && a.as==="杀" && a.target===1);
        assert(fromFan);
        assert(!actions(g,"play").some(a=>a.card===fan && a.as==="火杀"));
        assert.throws(()=>authorize(project(g),command({...fromFan,as:"火杀"})),/card or skill/);
      }
    }
    const borrow=position(["甘宁",hero,"黄盖"],[["借刀杀人"],["闪"]]);
    borrow.players[1].equipment.weapon=take(borrow,"朱雀羽扇");
    const request=move(borrow,"play",a=>a.target===1 && a.extra?.[0]===2);
    const hit=respond(request,"火杀");
    assert(hit.events.some(e=>e.type==="damage" && e.source===1 && e.actor===2 && e.nature==="fire"));
  }
});

test("a pure response allows printed elemental attacks but cannot trigger the fan", () => {
  for (const trick of ["南蛮入侵","决斗"]) {
    const g=position(["甘宁","赵云"],[[trick],["杀","火杀","闪"]]);
    g.players[1].equipment.weapon=take(g,"朱雀羽扇");
    const q=play(g,trick,trick==="决斗"?1:null);
    assert.equal(q.prompt.actor,1);
    const menu=actions(q,"respond");
    assert(menu.some(a=>a.card===g.players[1].hand[1] && !a.as));
    assert(!menu.some(a=>a.as==="火杀"));
    for (const card of [g.players[1].hand[0],g.players[1].hand[2]]) {
      const ordinary=menu.find(a=>a.card===card);
      assert(ordinary);
      assert.throws(()=>authorize(project(q),command({...ordinary,as:"火杀"})),/card or skill/);
    }
  }
});

test("借刀杀人 chooses before paying, then rechecks 空城 before asking for 杀", () => {
  for (const spare of [false,true]) {
    const g = position(["诸葛亮","张飞"],[spare?["借刀杀人","闪"]:["借刀杀人"],["杀"]]);
    const weapon = g.players[1].equipment.weapon = take(g,"诸葛连弩");
    const next = move(g,"play",a => a.target === 1 && a.extra?.[0] === 0);
    if (spare) {
      assert.equal(next.prompt.kind,"borrow");
      assert.equal(next.prompt.actor,1);
      assert.equal(next.players[1].equipment.weapon,weapon);
      assert(actions(next,"respond").length);
    } else {
      assert.equal(next.prompt.kind,"play");
      assert.equal(next.prompt.actor,0);
      assert.deepEqual(next.players[0].hand,[weapon]);
      assert.deepEqual(next.players[1].hand,g.players[1].hand);
      assert.equal(next.players[1].equipment.weapon,undefined);
    }
  }
  const empty = position(["张飞","甘宁","诸葛亮"],[["借刀杀人"]]);
  empty.players[1].equipment.weapon = take(empty,"诸葛连弩");
  assert(!actions(empty,"play").some(a => a.target === 1 && a.extra?.[0] === 2));
});

test("武圣 cannot use a consumed bow for range or attack again using a second red card", () => {
  const g = position(["关羽","甘宁"],[["闪"]]);
  const bow = g.players[0].equipment.weapon = take(g,"麒麟弓");
  const targets = actions(g,"play").filter(a => a.card === bow && a.as === "杀").map(a => a.target);
  assert(targets.includes(1));
  assert(!targets.includes(2));
  assert(actions(g,"play").some(a => a.card !== bow && a.as === "杀" && a.target === 2));
  const used = move(g,"play",a => a.card === bow && a.target === 1);
  assert.equal(used.players[0].equipment.weapon,undefined);
  assert.deepEqual(used.discardPile,[bow]);
  assert(!actions(used,"play").some(a => a.as === "杀"));
  const material = position(["甘宁","关羽"],[["南蛮入侵"],["闪"]]);
  const next = respond(play(material,"南蛮入侵",null),"杀");
  assert.equal(next.players[1].hp,material.players[1].hp);
  assert.equal(next.players[1].hand.length,0);
});

test("咆哮 never bypasses 空城 or distance, and a mass trick still resolves", () => {
  const g = position(["张飞","诸葛亮","甘宁"],[["杀","火杀","雷杀","决斗","万箭齐发"],[],["闪"]]);
  assert(!actions(g,"play").some(a => a.target === 1));
  assert(!actions(g,"play").some(a => a.target === 2 && g.scenario.cards[a.card].name.endsWith("杀")));
  assert(actions(g,"play").some(a => a.target === 2 && g.scenario.cards[a.card].name === "决斗"));
  const volley = play(g,"万箭齐发",null);
  assert.equal(volley.players[1].hp,g.players[1].hp-1);
  g.players[1].hand.push(take(g,"桃"));
  let next = play(g,"杀",1);
  next = play(next,"火杀",1);
  assert.equal(next.turn.attacks,2);
  assert(actions(next,"play").some(a => a.target === 1 && next.scenario.cards[a.card].name === "雷杀"));
});

test("龙胆 spends just its material, attacking with 闪 and evading with every nature of 杀", () => {
  const g = position(["赵云","张飞"],[["闪"]]);
  const hit = play(g,"杀",1);
  assert.equal(hit.turn.attacks,1);
  assert.deepEqual(hit.discardPile,g.players[0].hand);
  for (const name of ["杀","火杀","雷杀"]) {
    const table = position(["张飞","赵云"],[["杀"],[name]]);
    const after = respond(play(table,"杀",1),"闪");
    assert.equal(after.players[1].hp,table.players[1].hp);
    assert.equal(after.players[1].hand.length,0);
    assert.equal(after.players[0].hand.length,0);
    assert.equal(after.discardPile.length,2);
  }
});

test("奇袭 only offers a removable zone and cannot reveal a hidden hand to observers", () => {
  const g = position(["甘宁","关羽"],[["杀","闪"],["桃","闪"]]);
  const converts = actions(g,"play").filter(a => a.as === "过河拆桥");
  assert.deepEqual(converts.map(a => [a.card,a.target]),[[g.players[0].hand[0],1]]);
  const prompt = play(g,"过河拆桥",1);
  assert.deepEqual(choices(prompt).map(o => o.label),["随机手牌"]);
  assert.deepEqual(perspective(prompt,1).prompt.options,[]);
  const after = pick(prompt);
  assert.equal(after.players[1].hand.length,1);
  assert.equal(after.discardPile.length,2);
  assert(!actions(after,"play").some(a => a.as === "过河拆桥"));
});

test("克己 is optional and a response to a duel during play also prevents skipping", () => {
  const g = position(["吕蒙","甘宁"],[["决斗","杀",...Array(6).fill("闪")],["杀"]]);
  const menu = move(g,"end");
  assert.deepEqual(choices(menu).map(o => o.label),["跳过弃牌","弃牌"]);
  assert.equal(pick(menu).players[0].hand.length,8);
  assert.equal(pick(menu,1).prompt.count,3);
  const duel = respond(respond(play(g,"决斗",1),"杀"),"杀");
  const ended = move(duel,"end");
  assert.equal(ended.prompt.kind,"discard");
  assert.equal(ended.prompt.count,1);
  assert.equal(move(play(g,"杀",1),"end").prompt.kind,"discard");
});

test("苦肉 enters dying before drawing. 急救 works out of turn, consumes a red card and cannot use black", () => {
  const g = position(["黄盖","华佗"],[[],["杀","闪"]]);
  g.players[0].hp = 1;
  const pending = pick(activate(g,"苦肉"));
  assert.equal(pending.prompt.kind,"rescue");
  assert.equal(pending.prompt.actor,1);
  assert.equal(pending.prompt.source,null);
  assert.equal(pending.players[0].hand.length,0);
  assert.deepEqual(actions(pending,"respond").map(a => [a.card,a.as]),[[g.players[1].hand[1],"桃"]]);
  const saved = respond(pending,"桃");
  assert.equal(saved.players[0].hp,1);
  assert.equal(saved.players[0].hand.length,2);
  assert.equal(saved.players[1].hand.length,1);
  assert(has(saved,"苦肉"));
  assert(!saved.events.some(e => e.type === "damage"));
  const lost = move(pending,"pass");
  assert.equal(lost.result,"反贼");
  assert.equal(lost.players[0].hand.length,0);
  const own = position(["华佗","黄盖"],[["杀","闪"]]);
  own.players[1].hp = 1;
  const killed = play(own,"杀",1);
  assert.equal(killed.players[1].life,"dead");
  assert(!killed.discardPile.includes(own.players[0].hand[1]));
});

test("青囊 is a once-per-play hand cost, with no payment on cancellation", () => {
  const g = position(["华佗","张飞"],[["杀","闪"]]);
  g.players[0].equipment.weapon = take(g,"麒麟弓");
  for (const p of g.players.slice(0,2)) p.hp--;
  const start = activate(g,"青囊");
  assert.deepEqual(choices(start).filter(o => o.card != null).map(o => o.card),g.players[0].hand);
  const targets = pick(start);
  assert.deepEqual(choices(targets).filter(o => o.target != null).map(o => o.target),[0,1]);
  const confirm = pick(targets,1);
  const cancel = pick(confirm,1);
  assert.deepEqual(cancel.players[0].hand,g.players[0].hand);
  assert.equal(cancel.players[1].hp,g.players[1].hp);
  assert(has(cancel,"青囊"));
  const paid = pick(confirm);
  assert.equal(paid.players[1].hp,g.players[1].hp+1);
  assert.deepEqual(paid.players[0].hand,g.players[0].hand.slice(1));
  assert(!has(paid,"青囊"));
});

test("古锭刀 checks the hand after 无双 responses and before armor, once per direct hit", () => {
  const attack=(hand,armor=false) => {
    const g=position(["吕布","黄盖","张飞"],[["火杀"],hand]);
    g.players[0].equipment.weapon=take(g,"古锭刀");
    if (armor) g.players[1].equipment.armor=take(g,"白银狮子");
    g.players[1].linked=g.players[2].linked=true;
    return play(g,"火杀",1);
  };
  const damage=g=>g.events.filter(e=>e.type==="damage").map(e=>[e.actor,e.amount]);
  assert.deepEqual(damage(attack([])),[[1,2],[2,2]]);
  const one=attack(["闪"]);
  assert.deepEqual(damage(move(one,"pass")),[[1,1],[2,1]]);
  assert.deepEqual(damage(respond(one,"闪")),[[1,2],[2,2]]);
  const capped=respond(attack(["闪"],true),"闪");
  assert(capped.events.some(e=>e.type==="absorb" && e.amount===1 && e.actor===1));
  assert.deepEqual(damage(capped),[[1,1],[2,1]]);
  const two=respond(attack(["闪","闪"]),"闪");
  assert.deepEqual(damage(move(two,"pass")),[[1,1],[2,1]]);
  assert.deepEqual(damage(respond(two,"闪")),[]);
});

test("无双 consumes two evades or two duel answers from the other player only", () => {
  const table = position(["吕布","甘宁"],[["杀","万箭齐发"],["闪","闪"]]);
  const first = respond(play(table,"杀",1),"闪");
  assert.equal(first.prompt.actor,1);
  assert.equal(first.prompt.attack.needed,1);
  assert.equal(move(first,"pass").players[1].hp,3);
  assert.equal(respond(first,"闪").players[1].hp,4);
  const area = play(table,"万箭齐发",null);
  assert.equal(area.prompt.attack.needed,1);
  assert.equal(respond(area,"闪").players[1].hand.length,1);
  for (const owner of [0,1]) {
    const heroes = owner === 0 ? ["吕布","甘宁"] : ["甘宁","吕布"];
    const hands = owner === 0 ? [["决斗","杀"],["杀","杀"]] : [["决斗","杀","杀"],["杀"]];
    let g = play(position(heroes,hands),"决斗",1);
    if (owner === 1) {
      assert.equal(g.prompt.needed,1);
      g = respond(g,"杀");
    }
    assert.equal(g.prompt.needed,2);
    assert.equal(g.prompt.actor,1-owner);
    g = respond(g,"杀");
    assert.equal(g.prompt.needed,1);
    assert.equal(g.prompt.actor,1-owner);
    g = respond(g,"杀");
    if (owner === 0) g = respond(g,"杀");
    assert.equal(g.players[1].hp,3);
    assert.equal(g.discardPile.length,4);
  }
});

test("观星 can reorder either end without leaking choices or changing physical cards", () => {
  const start = opening("诸葛亮");
  const declined = pick(start,1);
  assert.deepEqual(declined.players[0].hand.slice(-2),start.drawPile.slice(-2).reverse());
  let g = pick(start);
  const [a,b,c,d,e] = g.resolving;
  for (const i of [8,3,5,2,0]) {
    assert.deepEqual(perspective(g,1).prompt.options,[]);
    assert.deepEqual(perspective(g,1).actions,[]);
    g = pick(g,i);
  }
  assert.deepEqual(g.players[0].hand.slice(-2),[e,c]);
  assert.equal(g.drawPile.at(-1),a);
  assert.deepEqual(g.drawPile.slice(0,2),[d,b]);
  assert.deepEqual(g.resolving,[]);
});

test("突袭 neither publishes the stolen card nor draws when the user chooses only one target", () => {
  const g = opening("张辽");
  const next = pick(g);
  assert.equal(next.players[0].hand.length,5);
  assert.deepEqual(next.drawPile,g.drawPile);
  assert.equal(next.players[1].hand.length,3);
  assert(g.players[1].hand.includes(next.players[0].hand.at(-1)));
  const event = perspective(next,3).events.find(e => e.type === "take");
  assert.equal(event.card,null);
  assert(!("hand" in perspective(next,3).players[1]));
  const normal = move(position(["张飞","张辽"]),"end");
  assert.equal(normal.prompt.kind,"play");
  assert.equal(normal.players[1].hand.length,2);
});
