import {expect,test} from "nsh/test";
import {productHero,productHeroes,productHeroCounts} from "../standard/product-heroes.ts";
import {pilotKeys} from "../standard/hero-pilot.ts";
import {automatic,load,loadAsync,serialize,startChosenProductTable,startProductTable} from "../ui/session.ts";
import {skills,skillTitle} from "../ui/labels.ts";
import {benxiFlag} from "../engine/abilities/h110-cohort-binding.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {submit} from "../engine/match.ts";

test("the product exposes 25 base and all 54 cumulative qualified versions",()=>{
  expect(productHeroCounts).toEqual({base:25,extended:54,total:79});
  expect(new Set(productHeroes.map(h=>h.versionKey)).size).toBe(79);
  expect(productHeroes.filter(h=>h.extended).map(h=>h.versionKey)).toEqual(pilotKeys);
  expect(()=>productHero("msgs-3120-classic-alt")).toThrow();
  for(const hero of productHeroes) for(const skill of hero.general.skills){
    expect(skillTitle(skill).includes("/sk-")).toBe(false);
    expect(typeof skills[skill]).toBe("string");
    expect(skills[skill].trim().length>0).toBe(true);
  }
  const random=startProductTable(1);
  expect(random.state.scenario.id).toBe("identity-1-5-1");
  expect(random.state.scenario.identity!.generals).toHaveLength(25);
});

for(const hero of productHeroes){
  test("product selection and cold save restore · "+hero.general.name+" · "+hero.versionKey,()=>{
    const match=startChosenProductTable(hero.versionKey,1),state=match.state;
    expect(state.draft).toBeNull();
    expect(state.players).toHaveLength(5);
    expect(state.players[0].general).toEqual(hero.general);
    expect(state.players.slice(1).every(p=>p.general?.versionKey===undefined)).toBe(true);
    expect(["主公","忠臣","反贼","内奸"].map(role=>state.players.filter(p=>p.role===role).length))
      .toEqual([1,1,2,1]);
    expect(state.scenario.identity!.generals).toHaveLength(hero.extended?26:25);
    const text=serialize(match);
    expect(serialize(load(text))).toBe(text);
  });
  if(hero.extended) test("product human hero and ordinary AI finish · "+hero.general.name,async()=>{
    let match=startChosenProductTable(hero.versionKey,1);
    while(match.state.prompt && match.moves.length<2500){
      match=automatic(match);
      if(match.moves.length%32===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    expect(match.state.result).not.toBeNull();
    const text=serialize(match);
    expect(serialize(await loadAsync(text))).toBe(text);
  },15000);
}

test("Wu Yi keeps a judgment counterspell in the turn-wide Benxi count",async()=>{
  let match=startChosenProductTable("msgs-3345-classic",1);
  while(match.moves.length<480){
    match=automatic(match);
    if(match.moves.length%32===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  expect(match.state.turn.phase).toBe("judge");
  expect(match.state.prompt).toMatchObject({kind:"counter",actor:0});
  const action=chooseBotAction(perspective(match.state,0));
  expect(action).toMatchObject({type:"respond",card:109});
  const after=submit(match,action);
  expect(after.state.turn.number).toBe(match.state.turn.number);
  expect(after.state.turn.phase).toBe("play");
  expect(after.state.turn.flags.filter(f=>f===benxiFlag)).toHaveLength(1);
  expect(serialize(await loadAsync(serialize(after)))).toBe(serialize(after));
});
