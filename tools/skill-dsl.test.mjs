import assert from "node:assert/strict";
import {test} from "node:test";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {compileSkillLibrary} from "../engine/skill-dsl/library.ts";
import {admitSkillLibrary,instantiateSkillTable,admittedGeneral} from "../engine/skill-dsl/admission.ts";
import {lowerOperation} from "../engine/atomic/lower.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {wuSkillLibrary} from "../content/wu-skill-library.ts";
import {builtinSkillLibrary} from "../content/skill-library.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {checkState} from "../engine/invariants.ts";

const act=effect=>({act:{effect}});
const draw=who=>act({draw:{who,n:1}});
const rule={id:910001,point:"prepare",bindTo:{skill:{name:"demo/tempo"}},
  order:{layer:0,priority:0,later:false},requireAll:[{isActor:{who:"owner"}}],replace:null,
  body:{ask:{yes:{repeat:{count:2,body:draw("owner")}},no:"skip"}}};
const source={version:2,heroes:[{versionKey:"demo-scout",runtimeName:"演练斥候",skills:[{
  key:"demo/tempo",title:"整备",source:{url:"https://github.com/Hubujiu/OpenSha",revision:null},rules:[rule],
}]}]};
const clone=x=>JSON.parse(JSON.stringify(x));

test("bounded authoring preserves ordering and lexical target binding",()=>{
  const result=compileProgram({forSeats:{seats:[1],body:{batch:{items:[
    draw("target"),{forSeats:{seats:[3],body:draw("target")}},draw("target"),
  ]}}}});
  assert.deepEqual(result,{seq:{first:draw({seat:{index:1}}),rest:{seq:{first:draw({seat:{index:3}}),rest:draw({seat:{index:1}})}}}});
  assert.deepEqual(compileProgram({branch:{test:{all:{items:[]}},yes:draw("owner"),no:"skip"}}),draw("owner"));
  assert.equal(compileProgram({branch:{test:{any:{items:[]}},yes:draw("owner"),no:"skip"}}),"skip");
  assert.deepEqual(compileProgram({repeat:{count:0,body:draw("owner")}}),"skip");
});

test("unknown operations remain rejected in zero repetitions and unused branches",()=>{
  for(const body of [
    act({native:{module:"hero"}}),{repeat:{count:0,body:act({native:{}})}},
    {forSeats:{seats:[],body:act({native:{}})}},
    {branch:{test:{all:{items:[]}},yes:"skip",no:act({native:{}})}},
    {branch:{test:{privateHand:{who:"target"}},yes:"skip",no:"skip"}},
    {repeat:{count:17,body:"skip"}},{forSeats:{seats:[0,0],body:"skip"}},
    {forSeats:{seats:[10],body:"skip"}},{act:{effect:{draw:{who:"owner",n:-1}}}},
    {act:{effect:{draw:{who:"owner",n:1}},extra:true}},
  ])assert.throws(()=>compileProgram(body));
  assert.throws(()=>compileProgram({repeat:{count:16,body:{repeat:{count:16,body:draw("owner")}}}}));
  let recursive={repeat:{count:1,body:null}};recursive.repeat.body=recursive;
  assert.throws(()=>compileProgram(recursive));
  let invoked=false;
  const getter={get act(){invoked=true;return {effect:"announce"};}};
  assert.throws(()=>compileProgram(getter));assert.equal(invoked,false);
  const ask={ask:{yes:"skip",no:"skip"}};
  for(const body of [ask,{repeat:{count:0,body:ask}},
    {forSeats:{seats:[],body:ask}},
    {branch:{test:{all:{items:[]}},yes:"skip",no:ask}},
  ])assert.throws(()=>compileProgram(body,{id:910001,point:"discard"}));
});

test("compilation requires complete typed ownership and distinct stable IDs",()=>{
  const compiled=compileSkillLibrary(JSON.stringify(source));
  assert.equal(compiled.heroes.length,1);
  assert.deepEqual(compiled.capabilities,["card.draw","choice.request"]);
  assert.ok(Object.isFrozen(compiled.pack.rules[0].body));
  const mutations=[
    s=>s.heroes.push(clone(s.heroes[0])),
    s=>s.heroes[0].skills.push(clone(s.heroes[0].skills[0])),
    s=>s.heroes[0].skills[0].rules.push(clone(rule)),
    s=>s.heroes[0].skills[0].rules[0].bindTo={skill:{name:"somebody-else"}},
    s=>s.heroes[0].skills[0].rules=[],
    s=>s.heroes[0].skills[0].rules[0].body=act({mark:{n:1}}),
    s=>s.heroes[0].skills[0].rules[0].point="unknown-window",
    s=>s.heroes[0].skills[0].rules[0].host="callback",
  ];
  for(const mutate of mutations){const changed=clone(source);mutate(changed);assert.throws(()=>compileSkillLibrary(JSON.stringify(changed)));}
});

test("a compiled fragment cannot replace a complete canonical general",()=>{
  assert.equal(compileSkillLibrary(JSON.stringify(wuSkillLibrary)).pack.rules.length,4);
  assert.throws(()=>admitSkillLibrary(JSON.stringify(wuSkillLibrary)),/canonical hero/);
  assert.throws(()=>admitSkillLibrary(JSON.stringify(builtinSkillLibrary)),/canonical hero/);
  const changed=clone(source);changed.heroes[0].versionKey="msgs-999999-classic";
  assert.throws(()=>admitSkillLibrary(JSON.stringify(changed)),/canonical hero/);
});

test("a complete canonical hero requires the trusted rules and profile",()=>{
  const hero=builtinSkillLibrary.heroes.find(row=>row.versionKey==="msgs-351-classic");
  assert.ok(hero,"The completely migrated canonical fixture must exist");
  const canonical={version:2,heroes:[clone(hero)]};
  const admission=admitSkillLibrary(JSON.stringify(canonical));
  assert.deepEqual(admittedGeneral(admission,hero.versionKey,4),{
    name:"张飞",hp:4,faction:"蜀",gender:"男",skills:[],portable:["咆哮"],
  });
  for(const mutate of [
    s=>s.heroes[0].runtimeName="forged name",
    s=>s.heroes[0].skills[0].rules[0].id=950009,
    s=>s.heroes[0].skills[0].rules[0].replace={set:{n:0}},
    s=>s.heroes[0].skills[0].rules[0].order.priority=99,
    s=>s.heroes[0].skills[0].rules[0].requireAll=[],
    s=>s.heroes[0].skills[0].rules.push({...clone(rule),id:950010,bindTo:{skill:{name:"咆哮"}}}),
  ]){
    const changed=clone(canonical);mutate(changed);
    assert.throws(()=>admitSkillLibrary(JSON.stringify(changed)),/canonical/);
  }
  for(const hidden of [{mark:{n:1}},{draw:{who:"owner",n:1}}]){
    const changed=clone(canonical);
    changed.heroes[0].skills[0].rules[0].body={repeat:{count:0,body:act(hidden)}};
    assert.throws(()=>admitSkillLibrary(JSON.stringify(changed)));
  }
  const hiddenAsk=clone(canonical);
  hiddenAsk.heroes[0].skills[0].rules[0].body={forSeats:{seats:[],body:{ask:{yes:"skip",no:"skip"}}}};
  assert.throws(()=>admitSkillLibrary(JSON.stringify(hiddenAsk)));
  assert.throws(()=>admittedGeneral(admission,hero.versionKey,5),/canonical/);
  assert.throws(()=>admittedGeneral(admission,hero.versionKey,4,"魏"),/canonical/);
  const cardPack=readPack(definePack([{id:950020,title:"演练",point:"卡牌效果",layer:"card",
    bindTo:{card:{name:"演练"}},body:act({draw:{who:"owner",n:1}})}]));
  const table={version:1,id:"canonical-portable",initialHand:0,drawCount:0,
    seats:[{team:0,hp:4,versionKey:hero.versionKey},{team:1,hp:4,versionKey:hero.versionKey}],
    cards:[{name:"演练",aim:"self",copies:[{suit:"♠",rank:1}]}],cardPack};
  const canonicalTable=instantiateSkillTable(admission,JSON.stringify(table));
  assert.equal(canonicalTable.seats.length,2);
  assert.deepEqual(canonicalTable.seats[0].general,admittedGeneral(admission,hero.versionKey,4));
  table.seats[0].hp=5;
  assert.throws(()=>instantiateSkillTable(admission,JSON.stringify(table)),/canonical/);
});

test("atomic lowering keeps suspension boundaries and host-specific no-ops explicit",()=>{
  assert.deepEqual(atomicCapabilities.map(row=>row.operation).sort(),[
    "draw","heal","damage","loseHp","loseMaxHp","extraTurn","takeJudgement","mark","retainMark","announce","signal","ask","modifier",
    "afterCostRange","higherHp","comparable","compareRanks","chooseInRange","preventFrom","discardRandom",
    "countUse","onCount","atClose","denyResponse","addUseDamage","reduceDistance","allNear","ignoreArmor","moreTargets",
    "confirmAction","selectCards","selectTargets","payCards","giftCards","store",
    "duel","progress","chooseSuit","sampleHand","moveCard","revealCard","differentSuit",
    "completeBatch","oneDiscard","recipientCredit","discardRefund","reopenDebt","rewardAfterReturn",
    "bindDamage","resumeReaction","chooseReaction","blindHand","discardReaction","sourceDamage","paidColour","guardHands","followOnce",
    "finishPlay","exchangePrice","stockSupply","spendLimit","sampleStock","extractStock","restoreSkipped","turnLimit","otherGroups","trackMaterials","repeatOnUse",
    "discardOrigin","reserveDiscard","deferDiscards","availableDelay","reclaimMaterial","delayConversion","trackPlacement","judgeOpening","reachableDelays","clearDelay","trackDamage","rewardMiss",
    "recordFamily","unusedFamily","woundedSeat","openJudgment","replaceJudgment","finalColor","drawJudgment","excludeSeat","turnOnFailure","orientationEvent","reserveStatus","consumeStatus","grantStatusDraw",
    "phaseScraps","distinctSuits","unusedTarget","discardFromHand","blockSuit","penalizeSuit","playableHand",
    "openMeter","issueTicket","consumeTicket","recoverMaterial","drawInterval","debitMeter","priceSuits","inspectSuit","comparePaid","creditMeter","factionDelegate","redirectHit","roundLock",
    "phaseSubset","skipUnion","overlapCost","nextOpponent","orderedAttack","turnDamage","healthThreshold","restoreStatus",
    "visitSeats","revealOne","routeBySuit","exemptHeld","countExits","discountPrice","absentFamily","distanceScope","offerAttack",
    "reserveRound","excludeParticipants","completeSuits","rescueUse","rememberFaces","declareHand","replayPosition","restoreDepth",
    "sealedMatrix","assignDamage","blindSource","returnLimit","deferDraw","conditionalFace","singlePrinted",
    "bindTarget","sealPlan","counterPlan","silenceSeat","denyEvade","opaqueTake","recordSuit","normalizeStrike","reserveReveal","matchBonus","denySuit","expireSuits",
    "bookmarkCard","carryToPlay","adjustRank","printedOffset","scopeTarget","slotQueue","installNext","resumeQueue","paidRadius","captureFirst","primaryVictim","spendAim","settleHit",
    "actualRecovery","trackRecipient","livingRecipient","raiseCap","grantAndRevoke","eachGearExit","materialSets","conversionTag","maskSecondary","countPayment","testProgress","overridePrice",
    "recordName","cancelTargets","compareHands","inspectOptIn","suitException","postAll","claimOne","returnOnDeath","rankHands","alternate","killCredit","watchPossession",
    "firstSuit","afterUse","discardZone","linkSeat","mirrorActual","effectiveColor","linkedCount","originalTargets","cancelSelf","familyChoice","restrictHand",
    "rankSum","dealByCap","limitByCap","singleAttack","trackUse","blindOrGear","giveExact","revealHand","absentNames","distinctRefill","discardHistory","mayUsePhysical","returnDiscard",
    "afterEvade","deposit","releaseField","subtractAttack","drawPer","extraAttackPer","upToPoints","fieldLimit","fieldThreshold","grantAction","ifMoreHand","targetsOther","discardBoard","swapEqual",
    "canDuel","forceOwned","replyAttack","equipmentReply","noReply","otherFamily","usageFlag","discardViewed","distanceOne","hasDodge","inspectHand","postPriceHigher","virtualUse","turnTarget",
    "seatOrder","release","faceUp","searchRank","priceColor","rememberRank","multiple","divisor","returnEqual",
    "targetRadius","giveOther","captureUse","moveSet","banGains","extraUse","boostNext","followAttack",
    "distanceCredit","payOr","adjustHit","discardSlot","hitGuard","banMaterials",
    "recordChoice","sampleOwned","useEquipment","shield","schedule","matchHand",
    "drawTo","ifHandBelow","giveUpTo","turnOver","choose","claim","take","arrangeTop","judge","turnBonus",
    "distribute","nextPoint","again","resolveStrike","resumeUse",
    "viewAs","prohibit","unlimitedRange","responseCount","recoveryBonus","recruit","skipPhase","retrial",
  ].sort());
  const gap=atomicCapabilities.find(c=>c.operation==="drawTo");
  assert.equal(gap.id,"hand.drawDeficit");
  assert.deepEqual(gap.reads,["hand","life","hp","maxHp"]);
  assert.deepEqual(gap.writes,["continuations"]);
  assert.equal(gap.suspends,false);
  assert.deepEqual(gap.contracts,["OpenSha.EventProgram.deficit_exact","OpenSha.EventProgram.deficit_bounded",
    "OpenSha.EventProgram.no_surplus_loss"]);
  const view={people:[{alive:true},{alive:false}],anchor:0,turn:1,extra:false,
    marks:[],stopped:false,stock:20,processing:[12],extras:[]};
  const event={point:"判定牌生效后",actor:0,target:1,name:"",family:"",amount:1,card:12},key={owner:0,id:9};
  assert.deepEqual(lowerOperation(view,event,key,{takeJudgement:{who:"owner"}},"天机"),
    {kind:"effects",steps:[{kind:"gain",actor:0,card:12}]});
  assert.deepEqual(lowerOperation(view,event,key,{draw:{who:"target",n:1}},"天机"),{kind:"effects",steps:[]});
  assert.deepEqual(lowerOperation({...view,extra:true},event,key,{extraTurn:{who:"owner"}},"天机"),{kind:"effects",steps:[]});
  assert.deepEqual(lowerOperation(view,event,key,{signal:{name:"nested"}},"天机"),
    {kind:"signal",event:{...event,point:"signal/nested",actor:0}});
  assert.deepEqual(lowerOperation(view,event,key,{mark:{n:9}},"天机"),{kind:"mark",key});
});

test("an admitted content-only general plays, waits for its owner, and cold restores",()=>{
  const admission=admitSkillLibrary(JSON.stringify(source));
  const cardPack=readPack(definePack([{id:910010,title:"演练攻势",point:"卡牌效果",layer:"card",
    bindTo:{card:{name:"演练攻势"}},body:act({damage:{who:"target",n:1,element:"normal"}})}]));
  const table={version:1,id:"dsl-admission-demo-v1",initialHand:2,drawCount:1,
    seats:[{team:0,hp:4,versionKey:"demo-scout"},{team:1,hp:4,versionKey:"demo-scout"}],
    cards:[{name:"演练攻势",aim:"other",copies:Array.from({length:20},(_,i)=>({suit:"♠",rank:1+i%13}))}],cardPack};
  assert.throws(()=>instantiateSkillTable({...admission},JSON.stringify(table)),/admission/);
  const scenario=instantiateSkillTable(admission,JSON.stringify(table));
  assert.ok(scenario.seats.every(seat=>seat.general.skills.length===0));
  let match=newMatch(scenario,3),choices=0;
  for(let i=0;i<150&&match.state.prompt;i++){
    checkState(match.state);
    if(match.state.prompt.kind==="pick"){
      const good=legalActions(match.state)[0],before=encode(match);
      assert.equal(trySubmit(match,{...good,actor:1-good.actor}).accepted,false);
      assert.equal(trySubmit(match,{...good,at:good.at-1}).accepted,false);
      assert.equal(encode(match),before);choices++;
      const next=submit(match,good);
      assert.equal(trySubmit(next,good).accepted,false);
      match=next;
    }else match=submit(match,chooseBotAction(perspective(match.state,match.state.prompt.actor)));
    assert.equal(encode(restore(scenario,encode(match))),encode(match));
  }
  assert.ok(choices>0,"The compiled owner choice was never reached");
  assert.ok(match.state.result!==null,"The admitted scenario did not finish");
});
