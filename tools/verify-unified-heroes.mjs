import {admitCatalog,catalogSource,productionCatalog} from "../engine/skill-dsl/catalog.ts";
import {skillRefunds} from "../content/skill-refunds.ts";
import {compileRefunds} from "../engine/skill-dsl/refunds.ts";
import {skillCounters} from "../content/skill-counters.ts";
import {compileCounters} from "../engine/skill-dsl/counters.ts";
import {skillStocks} from "../content/skill-stocks.ts";
import {compileStocks} from "../engine/skill-dsl/stocks.ts";
import {skillDelays} from "../content/skill-delays.ts";
import {compileDelays} from "../engine/skill-dsl/delays.ts";
import {skillJudgments} from "../content/skill-judgments.ts";
import {compileJudgments} from "../engine/skill-dsl/judgments.ts";
import {skillSuits} from "../content/skill-suits.ts";
import {compileSuits} from "../engine/skill-dsl/suits.ts";
import {skillClaims} from "../content/skill-claims.ts";
import {compileClaims} from "../engine/skill-dsl/claims.ts";
import {skillPhaseCosts} from "../content/skill-phase-costs.ts";
import {compilePhaseCosts} from "../engine/skill-dsl/phase-costs.ts";
import {skillCollections} from "../content/skill-collections.ts";
import {compileCollections} from "../engine/skill-dsl/collections.ts";
import {skillSequences} from "../content/skill-sequences.ts";
import {compileSequences} from "../engine/skill-dsl/sequences.ts";
import {skillDecisions} from "../content/skill-decisions.ts";
import {compileDecisions} from "../engine/skill-dsl/decisions.ts";
import {skillStrikes} from "../content/skill-strikes.ts";
import {compileStrikes} from "../engine/skill-dsl/strikes.ts";
import {skillStaged} from "../content/skill-staged.ts";
import {compileStaged} from "../engine/skill-dsl/staged.ts";
import {skillProgress} from "../content/skill-progress.ts";
import {bindProgress} from "../engine/skill-dsl/progress.ts";
import {skillReserves} from "../content/skill-reserves.ts";
import {compileReserves} from "../engine/skill-dsl/reserves.ts";
import {skillReactions} from "../content/skill-reactions.ts";
import {bindReactions} from "../engine/skill-dsl/reactions.ts";
import {skillGifts} from "../content/skill-gifts.ts";
import {compileGifts} from "../engine/skill-dsl/gifts.ts";
import {skillFields} from "../content/skill-fields.ts";
import {compileFields} from "../engine/skill-dsl/fields.ts";
import {skillOffers} from "../content/skill-offers.ts";
import {compileOffers} from "../engine/skill-dsl/offers.ts";
import {skillSets} from "../content/skill-sets.ts";
import {compileSets} from "../engine/skill-dsl/sets.ts";
import {skillTransfers} from "../content/skill-transfers.ts";
import {compileTransfers} from "../engine/skill-dsl/transfers.ts";
import {skillIntercepts} from "../content/skill-intercepts.ts";
import {compileIntercepts} from "../engine/skill-dsl/intercepts.ts";
import {refundPrograms,counterPrograms,stockPrograms,delayPrograms,judgmentPrograms,suitPrograms,claimPrograms,phasePrograms,collectionPrograms,sequencePrograms,decisionPrograms,strikePrograms,stagedPrograms,progressPrograms,reservePrograms,reactionPrograms,giftPrograms,fieldPrograms,offerPrograms,setPrograms,transferPrograms,interceptPrograms,challengePrograms} from "../engine/skill-dsl/installed.ts";
import {skillChallenges} from "../content/skill-challenges.ts";
import {compileChallenges} from "../engine/skill-dsl/challenges.ts";
import {historyPrograms} from "../engine/skill-dsl/installed.ts";
import {skillHistory} from "../content/skill-history.ts";
import {compileHistory} from "../engine/skill-dsl/history.ts";
import {eventPrograms} from "../engine/atomic/events.ts";
import {skillEvents} from "../content/skill-events.ts";
import {compileEvents} from "../engine/skill-dsl/events.ts";
import {actionPrograms} from "../engine/atomic/actions.ts";
import {skillActions} from "../content/skill-actions.ts";
import {compileActions} from "../engine/skill-dsl/actions.ts";
import {compiledQueries} from "../engine/atomic/queries.ts";
import {skillQueries} from "../content/skill-queries.ts";
import {compileQueries} from "../engine/skill-dsl/queries.ts";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,readdirSync,readFileSync,writeFileSync} from "node:fs";
import {dirname,join,relative} from "node:path";
import {fileURLToPath} from "node:url";
import {heroCatalog} from "../content/hero-catalog.ts";
import {heroCompositions} from "../content/hero-compositions.ts";
import {heroSkillBindings,heroSkillBindingCounts} from "../content/hero-skill-bindings.ts";
import {checkScenario} from "../engine/cards.ts";
import {loadPack} from "../engine/ruleset/pack.ts";
import {roster,pilotRoster} from "../engine/generated.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {heroIdentity,heroPoolIdentity,heroScenarioById} from "../standard/unified-identity.ts";
import {identity} from "../standard/identity.ts";
import {newMatch,submit} from "../engine/match.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {automatic,layoutIndex,load,serialize,startChosenProductTable} from "../ui/session.ts";

const root=fileURLToPath(new URL("../",import.meta.url));
process.chdir(root);
assert.equal(heroCatalog.length,79);
assert.equal(heroCatalog.reduce((sum,row)=>sum+row.general.skills.length,0),133);
assert.equal(new Set(heroCatalog.map(row=>row.versionKey)).size,79);
assert.equal(heroSkillBindingCounts.versions,heroCatalog.length);
assert.equal(heroSkillBindingCounts.completeDslHeroes,heroCatalog.length);
assert.equal(heroSkillBindingCounts.dsl,133);
assert.equal(heroSkillBindingCounts.native,0);
assert.equal(heroSkillBindingCounts.hybrid,0);
const all=admitCatalog(catalogSource,true);
assert.deepEqual(all,productionCatalog);
assert.deepEqual(all.heroes.map(h=>h.versionKey),heroCatalog.map(h=>h.versionKey));
for(const [i,h] of all.heroes.entries()){
  assert.deepEqual(h.skills.map(s=>s.key),heroCatalog[i].general.skills);
  assert(h.skills.every(s=>s.programs.length&&s.programs.every(p=>p.capabilities.length)));
}
assert.equal(heroSkillBindingCounts.initialSkills,heroCatalog.reduce((sum,row)=>sum+row.general.skills.length,0));
assert.equal(heroSkillBindingCounts.dsl+heroSkillBindingCounts.hybrid+heroSkillBindingCounts.native,
  heroSkillBindingCounts.initialSkills);
assert.equal(heroSkillBindingCounts.completeDslHeroes,
  heroSkillBindings.filter(row=>row.skills.every(skill=>skill.implementation==="dsl")).length);
assert.deepEqual(compileQueries(JSON.parse(JSON.stringify(skillQueries))),compiledQueries);
assert.deepEqual(compileActions(JSON.parse(JSON.stringify(skillActions))),actionPrograms);
assert.deepEqual(compileEvents(JSON.parse(JSON.stringify(skillEvents))),eventPrograms);
assert.deepEqual(compileHistory(structuredClone(skillHistory)),historyPrograms);
assert.deepEqual(compileChallenges(structuredClone(skillChallenges)),challengePrograms);
assert.deepEqual(compileIntercepts(structuredClone(skillIntercepts)),interceptPrograms);
assert.deepEqual(compileTransfers(structuredClone(skillTransfers)),transferPrograms);
assert.deepEqual(compileSets(structuredClone(skillSets)),setPrograms);
assert.deepEqual(compileOffers(structuredClone(skillOffers)),offerPrograms);
assert.deepEqual(compileFields(structuredClone(skillFields)),fieldPrograms);
assert.deepEqual(compileGifts(structuredClone(skillGifts)),giftPrograms);
assert.deepEqual(bindReactions(structuredClone(skillReactions)),reactionPrograms);
assert.deepEqual(compileReserves(structuredClone(skillReserves)),reservePrograms);
assert.deepEqual(bindProgress(structuredClone(skillProgress)),progressPrograms);
assert.deepEqual(compileStaged(structuredClone(skillStaged)),stagedPrograms);
assert.deepEqual(compileStrikes(structuredClone(skillStrikes)),strikePrograms);
assert.deepEqual(compileDecisions(structuredClone(skillDecisions)),decisionPrograms);
assert.deepEqual(compileSequences(structuredClone(skillSequences)),sequencePrograms);
assert.deepEqual(compileCollections(structuredClone(skillCollections)),collectionPrograms);
assert.deepEqual(compilePhaseCosts(structuredClone(skillPhaseCosts)),phasePrograms);
assert.deepEqual(compileClaims(structuredClone(skillClaims)),claimPrograms);
assert.deepEqual(compileSuits(structuredClone(skillSuits)),suitPrograms);
assert.deepEqual(compileJudgments(structuredClone(skillJudgments)),judgmentPrograms);
assert.deepEqual(compileDelays(structuredClone(skillDelays)),delayPrograms);
assert.deepEqual(compileStocks(structuredClone(skillStocks)),stockPrograms);
assert.deepEqual(compileCounters(structuredClone(skillCounters)),counterPrograms);
assert.deepEqual(compileRefunds(structuredClone(skillRefunds)),refundPrograms);
const installed=[...refundPrograms,...counterPrograms,...stockPrograms,...delayPrograms,...judgmentPrograms,...suitPrograms,...claimPrograms,...phasePrograms,...collectionPrograms,...sequencePrograms,...decisionPrograms,...strikePrograms,...stagedPrograms,...progressPrograms,...reservePrograms,...reactionPrograms,...giftPrograms,...fieldPrograms,...offerPrograms,...setPrograms,...transferPrograms,...interceptPrograms,...challengePrograms,...historyPrograms,...compiledQueries,...eventPrograms,...actionPrograms.filter(a=>a.order!=="equipment")];
assert.equal(new Set(installed.map(r=>r.id)).size,installed.length);
const checkedPrograms=new Set();
for(const row of heroSkillBindings){
  const policy=heroCatalog.find(hero=>hero.versionKey===row.versionKey).identity;
  const pack=loadPack(true,policy.rulePack);
  assert.deepEqual(row.skills.map(skill=>skill.key),row.general.skills);
  for(const skill of row.skills)for(const [i,id] of skill.dslRuleIds.entries()){
    assert.equal(skill.dslRuleSchemas.length,skill.dslRuleIds.length);
    if(skill.dslRuleSchemas[i]===3){
      const query=installed.find(r=>r.id===id);
      assert.ok(query && row.versionKey===query.versionKey && skill.key===query.key,"Uninstalled or foreign program "+id);
      assert(!checkedPrograms.has(id));
      checkedPrograms.add(id);
      continue;
    }
    const rule=pack.rules.find(rule=>rule.id===id);
    assert.ok(rule,"Missing DSL rule "+id);
    assert.ok(typeof rule.bindTo==="object"&&(
      "skill" in rule.bindTo&&rule.bindTo.skill.name===skill.key||
      "general" in rule.bindTo&&rule.bindTo.general.name===(row.general.versionKey??row.general.name)));
  }
}
assert.deepEqual(checkedPrograms,new Set(installed.map(r=>r.id)));
assert.ok(heroSkillBindings.every(row=>row.skills.every(s=>s.implementation!=="dsl"||s.dslRuleIds.length)));
const generated=new Map([...roster,...pilotRoster].map(row=>[row.name,row]));
const rows=[];
let negativeControls=0;
const reject=scenario=>{
  assert.throws(()=>checkScenario(scenario));
  negativeControls++;
};

// Independent compatibility matrix from the original pilotIdentity gate.
// Product's five-seat default must not erase the six older 4–8 seat layouts.
const multiSeat=new Set(["msgs-3670-classic","msgs-2973-classic","msgs-12409-classic",
  "msgs-13237-classic","msgs-4367-classic","msgs-4743-classic"]);
const customRules=new Set(["msgs-13237-classic","msgs-4367-classic","msgs-4743-classic"]);
const layoutRows=[];
for(const row of heroCatalog.filter(row=>row.general.versionKey)){
  assert.deepEqual(row.identity.counts,multiSeat.has(row.versionKey)?[4,5,6,7,8]:[5]);
  assert.equal(row.identity.customRules,customRules.has(row.versionKey));
  for(const count of [4,5,6,7,8]){
    if(!row.identity.counts.includes(count)){
      assert.throws(()=>pilotIdentity(count,row.versionKey));negativeControls++;
      continue;
    }
    const old=pilotIdentity(count,row.versionKey),unified=heroIdentity(row.versionKey,undefined,count);
    assert.deepEqual(old,unified);
    assert.deepEqual(heroScenarioById(old.id),old);
    assert.equal(layoutIndex(old),count-4);
    if(multiSeat.has(row.versionKey)){
      const match=newMatch(old,4),saved=serialize(match);
      assert.equal(serialize(load(saved)),saved);
      layoutRows.push({versionKey:row.versionKey,seats:count,scenarioId:old.id,
        openingSaveSha256:createHash("sha256").update(saved).digest("hex")});
    }
  }
}
for(const count of [4,5,6,7,8])assert.equal(layoutIndex(identity(count)),count-4);
assert.equal(layoutIndex(identity(8,true)),5);

for(const row of heroCatalog){
  const profile=row.general,scenario=heroIdentity(row.versionKey);
  const expected=generated.get(profile.versionKey??profile.name);
  assert.deepEqual({name:profile.versionKey??profile.name,hp:profile.hp,gender:profile.gender,
    faction:profile.faction,skills:profile.skills},expected);
  if(profile.versionKey){
    assert.deepEqual(scenario,pilotIdentity(5,row.versionKey));
    const config=scenario.identity;
    const changed=general=>({...scenario,identity:{...config,generals:[...config.generals.slice(0,-1),general]}});
    for(const bad of [{...profile,hp:99},{...profile,skills:[]},
      {...profile,versionKey:row.versionKey+"-alt"},{...profile,portable:["forged"]},{...profile,name:"forged"}]){
      reject(changed(bad));
    }
    if(profile.revision!==undefined)reject(changed({...profile,revision:0}));
    reject({...scenario,id:scenario.id+"-wrong"});
    reject({...scenario,identity:{...config,generals:[...config.generals,profile]}});
    const other=heroCatalog.find(item=>item.general.versionKey&&item.versionKey!==row.versionKey).general;
    reject({...scenario,identity:{...config,generals:[...config.generals,other]}});
    if(!row.identity.customRules)reject({...scenario,rulePack:scenario.rulePack===undefined?"{}":undefined});
  }
  let match=startChosenProductTable(row.versionKey,1);
  assert.deepEqual(match.state.players[0].general,{...profile,versionKey:row.versionKey});
  assert.equal(match.state.scenario.identity.generals.length,heroCatalog.length);
  assert.equal(match.state.seed,1);
  assert.equal(new Set(match.state.players.map(p=>p.general.versionKey)).size,5);
  assert.equal(match.state.players.length,5);
  assert.deepEqual(["主公","忠臣","反贼","内奸"].map(role=>match.state.players.filter(p=>p.role===role).length),[1,1,2,1]);
  const opening=serialize(match);
  assert.equal(serialize(load(opening)),opening);
  while(match.state.prompt&&match.moves.length<2500)match=automatic(match);
  assert.notEqual(match.state.result,null,"Unfinished hero: "+row.versionKey);
  const final=serialize(match);
  assert.equal(serialize(load(final)),final);
  rows.push({versionKey:row.versionKey,seed:match.state.seed,moves:match.moves.length,result:match.state.result,
    openingSaveSha256:createHash("sha256").update(opening).digest("hex"),
    finalSaveSha256:createHash("sha256").update(final).digest("hex")});
}

const compositionRows=[];
const scopedSkills=new Map([
  ["msgs-2846-classic",{key:"msgs-2846-classic/sk-2847",skillId:"sk-2847",draw:2,flip:false}],
  ["msgs-1990-classic",{key:"msgs-1990-classic/sk-1991",skillId:"sk-1991",draw:3,flip:true}],
]);
for(const contract of heroCompositions){
  const scenario=heroPoolIdentity(contract.key),config=scenario.identity;
  assert.deepEqual(heroScenarioById(scenario.id),scenario);
  assert.equal(layoutIndex(scenario),1);
  const changed=generals=>({...scenario,identity:{...config,generals}});
  reject({...scenario,id:scenario.id+"-unregistered"});
  reject(changed(config.generals.slice(0,-1)));
  reject(changed([...config.generals].reverse()));
  reject(changed([...config.generals,config.generals[0]]));
  const unknown=heroCatalog.find(row=>!contract.versions.includes(row.versionKey)).general;
  reject(changed([...config.generals.slice(0,-1),unknown]));
  reject(changed([...config.generals,unknown]));
  reject(changed(config.generals.map((row,index)=>index===0?{...row,hp:99}:row)));
  reject({...scenario,rulePack:JSON.stringify({version:1,rules:[],labels:[]})});
  reject({...scenario,seats:scenario.seats.slice(0,-1)});
  reject({...scenario,identity:undefined});
  const required=[...scopedSkills.keys()];
  const ownerSeats=new Map(required.map(key=>[key,new Set()]));
  const uses=new Map(required.map(key=>[key,0]));
  const games=[];
  let coldRestores=0;
  const cold=match=>{
    const saved=serialize(match),restored=load(saved);
    assert.equal(serialize(restored),saved);
    assert.deepEqual(restored.state,match.state);
    coldRestores++;
    return restored;
  };
  for(let seed=1;seed<=256&&games.length<12;seed++){
    let match=newMatch(scenario,seed);
    const offers=required.map(key=>match.state.draft.pool.findIndex(pool=>pool.some(row=>row.versionKey===key)));
    if(offers.includes(-1)||new Set(offers).size!==required.length)continue;
    cold(match);
    const skillUses=Object.fromEntries(required.map(key=>[key,0])),checked=new Set();
    while(match.state.prompt&&match.moves.length<2500){
      const before=match,view=perspective(before.state,before.state.prompt.actor);
      const index=before.state.draft?view.candidates.findIndex(row=>required.includes(row.versionKey)):-1;
      const action=index<0?chooseBotAction(view):view.actions[index];
      match=submit(match,action);
      const fresh=match.state.events.filter(event=>event.seq>before.state.sequence);
      for(const event of fresh){
        if(event.type!=="skill"||!scopedSkills.has(event.origin?.versionKey))continue;
        const versionKey=event.origin.versionKey,skill=scopedSkills.get(versionKey);
        assert.equal(event.origin.skillId,skill.skillId);
        assert.equal(match.state.players[event.actor].general.versionKey,versionKey);
        assert.equal(action.actor,event.actor);
        const draw=fresh.find(next=>next.seq>event.seq&&next.type==="draw");
        assert.ok(draw,"Missing compiled skill draw");
        assert.equal(draw.actor,event.actor);
        assert.equal(draw.amount,Math.min(skill.draw,before.state.drawPile.length+before.state.discardPile.length));
        if(skill.flip){
          const flip=fresh.find(next=>next.seq>event.seq&&next.type==="flip");
          assert.ok(flip);
          assert.equal(flip.actor,event.actor);
          assert.equal(flip.active,!before.state.players[event.actor].faceDown);
          for(const other of before.state.players)if(other.seat!==event.actor)
            assert.equal(match.state.players[other.seat].faceDown,other.faceDown);
        }
        skillUses[versionKey]++;
        uses.set(versionKey,uses.get(versionKey)+1);
        ownerSeats.get(versionKey).add(event.actor);
        if(!checked.has(versionKey)){
          const restored=cold(before);
          const resumed=submit(restored,action);
          assert.deepEqual(resumed.state,match.state);
          assert.equal(serialize(resumed),serialize(match));
          cold(match);
          checked.add(versionKey);
        }
      }
      if(match.state.turn.flags.some(flag=>flag.startsWith("msgs-2846-classic/sk-2847")))
        assert.equal(match.state.players[match.state.turn.seat].general.versionKey,"msgs-2846-classic");
    }
    assert.notEqual(match.state.result,null,"Unfinished composition: "+contract.key);
    for(const key of required)assert.equal(match.state.players.filter(player=>player.general?.versionKey===key).length,1);
    cold(match);
    const final=serialize(match);
    games.push({seed,moves:match.moves.length,result:match.state.result,skillUses,
      owners:Object.fromEntries(required.map(key=>[key,match.state.players.find(player=>player.general.versionKey===key).seat])),
      finalSaveSha256:createHash("sha256").update(final).digest("hex")});
  }
  assert.equal(games.length,12);
  for(const key of required){
    assert.ok(uses.get(key)>0,"Missing compiled execution for "+key);
    assert.deepEqual([...ownerSeats.get(key)].sort(),[0,1,2,3,4],"Skill must execute from every seat");
  }
  compositionRows.push({key:contract.key,scenarioId:scenario.id,candidateVersions:contract.versions,
    completeGames:games.length,submittedMoves:games.reduce((sum,game)=>sum+game.moves,0),coldRestores,
    actualSkillUses:Object.fromEntries(uses),ownerSeats:Object.fromEntries([...ownerSeats].map(([key,seats])=>[key,[...seats].sort()])),games});
}

function inputs(directory){
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const file=join(directory,entry.name);
    return entry.isDirectory()?inputs(file):entry.isFile()&&/\.ts$/.test(entry.name)?[file]:[];
  });
}
const files=[...inputs("engine"),...inputs("content"),...inputs("standard"),"ui/session.ts","tools/verify-unified-heroes.mjs"]
  .map(file=>file.replaceAll("\\","/")).sort();
const digest=createHash("sha256");
for(const file of files)digest.update(file+"\0").update(readFileSync(file)).update("\0");
const report={schema:2,node:process.version,sourceSha256:digest.digest("hex"),sourceFiles:files.length,
  scope:"79 legacy five-seat selections; six original 4–8 seat factory/opening layouts; one exact registered 27-candidate historical composition with both qualified owners selected",
  doesNotEstablish:["all host paths formalized","arbitrary lineup behavior","full formal refinement","textual equivalence to source materials"],
  summary:{versions:rows.length,initialSkillBindings:133,completeGames:rows.length,
    submittedMoves:rows.reduce((sum,row)=>sum+row.moves,0),coldRestores:rows.length*2,negativeControls,
    executableDslSkills:heroSkillBindingCounts.dsl,completeDslHeroes:heroSkillBindingCounts.completeDslHeroes,
    legacyLayoutOpenings:layoutRows.length,legacyLayoutColdRestores:layoutRows.length,
    compositionGames:compositionRows.reduce((sum,row)=>sum+row.completeGames,0),
    compositionMoves:compositionRows.reduce((sum,row)=>sum+row.submittedMoves,0),
    compositionColdRestores:compositionRows.reduce((sum,row)=>sum+row.coldRestores,0)},rows,layoutRows,compositionRows};
const coveragePath=join(root,"docs/unified/heroes.md");
const guide=readFileSync(coveragePath,"utf8").replaceAll("\r\n","\n");
const counts=heroSkillBindingCounts;
const table=[
  ["Existing versions in the unified content catalog",counts.versions],
  ["Initial hero-to-skill bindings",counts.initialSkills],
  ["Skills executed fully through the DSL",counts.dsl],
  ["Skills requiring both DSL and native code",counts.hybrid],
  ["Remaining native skills",counts.native],
  ["Heroes with all initial skills completely in DSL",counts.completeDslHeroes],
].map(([label,n])=>"| "+label+" | "+n+" |").join("\n");
const start=guide.indexOf("| Existing versions in the unified content catalog |");
const end=guide.indexOf("\n\n",start);
assert(start>0&&end>start,"Missing coverage table");
if(process.argv.includes("--write"))writeFileSync(coveragePath,guide.slice(0,start)+table+guide.slice(end));
assert.equal(readFileSync(coveragePath,"utf8").replaceAll("\r\n","\n").slice(start).split("\n\n")[0],table,
  "Documented hero coverage has drifted. Run node tools/verify-unified-heroes.mjs --write");
const destination=join(root,"docs/unified/hero-validation.json");
if(process.argv.includes("--write")){
  mkdirSync(dirname(destination),{recursive:true});
  writeFileSync(destination,JSON.stringify(report,null,2)+"\n");
  console.log("Saved "+relative(root,destination));
}
const comparable=({node,...body})=>body;
assert.deepEqual(comparable(JSON.parse(readFileSync(destination,"utf8"))),comparable(report),
  "Hero validation report drifted; inspect the change and run node tools/verify-unified-heroes.mjs --write");
console.log(JSON.stringify(report.summary));
