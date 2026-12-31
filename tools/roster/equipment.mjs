import assert from "node:assert/strict";
import {legalActions} from "../../engine/rules.ts";
import {authorize, command, project} from "../../engine/kernel.ts";
import {productHeroes} from "../../standard/product-heroes.ts";
import {activate, move, pick, play, position, respond, take} from "./positions.mjs";

// Use the upstream skill's input filter to declare a normal Slash, then
// apply the weapon to that declaration. The printed material never changes.
export async function fanChoices(extra, skills, {game,get}) {
  const fan=extra.skill.zhuque_skill;
  assert.equal(fan.trigger.player,"useCard1");
  assert(!fan.forced);
  game.hasNature=card=>!!card.nature;
  game.setNature=(card,nature)=>{card.nature=nature;};
  get.itemtype=()=>"vcard";
  get.color=c=>c.color;
  get.zhu=()=>null;
  for (const [name,nature] of [["sha",null],["sha","thunder"],["sha","fire"],["shan",null]]) {
    const card={name,nature};
    if (fan.filter({card},{})) await fan.content({},{card},{});
    assert.equal(card.nature,name==="sha" && !nature?"fire":nature);
  }
  let checked=0, fire=0;
  const owners=[["张飞",null],["关羽",skills.wusheng],["赵云",skills.longdan.subSkill.sha]];
  for (const [name,rule] of owners) for (const tool of ["朱雀羽扇","青釭剑"])
    for (const window of ["出牌","借刀杀人","决斗","南蛮入侵"]) {
      const own=window==="出牌", actor=own?0:1, using=own||window==="借刀杀人";
      const hand=["杀","闪","火杀","雷杀","桃"];
      let g=position(own?[name,"黄盖","甘宁"]:["甘宁",name,"黄盖"],own?[hand]:[[window],hand]);
      const weapon=g.players[actor].equipment.weapon=take(g,tool);
      g.players[actor].equipment.offensive=take(g,"赤兔");
      if (window==="借刀杀人") g=move(g,"play",a=>a.target===1 && a.extra?.[0]===2);
      else if (!own) g=play(g,window,window==="决斗"?1:null);
      assert.equal(g.prompt.actor,actor);
      const p=g.players[actor], actions=legalActions(g).filter(a=>own ?
        a.type==="play" && a.target===1 : a.type==="respond");
      const frame=project(g);
      for (const id of [...p.hand,...Object.values(p.equipment)]) {
        const card=g.scenario.cards[id], zone=p.hand.includes(id)?"h":"e";
        const input={name:card.name==="闪"?"shan":"other",
          color:["♥","♦"].includes(card.suit)?"red":"black"};
        const convert=rule && rule.position.includes(zone) &&
          (typeof rule.filterCard==="function"?rule.filterCard(input,p):rule.filterCard.name===input.name);
        const declared=convert?rule.viewAs.name:card.name==="杀"?"sha":"other";
        // A printed Fire Slash already has a direct command.
        const expected=using && tool==="朱雀羽扇" && id!==weapon && card.name!=="火杀" &&
          !!fan.filter({card:{name:declared}},p);
        const found=actions.filter(a=>a.card===id && a.as==="火杀");
        assert.equal(found.length,Number(expected),[name,tool,window,card.name].join("/"));
        for (const a of found) authorize(frame,command(a));
        checked++;
        fire+=found.length;
      }
    }
  assert(fire>0 && checked>fire);
  return checked;
}

// Model only the hand left at the moment of damage. In particular, do not
// derive the upstream input from the engine's resulting hand or damage.
export async function gudingDamage(extra) {
  const blade=extra.skill.guding_skill, lion=extra.skill.baiyin_skill;
  assert.equal(blade.trigger.source,"damageBegin1");
  assert.equal(lion.trigger.player,"damageBegin4");
  assert(blade.forced && lion.forced);
  async function damage(num,name,hand,parent,armor) {
    const player={hasCards:zone=>zone==="h" && hand>0,hasSkillTag:()=>false};
    const event={num,card:{name},player,parent:{name:parent}};
    if (blade.filter(event)) await blade.content({},event,{});
    if (armor && lion.filter(event,player)) await lion.content({},event,player);
    return event.num;
  }
  let checked=0;
  for (const face of ["杀","火杀","雷杀"]) for (const material of ["闪","杀","火杀","雷杀"])
    for (const spare of [false,true]) for (const armor of [false,true]) {
      const hero=material==="闪"?"黄盖":"赵云";
      const g=position(["吕布",hero,"张飞"],[[face],spare?[material,"桃"]:[material]]);
      g.players[0].equipment.weapon=take(g,"古锭刀");
      if (armor) g.players[1].equipment.armor=take(g,"白银狮子");
      g.players[1].linked=g.players[2].linked=true;
      const next=respond(play(g,face,1),"闪");
      assert.equal(next.players[1].hand.length,Number(spare));
      const direct=await damage(1,"sha",Number(spare),"sha",armor);
      const chain=face==="杀"?0:await damage(direct,"sha",0,"_lianhuan",false);
      assert.equal(g.players[1].hp-next.players[1].hp,direct);
      assert.equal(g.players[2].hp-next.players[2].hp,chain);
      checked++;
    }
  for (const [face,name] of [["决斗","juedou"],["万箭齐发","wanjian"]]) {
    const g=position(["吕布","黄盖"],[[face]]);
    g.players[0].equipment.weapon=take(g,"古锭刀");
    const next=play(g,face,face==="决斗"?1:null);
    assert.equal(g.players[1].hp-next.players[1].hp,await damage(1,name,0,name,false));
    checked++;
  }
  return checked;
}

// Compare the physical equipment's use limit before storage, while
// retained, and after the same card leaves and returns in one phase.
export async function treasureLimit(extra, {game,ui}) {
  const skill=extra.skill.muniu_skill;
  assert.equal(skill.enable,"phaseUse");
  const key="木牛流马";
  ui.special={}; ui.discardPile={}; game.log=()=>{};
  let checked=0;
  for (const hero of productHeroes) for (let target=0;target<5;target++) {
    let g=position([hero.general.name],[["杀","顺手牵羊","闪"]]);
    const owner=g.players[0], id=owner.equipment.treasure=take(g,key);
    owner.equipment.offensive=take(g,"赤兔");
    const cart={name:"muniu",storage:{used:0},storages:[]};
    const lost=[];
    const player={
      countCards:()=>g.players[0].hand.length,
      getVCards:(_,filter)=>filter(cart)?[cart]:[],
      countVCards:()=>0, unmarkSkill(){}, $throw(){}, popup(){},
      lose(cards,zone){lost.push([cards.slice(),zone]);},
    };
    function compare() {
      const event={player,set(k,v){this[k]=v;}};
      skill.onChooseToUse(event);
      const actual=legalActions(g).some(a=>a.type==="activate" && a.name===key);
      assert.equal(actual,Boolean(skill.filter(event,player)));
      checked++;
    }
    compare();
    const stored=owner.hand[0];
    g=pick(pick(pick(activate(g,key)),target));
    cart.storages.push(stored);
    cart.storage.used++;
    assert.equal(g.players[target].equipment.treasure,id);
    assert.deepEqual(g.players[target].storage,cart.storages);
    if(target) {
      const leave=type=>extra.card.muniu.onLose({
        card:cart,getParent:n=>n===3?null:{type},
      },null,player);
      await leave("equip");
      assert.equal(lost[0][1],ui.special);
      assert.deepEqual(lost[0][0],g.players[target].storage);
      assert.equal(cart.storage.used,0);
      const taken=pick(play(g,"顺手牵羊",target));
      await leave("gain");
      assert.equal(lost[1][1],ui.discardPile);
      assert.deepEqual(lost[1][0],[stored]);
      assert(taken.discardPile.includes(stored));
      assert.deepEqual(taken.players[target].storage,[]);
      g=play(taken,key,null);
      assert.equal(g.players[0].equipment.treasure,id);
      assert.deepEqual(g.players[0].storage,cart.storages);
    }
    compare();
  }
  return checked;
}
