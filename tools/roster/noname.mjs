// Compare the two implementations on the same finite inputs. Only pinned
// source modules are read. No third-party assets, DOM or game loop.
import assert from "node:assert/strict";
import {verifyCore} from "./core.mjs";
import {reference} from "./reference.mjs";
import {prohibits, responseCount, skipPhase, viewAs} from "../../engine/atomic/queries.ts";
import {legalActions} from "../../engine/rules.ts";
import {displaySkills} from "../../ui/skill-order.ts";
import {productCards as pack, productLayout} from "../../standard/product-table.ts";
import {productHero} from "../../standard/product-heroes.ts";
import {checkRoster, referenceRevision} from "./index.mjs";
import {activate, choices, move, opening, pick, play, position} from "./positions.mjs";

async function upstream(root) {
  const env = {
    get: {color: c => c.color, zhu: () => null, prompt: () => "", attitude: () => 0,
      poptip: () => ""}, // Tooltips in descriptions are not rule inputs.
    game: {countPlayer: () => 5, delay: async () => {}},
    _status: {}, lib: {}, ai: {}, ui: {},
  };
  const [people,skills,names] = await Promise.all(["character","skill","translate"]
    .map(n => reference("character/standard/"+n+".js",root,env)));
  return {people,skills,names,env};
}

const factions = {wei:"魏", shu:"蜀", wu:"吴", qun:"群"};
const face = name => ({"杀":"sha","火杀":"sha","雷杀":"sha","闪":"shan","决斗":"juedou","桃":"tao"})[name] ?? "other";
const form = {sha:"杀", shan:"闪", guohe:"过河拆桥", tao:"桃"};

// In this roster no character changes another player's effective colors.
// "s" corresponds only to usable cards in storage. Equipment has to be
// an actual equippable physical card, never a synthetic attack in that slot.
function conversions(id, rule, general, env) {
  const rules = id === "longdan" ? [rule.subSkill.sha, rule.subSkill.shan] : [rule];
  let count = 0;
  for (const card of pack) for (const zone of ["h","e","s"]) {
    const i = productLayout.cards.indexOf(card);
    assert(i >= 0);
    if (zone === "e" && card.effect.kind !== "equipment") continue;
    const material = {name: face(card.name), color: ["♥","♦"].includes(card.suit) ? "red" : "black"};
    const p = {general, seat:0, hand:zone === "h" ? [i] : [], storage:zone === "s" ? [i] : [],
      equipment:zone === "e" ? {[card.effect.slot]:i} : {},
      hasCards: (areas, test) => areas.includes(zone) &&
        (typeof test === "string" ? test === material.name : !test || test.color === material.color)};
    for (const own of [true,false]) {
      env._status.currentPhase = own ? p : {};
      const expected = rules.filter(r => r.position.includes(zone) &&
        (!r.viewAsFilter || r.viewAsFilter(p) !== false) &&
        (typeof r.filterCard === "function" ? r.filterCard(material, p) : r.filterCard.name === material.name)
      ).map(r => form[r.viewAs.name]);
      const actual = viewAs(p, i, card, card, own, id === "jijiu").map(r => r.value);
      assert.deepEqual(actual, expected, [id, i, zone, own].join("/"));
      count++;
    }
  }
  return count;
}

async function compare(id, general, {skills, env}) {
  const rule = skills[id];
  assert(rule, "Missing reference " + id);
  switch (id) {
    case "wusheng": case "longdan": case "qixi": case "jijiu":
      return conversions(id, rule, general, env);
    case "paoxiao": {
      let g = position([general.name,"甘宁"], [["杀","火杀","雷杀"]]);
      for (const name of ["杀","火杀","雷杀"]) {
        assert.equal(rule.mod.cardUsable({name:face(name)}), Infinity);
        assert(!legalActions(g).some(a => a.type === "play" && a.target === 2));
        g = play(g,name,1);
      }
      assert.equal(g.turn.attacks,3);
      assert.equal(g.players[1].hp,1);
      return 3;
    }
    case "kongcheng": {
      for (const card of pack) for (const hand of [0,1]) {
        const name = face(card.name);
        const expected = rule.mod.targetEnabled({name}, {}, {hasCards:z => z === "h" && hand > 0}) === false;
        const shape = name === "sha" ? "attack" : name === "juedou" ? "challenge" : "other";
        assert.equal(prohibits(general.skills,card.name,shape,hand),expected,card.name + "/" + hand);
      }
      return pack.length * 2;
    }
    case "guanxing": {
      assert.equal(rule.trigger.player,"phaseZhunbeiBegin");
      let requested;
      const player = {hasSkill: () => false, chooseToGuanxing(n) {
        requested = n;
        return {set: () => ({forResult: async () => ({bool:true, moved:[[1]]})})};
      }};
      await rule.content({}, {}, player);
      let g = pick(opening(general.name));
      assert.equal(g.resolving.length, requested);
      const [bottom, first, second] = g.resolving;
      g = pick(g,1);
      while (g.resolving.length) g = pick(g);
      assert.equal(g.drawPile[0],bottom);
      assert.deepEqual(g.players[0].hand.slice(-2),[first,second]);
      for (let n=2;n<=5;n++) {
        // Preserve a live rebel and an unbroken turn order while reducing
        // the number of living players, independently of array length.
        const table=position(["张飞",general.name]);
        const enemy=table.players.find(p=>p.role==="反贼");
        [table.players[1].role,enemy.role]=[enemy.role,table.players[1].role];
        for (const p of table.players.slice(n)) {p.life="dead";p.hp=0;}
        env.game.countPlayer=()=>n;
        await rule.content({}, {}, player);
        assert.equal(pick(move(table,"end")).resolving.length,requested);
      }
      env.game.countPlayer=()=>5;
      return 7;
    }
    case "tuxi": {
      assert.equal(rule.trigger.player, "phaseDrawBegin1");
      assert(rule.filter({numFixed:false},{}));
      let targets;
      const actor = {chooseTarget(options) {
        targets = options;
        return {set:() => ({forResult:async () => ({bool:false})})};
      }};
      await rule.cost({skill:id},{},actor);
      const g = opening(general.name);
      const others = g.players.slice(1).filter(p => targets.filterTarget({},actor,{hasCards:z => z === "h" && p.hand.length > 0}));
      assert(!targets.filterTarget({},actor,actor));
      assert(!targets.filterTarget({},actor,{hasCards:() => false}));
      const [lo,hi] = targets.selectTarget, combinations = [];
      for (let mask = 0; mask < (1 << others.length); mask++) {
        const subset = others.filter((_,i) => mask & (1 << i));
        if (subset.length >= lo && subset.length <= hi) combinations.push(subset);
      }
      const menu = choices(g);
      assert.equal(menu.length,combinations.length + 1);
      for (const selected of combinations) {
        const i = menu.findIndex(o => o.label === selected.map(p => p.general.name).join("、"));
        assert(i >= 0);
        let gained, draws = 2;
        await rule.content({targets:selected}, {changeToZero() { draws = 0; }},
          {gainMultiple: async xs => { gained = xs; }});
        const n = pick(g,i);
        assert.equal(g.drawPile.length - n.drawPile.length, draws);
        assert.equal(n.players[0].hand.length - g.players[0].hand.length, gained.length);
        for (const p of others) assert.equal(p.hand.length - n.players[p.seat].hand.length, +gained.includes(p));
      }
      assert.equal(g.drawPile.length - pick(g,menu.length-1).drawPile.length, 2);
      // Vary every opponent's eligibility, including the empty set.
      const seats=[0,2,3,4];
      for (let mask=0;mask<16;mask++) {
        const hands=Array.from({length:5},()=>[]);
        for (const [bit,seat] of seats.entries()) if(mask&(1<<bit))hands[seat].push("闪");
        const table=position(["张飞",general.name],hands);
        const window=move(table,"end");
        const eligible=seats.filter(s=>targets.filterTarget({},actor,{hasCards:z=>z==="h"&&!!hands[s].length}));
        if (!eligible.length) {
          assert.equal(window.prompt.kind,"play");
          assert.equal(window.players[1].hand.length,2);
          continue;
        }
        const options=choices(window);
        const expected=eligible.flatMap((s,i)=>[ [s], ...eligible.slice(i+1).map(t=>[s,t]) ]);
        assert.equal(options.length,expected.length+1);
        for (const ids of expected) {
          const labels=ids.map(i=>table.players[i].general.name).sort().join("/");
          assert(options.some(o=>o.label.split("、").sort().join("/")===labels),labels);
        }
      }
      return combinations.length+17;
    }
    case "keji": {
      assert.equal(rule.trigger.player,"phaseDiscardBefore");
      let count = 0;
      for (const skipped of [false,true]) for (const kind of ["respond","useCard"])
        for (const phase of [false,true]) for (const name of ["sha","shan","juedou"]) {
          if (skipped && phase) continue;
          const getHistory = key => key === "skipped" ? (skipped ? ["phaseUse"] : []) :
            key === kind ? [{card:{name}, isPhaseUsing: () => phase}] : [];
          const flags = phase && name === "sha" ? ["usedAttack"] : [];
          assert.equal(!!skipPhase(general.skills,flags,"discard"),rule.filter({}, {getHistory}));
          count++;
        }
      return count;
    }
    case "kurou": {
      assert.equal(rule.enable,"phaseUse");
      const steps = [];
      await rule.content({},{},{loseHp:n => steps.push(["loss", n]),draw:n => steps.push(["draw",n])});
      assert.deepEqual(steps,[["loss",1],["draw",2]]);
      let g = opening(general.name);
      for (let i = 0; i < 2; i++) {
        const p = g.players[0];
        g = pick(activate(g,general.skills[0]));
        assert.equal(p.hp - g.players[0].hp,steps[0][1]);
        assert.equal(g.players[0].hand.length - p.hand.length,steps[1][1]);
      }
      return 2;
    }
    case "qingnang": {
      assert.equal(rule.enable,"phaseUse");
      assert.equal(rule.usable,1);
      const g = position([general.name,"张飞"],[["杀"]]);
      for (const p of [g.players[0],g.players[1]]) p.hp--;
      const skill = general.skills.find(k => k === "青囊");
      const q = pick(activate(g,skill));
      const expected = g.players.filter(p => rule.filterTarget({},g.players[0],p));
      assert.deepEqual(choices(q).filter(o => o.target != null).map(o => o.target),expected.map(p => p.seat));
      for (const p of expected) {
        let hp = p.hp;
        await rule.content({target:{recover:async () => {hp++;}}});
        const next = pick(pick(q,choices(q).findIndex(o => o.target === p.seat)));
        assert.equal(next.players[p.seat].hp,hp);
        assert.equal(next.players[0].hand.length,0);
      }
      return g.players.length;
    }
    case "wushuang": {
      assert.deepEqual([...rule.group],["wushuang1","wushuang2"]);
      const player = {playerid:"a"}, target = {playerid:"b"};
      const parent = {customArgs:{}, directHit:[]};
      const e = {player,target,card:{name:"sha"},getParent:() => parent};
      assert(skills.wushuang1.filter(e,player));
      await skills.wushuang1.content({}, e, player);
      assert.equal(responseCount(general.skills,"evade"),parent.customArgs.b.shanRequired);
      e.card.name = "juedou";
      for (const owner of [player, target]) {
        assert(skills.wushuang2.filter(e,owner));
        await skills.wushuang2.content({}, e, owner);
        const other = owner === player ? "b" : "a";
        assert.equal(responseCount(general.skills,"duel"),parent.customArgs.b.shaReq[other]);
      }
      return 3;
    }
    default: throw Error("No executable behavior comparison for " + id);
  }
}

export async function verifyNoname(root) {
  const active = checkRoster().filter(r => r.active);
  const ref = await upstream(root), core = await verifyCore(root,ref.skills);
  let checked = 0, inputs = 0;
  for (const {key, character, ids, order} of active) {
    const {general} = productHero(key), other = ref.people[character];
    assert(other, "Unknown Noname character " + character);
    assert.equal(general.name,ref.names[character],key);
    assert.deepEqual([general.faction,general.gender,general.hp],
      [factions[other.group],other.sex === "male" ? "男" : "女",other.hp],key);
    assert.deepEqual(ids, [...other.skills],key);
    assert.deepEqual(displaySkills(general),order,key);
    assert.deepEqual(order,ids.map(id => ref.names[id]),key + " printed skills");
    for (const id of ids) {
      inputs += await compare(id,general,ref);
      checked++;
    }
  }
  return {referenceRevision,versions:active.length,skills:checked,inputs,core};
}

if (import.meta.main) console.log("NONAME", JSON.stringify(await verifyNoname(process.argv[2])));
