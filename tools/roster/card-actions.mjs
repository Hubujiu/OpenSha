// Exercise all printed faces through public commands. These positions omit
// counterspells and equipment modifiers unless the case introduces them.
import assert from "node:assert/strict";
import {legalActions} from "../../engine/rules.ts";
import {choices, move, pick, position, take} from "./positions.mjs";

const names = ["张飞","甘宁","黄盖","关羽","吕蒙"];
const plays = g => legalActions(g).filter(a => a.type === "play" && !a.as && a.card === g.players[0].hand[0]);
const recipients = (g, seq, type) => g.events.filter(e => e.seq > seq && e.type === type).map(e => e.actor);

function automaticTargets(byName) {
  let checked = 0;
  for (const [name,event] of [["无中生有","draw"],["五谷丰登","pick"],["桃园结义","heal"],
    ["南蛮入侵","damage"],["万箭齐发","damage"]]) {
    const spec = byName.get(name);
    assert.equal(spec.selectTarget,-1);
    for (const mask of name === "桃园结义" ? Array.from({length:32},(_,i)=>i) : [0]) {
      const g = position(names,[[name]]);
      const seats = g.players.map(p => {
        if (mask & (1<<p.seat)) p.hp--;
        return {seat:p.seat,isHealthy:()=>p.hp === p.maxHp};
      });
      const expected = seats.filter(p => (spec.filterTarget === true || spec.filterTarget({},seats[0],p)) &&
        !spec.ignoreTarget?.({},seats[0],p)).map(p=>p.seat);
      assert.deepEqual(plays(g).map(a=>a.target),[null]);
      let next = move(g,"play");
      if (event === "pick") {
        for (const [i,seat] of expected.entries()) {
          assert.equal(next.prompt.actor,seat);
          assert.equal(choices(next).length,expected.length-i);
          next = pick(next);
          assert.equal(next.players[seat].hand.length,1);
        }
      } else {
        assert.deepEqual(recipients(next,g.sequence,event),expected,name+"/"+mask);
        for (const i of expected) {
          if (event==="draw") assert.equal(next.players[i].hand.length,2);
          else assert.equal(next.players[i].hp-g.players[i].hp,event==="heal"?1:-1);
        }
      }
      assert.equal(next.prompt.kind,"play");
      checked+=seats.length;
    }
  }
  return checked;
}

async function chains(spec) {
  const g = position(names,[["铁索连环"]]);
  assert.equal(spec.filterTarget,true);
  const [least,most] = spec.selectTarget;
  const expected = [];
  for (let mask=1;mask<1<<g.players.length;mask++) {
    const seats = g.players.filter(p => mask&(1<<p.seat)).map(p => p.seat);
    if (seats.length>=least && seats.length<=most) expected.push(seats.join("/"));
  }
  const targets = a => [a.target,...a.extra??[]];
  assert.deepEqual(plays(g).map(a=>targets(a).join("/")).sort(),expected.sort());
  for (const linked of [true,false]) {
    for (const p of g.players) p.linked=linked;
    for (const a of plays(g)) {
      const result = g.players.map(p=>p.linked);
      for (const i of targets(a)) await spec.content({target:{link(){result[i]=!result[i];}}});
      const next = move(g,"play",b=>targets(b).join("/")===targets(a).join("/"));
      assert.deepEqual(next.players.map(p=>p.linked),result);
    }
  }
  assert.equal(legalActions(g).some(a=>a.type==="recast"),spec.recastable);
  const recast=move(g,"recast");
  assert.equal(recast.players[0].hand.length,1);
  assert.equal(recast.players[0].hand[0],g.drawPile.at(-1));
  return expected.length*2+1;
}

async function borrowed(byName, kongcheng, {game,lib}) {
  const spec=byName.get("借刀杀人");
  let checked=0;
  // Only one weapon, no mounts. Vary the wielder, the added target,
  // the card remaining after payment and the position of 空城.
  for (const holder of [1,2,3,4]) for (const weapon of [null,"诸葛连弩","青釭剑","麒麟弓"])
    for (const spare of [false,true]) for (const emptyFort of [0,2]) {
      const heroes = names.slice();
      heroes[emptyFort]="诸葛亮";
      const g=position(heroes,[spare?["借刀杀人","闪"]:["借刀杀人"]]);
      if (weapon) g.players[holder].equipment.weapon=take(g,weapon);
      const range=weapon ? 1-(byName.get(weapon).distance?.attackFrom??0) : 1;
      const seats=g.players.map(p=>({
        seat:p.seat,
        hasCards:zone=>zone==="h" && !!p.hand.length,
        getEquips:key=>key===1 && p.equipment.weapon!=null ? [p.equipment.weapon] : [],
        inRange(t){const d=Math.abs(t.seat-p.seat);return d>0 && Math.min(d,5-d)<=range;},
      }));
      game.hasPlayer=fn=>seats.some(fn);
      lib.filter.targetEnabled=(card,p,t)=>t.seat!==emptyFort || kongcheng.mod.targetEnabled(card,p,t)!==false;
      const expected=[];
      for (const p of seats) if (spec.filterTarget({},seats[0],p)) {
        for (const q of seats) if (spec.filterAddedTarget({},seats[0],q,p)) expected.push(p.seat+"/"+q.seat);
      }
      const actual=plays(g).map(a=>a.target+"/"+a.extra[0]);
      assert.deepEqual(actual.sort(),expected.sort(),[holder,weapon,spare,emptyFort].join("/"));
      checked++;
    }
  const gained=[];
  lib.config={skip_shan:true};
  const target={hasSha:()=>false,getGainableCards:()=>[1]};
  await spec.content({target,addedTarget:{}},{},{gain:cards=>gained.push(...cards)});
  const g=position(names,[["借刀杀人"]]);
  const id=g.players[1].equipment.weapon=take(g,"诸葛连弩");
  const next=move(g,"play",a=>a.target===1 && a.extra[0]===0);
  assert.deepEqual(next.players[0].hand,gained.map(()=>id));
  assert.equal(next.players[1].equipment.weapon,undefined);
  return checked+1;
}

export async function cardActions(byName, kongcheng, env, singles) {
  const tested = new Set([...singles,"闪","无懈可击","铁索连环","借刀杀人","无中生有","桃园结义","五谷丰登","南蛮入侵","万箭齐发"]);
  let equipped=0;
  for (const [name,spec] of byName) {
    if (spec.type==="equip") {
      const g=position(names,[[name]]);
      assert.deepEqual(plays(g).map(a=>a.target),[null]);
      const next=move(g,"play");
      assert.deepEqual(Object.values(next.players[0].equipment),g.players[0].hand);
      tested.add(name);
      equipped++;
    } else if (name==="闪" || name==="无懈可击") {
      assert(!spec.enable);
      assert.deepEqual(plays(position(names,[[name]])),[]);
    }
  }
  assert.deepEqual(tested,new Set(byName.keys()),"Missing card action checks");
  return {testedFaces:tested.size,equipped,automaticTargets:automaticTargets(byName),
    chainChoices:await chains(byName.get("铁索连环")),borrowChoices:await borrowed(byName,kongcheng,env)};
}
