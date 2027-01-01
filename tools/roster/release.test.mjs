import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compareInstalled, installedInputs} from "../skill-materials/installed.mjs";
import {checkRoster, compile, readRoster, source} from "./index.mjs";
import {checkWebMedia, compileMedia} from "./media.mjs";
import {reviewedVersions} from "../../content/compiled/release.ts";
import {poolDefinition, poolFromId, poolKeys, productionCatalog, profileFor} from "../../content/identity-pool.ts";
import {admittedKeys, installedCatalog, selectCatalog} from "../../engine/skill-dsl/catalog.ts";
import {publicSkills} from "../../engine/abilities/loadout.ts";
import {newMatch, submit} from "../../engine/match.ts";
import {checkFrame, checkOpening, command, certify, project} from "../../engine/kernel.ts";
import {legalActions} from "../../engine/rules.ts";
import {productCards} from "../../standard/product-table.ts";
import {perspective} from "../../engine/view.ts";
import {installedTable, load as loadFixture, SAVE_KEY as fixtureKey, startTable} from "../../tests/fixture-session.ts";
import {productHero, productHeroes} from "../../standard/product-heroes.ts";
import {productLayout, startChosenProductTable, startProductTable, swapProductVersion} from "../../standard/product-table.ts";
import {heroIdentity, installedIdentity, unifiedIdentity} from "../../standard/unified-identity.ts";
import {load, loadAsync, SAVE_KEY, serialize} from "../../ui/session.ts";
import {displaySkills} from "../../ui/skill-order.ts";

const facts = compareInstalled(installedInputs());
const rows = checkRoster(facts);
const live = rows.filter(r => r.active);
const held = rows.filter(r => !r.active);
const names = rows.map(r => r.key);

test("one decision per installed version, with no unreviewed skill or stale generated file", () => {
  assert.deepEqual(names,admittedKeys(installedCatalog));
  assert.deepEqual(live.map(r => r.key),poolKeys);
  assert.deepEqual(productHeroes.map(h => h.versionKey),poolKeys);
  assert.deepEqual(productLayout.identity.generals.map(h => h.versionKey),poolKeys);
  assert.deepEqual(reviewedVersions,live.map(r => [r.key,...r.skills.map(s => s.key)]));
  assert.deepEqual(poolDefinition().generals,productHeroes.map(h => h.general));
  for (const {key} of held) assert(!compile(rows).includes('"'+key+'"'));
  const text = source();
  const line = text.split("\n").find(s => s.startsWith("| " + live[0].key + " |"));
  const unverified = rows.find(r => r.skills.some(s => s.status !== "bounded"));
  const rejected = text.split("\n").find(s => s.startsWith("| " + unverified.key + " |"));
  for (const edited of [
    text.replace(line,""),
    text.replace(line,line+"\n"+line),
    text.replace(line,line.replace(live[0].key,held[0].key)),
    text.replace(line,line.replace("启用","默认")),
    text.replace(line,line.replace(live[0].character+" /","unknown !")),
    text.replace(line,line.replace(live[0].skills[0].name,"缺失技能")),
    text.replace(rejected,rejected.replace(/(差异|待核) \| —/,"启用 | unknown / guessed")),
    text.replace("libnoname/noname/tree/","other/"),
    text+"| unparsed |\n",
  ]) {
    assert.notEqual(edited,text);
    assert.throws(() => readRoster(edited,facts));
  }
});

test("dropping a row also drops its art, with no extra import or missing image in the package", () => {
  const media = compileMedia(rows);
  const manifest = text => [...text.matchAll(/^import \w+ from "\.\/([^"]+)";$/gm)].map(([,path])=>({
    path,sha256:createHash("sha256").update(readFileSync(new URL("../../art/"+path,import.meta.url))).digest("hex"),
  }));
  const files = manifest(media);
  assert.equal(checkWebMedia(rows,files).selected,files.length);
  const first = live.find(r=>media.includes(JSON.stringify(r.name)+": h"));
  const smaller = rows.map(r=>r===first?{...r,active:false}:r);
  const after = compileMedia(smaller);
  assert(!after.includes(JSON.stringify(first.name)+":"));
  assert.equal(manifest(after).length,files.length-2);
  assert.throws(()=>checkWebMedia(smaller,files),/Held media/);
  assert.throws(()=>checkWebMedia(rows,manifest(after)),/Missing packaged media/);
  const oldVoice = manifest(readFileSync(new URL("../../art/score.ts",import.meta.url),"utf8"))
    .find(v=>!files.some(f=>f.path===v.path));
  assert.ok(oldVoice);
  assert.throws(()=>checkWebMedia(rows,[...files,oldVoice]),/Held media/);
});

test("a projection cannot extend its parent, split a hero or borrow capabilities", () => {
  const hero = reviewedVersions.find(row => row.length > 2);
  const receipt = selectCatalog(productionCatalog,[hero]);
  assert.deepEqual(admittedKeys(receipt),[hero[0]]);
  const original = installedCatalog.heroes.find(h => h.versionKey === hero[0]);
  assert.equal(receipt.heroes[0],original);
  const expected = original.skills.flatMap(s => s.programs.flatMap(p => p.capabilities));
  assert.deepEqual(receipt.capabilities,[...new Set(expected)].sort());
  for (const item of [receipt,receipt.heroes,receipt.capabilities,original,original.profile,original.profile.skills]) {
    assert(Object.isFrozen(item));
  }
  assert.throws(() => selectCatalog({...installedCatalog},[hero]));
  assert.throws(() => selectCatalog(receipt,[reviewedVersions.find(row => row !== hero)]));
  for (const bad of [[],[hero,hero],[hero.slice(0,-1)],[[hero[0],...hero.slice(1).reverse()]],
    [[hero[0],"未核技能"]],[["missing"]],new Array(1)]) assert.throws(() => selectCatalog(installedCatalog,bad));
  let read = false;
  const untrusted = [...hero];
  Object.defineProperty(untrusted,"1",{enumerable:true,get(){read = true;return hero[1];}});
  assert.throws(() => selectCatalog(installedCatalog,[untrusted]));
  assert.equal(read,false);
});

async function blocked(text) {
  assert.throws(() => load(text));
  await assert.rejects(loadAsync(text));
}

test("every held version fails at discovery, draft, table creation and both restore paths", async () => {
  for (const {key} of held) {
    const mixed = [key,...poolKeys.slice(1)];
    for (const reject of [
      () => productHero(key), () => profileFor(key), () => startChosenProductTable(key,1),
      () => swapProductVersion(poolKeys[0],key), () => swapProductVersion(key,poolKeys[0]),
      () => poolDefinition(mixed), () => unifiedIdentity(mixed),
    ]) assert.throws(reject,undefined,key);
    const scenario = installedIdentity(mixed);
    assert.equal(poolFromId(scenario.id),undefined);
    await blocked(serialize(newMatch(scenario,3)));
  }
});

test("test scenarios run independently and cannot be relabeled as current saves", async () => {
  assert.notEqual(SAVE_KEY,fixtureKey);
  for (const match of [installedTable.choose(held[0].key,1), startTable(0,2), startTable(6,3),
    newMatch(heroIdentity("msgs-3345-classic"),1), newMatch(installedIdentity(poolKeys.slice(1)),1)]) {
    const text = serialize(match);
    assert.equal(serialize(loadFixture(text)),text);
    await blocked(text);
    await blocked(JSON.stringify({...JSON.parse(text),scenario:productLayout.id}));
  }
  const current = JSON.parse(serialize(startChosenProductTable(poolKeys[0],3)));
  for (const scenario of [null,{},current.scenario.replace("pool-4-","pool-3-"),current.scenario.replace("pool-4-","pool-2-"),
    current.scenario+".",current.scenario.replace("-5-","-5-0"),current.scenario.replace(/\.\d+$/,".0")]) {
    await blocked(JSON.stringify({...current,scenario}));
  }
  await blocked(JSON.stringify({...current,rules:"unreviewed"}));
  await blocked(JSON.stringify({...current,moves:[[0,0,1,"清俭"]]}));
  await blocked(" ".repeat(12_000_001));
  for (const keys of [[poolKeys[0],...poolKeys.slice(0,-1)],poolKeys.slice(1),[...poolKeys,"unknown"]]) {
    assert.throws(() => unifiedIdentity(keys));
    assert.throws(() => poolDefinition(keys));
  }
});

test("published draft and restore always use the same complete roster and private offers", async () => {
  for (const seed of [0,1,2,3,5,13,21,0x80000000,0xffffffff]) {
    const draft = startProductTable(seed);
    const own = perspective(draft.state,0);
    assert(own.candidates.every(h => poolKeys.includes(h.versionKey)));
    const random = draft.state.draft.pool.flat();
    assert(random.every(h => poolKeys.includes(h.versionKey)));
    assert.equal(own.candidates.length,{"主公":3,"反贼":3,"内奸":5,"忠臣":4}[own.players[0].role]);
    for (const row of draft.state.draft.pool) assert.equal(new Set(row).size,poolKeys.length-draft.moves.length);
    for (let seat=1;seat<5;seat++) assert.deepEqual(perspective(draft.state,seat).candidates,[]);
    const match = startChosenProductTable(poolKeys[seed % poolKeys.length],seed);
    assert.deepEqual(match.state.players.map(p => p.role),draft.state.players.map(p => p.role));
    assert.equal(match.state.first,draft.state.first);
    assert.deepEqual(new Set(match.state.scenario.identity.generals.map(h => h.versionKey)),new Set(poolKeys));
    assert(match.state.players.every(p => poolKeys.includes(p.general.versionKey)));
    const text = serialize(match);
    assert.equal(serialize(load(text)),text);
    assert.equal(serialize(await loadAsync(text)),text);
  }
});

test("printed order never restores revoked or hidden skills and preserves learned ones", () => {
  const general = productHeroes.find(h => h.general.name === "华佗").general;
  assert.deepEqual(displaySkills(general),["青囊","急救"]);
  assert.deepEqual(displaySkills(general,["急救","后获"]),["急救","后获"]);
  assert.deepEqual(displaySkills(general,publicSkills({general,concealed:true})),[]);
  assert.deepEqual(displaySkills(general,publicSkills({general,silenced:true})),[]);
  assert.deepEqual(displaySkills(general,publicSkills({general,withheld:"青囊"})),["急救"]);
});

test("replay boundaries pin the roster, deck, private offer size and the removal of a selection", () => {
  const start = newMatch(productLayout, 2);
  const before = project(start.state);
  checkOpening(before);
  checkFrame(before);
  const choices = legalActions(start.state);
  assert.equal(choices.length,3);
  const last = choices.at(-1);
  const after = project(submit(start,last).state);
  assert.deepEqual(project(start.state),before);
  assert.equal(after.actor,0);
  assert.equal(after.count,5);
  certify(before,after,command(last));
  const assigned = after.people[before.actor].general;
  assert(!after.pool.flat().includes(assigned));
  const omitted = productLayout.cards.findIndex(c => c.name === "银月枪");
  assert.equal(productCards.length,161);
  assert.equal(before.draw.includes(omitted),false);
  assert.equal(before.draw.length,productCards.length);
  assert.deepEqual(before.draw.map(i=>productLayout.cards[i]),productCards);
  for (const edit of [
    s => s.reviewed = false,
    s => s.people[before.actor].general = "曹操",
    s => s.pool[0][0] = "曹操",
    s => s.pool[0][0] = assigned,
    s => s.pool[0][0] = s.pool[0][1],
    s => s.pool[1].pop(),
    s => s.count++,
    s => s.actor = before.actor,
    s => s.draw[0] = omitted,
    s => s.draw.push(omitted),
  ]) {
    const fake = structuredClone(after);
    edit(fake);
    assert.throws(()=>checkFrame(fake));
  }
  const swapped = structuredClone(after);
  swapped.pool[0].reverse();
  checkFrame(swapped);
  assert.throws(()=>certify(before,swapped,command(last)));
  assert.throws(()=>certify(before,after,{...command(last),choice:before.count}));
  const downgraded = structuredClone(after);
  delete downgraded.reviewed;
  assert.throws(()=>certify(before,downgraded,command(last)));
});

test("a released scenario cannot be extended with undeclared rule and identity data", () => {
  const normal = structuredClone(productLayout);
  assert.equal(newMatch(normal,5).state.scenario.id,productLayout.id);
  for (const edit of [
    s => delete s.identity.reviewed,
    s => s.identity.generals[0].skills.push("清俭"),
    s => s.identity.generals[0].name = "孙尚香",
    s => s.identity.generals[0] = structuredClone(installedCatalog.heroes[0].profile),
    s => s.identity.generals.reverse(),
    s => s.cards[0].rank++,
    s => s.seats.pop(),
    s => s.rulePack = '{"version":1,"rules":[],"labels":[]}',
    s => s.id = "local-unchecked",
  ]) {
    const fake = structuredClone(normal);
    edit(fake);
    assert.throws(()=>newMatch(fake,5));
  }
});
