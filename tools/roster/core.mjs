import assert from "node:assert/strict";
import {matches} from "../../engine/cards.ts";
import {initialHp, roleCode} from "../../engine/codes.ts";
import {offerSize} from "../../engine/draft.ts";
import {legalActions} from "../../engine/rules.ts";
import {rule} from "../../engine/vm.ts";
import {productCards, productLayout} from "../../standard/product-table.ts";
import {play, position} from "./positions.mjs";
import {reference} from "./reference.mjs";
import {cardActions} from "./card-actions.mjs";
import {fanChoices,gudingDamage,treasureLimit} from "./equipment.mjs";

const roles = ["zhu","zhong","fan","nei"];
const suits = {spade:"♠",heart:"♥",club:"♣",diamond:"♦"};
const slots = {equip1:"weapon",equip2:"armor",equip3:"defensive",equip4:"offensive",equip5:"treasure"};
const types = {basic:"基本",trick:"锦囊",delay:"延时",equip:"装备"};

function table(config, mode, {game,get}) {
  assert.deepEqual(config.cards,["standard","extra"]);
  const setup = config.mode_config.identity;
  const seats = productLayout.identity.roles;
  assert.deepEqual(seats.map(r => roles[roleCode[r]]), setup.identity[seats.length-2]);
  for (const role of seats) {
    const code = roleCode[role];
    assert.equal(offerSize(code,10),setup.choice[roles[code]]);
    for (const base of [3,4]) assert.equal(initialHp(base,role,seats.length),base+Number(code===0));
  }
  let outcomes = 0, rewards = 0;
  for (let mask=1;mask < (1<<seats.length);mask++) {
    const players = seats.map((role,i) => ({
      identity:roles[roleCode[role]],isAlive:() => !!(mask&(1<<i)),
      classList:{contains:name => name==="dead" && !(mask&(1<<i))},
    }));
    game.players = players.filter(p => p.isAlive());
    game.zhu = players[0];
    get.population = identity => game.players.filter(p => p.identity===identity).length;
    const result = rule("outcome",+game.zhu.isAlive(),game.players.length,get.population("fan"),get.population("nei"));
    for (const [i,p] of players.entries()) {
      let winner;
      game.me = p;
      game.over = won => {winner=won;};
      mode.game.checkResult();
      assert.equal(result ? rule("winner",result,roleCode[seats[i]],p.isAlive()?0:2)===1 : undefined,
        winner,"winning seats "+mask+"/"+i);
      outcomes++;
    }
  }
  // dieAfter2 applies only if a decisive death hasn't already ended play.
  for (const [victim,identity] of roles.entries()) for (let killer=0;killer<=roles.length;killer++) {
    let award = 0;
    const source = killer===4 ? null : {identity:roles[killer], isZhu:killer===0,
      draw(n){assert.equal(n,3);award=1;},
      getCards(zone){assert.equal(zone,"he");return [1,2];},
      modedDiscard(cards){assert.deepEqual(cards,[1,2]);award=2;},
    };
    mode.element.player.dieAfter2.call({identity},source);
    assert.equal(rule("reward",0,killer,victim),award,"death reward "+identity+"/"+killer);
    rewards++;
  }
  return {outcomes,rewards};
}

function deck(packs) {
  const labels = Object.assign({},...packs.map(p => p.translate));
  const definitions = Object.assign({},...packs.map(p => p.card));
  const cards = productCards.slice();
  let equipment = 0, judgments = 0;
  const seen = new Set(), byName = new Map();
  for (const [suit,rank,key,nature] of packs.flatMap(p => p.list)) {
    const name = (nature==="fire"?"火":nature==="thunder"?"雷":"") + labels[key];
    const index = cards.findIndex(c => c.suit===suits[suit] && c.rank===rank && c.name===name);
    assert(index>=0, "Missing card "+[suit,rank,name].join("/"));
    const [card] = cards.splice(index,1);
    const def = definitions[key];
    assert.equal(card.family,types[def.type],name);
    if (key==="sha") assert.equal(card.effect.nature,nature ?? "normal");
    if (def.range?.global) assert.equal(card.effect.distance,def.range.global);
    if (def.type==="equip") {
      assert.equal(card.effect.slot,slots[def.subtype],name);
      if (def.subtype==="equip1") assert.equal(card.effect.value,1-(def.distance?.attackFrom ?? 0),name);
      if (def.subtype==="equip3") assert.equal(card.effect.value,def.distance.globalTo,name);
      if (def.subtype==="equip4") assert.equal(card.effect.value,-def.distance.globalFrom,name);
      equipment++;
    }
    if (def.type==="delay" && !seen.has(key)) {
      for (const [color,symbol] of Object.entries(suits)) for (let n=1;n<=13;n++) {
        assert.equal(matches({suit:symbol,rank:n},card.effect.when),def.judge({suit:color,number:n})<0,
          [name,color,n].join("/"));
        judgments++;
      }
    }
    seen.add(key);
    byName.set(name,def);
  }
  assert.deepEqual(cards,[]);
  return {cards:productCards.length,faces:byName.size,equipment,judgments,byName};
}

// No external modifiers, zones other than hands, or skills that change
// targeting. Exclude transformed declarations and test both self and others.
const singles=["杀","火杀","雷杀","决斗","火攻","过河拆桥","顺手牵羊","乐不思蜀","兵粮寸断","闪电","桃","酒"];

function targeting(byName) {
  let targets=0;
  const names=["张飞","甘宁","黄盖","吕蒙","华佗"];
  for (const card of singles) {
    const ref=byName.get(card);
    for (const extra of [false,true]) for(const wounded of [false,true]) {
      const hands=Array.from({length:5},(_,i)=>extra||i%2===1?["闪"]:[]);
      hands[0].unshift(card);
      const g=position(names,hands);
      if(wounded)g.players[0].hp--;
      const available=legalActions(g).filter(a=>a.type==="play" && a.card===g.players[0].hand[0] && !a.as);
      const players=g.players.map(p=>({
        hasCard:(fn,z)=>z.includes("h") && p.hand.some(fn),
        hasCards:z=>z.includes("h") && !!p.hand.length,
        isDamaged:()=>p.hp<p.maxHp,
      }));
      for (const [seat,p] of players.entries()) {
        const gap=Math.min(seat,5-seat);
        const distance=ref.type==="basic" && ref.usable===1 && card!=="酒" ? 1 : ref.range?.global;
        const expected=!!ref.filterTarget({},players[0],p) && (distance===undefined||gap<=distance);
        assert.equal(available.some(a=>(a.target??0)===seat),expected,[card,extra,wounded,seat].join("/"));
        targets++;
      }
    }
  }
  const last=play(position(names,[["火攻"]]),"火攻",0);
  assert.equal(last.players[0].hand.length,0);
  assert.equal(last.players[0].hp,last.players[0].maxHp);
  assert.equal(last.prompt.kind,"play");
  return targets;
}

export async function verifyCore(root, skills) {
  const env={lib:{filter:{judge:()=>true,canBeGained:()=>true,canBeDiscarded:()=>true}},
    game:{showIdentity(){}},ui:{},get:{mode:()=>"identity",poptip:()=>"",translation:()=>"",
      suit:c=>c.suit,number:c=>c.number,is:{single:()=>false}},ai:{},_status:{},html:String.raw};
  const [config,mode,standard,extra]=await Promise.all(
    ["game/config.json","mode/identity.js","card/standard.js","card/extra.js"].map(p=>reference(p,root,env)));
  const summary=table(config,mode,env);
  const {byName,...physical}=deck([standard,extra]);
  skills ??= await reference("character/standard/skill.js",root,env);
  return {...summary,...physical,targets:targeting(byName),...await cardActions(byName,skills.kongcheng,env,singles),
    fanChoices:await fanChoices(extra,skills,env),gudingDamage:await gudingDamage(extra),
    treasureLimit:await treasureLimit(extra,env)};
}

if (import.meta.main) console.log("CORE",JSON.stringify(await verifyCore(process.argv[2])));
