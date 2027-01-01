// Use the same selection entry as the application. Never fabricate a
// draft, exchange someone else's choice, or reduce the size of the pool.
import assert from "node:assert/strict";
import {poolKeys} from "../../content/identity-pool.ts";
import {startChosenProductTable} from "../../standard/product-table.ts";

// Ordinary draft, without a private roster or a hand-edited starting deck.
export function classicTable() {
  return startChosenProductTable("msgs-228-classic",602);
}

// These are ordinary player choices by revision, including the real
// five-seat draft. All unlisted commands use the regular bot policy.
// Resume immediately before the boundary and play through the result.
export function* timingGames() {
  const classic=classicTable();
  yield {
    id:"classic",scenario:classic.state.scenario,seed:classic.state.seed,draft:classic.moves,coldAt:49,
    checkTiming(g,a,next) {
      assert.deepEqual(g.players.map(p=>p.general.name),["关羽","赵云","吕布","华佗","甘宁"]);
      const p=g.players[3],saved=next.players[3];
      assert.equal(g.prompt.kind,"rescue");
      assert.deepEqual([a.type,a.actor,a.card,a.as],["respond",3,p.equipment.defensive,"桃"]);
      assert.deepEqual([p.hp,p.hand.length,saved.hp,saved.life],[0,0,1,"alive"]);
      assert.equal(saved.equipment.defensive,undefined);
      assert.equal(saved.equipment.offensive,p.equipment.offensive);
      assert(next.events.some(e=>e.seq>g.sequence && e.type==="play" && e.actor===3 && e.convertedBy?.includes("急救")));
    },
  };
  const cartSeed=699, cart=startChosenProductTable("msgs-351-classic",cartSeed);
  yield {
    id:"treasure",scenario:cart.state.scenario,seed:cartSeed,draft:cart.moves,coldAt:13,
    // Store a Slash and transfer to seat one, steal back, equip, then
    // store again without transferring. Reload before the second use.
    choices:{5:8,6:9,7:0,8:1,9:0,10:0,11:1,12:5,13:5,14:0,15:0,16:0},
    checkTiming(g,a,next) {
      const [owner,other]=g.players, key="木牛流马";
      assert.equal(owner.general.name,"张飞");
      assert.equal(other.general.name,"诸葛亮");
      assert.equal(g.scenario.cards[owner.equipment.treasure].name,key);
      assert.deepEqual(g.discardPile.map(id=>g.scenario.cards[id].name),["杀","顺手牵羊"]);
      assert.deepEqual([owner.storage,other.storage],[[],[]]);
      assert(!g.turn.flags.includes(key));
      assert.equal(a.type,"activate");
      assert.equal(a.name,key);
      assert.equal(next.prompt.title,key);
    },
    controls(history,reject) {
      const key="木牛流马", moves=history.moves;
      assert.deepEqual(moves[9].next.people[1].storage,[moves[9].next.transfers[0].id]);
      assert.deepEqual(moves[16].next.people[0].storage,[moves[16].next.transfers[0].id]);
      assert.equal(moves[9].next.turn,moves[16].next.turn);
      assert.deepEqual(moves[9].next.flags,[]);
      assert.deepEqual(moves[16].next.flags,[key]);
      reject(history,9,"treasure-kept-after-transfer",row=>row.next.flags.push(key),
        /rejected after revision 9,/,/treasure use ledger/);
      reject(history,16,"treasure-refunded-without-loss",row=>row.next.flags=[],
        /rejected after revision 16,/,/treasure use ledger/);
    },
  };
  // The same shuffle deals a red Dodge and the fan to both conversion
  // owners. The defender can evade in one game and takes fire in the other.
  for (const [key,hero] of [["msgs-355-classic","赵云"],["msgs-228-classic","关羽"]]) {
    const seed=4, match=startChosenProductTable(key,seed);
    yield {
      id:"fan-"+key,scenario:match.state.scenario,seed,draft:match.moves,coldAt:6,
      select(view,bot) {
        if (view.revision!==5 && view.revision!==6) return bot;
        const use=view.actions.find(a => a.type==="play" && (view.revision===5 ?
          !a.as && view.scenario.cards[a.card].name==="朱雀羽扇" :
          a.as==="火杀" && a.target===1 && view.scenario.cards[a.card].name==="闪"));
        assert(use,hero+" must be able to convert the Dodge after equipping the fan");
        return use;
      },
      checkTiming(g,a,next) {
        const p=g.players[0], fan=p.equipment.weapon;
        assert.equal(p.general.name,hero);
        assert.equal(g.scenario.cards[fan].name,"朱雀羽扇");
        assert.equal(g.scenario.cards[a.card].name,"闪");
        assert.equal(a.as,"火杀");
        assert.equal(next.players[0].equipment.weapon,fan);
        assert(!next.players[0].hand.includes(a.card));
        assert.equal(next.turn.attacks,1);
        if (next.prompt.kind==="evade") assert.equal(next.prompt.attack.nature,"fire");
        else assert(next.events.some(e=>e.seq>g.sequence && e.type==="damage" &&
          e.actor===1 && e.source===0 && e.amount===1 && e.nature==="fire"));
      },
    };
  }
  const bladeSeed=700, blade=startChosenProductTable("msgs-2078-classic",bladeSeed);
  yield {
    id:"guding",scenario:blade.state.scenario,seed:bladeSeed,draft:blade.moves,coldAt:52,
    choices:{50:1,51:1,52:0},
    checkTiming(g,a,next) {
      const [source,,target]=g.players, cards=g.scenario.cards;
      assert.equal(source.general.name,"吕布");
      assert.equal(cards[source.equipment.weapon].name,"古锭刀");
      assert.equal(target.general.name,"赵云");
      assert.equal(g.prompt.kind,"evade");
      assert.equal(g.prompt.attack.needed,2);
      assert.equal(cards[g.prompt.attack.card].name,"火杀");
      assert.deepEqual(target.hand,[a.card]);
      assert.equal(cards[a.card].name,"杀");
      assert.equal(a.as,"闪");
      assert.deepEqual(next.players[2].hand,[]);
      assert.equal(next.players[2].hp,target.hp-2);
      assert(next.events.some(e=>e.seq>g.sequence && e.type==="damage" &&
        e.actor===2 && e.source===0 && e.amount===2 && e.nature==="fire"));
    },
  };
  const borrowSeed = 1404324761;
  const borrow = startChosenProductTable("msgs-359-classic",borrowSeed);
  yield {
    scenario:borrow.state.scenario,seed:borrowSeed,draft:borrow.moves,coldAt:85,
    choices:{12:0,47:8,50:8,51:8,78:9,80:8,85:0},
    checkTiming(g,a,next) {
      assert.equal(g.players[0].general.name,"诸葛亮");
      assert.equal(g.players[1].general.name,"张辽");
      assert.deepEqual(g.players[0].hand,[a.card]);
      assert.equal(g.scenario.cards[a.card].name,"借刀杀人");
      assert.deepEqual([a.target,...a.extra],[1,0]);
      const weapon=g.players[1].equipment.weapon;
      assert.equal(g.scenario.cards[weapon].name,"贯石斧");
      assert.equal(next.players[1].equipment.weapon,undefined);
      assert.deepEqual(next.players[0].hand,[weapon]);
      assert.equal(next.players[0].hp,g.players[0].hp);
      assert.equal(next.prompt.kind,"play");
    },
  };
  const fireSeed = 2950288811;
  const fire = startChosenProductTable("msgs-351-classic",fireSeed);
  yield {
    scenario:fire.state.scenario,seed:fireSeed,draft:fire.moves,coldAt:100,
    choices:{5:5,8:5,16:5,32:11,40:4,42:4,59:5,60:1,61:1,63:2,82:1,97:4,99:3,100:0},
    checkTiming(g,a,next) {
      assert.equal(g.players[0].general.name,"张飞");
      assert.deepEqual(g.players[0].hand,[a.card]);
      assert.equal(g.scenario.cards[a.card].name,"火攻");
      assert.equal(a.target,0);
      assert.deepEqual(next.players[0].hand,[]);
      assert.equal(next.players[0].hp,g.players[0].hp);
      assert.equal(next.prompt.kind,"play");
    },
  };
}

export function* releaseGames() {
  const roles = new Set(), seats = new Set(), pairs = new Set();
  for (const key of poolKeys) {
    for (const role of ["主公","忠臣","反贼","内奸"]) roles.add(key + "/" + role);
    for (let seat = 0; seat < 5; seat++) seats.add(key + "/" + seat);
    for (const other of poolKeys) if (key < other) pairs.add(key + "/" + other);
  }
  for (let seed = 1; seed <= 512; seed++) {
    const key = poolKeys[(seed - 1) % poolKeys.length];
    const {state, moves} = startChosenProductTable(key,seed);
    assert.equal(moves.length,5);
    assert.equal(state.players[0].general.versionKey,key);
    const before = roles.size + seats.size + pairs.size;
    roles.delete(key + "/" + state.players[0].role);
    for (const p of state.players) {
      const hero = p.general.versionKey;
      assert(poolKeys.includes(hero));
      seats.delete(hero + "/" + p.seat);
      for (const q of state.players) pairs.delete(hero + "/" + q.general.versionKey);
    }
    if (before === roles.size + seats.size + pairs.size) continue;
    yield {seed, scenario:state.scenario, draft:moves};
    if (!roles.size && !seats.size && !pairs.size) return;
  }
  assert.fail("Missing released games " + [...roles,...seats,...pairs].join(", "));
}
