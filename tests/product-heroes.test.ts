import {expect,test} from "nsh/test";
import {yieldBetweenActions} from "./yield.ts";
import {productHero,productHeroes,productHeroCounts} from "../standard/product-heroes.ts";
import {productionCatalog} from "../content/identity-pool.ts";
import {loadAsync as loadArchive} from "../standard/archive-session.ts";
import {automatic,load,loadAsync,serialize,startChosenProductTable,startProductTable} from "../ui/session.ts";
import {skills,skillTitle} from "../ui/labels.ts";
import {benxiFlag} from "./h110-cohort-reference.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {heroIdentity} from "../standard/unified-identity.ts";
import {newMatch,submit} from "../engine/match.ts";

test("the product exposes exactly the reviewed pool to all five seats",()=>{
  expect(productHeroCounts).toEqual({total:productionCatalog.heroes.length});
  expect(new Set(productHeroes.map(h=>h.versionKey)).size).toBe(productHeroCounts.total);
  expect(productHeroes.map(h=>h.versionKey)).toEqual(productionCatalog.heroes.map(h=>h.versionKey));
  expect(()=>productHero("msgs-3120-classic-alt")).toThrow();
  for(const hero of productHeroes) for(const skill of hero.general.skills){
    expect(skillTitle(skill).includes("/sk-")).toBe(false);
    expect(typeof skills[skill]).toBe("string");
    expect(skills[skill].trim().length>0).toBe(true);
  }
  const random=startProductTable(1);
  expect(random.state.scenario.identity!.generals).toEqual(productHeroes.map(h=>h.general));
  for(const row of random.state.draft!.pool)
    expect(new Set(row.map(h=>h.versionKey)).size).toBe(productHeroCounts.total-random.moves.length);
  expect(perspective(random.state,0).candidates.length).toBe(3);
});

for(const hero of productHeroes){
  test("product selection and cold save restore · "+hero.general.name+" · "+hero.versionKey,()=>{
    const match=startChosenProductTable(hero.versionKey,1),state=match.state;
    expect(state.draft).toBeNull();
    expect(state.players).toHaveLength(5);
    expect(state.players[0].general).toEqual(hero.general);
    expect(state.seed).toBe(1);
    expect(new Set(state.players.map(p=>p.general!.versionKey!)).size).toBe(5);
    expect(state.players.every(p=>!!p.general?.versionKey)).toBe(true);
    expect(["主公","忠臣","反贼","内奸"].map(role=>state.players.filter(p=>p.role===role).length))
      .toEqual([1,1,2,1]);
    expect(state.scenario.identity!.generals).toHaveLength(productHeroCounts.total);
    const text=serialize(match);
    expect(serialize(load(text))).toBe(text);
  });
  test("product human hero and mixed AI finish · "+hero.general.name,async()=>{
    let match=startChosenProductTable(hero.versionKey,1);
    while(match.state.prompt && match.moves.length<2500){
      match=automatic(match);
      if(match.state.revision%12===0)await yieldBetweenActions();
    }
    expect(match.state.result).not.toBeNull();
    await yieldBetweenActions();
    const text=serialize(match);
    expect(serialize(await loadAsync(text))).toBe(text);
  },30000);
}

test("Wu Yi keeps a judgment counterspell in the turn-wide Benxi count",async()=>{
  // Keep the original 26-profile replay as a separate compatibility case.
  let match=newMatch(heroIdentity("msgs-3345-classic"),1);
  match=submit(match,{actor:0,at:0,type:"choose",index:2});
  while(match.moves.length<480){
    match=automatic(match);
    if(match.state.revision%12===0)await yieldBetweenActions();
  }
  expect(match.state.turn.phase).toBe("judge");
  expect(match.state.prompt).toMatchObject({kind:"counter",actor:0});
  const action=chooseBotAction(perspective(match.state,0));
  expect(action).toMatchObject({type:"respond",card:109});
  const after=submit(match,action);
  expect(after.state.turn.number).toBe(match.state.turn.number);
  expect(after.state.turn.phase).toBe("play");
  expect(after.state.turn.flags.filter(f=>f===benxiFlag)).toHaveLength(1);
  expect(serialize(await loadArchive(serialize(after)))).toBe(serialize(after));
});
