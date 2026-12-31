import {eventAt} from "../engine/skill-dsl/event-editions.ts";
import {phaseSample} from "./phase-skip-samples.mjs";
import {phaseStep,phaseRequest,phaseAnswer} from "../engine/atomic/phase-offer.ts";
import {rule as runtimeRule} from "../engine/vm.ts";
import {observations,pinObservations} from "./unified-observations.mjs";
import {expectedResult} from "../engine/atomic/projection.ts";
import {refundPrograms} from "../engine/skill-dsl/installed.ts";
import {recipientAllowed,refundAvailable,returnDebt,rewardsDraw,singleBatch} from "../engine/skill-dsl/refunds.ts";
import {counterPrograms} from "../engine/skill-dsl/installed.ts";
import {scoped,cardCode,decodeCard,compareHands,paidColour,reactionMenu} from "../engine/skill-dsl/counters.ts";
import {stockPrograms} from "../engine/skill-dsl/installed.ts";
import {enough,extraLimit,limitMark,keepStock,needsUse,otherGroups,repeatMark} from "../engine/skill-dsl/stocks.ts";
import {searchTrace} from "../engine/atomic/stock-check.ts";
import {delayPrograms} from "../engine/skill-dsl/installed.ts";
import {discardOrigin,availableDelay,delayKind,ticketMark,issuedMark,judgeOpening,startMark,finishMark,rewardMiss} from "../engine/skill-dsl/delay-book.ts";
import {judgmentPrograms} from "../engine/skill-dsl/installed.ts";
import {familyMark,familyOf,unusedFamily,woundedSeat,finalColor,drawJudgment,excludeSeat,orientationEvent,
  statusMark,statusGrant,remainingTickets} from "../engine/skill-dsl/judgment-book.ts";
import {suitPrograms} from "../engine/skill-dsl/installed.ts";
import {benefits,distinctSuits,unusedTarget,pickedSeat,blockedSuit,penalizeSuit,playableHand,stopped} from "../engine/skill-dsl/suit-book.ts";
import {claimPrograms} from "../engine/skill-dsl/installed.ts";
import {openingCounts,drawInterval,debitMeter,creditMeter,resolvingCards,presentSuits,priceSuits,
  paymentCards,comparePaid,roundOpen,factionDelegate} from "../engine/skill-dsl/claim-book.ts";
import {phasePrograms} from "../engine/skill-dsl/installed.ts";
import {phases as phaseList} from "../engine/generated.ts";
import {phaseSubset,costs as phasePrices,nextOpponent,attackMenu as phaseMenu,healthThreshold,turnDamage}
  from "../engine/skill-dsl/phase-book.ts";
import {collectionPrograms} from "../engine/skill-dsl/installed.ts";
import {visitSeats,receiveSuit,removeHeld,countExits as exitCredit,discountPrice,absentFamily,distanceFlag,
  distanceScope} from "../engine/skill-dsl/collection-book.ts";
import {caiAt} from "../tests/cai-pilot.ts";
import {sequenceMatches} from "../engine/atomic/sequence-check.ts";
import {sequencePrograms} from "../engine/skill-dsl/installed.ts";
import {helpers,roundAvailable,completeSuits,paymentSize,canRescue,remember,atPosition,resumes} from "../engine/skill-dsl/sequence-book.ts";
import {decisionPrograms} from "../engine/skill-dsl/installed.ts";
import {decideCell,branch,paymentCount,sources,deferDraw,consumeDraw,faceAt,announced} from "../engine/skill-dsl/decision-book.ts";
import {settleCell} from "../engine/atomic/decisions.ts";
import {visible} from "../engine/intent.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import {linkGrants} from "../engine/skill-dsl/grants.ts";
import {heroCatalog} from "../content/hero-catalog.ts";
import {strikePrograms} from "../engine/skill-dsl/installed.ts";
import {permittedTarget,resolvePlan,revealCount,matchBonus,refused,normalizeStrike} from "../engine/skill-dsl/strike-book.ts";
import {stagedPrograms} from "../engine/skill-dsl/installed.ts";
import {adjusted,rewardRank,dueAt,keepBlock,vacancies,pendingAfter,contracted,firstUse,consumeAim,
  nextAim,damageReward,encodeAim} from "../engine/skill-dsl/staged-book.ts";
import {depart} from "../engine/atomic/staged.ts";
import {progressPrograms} from "../engine/skill-dsl/installed.ts";
import {paymentMatches} from "../engine/atomic/payment-check.ts";
import {brothersAt,brothersDecision} from "../tests/yizan-pilot.ts";
import {paidForm,earned,actualRecovery,eligibleRecipient,newBeneficiary,equipmentExit} from "../engine/skill-dsl/progress-book.ts";
import {material} from "../engine/intent.ts";
import {beginUse} from "../engine/conversions.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
import {reservePrograms} from "../engine/skill-dsl/installed.ts";
import {balance,ranked,suitExempt,departed,canAlternate,privateView,credit,escrowWindow} from "../engine/skill-dsl/reserve-book.ts";
import {reactionPrograms} from "../engine/skill-dsl/installed.ts";
import {canResolve,distinctStep,drawBranch,familyFlag,mirrorEvent,originalSet,pointBranch,restricted,suitBranch} from "../engine/skill-dsl/reaction-book.ts";
import {physicalRows,returnMatches} from "../engine/atomic/gift-return.ts";
import {giftActionMatches} from "../engine/atomic/gift-action.ts";
import {guoAt,guoDecision} from "../tests/guo-pilot.ts";
import {giftDecision} from "../tests/gifts.ts";
import {at07} from "../tests/h207.ts";
import {giftPrograms} from "../engine/skill-dsl/installed.ts";
import {absentNames,discardRequest,entryBound,paymentBound,exactGift,giftLimit,giftPhase,hasSum,payRanks,refillCount,useCredit} from "../engine/skill-dsl/gift-book.ts";
import {fieldPrograms} from "../engine/skill-dsl/installed.ts";
import {allowedGrant,canSwap,fieldBonus,fieldLimit,fieldQuota,privateStore,readyThreshold} from "../engine/skill-dsl/field-book.ts";
import {offerPrograms} from "../engine/skill-dsl/installed.ts";
import {branchOf,distinctFamily,inspected,offerCharge,offerSettlement} from "../engine/skill-dsl/offer-book.ts";
import {setPrograms} from "../engine/skill-dsl/installed.ts";
import {rankFor,rankRelation,searchNumber,selectedOrder,setMenu} from "../engine/skill-dsl/set-book.ts";
import {transferPrograms} from "../engine/skill-dsl/installed.ts";
import {allocations,allocationMoves} from "../engine/skill-dsl/transfer-book.ts";
import {targetRadius} from "../engine/atomic/transfers.ts";
import {interceptPrograms} from "../engine/skill-dsl/installed.ts";
import {discounted,gateAllows} from "../engine/skill-dsl/intercept-book.ts";
import {acceptsBill,hitGuard,replaceVerdict} from "../engine/atomic/intercepts.ts";
import {plans as records,scheduleOp} from "../engine/skill-dsl/record-book.ts";
import {admissibleEquipment,eligibleSeat,boundary,handDelta} from "../engine/atomic/records.ts";
import {challengePrograms} from "../engine/skill-dsl/installed.ts";
import {matchesOutcome,rankResult,targetAllows,wardExpires} from "../engine/atomic/challenges.ts";
import {randomIndex} from "../engine/zones.ts";
import {historyPrograms} from "../engine/skill-dsl/installed.ts";
import {committedEdit,distanceCredit,meetsThreshold,allNear} from "../engine/atomic/history.ts";
import {closingSettlement} from "../engine/skill-dsl/closing.ts";
import {drawDeficit,belowHand,giftPairs,bundles,enabled,eventRules,eventPrograms,turnBonus,nextPoint,branchPlan} from "../engine/atomic/events.ts";
import {actionPrograms,progressIndex,selectionState} from "../engine/atomic/actions.ts";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync, rmSync, writeFileSync} from "node:fs";
import {resolve, delimiter} from "node:path";
import {fileURLToPath} from "node:url";
import {nextVitals} from "../engine/health.ts";
import {nextUsage} from "../engine/usage.ts";
import {checkTransfers, locations} from "../engine/ledger.ts";
import {compileProgram} from "../engine/skill-dsl/compiler.ts";
import {atomicCapabilities} from "../engine/atomic/registry.ts";
import {lowerOperation} from "../engine/atomic/lower.ts";
import {definePack,readPack,loadPack,askOwner,actOn} from "../engine/ruleset/pack.ts";
import {cardAllowance} from "../engine/ruleset/permissions.ts";
import {compiledQueries,querySkills,materialFacts} from "../engine/atomic/queries.ts";
import {basePack,catalog} from "../engine/generated.ts";
import {command,project} from "../engine/kernel.ts";
import {validIntent,extended} from "../engine/intent.ts";
import {act, createGame} from "../engine/game.ts";
import {legalActions} from "../engine/rules.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {encode, newMatch, restore, submit, trySubmit} from "../engine/match.ts";
import {identity,generals} from "../standard/identity.ts";

const root=fileURLToPath(new URL("../",import.meta.url));
const formal=resolve(root,"formal"),work=resolve(root,".nsh/ci/reports/unified");
mkdirSync(work,{recursive:true});
rmSync(resolve(work,"differential.json"),{force:true});
rmSync(resolve(work,"axioms.log"),{force:true});
if(process.env.LEAN_BIN)process.env.PATH=process.env.LEAN_BIN+delimiter+process.env.PATH;
const lake=process.platform==="win32"?"lake.exe":"lake";
const rows=[], expected=[], counts={};
function record(input,result){
  rows.push(input);counts[input.domain]=(counts[input.domain]??0)+1;
  expected.push(result);
}
function add(input,run){
  let result;
  try{result={accepted:true,value:run()};}catch{result={accepted:false};}
  record(input,result);
}
for(let cap=0;cap<=6;cap++)for(let hp=-3;hp<=cap+1;hp++)for(let life=0;life<3;life++)
  for(let kind=0;kind<=6;kind++)for(let amount=0;amount<=5;amount++){
    const state={hp,cap,life},delta={kind,amount};
    add({domain:"health",state,delta},()=>nextVitals(state,delta));
  }
for(let attacks=0;attacks<=4;attacks++)for(const drank of [false,true])
  for(const wine of [false,true])for(const pending of [false,true])
    for(let mode=0;mode<=8;mode++)for(let limit=0;limit<=3;limit++){
      const state={attacks,drank,wine,pending};
      add({domain:"usage",state,mode,limit},()=>nextUsage(state,mode,limit));
    }

const grant=basePack.rules.find(r=>r.id===9);
assert.equal(grant?.point,"@unlimitedUse","Missing admitted unlimited-use source");
const edits=[{set:{n:0}},{set:{n:2}},{set:{n:-2}},{add:{n:-3}},{add:{n:4}},
  {floor:{n:0}},{floor:{n:3}},{ceiling:{n:0}},{ceiling:{n:2}},{fix:{n:0}},{fix:{n:2}}];
const sequences=[[],...edits.map(e=>[e]),...edits.flatMap(a=>edits.map(b=>[a,b]))];
for(const es of sequences)for(const base of [0,1,3])for(const native of [false,true])
  for(const source of ["present","missing","silenced","dead","other-seat"]){
    const people=Array.from({length:2},(_,owner)=>({alive:owner!==0||source!=="dead",hp:3,cap:4,hand:2,
      general:"",equipment:[],linked:false,faceDown:false,silenced:owner===0&&source==="silenced",
      skills:(source==="other-seat"?owner===1:owner===0&&source!=="missing")?["咆哮"]:[]}));
    const view={people,anchor:0,turn:1,extra:false,marks:[],stopped:false,stock:4,processing:[],extras:[]};
    const event={point:"@cardUsable",actor:0,target:null,name:"杀",family:"基本",amount:base,card:null};
    const restrictions=es.map((replace,i)=>({id:990001+i,point:"@cardUsable",bindTo:"actor",
      order:{layer:0,priority:es.length-i,later:false},requireAll:[],replace,body:"skip"}));
    const book=readPack(JSON.stringify({version:1,rules:[grant,...restrictions],labels:[]})).rules;
    record({domain:"quota",book,view,event,native},{accepted:true,
      value:cardAllowance(book,view,0,{name:"杀",family:"基本"},base,native)});
  }

let quotaGame=createGame(identity(5),0);
while(quotaGame.draft)quotaGame=act(quotaGame,legalActions(quotaGame)[0]);
assert.equal(quotaGame.prompt?.kind,"play");
const quotaActor=quotaGame.prompt.actor,printed=quotaGame.scenario.cards;
const slash=printed.findIndex(c=>c.name==="杀"),fan=printed.findIndex(c=>c.name==="朱雀羽扇");
assert.ok(slash>=0&&fan>=0);
quotaGame.drawPile=printed.map((_,i)=>i).filter(i=>i!==slash&&i!==fan);
for(const p of quotaGame.players){p.hand=[];p.equipment={};}
quotaGame.players[quotaActor].hand=[slash];quotaGame.players[quotaActor].equipment.weapon=fan;
const quotaBooks=[basePack,
  ...[{fix:{n:0}},{set:{n:2}},{ceiling:{n:2}},{add:{n:1}}].map(replace=>readPack(JSON.stringify({
    version:1,rules:[...basePack.rules,{id:991001,point:"@cardUsable",bindTo:"actor",order:{layer:0,priority:10,later:false},requireAll:[],replace,body:"skip"}],labels:[]}))),
  readPack(JSON.stringify({version:1,rules:[...basePack.rules,{id:991002,point:"@unlimitedUse",bindTo:"actor",order:{layer:0,priority:10,later:false},requireAll:[],replace:{fix:{n:0}},body:"skip"}],labels:[]}))];
for(const name of ["张飞","关羽"])for(const attacks of [0,1,2,70000])for(const sidi of [false,true])
  for(const paidWeapon of [false,true])for(const book of quotaBooks){
    quotaGame.players[quotaActor].general=generals.find(g=>g.name===name);
    assert.ok(quotaGame.players[quotaActor].general);
    quotaGame.turn.attacks=attacks;quotaGame.turn.flags=sidi?["sidi/1642"]:[];quotaGame.rules=book;
    const state=project(quotaGame),card=paidWeapon?fan:slash;
    const input=command({type:"play",actor:quotaActor,at:quotaGame.revision,card,
      target:(quotaActor+1)%quotaGame.players.length,...paidWeapon?{as:"杀"}:{}});
    record({domain:"intentQuota",state,command:input},{accepted:true,
      value:{valid:validIntent(state,input),extended:extended(state,input)}});
  }

const draw=who=>({act:{effect:{draw:{who,n:1}}}});
const health=who=>({act:{effect:{heal:{who,n:1}}}});
const basic=["skip",draw("owner"),draw("target"),health("target"),
  {act:{effect:"announce"}}, {act:{effect:{signal:{name:"nested"}}}}];
const predicates=["plainTurn",{living:{who:"target"}},{injured:{who:"owner"}},
  {all:{items:[]}},{any:{items:[]}},{not:{test:{living:{who:"target"}}}},
  {all:{items:[{living:{who:"target"}},{not:{test:{injured:{who:"target"}}}}]}},
  {any:{items:[{isActor:{who:"target"}},{isTarget:{who:"owner"}}]}}];
const programs=[...basic];
for(const a of basic)for(const b of basic){
  programs.push({seq:{first:a,rest:b}},{batch:{items:[a,"skip",b]}},{ask:{yes:a,no:b}});
  for(const test of predicates)programs.push({branch:{test,yes:a,no:b}});
}
for(const body of [...programs]){
  programs.push({repeat:{count:0,body}},{repeat:{count:2,body}},
    {forSeats:{seats:[0,2,4],body}},{forSeats:{seats:[],body}});
}
programs.push({forSeats:{seats:[0,1],body:{batch:{items:[draw("target"),
  {forSeats:{seats:[3,4],body:{branch:{test:{living:{who:"target"}},yes:draw("target"),no:"skip"}}}},
  health("target")]}}}});
for(const source of programs)add({domain:"compile",source},()=>compileProgram(source));

const key={owner:1,id:950001},title="原子契约";
for(const alive of [false,true])for(const extra of [false,true])
  for(const target of [null,2,99])for(const judgement of [false,true])
    for(const processing of [[],[1]]){
      const people=Array.from({length:3},()=>({alive,hp:alive?3:0,cap:4,hand:2,
        general:"",equipment:[],linked:false,faceDown:false,partner:"",skills:[],silenced:false}));
      const view={people,anchor:2,turn:1,extra,marks:[],stopped:false,stock:5,processing,extras:[]};
      const event={point:judgement?"判定牌生效后":"prepare",actor:0,target,name:"",family:"",amount:1,card:1};
      const operations=["announce",{mark:{n:key.id}},{signal:{name:"嵌套"}}];
      for(const who of ["owner","actor","target","current",{seat:{index:0}},{seat:{index:2}},{seat:{index:99}}]){
        operations.push({draw:{who,n:2}},{heal:{who,n:1}},{loseHp:{who,n:1}},
          {loseMaxHp:{who,n:1}},{extraTurn:{who}},{takeJudgement:{who}});
        for(const element of ["normal","fire","thunder"])operations.push({damage:{who,n:2,element}});
      }
      for(const operation of operations){
        add({domain:"lower",view,event,key,title,operation},()=>lowerOperation(view,event,key,operation,title));
        add({domain:"projection",view,event,key,title,operation},()=>expectedResult(view,event,key,operation));
      }
    }

// Exact transfer and delegation meet at zero HP, zero cap, an empty draw
// source, and a claim for a card that no longer occupies processing.
for(const hp of [-2,0,1,3,4])for(const stock of [0,1,3])for(const n of [1,3,4,5]){
  const person={alive:true,hp,cap:4,hand:2,general:"",equipment:[],linked:false,
    faceDown:false,partner:"",skills:[],silenced:false};
  const view={people:[person,person],stock,processing:[8,4,0],anchor:0,turn:3,
    extra:false,extras:[1,0],marks:[key],stopped:false};
  for(const card of [null,0,4,7]){
    const event={point:"判定牌生效后",actor:1,target:0,card,name:"",family:"",amount:n};
    const who="owner";
    for(const operation of [{mark:{n:key.id}},{takeJudgement:{who}},{draw:{n,who}},
      {loseHp:{n,who}},{heal:{n,who}},{loseMaxHp:{n,who}},{damage:{n,who,element:"normal"}}]){
      add({domain:"projection",view,event,key,title,operation},()=>expectedResult(view,event,key,operation));
    }
  }
}
let routingMoves=0;
for(const seed of [0,17,93]){
  let state=createGame(identity(5),seed);
  for(let step=0;step<100&&state.prompt;step++){
    const before=state,action=chooseBotAction(perspective(before,before.prompt.actor));
    state=act(before,action);
    const initial=Array.from(locations(before)),moves=state.transfers,seats=state.players.length;
    checkTransfers(before,state);
    record({domain:"routing",state:initial,moves,seats},{accepted:true,value:Array.from(locations(state))});
    routingMoves+=moves.length;
    if(moves.length){
      const changed=[{...moves[0],src:99},...moves.slice(1)];
      assert.throws(()=>checkTransfers(before,{...state,transfers:changed}),undefined,"Wrong source accepted");
      record({domain:"routing",state:initial,moves:changed,seats},{accepted:false});
      const duplicate=[moves[0],...moves];
      assert.throws(()=>checkTransfers(before,{...state,transfers:duplicate}),undefined,"Duplicate receipt accepted");
      record({domain:"routing",state:initial,moves:duplicate,seats},{accepted:false});
    }
  }
}
assert.ok(routingMoves>0,"No physical transfer was exercised");

const scenario={...identity(5),rulePack:definePack([{
  id:950001,title:"契约回复",point:"prepare",bindTo:"actor",
  body:{ask:{yes:draw("owner"),no:"skip"}},
}])};
let match=newMatch(scenario,0);
for(let i=0;i<100&&match.state.prompt?.title!=="契约回复";i++)
  match=submit(match,legalActions(match.state)[0]);
assert.equal(match.state.prompt?.title,"契约回复");
const serial=match.state.revision,owner=match.state.prompt.actor;
for(const stamp of [serial-1,serial,serial+1])for(let seat=0;seat<5;seat++)
  for(const accept of [false,true]){
    const before=encode(match),input={actor:seat,at:stamp,type:"choose",index:accept?0:1};
    const request={domain:"reply",serial,owner,reply:{serial:stamp,seat,accept}};
    const result=trySubmit(match,input);
    assert.equal(encode(match),before,"A command mutated its input match");
    if(!result.accepted){
      assert.equal(result.match,match,"Rejected input replaced its match");
      record(request,{accepted:false});
    }else{
      assert.equal(result.match.state.revision,serial+1);
      const recovered=restore(scenario,encode(result.match));
      assert.deepEqual(recovered.state,result.match.state);
      assert.equal(trySubmit(result.match,input).accepted,false,"Duplicate reply accepted");
      record(request,{accepted:true,value:{serial:result.match.state.revision,answer:accept}});
    }
  }

// Compare the production query dispatcher with the separately implemented
// Lean evaluator. The reference receives only observations and authorities.
// The user cannot supply a clause or the claimed set of successful rule IDs.
const queryOwners=[...new Set(compiledQueries.map(q=>q.key))];
function compareQuery(keys,point,facts){
  const entries=Object.entries(facts);
  add({domain:"query",keys,point,facts:entries},()=>querySkills(keys,point,facts).map(q=>[q.id,q.value]));
}
for(const row of compiledQueries){
  const facts=Object.fromEntries(row.conditions.map(c=>[c.fact,c.allowed[0]]));
  const keys=[row.key];
  assert(querySkills(keys,row.point,facts).includes(row),"Unreachable query "+row.id);
  compareQuery(keys,row.point,facts);
  compareQuery([],row.point,facts);
  compareQuery(queryOwners.filter(k=>k!==row.key),row.point,facts);
  for(const c of row.conditions){
    const missing={...facts};delete missing[c.fact];
    assert(!querySkills(keys,row.point,missing).includes(row),"Missing field matched "+row.id);
    compareQuery(keys,row.point,missing);
    for(const value of c.allowed)compareQuery(keys,row.point,{...facts,[c.fact]:value});
  }
}
const cardsuits=["♠","♥","♣","♦"];
for(const [name,,suit,,,,tag] of catalog)for(const zone of ["hand","storage","equipment"])
  for(const own of [true,false])for(const rescue of [true,false])for(const tint of cardsuits){
    compareQuery(queryOwners,"viewAs",materialFacts(zone,name,tag===1,tint,cardsuits[suit],own,rescue));
  }
for(const [face,,,,,,tag] of catalog)for(const hand of ["empty","nonempty"]){
  compareQuery(queryOwners,"prohibit",{face,shape:tag===1?"attack":tag===7?"challenge":"other",hand});
  compareQuery(queryOwners,"unlimitedRange",{face,shape:tag===6||tag===13?"trick":"other"});
}
for(const lord of ["yes","no"])for(const other of ["yes","no"])
  for(const faction of ["魏","蜀","吴","群","hidden"])
    compareQuery(queryOwners,"recoveryBonus",{lord,other,faction});

for(const lord of ["yes","no"])for(const need of ["slash","playSlash","evade"])
  compareQuery(queryOwners,"recruit",{lord,need});
for(const attacked of ["yes","no"])compareQuery(queryOwners,"skipPhase",{phase:"discard",attacked});
for(const zone of ["hand","storage","equipment"])for(const color of ["black","red"])
  compareQuery(queryOwners,"retrial",{zone,color});
const selections=[[],[0],[1],[2],[3],[0,0],[0,1],[1,0],[1,3],[0,1,2],[0,1,0]];
for(const a of actionPrograms)for(const pool of [[],[0],[1,0],[0,1,2]])for(const available of [[],[0],[1,0],[2,1,0]])
  for(const cards of selections)for(const seats of selections){
    add({domain:"selection",key:a.key,pool,available,selected:{cards,seats}},
      ()=>selectionState(a,pool,available,cards,seats));
  }
for(let limit=1;limit<=6;limit++){
  const marks=Array.from({length:limit},(_,i)=>"m"+i);
  for(let mask=0;mask<2**limit;mask++)for(const increment of [0,1,2,3,4,5,6,7,162]){
    const flags=["other",...marks.filter((_,i)=>mask&(1<<i)).reverse()];
    add({domain:"threshold",marks,flags,increment},()=>progressIndex(flags,marks,increment));
  }
}

for(let mask=0;mask<16;mask++)for(const suit of cardsuits)
  for(const paid of [0,1,2,3,162])for(const judging of [true,false]){
    const seen=cardsuits.filter((_,i)=>mask>>i&1);
    add({domain:"freshSuit",seen,suit,paid,judging},()=>distinctStep(seen,suit,paid,judging));
  }
for(const a of reactionPrograms){
  if(a.on==="freshSuit"||a.on==="injuredPoint")for(const linked of [true,false])
    for(const n of a.on==="freshSuit"?[0,1,2,3,4,5]:[0,1]){
      add({domain:"reactionBranch",id:a.id,n,linked},()=>{
        const b=a.on==="freshSuit"?suitBranch(a,n):pointBranch(a,n===1);
        if(!b)return null;
        const op=b[2][0],value=op==="draw"?drawBranch(b,linked):{cue:b[0],count:op==="damage"?b[2][2]:0};
        return {op,cue:value.cue,amount:value.count};
      });
    }
  if(a.on==="injured"){
    const bans=a.select.slice(1).map(name=>familyFlag(a,3,1,name));
    for(let mask=0;mask<8;mask++)for(const turn of [2,3,4])for(const actor of [0,1,2])for(const category of [0,1,2,3]){
      const flags=["other",a.key+"/event/23",...bans.filter((_,i)=>mask>>i&1)];
      add({domain:"handRestriction",flags,turn,actor,category},()=>restricted(flags,turn,actor,category));
    }
  }
}
for(let owner=0;owner<5;owner++)for(let linked=0;linked<5;linked++)for(let actor=0;actor<5;actor++)
  for(const used of [true,false])add({domain:"mirror",owner,linked,actor,used},()=>mirrorEvent(owner,linked,actor,used));
for(const total of [0,1,2,3,4,8,255])for(const spent of [0,1,2,3,4,8,254,255,256])for(const waiting of [true,false])
  add({domain:"pointGate",total,spent,waiting},()=>canResolve(total,spent,waiting));
for(const seats of [[],[1],[1,1],[0,2],[1,0,1],[0,1,2,3],[1,2,3,4,0]])for(let actor=0;actor<5;actor++)
  for(const minimum of [2,3,4,5,6])add({domain:"originalSet",seats,actor,minimum},()=>originalSet(seats,actor,minimum));

for(const active of [false,true])for(const leaves of [false,true])for(const hit of [false,true])for(const eqp of [false,true])
  add({domain:"preserveShown",active,hit,leaves,eqp},()=>{
    const s=active?{shown:{card:13,turn:1}}:{};
    if(leaves)depart(s,hit?13:20,eqp);
    return !!s.shown;
  });
for(const shown of [1,2,3,20])for(const turn of [1,2,3,5,20])for(const due of [null,1,2,3,5,20])
  for(const used of [false,true])for(const block of [false,true])
    add({domain:"nextPlay",shown,turn,due,used,block},()=>[dueAt(shown,turn,due??undefined,used),keepBlock(block,shown,turn)]);
for(const {general} of heroCatalog)for(const suppressed of [false,true])for(const changed of [false,true]){
  const version=general.versionKey??general.name;
  add({domain:"retained",version,suppressed,changed},()=>
    visible({pilot:{silenced:suppressed?[0]:[]}},{general:version,awakened:changed,returned:changed},0));
}
// Include both asymmetric receipt combinations. Neither a field threshold
// nor an unrelated growth receipt can confer the other's derived ability.
const linked=linkGrants(heroCatalog,fieldPrograms,progressPrograms);
for(const {general} of heroCatalog)for(const suppressed of [false,true])
  for(const awakened of [false,true])for(const returned of [false,true]){
    const version=general.versionKey??general.name;
    const grants=linked.filter(r=>r.version===version&&(r.receipt==="threshold"?awakened:returned));
    const spent=grants.map(r=>r.source);
    const keys=publicSkills({general,mountedSilence:suppressed,spent});
    assert.deepEqual(visible({pilot:{silenced:suppressed?[0]:[]}},{general:version,awakened,returned},0),keys);
    record({domain:"learnedSkills",version,awakened,returned,suppressed},{accepted:true,value:[grants,keys]});
  }
for(let owner=0;owner<5;owner++)for(const rng of [0,1,12345,0x7fffffff,0x80000000,0xffffffff])
  for(const pile of [[],[0],[20,90],[111,5,154,6,129],[3,47,110,16,114,138,71,5,130,159],
    Array.from({length:17},(_,i)=>(i*19+owner)%162)])
    for(const groups of [[],[0],[1],[3],[0,1,3],[3,1,0],[0,0,0,0],[1,0,1]]){
      add({domain:"pileSearch",pile,owner,rng,groups},()=>{
        const x=searchTrace(owner,pile,rng,groups);
        return [x.pile,x.rng,x.got,x.moves];
      });
    }
for(const a of refundPrograms){
  const id=a.id;
  for(let owner=0;owner<5;owner++)for(let recipient=0;recipient<5;recipient++)
    for(const stock of [false,true])for(let mask=0;mask<32;mask++){
      const used=[0,1,2,3,4].filter(i=>mask&(1<<i));
      add({domain:"refund",id,owner,recipient,used,stock},()=>[
        recipientAllowed(a,owner,recipient),refundAvailable(a,owner,recipient,used),
        returnDebt(a,owner===recipient,stock),rewardsDraw(a)]);
    }
  for(let initial=0;initial<=8;initial++)for(let paid=0;paid<=8;paid++)for(let debt=0;debt<=8;debt++)
    add({domain:"refundBatch",id,initial,paid,debt},()=>singleBatch(a,initial,paid,debt));
}
for(const a of counterPrograms){
  const id=a.id;
  for(let owner=0;owner<5;owner++)for(let source=0;source<=5;source++)for(let target=0;target<5;target++)
    for(const live of [false,true])for(const cards of [[],[0],[0,2,161],[88,1]]){
      const visible=owner===target?cards.map(i=>cardCode(target,i)):cards.length?[cardCode(target,null)]:[];
      add({domain:"counterMenu",id,owner,source,target,live,cards},()=>[
        scoped(a,owner,source?source-1:null,target),reactionMenu(a,cards.length>0,live),visible]);
    }
  for(let n=0;n<=9;n++)for(let m=0;m<=9;m++)for(const black of [false,true])
    for(const code of [0,1,162,163,164,325,326,488,489,652,813,814]){
      const {target,card}=decodeCard(code);
      add({domain:"counterGuard",id,n,m,black,code},()=>[
        compareHands(a,n,m),paidColour(a,black),target,card===null?0:card+1]);
    }
}
for(const a of stockPrograms){
  const id=a.id;
  if(a.stockRule==="exchange"){
    for(const spent of [false,true])for(let n=0;n<=6;n++)
      for(const groups of [[],[0],[1,2,3],[0,0,0],[0,1,2,3,0],[0,0,0,0,0,0]])
        for(const names of [[],["杀"],["杀","杀"],["杀","火杀","杀"],["闪","酒","桃","杀"]]){
          add({domain:"pilePayment",id,spent,n,groups,names},()=>[
            enough(a,spent,n,groups),extraLimit(a,names),limitMark(a)]);
        }
  }else{
    for(const again of [false,true])for(let family=0;family<4;family++)
      for(const got of [[],[0],[0,8],[8,0]])for(const paid of [[],[0],[8],[0,8],[8,0],[13],[0,13],[13,8,0]]){
        const left=needsUse(a,again,got);
        add({domain:"pileUse",id,family,got,paid,again},()=>[
          otherGroups(a,family),left,keepStock(left,paid),repeatMark(a)]);
      }
  }
}
for(const a of delayPrograms){
  const id=a.id;
  for(let owner=0;owner<5;owner++)for(let target=0;target<5;target++){
    if(a.delayRule==="reuse"){
      for(const source of [owner,(owner+1)%5])for(let suit=0;suit<4;suit++)for(let group=0;group<4;group++)
        for(const discarded of [false,true])for(const placed of [[],[0],[1],[2,1]]){
          const card=owner*4+suit,seq=1+card+target;
          add({domain:"delayOrigin",id,owner,source,group,suit,discarded,placed,target,card,seq},()=>[
            discardOrigin(a,owner,source,group,suit,discarded),availableDelay(a,owner,target,placed),delayKind(a),
            ticketMark(a,owner,card),issuedMark(a,seq)]);
        }
    }else{
      const start=startMark(a,owner),finish=finishMark(a,owner);
      for(let phase=0;phase<6;phase++)for(const skipped of [false,true])for(const hits of [0,1,3,9])
        for(const flags of [[],[start],[finish],[startMark(a,(owner+1)%5)]]){
          add({domain:"delayOpening",id,owner,target,flags,phase,skipped,hits},()=>[
            judgeOpening(a,owner,target,flags,phase,skipped),start,finish,rewardMiss(a,hits)]);
        }
    }
  }
}
for(const a of judgmentPrograms){
  const id=a.id;
  if(a.judgmentRule==="paid"){
    const cap=4;
    for(let owner=0;owner<5;owner++)for(let target=0;target<5;target++)for(let suit=0;suit<4;suit++)
      for(let group=0;group<4;group++)for(const hp of [-1,0,1,3,4,5]){
        const f=familyOf(group),mark=familyMark(a,f),exclude=excludeSeat(a,target);
        for(const flags of [[],[mark],[exclude],[mark,exclude],[excludeSeat(a,(target+1)%5)]]){
          add({domain:"trialRules",id,owner,target,flags,suit,group,hp,cap},()=>[
            mark,unusedFamily(a,flags,f),woundedSeat(a,flags,owner,target,hp,cap),finalColor(a,suit%2===0),drawJudgment(a,hp,cap),exclude]);
        }
      }
  }else{
    for(let owner=0;owner<5;owner++)for(const seq of [1,4,12])for(const kind of ["link","flip","shield"])
      for(const active of [false,true])for(const accept of [false,true]){
        const t={owner,seq,program:id,turn:2,actor:1,edit:0,kind:"flip",active};
        for(const tickets of [[],[t],[{...t,seq:seq+1},t,{...t,owner:(owner+1)%5}]]){
          add({domain:"orientationRules",id,owner,seq,tickets,kind,active,accept},()=>[
            orientationEvent(a,kind,active)??null,statusGrant(a,accept),statusMark(a,seq),remainingTickets(tickets,owner,seq)]);
        }
      }
  }
}
for(const a of suitPrograms){
  const id=a.id;
  if(a.suitRule==="distinct"){
    for(let n=0;n<=5;n++)for(let bits=0;bits<4**n;bits++)for(const hp of [-1,2,3]){
      const scraps=Array.from({length:n},(_,i)=>(bits>>(2*i))&3),cap=3;
      add({domain:"distinctSuits",id,scraps,hp,cap},()=>[distinctSuits(a,scraps),benefits(a,hp,cap)]);
    }
  }else{
    for(let owner=0;owner<5;owner++)for(let target=0;target<5;target++)for(let suit=0;suit<4;suit++){
      const paid=pickedSeat(a,target),lock=blockedSuit(a,owner,suit);
      for(const flags of [[],[paid],[a.key],[a.key,paid],[a.key,pickedSeat(a,(target+1)%5)]])
        for(const plays of [[],[5],[2,0],[9,8,0,5,2,5]]){
          const hand=[0,2,5];
          add({domain:"suitPayment",id,owner,target,flags,suit,hand,plays},()=>[
            unusedTarget(a,flags,owner,target),[a.key,paid,lock],penalizeSuit(a,suit),playableHand(hand,plays),stopped(a)]);
        }
    }
  }
}
for(const a of claimPrograms){
  const id=a.id;
  const sets=Array.from({length:16},(_,m)=>[7,4,2,9].filter((_,i)=>m&(1<<i)));
  if(a.claimKind==="reclaim"){
    for(let n=0;n<=a.meter[1];n++)for(const active of sets)for(const issued of sets)
      add({domain:"claimMeter",id,n,active,issued},()=>{
        const cards=resolvingCards(issued,active);
        return [openingCounts(a),cards,drawInterval(n,cards.length),debitMeter(a,n)??null];
      });
  }else if(a.claimKind==="contrast"){
    for(let n=0;n<=a.meter[1];n++)for(const hand of [...sets,[0,4,9,7,3,8,11],[2,6,10,14]])for(let mask=0;mask<16;mask++)
      for(const taken of [0,1,2,4,7])add({domain:"suitGroups",id,n,hand,mask,taken},()=>{
        const suits=hand.map(k=>k%4),paid=paymentCards(hand,suits,mask);
        return [presentSuits(suits),priceSuits(a,n,suits),paid,comparePaid(a,paid.length,taken),creditMeter(a,n)??null];
      });
  }else{
    const round=3;
    for(let owner=0;owner<5;owner++)for(let m=0;m<32;m++)for(const last of [0,2,3,4]){
      const factions=[0,1,2,3,4].map(i=>m&(1<<i)?a.select[3]:"蜀");
      for(const live of [[0,1,2,3,4],[0,2,3],[owner]])add({domain:"delegate",id,owner,live,factions,last,round},
        ()=>[factionDelegate(a,owner,live,factions),roundOpen(last,round)]);
    }
  }
}
for(const a of phasePrograms){
  const id=a.id;
  if(a.phaseCost==="exchange"){
    for(let available=0;available<=9;available++)for(let mask=0;mask<2**a.prices.length;mask++)
      add({domain:"phaseSelection",id,available,mask},()=>{
        const {prices,skipped,overlap,flip}=phasePrices(a,mask);
        return [phaseSubset(a,available),skipped.map(p=>phaseList.indexOf(p)),overlap,flip,
          prices.map(r=>[r.cue,r.reply==="block"])];
      });
    for(let subset=0;subset<32;subset++)for(let owner=0;owner<5;owner++)for(const prior of [null,0,1,2,3,4]){
      const seats=[0,1,2,3,4].filter(i=>subset&(1<<i));
      add({domain:"phaseOpponents",id,seats,owner,prior},()=>{
        const targets=nextOpponent(a,owner,prior,seats),codes=phaseMenu(a,targets);
        return [targets,codes,codes.map(code=>a.use[1][code%a.use[1].length])];
      });
    }
  }else{
    const old=2;
    for(const turn of [2,3,5])for(let past=0;past<=6;past++)for(let earned=0;earned<=6;earned++)
      for(let hp=-2;hp<=10;hp++)add({domain:"phaseSettlement",id,old,turn,past,earned,hp},()=>{
        const total=turnDamage(old,turn,past,earned);
        return [total,healthThreshold(a,total,hp)];
      });
  }
}
for(const a of collectionPrograms){
  const id=a.id;
  if(a.collection==="visit"){
    const layouts=Array.from({length:32},(_,mask)=>[0,1,2,3,4].filter(i=>mask&(1<<i)));
    for(let n=6;n<=9;n++)layouts.push(Array.from({length:n},(_,i)=>i));
    for(const live of layouts)for(let owner=0;owner<Math.max(5,live.length);owner++)
      for(let first=0;first<=Math.max(5,live.length);first++)
        add({domain:"visitSeats",id,live,owner,first},()=>visitSeats(a,live,owner,first));
    for(let suit=0;suit<4;suit++)for(const hand of [[],[7],[7,4],[0,7,4,16,93]])
      for(const card of [0,4,7,34,93])for(let index=0;index<=hand.length;index++)
        add({domain:"visitRoute",id,suit,hand,index,card},()=>[receiveSuit(a,suit),hand[index]??null,removeHeld(hand,card)]);
  }else{
    for(let before=0;before<=6;before++)for(let moved=0;moved<=6;moved++)for(let owned=0;owned<=10;owned++)
      add({domain:"equipmentDiscount",id,before,moved,owned},()=>{
        const credit=exitCredit(a,before,moved);
        return [credit,discountPrice(a,credit,owned)];
      });
    const names=["基本","锦囊","延时","装备"];
    for(let n=0;n<=Math.min(4,a.cost[2]+1);n++)for(let bits=0;bits<4**n;bits++){
      const families=Array.from({length:n},(_,i)=>names[(bits>>(2*i))&3]);
      add({domain:"absentFamily",id,families},()=>{
        const {offer,range,branch}=absentFamily(a,families);
        return [offer,range,branch];
      });
    }
    for(const flags of [[],[a.key],[a.key+"-other/range"],[distanceFlag(a)],[distanceFlag(a),a.key]])
      for(const family of [...names,""])add({domain:"paidDistance",id,flags,family},()=>distanceScope(a,flags,family));
  }
}
// Isolate a single transition under additional reactions or permissions.
// These are unit inputs, never admitted as custom identity scenarios.
for(const [seed,revision,rule] of [
  [1,19,{point:"获得牌后",body:askOwner(actOn("announce"))}],
  [1,19,{point:"@canDiscard",replace:{fix:{n:0}}}],
  [13,91,{point:"@canSave",replace:{fix:{n:0}}}],
  [13,91,{point:"@canRespond",replace:{fix:{n:0}}}]
]){
  let match=structuredClone(caiAt(seed,revision));
  match.state.rules=loadPack(true,definePack([{id:99701,bindTo:"actor",title:"测试询问",...rule}]));
  for(let step=0;step<6;step++){
    const state=project(match.state),input=legalActions(match.state)[0],action=command(input);
    match=submit(match,input);
    const next=project(match.state);
    function compare(target,expected){
      const entry={action,next:target};
      const verdict=sequenceMatches(state,target,action);
      assert.equal(verdict,expected,rule.point);
      add({domain:"sequenceStep",state,entry},()=>verdict);
    }
    compare(next,true);
    const bad=structuredClone(next);
    if(next.series.due){
      bad.series.due.depth++;
      if(step===0){
        assert.equal(match.state.prompt.title,"测试询问");
        assert(!next.series.menu);
        const lost=structuredClone(next);delete lost.series.due;
        compare(lost,false);
      }else assert.equal(next.series.menu.stage,"pay");
    }else if(rule.point==="@canDiscard"){
      assert.equal(next.series.empty.branch,"discard");
      assert.deepEqual(next.series.empty.cards,[]);
      delete bad.series.empty;
    }else{
      assert.equal(next.series.notice.branch,"discard");
      bad.series.notice.face="桃";
    }
    compare(bad,false);
    if(!next.series.due)break;
  }
}
for(let round=1;round<=3;round++)for(let event=1;event<=4;event++)
  for(let spent=0;spent<=3;spent++)for(let denied=0;denied<=4;denied++)
    add({domain:"rescueWindow",round,event,spent,denied},()=>roundAvailable(round,event,spent,denied));
for(let mask=0;mask<32;mask++)for(let owner=0;owner<5;owner++)for(let patient=0;patient<5;patient++){
  const live=[0,1,2,3,4].filter(i=>mask&(1<<i));
  add({domain:"rescueHelpers",live,owner,patient},()=>helpers(live,owner,patient));
}
for(const paid of [false,true])for(const dying of [false,true])
  for(const allowed of [false,true])for(const playable of [false,true])
    add({domain:"rescueGate",paid,dying,allowed,playable},()=>canRescue(paid,dying,allowed,playable));
for(const saved of [null,0,1,5,9,21])for(let depth=0;depth<23;depth++)
  add({domain:"sequenceDepth",saved,depth},()=>resumes(saved??undefined,depth));
for(const a of sequencePrograms){
  const id=a.id;
  if(a.sequence==="intervention"){
    for(let n=0;n<=a.price[3]+1;n++)for(let bits=0;bits<4**n;bits++){
      const suits=Array.from({length:n},(_,i)=>(bits>>(2*i))&3);
      add({domain:"suitPrice",id,suits},()=>[paymentSize(a,n),completeSuits(a.price[3],suits)]);
    }
  }else{
    for(const prior of [[],["杀"],["杀","杀"],["杀","无中生有"],["桃","杀","酒"]])
      for(const [name,family] of [["杀","基本"],["桃","基本"],["南蛮入侵","锦囊"],["乐不思蜀","延时"],["八卦阵","装备"]])
        for(let index=0;index<5;index++)add({domain:"playNames",id,prior,name,family,index},()=>{
          const names=remember(a,prior,name,family);
          return [names,atPosition(a,names,index)??null];
        });
  }
}
for(const a of decisionPrograms){
  const version=a.versionKey;
  if(a.decision==="matrix"){
    for(let row=0;row<=a.orders.length;row++)for(let column=0;column<=a.answers.length;column++){
      for(let owned=0;owned<12;owned++)add({domain:"decisionCell",version,row,column,owned},()=>{
        const cell=decideCell(a,row,column);
        if(!cell)throw RangeError("Outside matrix");
        return [branch(cell,owned),paymentCount(cell,owned)];
      });
      if(a.cells[row]?.[column]?.[0]!=="damage")continue;
      for(let actor=0;actor<8;actor++)for(let target=0;target<8;target++)if(actor!==target)
        add({domain:"decisionImpact",version,row,column,actor,target},()=>{
          const players=Array.from({length:8},(_,seat)=>({seat,life:"alive",hand:[],equipment:{}}));
          const g={players,revision:8,turn:{number:1,phase:"play",seat:actor}};
          const w={versionKey:version,actor,turn:1,openingRevision:7};
          const [hit,draw]=settleCell(g,w,[],8,target,row,column).after;
          return [hit.target,hit.source===null?0:hit.source+1,hit.damage,draw.actor,draw.count];
        });
    }
  }else{
    for(let hp=0;hp<=10;hp++)for(const raw of ["闪","杀","火杀","雷杀","桃","酒","决斗"])
      for(const used of ["","闪","杀","火杀","雷杀","桃","酒","决斗"])
        for(const active of [false,true])for(const virtual of [false,true])
          add({domain:"conditionalFace",version,active,hp,raw,used,virtual},()=>
            [faceAt(active?a:undefined,hp,raw),active&&announced(a,hp,raw,used,virtual)]);
  }
}
for(const count of [0,1,2,5,17])for(const gear of [[],[0],[3,9,22,5,12]])for(const delay of [[],[4],[1,27,7]])
  add({domain:"blindSource",count,gear,delay},()=>sources(count,gear,delay));
for(let bits=0;bits<32;bits++)for(let who=0;who<5;who++)for(let seat=0;seat<5;seat++){
  const pending=[2,1,3,4,0].filter(i=>bits>>i&1);
  add({domain:"drawClaim",pending,add:who,seat},()=>{
    const rest=pending.slice();deferDraw(rest,who);
    const before=rest.slice();consumeDraw(rest,seat);
    return [before,rest];
  });
}
for(const a of strikePrograms){
  const version=a.versionKey;
  for(let bits=0;bits<32;bits++)for(let target=0;target<5;target++){
    const targets=[0,1,2,3,4].filter(i=>bits>>i&1);
    add({domain:"strikeTarget",version,targets,target},()=>permittedTarget(a,targets,target));
  }
  if(a.strike==="eachTarget"){
    for(const attack of a.plans.keys())for(const reply of a.plans.keys())
      add({domain:"sealedCounter",version,attack,reply},()=>resolvePlan(a,attack,reply)?.cue??a.contest[3]);
    continue;
  }
  for(let bits=0;bits<16;bits++){
    const inks=[0,1,2,3].filter(i=>bits>>i&1);
    for(const materials of [[],[0],[1],[2],[3],[0,0],[1,2],[2,3,0]])
      add({domain:"suitGate",inks,materials},()=>refused(inks,materials));
    for(let k=0;k<85;k++){
      const pile=k===0?[]:k<5?[k-1]:k<21?[(k-5)>>2,(k-5)&3]:[(k-21)>>4,(k-21)>>2&3,(k-21)&3];
      add({domain:"reservedGroup",version,inks,pile},()=>{
        const cards=pile.slice(0,revealCount(a,inks.length));
        return [cards,[matchBonus(a,inks,cards)]];
      });
    }
  }
  for(const active of [false,true])for(const armed of [false,true])for(const face of ["杀","火杀","雷杀","闪","桃"])
    add({domain:"weaponFilter",active,armed,face},()=>normalizeStrike(active,armed,face));
}
for(const a of stagedPrograms){
  const version=a.versionKey;
  if(a.flow==="deferred")for(let left=1;left<=13;left++)for(let right=1;right<=13;right++)
    add({domain:"shownRank",version,left,right},()=>[adjusted(a,left),rewardRank(a,left),+(adjusted(a,left)>right)]);
  if(a.flow==="equip"){
    const subsets=Array.from({length:1<<a.slots.length},(_,bits)=>a.slots.filter((_,i)=>bits>>i&1));
    for(const taken of subsets)for(const disabled of subsets)
      add({domain:"emptyEquipment",version,taken,disabled},()=>{
        const slots=vacancies(a,taken,disabled);
        return [slots,slots.length?pendingAfter(slots,slots[0]):[]];
      });
  }
  if(a.flow==="extend"){
    for(const paid of [0,1,2,3,5,13,162])for(let gap=1;gap<=10;gap++)for(const family of ["基本","装备","锦囊","延时",""])
      for(const started of [false,true])add({domain:"paidRange",paid,gap,family,started},
        ()=>[contracted(gap,paid),+firstUse(a,paid,started,family)]);
    for(const hit of [0,1,2,3,20])for(const settled of [true,false])
      add({domain:"damageReward",version,hit,settled},()=>damageReward(a,hit,settled));
  }
}
for(let seat=0;seat<10;seat++)for(const victim of [null,0,1,2,3,4,5,6,7,8,9])
  add({domain:"victimCode",seat,victim},()=>encodeAim({seat,victim:victim??undefined}));
for(const xs of [[],[{seat:1}],[{seat:1},{seat:2},{seat:4}],[{seat:3,victim:1},{seat:3,victim:2},{seat:3,victim:4}],
  [{seat:1,victim:2},{seat:3,victim:2},{seat:1,victim:4},{seat:3,victim:1}]]){
  for(const x of [...xs,{seat:3,victim:7},{seat:9}])for(const paid of [1,2,4,8])for(const count of [1,2,3,4,5])
    add({domain:"primaryChoice",ids:xs.map(encodeAim),choice:encodeAim(x),paid,count},()=>{
      const rest=consumeAim(xs,x);
      return [rest.map(encodeAim),[+nextAim(count,paid,rest.length)]];
    });
}

for(let actor=0;actor<5;actor++){
  for(const past of [[],[0],[1,2],[4,0,2],[0,1,2,3,4]])for(const chose of [false,true])for(const drew of [false,true])
    add({domain:"rememberDraw",past,actor,chose,drew},()=>newBeneficiary(past,actor,chose,drew));
  for(const owner of [0,1,3,4])for(const [phase,name] of ["prepare","judge","draw","play","discard","end"].entries())
    for(const turn of [0,1,73])for(const amount of [0,1,3])
      add({domain:"actualHeal",phase,actor,owner,turn,amount},()=>actualRecovery(name,owner,actor,turn,amount));
  const slot=4+4*actor;
  for(let src=0;src<23;src++)for(let dst=0;dst<23;dst++)
    add({domain:"lossIndex",src,dst,slot},()=>equipmentExit(src,dst,slot));
}
for(const life of [0,1,2])for(let hp=-2;hp<8;hp++)for(const cap of [1,3,4,5,6])
  add({domain:"livingWound",life,hp,cap},()=>eligibleRecipient(life,hp,cap));
for(const minimum of [1,3,5,255])for(const uses of [0,1,2,3,4,5,255,256])for(const prepare of [false,true])
  add({domain:"commitLimit",minimum,uses,prepare},()=>earned(uses,minimum,prepare));
for(const a of progressPrograms.filter(a=>a.watch==="conversion")){
  const j=catalog.findIndex(row=>row[1]!==0),k=catalog.findIndex((row,i)=>i!==j&&row[1]!==0);
  const owned=[19,j,k,slash].filter((id,i,ids)=>ids.indexOf(id)===i);
  for(const awake of [false,true])for(const kind of [2,6])
    for(const costs of [[],[19],[j],[19,j],[j,19],[j,k],[19,19],[19,j,k],[19,162]])
      for(const name of ["杀","雷杀","火杀","酒","桃","闪"]){
        const command={kind,choice:a.wire.choice,costs,name,stamp:2,actor:1,targets:[]};
        add({domain:"taggedPair",command,awake,owned},()=>{
          const paid=paidForm(a,awake,owned,costs,id=>catalog[id][1]===0);
          return {paid,receipts:paid?beginUse([],command):[]};
        });
      }
}
// Both rule editions use the same VM instruction. Check the interpretation
// independently at every hand-limit boundary, including negative limits.
for(const edition of [0,1])for(const eligible of [0,1])
  for(let hand=0;hand<=12;hand++)for(let allowance=-2;allowance<=10;allowance++){
    const value=runtimeRule("closePlay",hand,allowance,eligible,edition);
    const over=hand>Math.max(allowance,0);
    assert.equal(value,eligible&&(edition||over)?2:over?3:1);
    record({domain:"phaseRoute",hand,allowance,eligible,edition},{accepted:true,value});
  }
for(const edition of [0,1]){
  const {end}=phaseSample(edition);
  for(const n of [29,30,31,33,35,37]){
    function compare(trace,expected,edit){
      const [state,entry]=structuredClone([trace.moves.at(-2).next,trace.moves.at(-1)]);
      edit?.(entry.next.phaseWindow,entry.action,state);
      const ok=phaseStep(state,entry.next,entry.action);
      assert.equal(ok,expected,"phase receipt at "+state.revision);
      record({domain:"phaseChoice",state,entry},ok?
        {accepted:true,value:[phaseRequest(state),phaseAnswer(state,entry.action)]}:{accepted:false});
    }
    const open=end(n).trace;
    compare(open,true);
    compare(open,false,w=>w.answer.push(1));
    if(!open.moves.at(-1).next.phaseWindow.request.length)continue;
    compare(open,false,w=>w.request[0]++);
    compare(open,false,w=>w.request[1]++);
    compare(open,false,(_,a)=>a.kind=0);
    compare(open,false,(_,a,s)=>s.flags.push("usedAttack"));
    for(const i of [0,1]){
      const answer=end(n,i).trace;
      compare(answer,true);
      compare(answer,false,w=>w.answer=[]);
      for(const j of [0,1,2,3])compare(answer,false,w=>w.answer[j]++);
      compare(answer,false,(_,a)=>a.choice=1-i);
      compare(answer,false,(_,a)=>a.actor++);
      compare(answer,false,(_,a)=>a.kind=4);
    }
  }
}
// Observe both printed uses and actual replies, including the threshold
// crossed by a separate seat's action before the fourth payment.
for(const [seed,n] of [[1,5],[1,6],[1,37],[1,69],[1,70],[9,10],[9,27]]){
  const m=brothersAt(seed,n),a=brothersDecision(m.state);
  const base=project(m.state),step={action:command(a),next:project(submit(m,a).state)};
  function compare(expected,edit){
    const [state,entry]=structuredClone([base,step]);
    edit?.(entry.next.pilot.paymentTracks,entry,state);
    const ok=paymentMatches(state,entry.next,entry.action);
    assert.equal(ok,expected,"tagged payment at "+n);
    record({domain:"paymentTrack",state,entry},ok?{accepted:true,value:true}:{accepted:false});
  }
  compare(true);
  compare(false,x=>x[0].uses++);
  compare(false,x=>x[0].program++);
  compare(false,x=>x[0].owner++);
  compare(false,x=>x[0].discount=x[0].discount?0:1400004);
  compare(false,x=>x.push({...x[0]}));
  compare(false,x=>x.length=0);
  if(n===69){
    compare(false,(_,e)=>e.next.ticks=[]);
    continue;
  }
  compare(false,(_,e)=>e.action.choice=0);
  compare(false,(_,e)=>e.action.actor++);
  compare(false,(_,e)=>e.next.transfers[0].dst=1);
  if(step.action.costs.length===2){
    compare(false,(_,e)=>e.action.costs.reverse());
    compare(false,(_,e)=>{const ms=e.next.transfers;[ms[0],ms[1]]=[ms[1],ms[0]];});
  }
  // Isolated ledger checks use two subscriptions. These artificial
  // positions never enter a match or count as roster admission.
  if(n===6)for(const valid of [false,true])compare(valid,(_,e,s)=>{
    for(const p of [s,e.next]){
      p.people[1].general=s.people[0].general;
      p.pilot.paymentTracks.push({owner:1,program:1400003,uses:3,discount:1400004});
    }
    if(!valid)e.next.pilot.paymentTracks[1].uses++;
  });
}
// Reconstruct the formerly offered self-save from the last legal command.
// The same payment must work after lifting temporary skill suppression.
{
  const ids=[363,2468,228,13676,3521].map(id=>"msgs-"+id+"-classic");
  let m=newMatch(installedIdentity(ids),10328);
  while(m.state.revision<253)m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt.actor)));
  const base=project(m.state);
  assert.deepEqual([base.pilot.silenced,base.people[1].hand,base.pilot.paymentTracks],
    [[1],[19],[{owner:1,program:1400003,uses:9,discount:1400004}]]);
  for(const silenced of [[],[1],[2]])for(const choice of [0,2469,2470])for(const awake of [false,true]){
    const state=structuredClone(base);
    Object.assign(state,{revision:254,actor:1,prompt:5,demand:4,patient:1});
    Object.assign(state.people[1],{hp:0,life:1});
    state.pilot.silenced=silenced;
    state.pilot.paymentTracks[0].discount=awake?1400004:0;
    const command={kind:6,choice,costs:[19],name:"桃",stamp:254,actor:1,targets:[]};
    const ok=choice===2469&&awake&&!silenced.includes(1);
    assert.equal(material(state,state.people[1],command),ok);
    assert.equal(validIntent(state,command),ok);
    add({domain:"taggedAuthority",state,command},()=>({paid:material(state,state.people[1],command),valid:validIntent(state,command)}));
  }
}
for(const a of reservePrograms){
  if(a.trigger==="afterDamage")for(const held of [0,1,2,3,4,5,6,7,12,162])
    for(const source of [0,1,2,3,4,5,6,7,12,162])for(const payable of [...new Set([0,1,2,3,4,5,6,7,12,162,held])])
      for(const edition of [0,1])
        add({domain:edition?"balanceBatch":"balanceHands",id:a.id,held,source,payable},
          ()=>balance(a,held,source,payable,edition)??null);
  if(a.trigger==="beforeHit")for(const flags of [[],["other"],[a.prevent[4]+"0"],[a.prevent[4]+"4",a.prevent[4]+"2"]])
    for(let seat=0;seat<5;seat++)for(let suit=0;suit<4;suit++)
      add({domain:"suitException",flags,seat,suit},()=>suitExempt(flags,seat,suit));
  if(a.trigger==="alternate")for(const hit of [null,a.id-1,a.id,a.id+1])for(const dead of [false,true])
    add({domain:"deathCredit",id:a.id,hit,dead},()=>credit(a.id,hit??undefined,dead));
}
for(const hands of [[null,null,null,null,null],[0,0,0,0,0],[1,0,3,null,3],[0,1,2,3,4],[4,3,2,1,0],
  [null,12,12,1,null],[5,null,5,null,null],[null,null,null,1,null],[3,10,1,10,1]])
  for(let actor=0;actor<5;actor++)for(const greatest of [false,true])for(const other of [false,true])
    add({domain:"rankHands",hands,actor,greatest,other},()=>ranked(["hand",greatest?"max":"min",other?"other":"all"],actor,
      hands.map(n=>n??-1)));
for(let mask=0;mask<32;mask++){
  const facts=Array.from({length:5},(_,i)=>!!(mask>>i&1));
  add({domain:"stillOwned",facts},()=>departed(...facts));
  if(mask<8)add({domain:"alternate",facts:facts.slice(0,3)},()=>canAlternate(...facts.slice(0,3)));
}
for(let owner=0;owner<5;owner++)for(let target=0;target<5;target++){
  for(const agree of [false,true])add({domain:"privateHand",owner,viewer:target,agree},()=>privateView(owner,target,agree));
  for(const slash of [false,true])for(const live of [false,true])for(const amount of [0,1,2,5])
    add({domain:"escrowWindow",owner,target,amount,slash,live},()=>escrowWindow(owner,target,slash,amount,live));
}

// Isolate the printed card menu from other parts of the transition.
// Keep the real end phase, equipment and turn restrictions unchanged.
{
  const base=project(guoAt(12,122).state);
  for(const id of catalog.keys()){
    const state={...base,usage:{...base.usage,attacks:9},
      people:base.people.map((p,i)=>i===base.owner?{...p,hand:[id]}:p)};
    add({domain:"giftTargets",state,id},()=>physicalRows(state,id));
  }
}
for(const [seed,n] of [[1,19],[1,24],[1,25],[1,26],[1,44],[1,60],[12,122]]){
  const m=guoAt(seed,n),state=project(m.state),a=guoDecision(m.state);
  const action=command(a),next=project(submit(m,a).state);
  function compare(entry,expected){
    const ok=returnMatches(state,entry.next,entry.action);
    assert.equal(ok,expected,"discard return at "+n);
    record({domain:"giftReturn",state,entry},ok?{accepted:true,value:true}:{accepted:false});
  }
  compare({action,next},true);
  const bad=structuredClone(next);
  if(bad.pilot.recovery)delete bad.pilot.recovery;
  else bad.pilot.recovery={possible:[],required:[],menu:[],played:[45]};
  compare({action,next:bad},false);
  if(action.kind===0)for(let choice=0;choice<state.count;choice++){
    if(choice!==action.choice)compare({action:{...action,choice},next},false);
  }
}
// Check actual payment boundaries, including an accepted zero-card
// refill whose physical moves are indistinguishable from declining it.
for(const a of giftPrograms.filter(a=>a.trigger==="activate")){
  const inspecting=a.target==="inspectOther";
  for(const start of inspecting?[5,61]:[5]){
    let match=inspecting?guoAt(1,start):at07(a.versionKey,start);
    for(let index=0;index<20;index++){
      const state=project(match.state);
      const input=inspecting?guoDecision(match.state):giftDecision(match.state,a.versionKey);
      const action=command(input);
      match=submit(match,input);
      const next=project(match.state);
      function compare(current,entry,ok){
        const verdict=giftActionMatches(current,entry.next,entry.action);
        assert.equal(verdict,ok,a.key+" at "+state.revision);
        record({domain:"giftAction",state:current,entry},verdict?{accepted:true,value:true}:{accepted:false});
      }
      compare(state,{action,next},true);
      const suppressed=structuredClone(state);
      suppressed.pilot.silenced=[state.actor];
      compare(suppressed,{action,next},false);
      if(state.pilot.giftChoice){
        for(let choice=0;choice<state.count;choice++)if(choice!==action.choice)
          compare(state,{action:{...action,choice},next},false);
        const wrong=structuredClone(state);
        wrong.pilot.giftChoice.menu[0].push(777);
        compare(wrong,{action,next},false);
      }
      if(next.pilot.giftChoice){
        const bad=structuredClone(next);
        delete bad.pilot.giftChoice;
        compare(state,{action,next:bad},false);
      }else{
        if(next.pilot.giftRefill!==undefined){
          const bad=structuredClone(next);
          delete bad.pilot.giftRefill;
          compare(state,{action,next:bad},false);
        }
        break;
      }
    }
    assert(!project(match.state).pilot.giftChoice);
  }
}
const rankSets=[[],[1],[13],[13,13],[2,11],[2,3,7],[5,5,3],[2,2,2,2],[1,2,4,8,13],[13,1,9,12,1,13]];
for(const ranks of rankSets)for(let n=0;n<=30;n++)
  add({domain:"giftCost",ranks,n},()=>({any:hasSum(ranks,n),prefixes:payRanks(ranks,n)}));
const faces=[[],["闪"],["杀"],["火杀","雷杀"],["杀","杀","闪"],["桃","酒","火杀"],["雷杀","桃","闪","雷杀"]];
for(const names of faces)for(const held of faces)for(const left of [0,1,2,3,4,5,162])
  add({domain:"giftNames",names,held,left},()=>({eligible:names.filter((_,i)=>absentNames(names,held)[i]),
    refill:refillCount(names,left)}));
for(let mask=0;mask<32;mask++){
  const facts=Array.from({length:5},(_,i)=>!!(mask&(1<<i)));
  add({domain:"giftCredit",facts},()=>useCredit(...facts));
}
for(let n=0;n<=162;n++)for(const paid of new Set([0,1,Math.max(0,n-1),n,n+1])){
  add({domain:"giftBound",n,paid},()=>[entryBound(n),paymentBound(n,paid)]);
}
for(const version of new Set([...giftPrograms.map(a=>a.versionKey),"unbound"]))
  for(const phase of ["play","discard","prepare"])for(const hp of [0,1,2,4,8])
    for(const n of [0,1,2,3,4,7,162])for(const fixed of [0,1,3]){
      const amount=hp+1;
      add({domain:"giftRequest",version,phase,hp,amount,n,fixed},()=>({
        limit:giftLimit(version)?amount:0,discard:discardRequest(version,n),
        count:exactGift(fixed||"hpOrAvailable",hp,n),phase:giftPhase(phase,version)?.id??null}));
    }

const fieldStores=fieldPrograms.filter(a=>a.form==="collect");
const penalties=fieldStores.filter(a=>a.release?.[0]==="otherPlay").map(a=>a.release[4][1]);
const raises=fieldStores.filter(a=>a.release?.[0]==="prepare").map(a=>a.release[4][1]);
for(const version of [...fieldStores.map(a=>a.versionKey),"unbound"])
  for(const play of [true,false])for(const n of [0,1,2,3,4,7,162])for(const base of [0,1,2,3,10])
    for(const flags of [[],["foreign"],penalties,raises,[...penalties,...raises],[...raises,...raises,...penalties,...penalties]]){
      add({domain:"fieldBudget",version,flags,play,n,base},()=>({bonus:fieldBonus(version,flags)??null,
        limit:fieldLimit(version,n),quota:fieldQuota(flags,play,base),hidden:privateStore(version)}));
    }
for(const a of fieldPrograms)if(a.form==="threshold"){
  const key=a.grant.key;
  for(const n of [0,1,2,3,4,5,162])for(const dead of [0,1,2,4,7])for(const spent of [true,false])
    for(const board of [true,false])for(const flags of [[],[a.key],[key],["other",key,key]]){
      add({domain:"fieldUnlock",key,n,dead,spent,flags,board},()=>[readyThreshold(a,n,dead),allowedGrant(a,n,spent,flags,board)]);
    }
}
const permutations=[[],[0],[1],[2],[3],[4],[161],[0,0],[0,1],[1,2],[3,2],[2,3],[0,2,3],[3,2,0],[4,4,4]];
for(const fields of [[0,1],[2,3],[3,2,4],[161],[]])for(const hand of [[2,3],[1,0,2],[161,4],[]])
  for(const given of permutations)for(const taken of permutations)
    add({domain:"fieldSwap",fields,hand,given,taken},()=>canSwap(fields,hand,given,taken));

for(const a of offerPrograms){
  for(const reply of [false,true])for(const [card,[name,family]] of catalog.entries()){
    add({domain:"offerCharge",id:a.id,reply,card},()=>offerCharge(a,reply?"reply":"price",{
      name,family:["基本","锦囊","延时","装备"][family],
    }));
  }
  if(a.when==="otherEnd")for(const declined of [true,false]){
    add({domain:"offerSettlement",id:a.id,declined},()=>{
      const op=offerSettlement(a,declined);
      assert(op);
      return op[0]==="damage"?[op[0],["",op[1]]]:[op[0],[op[1],op[2]]];
    });
  }
}
for(const a of offerPrograms)for(let mask=0;mask<32;mask++){
  const bits=Array.from({length:5},(_,i)=>!!(mask&(1<<i)));
  const [replyAttack,higherHp,canDuel,noReply,hasDodge]=bits;
  add({domain:"offerBranch",id:a.id,bits},()=>{
    const index=branchOf(a,{replyAttack,higherHp,canDuel,noReply,hasDodge});
    const [, ...ops]=a.cases[index];
    const operations=ops.map(([name,arg,amount])=>[name,[typeof arg==="string"?arg:"",
      typeof arg==="number"?arg:typeof amount==="number"?amount:0]]);
    return {index,operations};
  });
}
for(let n=0;n<=4;n++)for(let mask=0;mask<4**n;mask++)for(const reply of [0,1,2,3]){
  const spent=Array.from({length:n},(_,i)=>(mask>>>(2*i))&3);
  add({domain:"offerFamily",spent,reply},()=>distinctFamily(spent,reply));
}
for(let actor=0;actor<8;actor++)for(let viewer=0;viewer<8;viewer++)
  for(const live of [true,false])for(const hand of [[],[7],[76,52,140,32]]){
    add({domain:"offerView",actor,viewer,live,hand},()=>inspected(actor,viewer,live,hand));
  }
for(const version of [...setPrograms.filter(a=>a.form==="rankUse").map(a=>a.versionKey),"unbound"])
  for(let previous=0;previous<=14;previous++)for(let current=0;current<=14;current++)
    add({domain:"rankHistory",version,previous,current},()=>rankRelation(rankFor(version),previous,current));
for(const d of [1,7,13])for(let x=1;x<=13;x++)for(let y=1;y<=13;y++)
  for(const ranks of [[x,y],[x,13,y],[x,y,x,y,13]])
    add({domain:"rankSum",ranks,d},()=>searchNumber(ranks,d));
for(let size=2;size<=8;size++)for(let owner=0;owner<size;owner++)
  for(const seats of [[],[owner],[1,0],[1,2,0],[4,5,4,0,1,2],[8,4,3,6,2,1,0,7,5]])
    add({domain:"seatOrder",size,owner,seats},()=>selectedOrder(size,owner,seats));
for(const a of setPrograms.filter(a=>a.form==="activate"))
  for(const lost of [0,1,2,3,5])for(const pool of [[],[10],[10,11,12,13]])
    for(const seats of [[],[0],[1,2,0],[4,2,1,0,3]])
      for(const paid of [[],[11],[12,11],[10,10],[11,14],[13,11,12]])
        for(const chosen of [[],[0],[2,0],[0,1,0],[1,2,3],[5]]){
          add({domain:"setMenu",id:a.id,lost,pool,seats,paid,chosen},
            ()=>setMenu(a,lost,pool,seats,{cards:paid,targets:chosen})??null);
        }

for(const owner of [0,1,2,3])for(const source of [0,1,2,3])for(const target of [0,1,2,3])
  for(const d of [0,1,2,3,8])for(const limit of [0,1,2,3]){
    const facts=[owner,source,target,d,limit];
    add({domain:"targetRadius",facts},()=>targetRadius(...facts));
  }
for(const a of transferPrograms.filter(a=>a.trigger!=="targeted"))
  for(const actor of [0,2,3])for(const live of [[0],[0,2],[0,1,2,3],[0,2,3,4,6,7]])
    for(const targets of [[],[0],[1],[2,4],[2,1,2],[0,1,2,3]])
      for(const use of [[],[1],[1,2]])for(const reply of [[],[3],[3,4]])for(const answered of [false,true]){
        const facts={actor,targets,live,use,reply,answered};
        add({domain:"allocation",id:a.id,facts},()=>allocations(a,facts).map(choice=>{
          const ops=a.branches[choice.index].body,op=k=>ops.find(x=>x[0]===k);
          const moves=allocationMoves(a,facts,choice);
          return {choice,moves,banned:op("banGains")?moves.filter(m=>m.actor===actor).map(m=>m.card):[],
            extra:op("extraUse")?.[1]??0,boost:op("boostNext")?.[1]??0,follow:!!op("followAttack")};
        }));
      }

for(const version of [...new Set([...interceptPrograms.map(a=>a.versionKey),"others"])])
  for(const d of [1,2,3,4,8,65535])for(const hp of [-2,0,1,3,5,7])
    for(const cap of [1,2,4,6])for(const active of [false,true])
      add({domain:"credit",version,d,hp,cap,active},()=>discounted(d,version,active,hp,cap));
const hitFacts=["slash","direct","weapon","adjacent","useFrame","supply"];
for(const {id,when} of interceptPrograms.filter(a=>a.when))
  for(let mask=0;mask<2**hitFacts.length;mask++){
    const facts=hitFacts.filter((_,i)=>mask&(1<<i));
    add({domain:"hitGuards",id,facts},()=>hitGuard(when,Object.fromEntries(hitFacts.map(k=>[k,facts.includes(k)]))));
  }
for(const test of ["notHeart","red","black"])for(const card of [null,"♠","♥","♣","♦"])
  add({domain:"hitVerdict",test,card},()=>replaceVerdict(test,card));
for(const hand of [[],[0],[0,1,2],[161,13,4,0,1,2]])for(let cost=0;cost<=6;cost++)
  for(const a of [0,1,2,3,161])for(const b of [undefined,0,1,2,3,161])
    for(const paid of [b===undefined?[a]:[a,b],b===undefined?[]:[a,b,2],hand.slice(0,cost).reverse()])
      add({domain:"hitPrice",cost,hand,paid},()=>acceptsBill(hand,cost,paid));
for(const kinds of [["play","respond"],["respond"],["play"]])for(const kind of ["play","respond","discard"])
  for(const colour of [0,1])for(let n=1;n<32;n++){
    const materials=n.toString(2).slice(1).split("").map(Number);
    add({domain:"materialGate",kinds,kind,colour,materials},
      ()=>gateAllows(kinds,kind,colour===0,materials.map(c=>c===0)));
  }

for(const a of challengePrograms)for(let mask=0;mask<64;mask++){
  const facts=Array.from({length:6},(_,bit)=>!!(mask&(1<<bit)));
  const ranks=mask===59?Array.from({length:13*13},(_,i)=>[1+Math.floor(i/13),1+i%13]):
    [[1,13],[13,1],[5,5],[0,2],[1,14]];
  for(const [left,right] of ranks)add({domain:"challenge",id:a.id,facts,left,right},()=>{
    const compared=rankResult(left,right),result=a.compare?compared:"paid";
    const body=a.body.find(([condition])=>matchesOutcome(condition,result))?.[1]??[];
    const flat=body.flatMap(op=>op[0]==="chooseInRange"?[op,...op[3]]:[op]);
    const program=flat.map(([name,actor,target,amount])=>
      ({name,actor,target:name==="damage"?target:"",amount:name==="damage"?amount:0}));
    return {allowed:targetAllows(a.filters,...facts),result,program};
  });
}
for(const source of [0,1,4])for(const actor of [0,1,4])for(const turn of [1,2,3,8,20])
  for(const pool of [[],[7],[5,3,2,1,0],[59,102,39,92,128,161,0]])for(const rng of [0,1,91,65536,2147483648,4294967295]){
    const opened=2;
    add({domain:"relation",actor,source,opened,turn,pool,rng},()=>{
      const g={rng};
      const sample=pool.length?[pool[randomIndex(g,pool.length)],g.rng]:null;
      return {expired:wardExpires({owner:3,source,opened},actor,turn),sample};
    });
  }

for(const a of historyPrograms)for(const count of [0,1,2,3,4,8,32,162])for(const hp of [1,2,3,4,8,32])
  for(const spent of [false,true])for(const distances of [[],[1],[2],[1,1,1,1],[1,2,1,1],[4,1,1,1]]){
    const cap=Math.max(4,hp);
    const flags=["other/1",...Array.from({length:count},(_,i)=>
      a.listen==="published"?a.key+"/"+(2*i+3):a.listen==="use"?a.key+"/use":a.key),...spent?[a.key]:[]];
    add({domain:"history",id:a.id,count,hp,cap,flags,distances},()=>{
      const near=allNear(distances);
      return {edit:committedEdit(a,count),credit:distanceCredit(a,flags),
        extra:near?a.extra:0,bypass:near&&a.bypass,ready:meetsThreshold(a,flags,hp,cap)};
    });
  }

for(let n=0;n<128;n++){
  const facts=Array.from({length:7},(_,i)=>!!(n&(1<<i)));
  add({domain:"heldGear",facts},()=>admissibleEquipment(...facts));
}
for(const a of records){
  const id=a.id;
  for(const owner of [0,1,4])for(const target of [0,1,2,3,4])for(const source of [0,1,2,3,4,5])for(const alive of [false,true]){
    add({domain:"recordSeat",id,owner,target,source,alive},()=>
      eligibleSeat(a.record[2],alive,owner,source===0?null:source-1,target));
  }
  const schedule=scheduleOp(a);
  if(!schedule)continue;
  for(let x=0;x<=16;x++)for(let y=0;y<=16;y++){
    add({domain:"matchHand",id,ownerHand:x,targetHand:y},()=>handDelta(x,y,schedule[3][3]));
  }
}
for(const owner of [0,1,4])for(const target of [0,1,3,4])for(const seat of [0,1,2,3,4])
  for(const turn of [1,2,3,99])for(const ownDone of [false,true])for(const live of [false,true]){
    const opened=2;
    add({domain:"orderBoundary",owner,target,seat,turn,opened,ownDone,live},
      ()=>boundary({turn:opened,target,ownDone},owner,seat,turn,live));
  }

const triggerKeys=eventPrograms.map(a=>a.key);
for(const point of new Set(eventPrograms.map(a=>a.point)))
  for(const keys of [[],triggerKeys,...triggerKeys.map(k=>[k]),...triggerKeys.map(k=>triggerKeys.filter(x=>x!==k))])
  for(const source of [true,false])for(const materials of [0,1,2,162])for(const claimed of [false,true]){
    add({domain:"listeners",keys,point,source,materials,claimed},()=>
      eventRules(keys,point).filter(a=>enabled(a,source,materials,claimed)).map(a=>a.id));
  }
for(const held of [0,1,2,3,4,5,6,16,32,162])for(const goal of [0,1,2,3,4,5,6,16,255])
  for(const limit of [0,1,2,5,6,16,32,33])
    add({domain:"drawDeficit",held,goal,limit},()=>drawDeficit(held,goal,limit));
for(const size of [0,1,2,3,4,8,16,32,162])for(const cap of [1,2,3,4,8,16,255])for(const hp of [0,1,cap])
  for(const threshold of ["maxHp","hp",1,3,16]){
    const fixed=typeof threshold==="number"?threshold:0,bound=fixed?"fixed":threshold;
    add({domain:"handThreshold",size,hp,cap,bound,fixed},()=>belowHand(size,hp,cap,threshold));
  }
for(const hand of [[],[1],[2,0],[17,12,5,8]])for(const living of [[],[0],[2,0],[0,3,1,4]])for(const owner of [0,1,4])
  for(const given of [0,1,2,3,16])for(const cap of [1,2,3,16]){
    add({domain:"giftPairs",hand,living,owner,given,cap},
      ()=>giftPairs(hand,living,owner,given,cap).map(({card,target})=>[card,target]));
  }
for(const tag of ["unknown",...eventPrograms.flatMap(a=>a.closing?[a.closing.tag]:[])])
  for(const accept of [false,true])for(let available=0;available<=162;available++)
    add({domain:"closing",tag,accept,available},()=>closingSettlement(tag,accept,available));
for(let n=0;n<10;n++)for(let lo=0;lo<=3;lo++)for(let hi=0;hi<=3;hi++){
  const pool=Array.from({length:n},(_,i)=>(i*7+3)%17);
  add({domain:"bundles",pool,lo,hi},()=>bundles(pool,lo,hi));
}
for(const key of triggerKeys)for(const flags of [[],[key],[key,key],triggerKeys])
  for(const face of ["duel","slash"])add({domain:"turnBonus",flags,face},()=>turnBonus(flags,face));
for(let count=0;count<=255;count++)add({domain:"nextPoint",count},()=>nextPoint(count));
// An instruction removed from an archived block still has a cursor that
// an old transcript may carry. Probe every offset and the end sentinel
// of both grammars, including positions no longer valid in the new one.
for(const a of eventPrograms){
  const archived=eventAt(a.id,0);
  for(let block=0;block<Math.max(archived.blocks.length,a.blocks.length);block++){
    const end=Math.max(archived.blocks[block]?.length??0,a.blocks[block]?.length??0);
    for(let index=0;index<=end;index++)for(const suit of cardsuits){
      const input={domain:"judgementBranch",id:a.id,block,index,suit};
      add(input,()=>branchPlan({...input,actor:0},suit));
    }
  }
}

const build=spawnSync(lake,["build","OpenSha.Unified","OpenSha.UnifiedLowering","OpenSha.Intent","OpenSha"],{
  cwd:formal,encoding:"utf8",windowsHide:true,timeout:120_000,
});
if(build.error)throw build.error;
assert.equal(build.status,0,(build.stdout??"")+(build.stderr??""));
const contracts=[...new Set(atomicCapabilities.flatMap(row=>row.contracts))].sort();
assert.ok(contracts.every(name=>/^OpenSha\.[A-Za-z0-9_.]+$/.test(name)),"Invalid contract identifier");
const auditPath=resolve(work,"RegistryAudit.lean");
writeFileSync(auditPath,["import OpenSha","import OpenSha.Unified","import OpenSha.UnifiedLowering",
  "import Lean","open Lean","run_cmd do","  let env ← getEnv","  let mut audited := 0",
  "  let required : Array Name := #["+contracts.map(name=>"`"+name).join(",")+"]",
  "  for name in required do",
  "    match env.find? name with",
  "    | some info => unless info.isTheorem do throwError \"Contract is not a theorem: {name}\"",
  "    | none => throwError \"Missing contract: {name}\"",
  "  for (name, info) in env.constants do",
  "    if ((`OpenSha.UnifiedHost).isPrefixOf name || (`OpenSha.UnifiedTransfer).isPrefixOf name || (`OpenSha.PreparationReplay).isPrefixOf name || (`OpenSha.AtomicCommands).isPrefixOf name || (`OpenSha.AtomicTransfers).isPrefixOf name || (`OpenSha.AtomicMaterials).isPrefixOf name || (`OpenSha.AtomicStatus).isPrefixOf name || (`OpenSha.Unified).isPrefixOf name || (`OpenSha.UnifiedLowering).isPrefixOf name || (`OpenSha.UseHistory).isPrefixOf name || (`OpenSha.EventProgram).isPrefixOf name || (`OpenSha.Challenge).isPrefixOf name || (`OpenSha.Intercept).isPrefixOf name || (`OpenSha.Transfer).isPrefixOf name || (`OpenSha.SelectionSet).isPrefixOf name || (`OpenSha.RecordReplay).isPrefixOf name || (`OpenSha.ComparisonReplay).isPrefixOf name || (`OpenSha.PhysicalCost).isPrefixOf name || (`OpenSha.Refund).isPrefixOf name || (`OpenSha.Counter).isPrefixOf name || (`OpenSha.Stock).isPrefixOf name || (`OpenSha.Delay).isPrefixOf name || (`OpenSha.Judgment).isPrefixOf name || (`OpenSha.Suit).isPrefixOf name || (`OpenSha.Claim).isPrefixOf name || (`OpenSha.DamageLedger).isPrefixOf name || (`OpenSha.PhaseCost).isPrefixOf name || (`OpenSha.Collection).isPrefixOf name || (`OpenSha.Sequence).isPrefixOf name || (`OpenSha.Decision).isPrefixOf name || (`OpenSha.Kernel.JournalLoadout).isPrefixOf name || (`OpenSha.Roster).isPrefixOf name || (`OpenSha.Strike).isPrefixOf name || (`OpenSha.Staged).isPrefixOf name || (`OpenSha.Progress).isPrefixOf name || (`OpenSha.Reserve).isPrefixOf name || (`OpenSha.Reaction).isPrefixOf name || (`OpenSha.Gift).isPrefixOf name || (`OpenSha.Field).isPrefixOf name || (`OpenSha.Offer).isPrefixOf name || (`OpenSha.Distribution).isPrefixOf name || required.contains name) && info.isTheorem then",
  "      let axioms ← collectAxioms name","      for ax in axioms do",
  "        unless #[`propext, `Classical.choice, `Quot.sound].contains ax do",
  "          throwError \"Untrusted axiom {ax} in {name}\"",
  "      audited := audited + 1","  logInfo m!\"Audited {audited} theorem declarations.\"",
  ...contracts.flatMap(name=>["#check "+name,"#print axioms "+name]),
  "#print axioms OpenSha.Unified.join_semantics",
  "#print axioms OpenSha.Unified.sequence_semantics",
  "#print axioms OpenSha.Unified.repeat_semantics",
  "#print axioms OpenSha.UnifiedLowering.no_recursive_extra_turn",""].join("\n"));
const strictLean=["env","lean","-DautoImplicit=false","-DwarningAsError=true"];
const audited=spawnSync(lake,[...strictLean,auditPath],{cwd:formal,encoding:"utf8",windowsHide:true,timeout:120_000});
if(audited.error)throw audited.error;
writeFileSync(resolve(work,"axioms.log"),(audited.stdout??"")+(audited.stderr??""));
assert.equal(audited.status,0,(audited.stdout??"")+(audited.stderr??""));
assert.match(audited.stdout,/Audited [1-9][0-9]* theorem declarations\./);
// Compare the same corpus in order. Each Lean invocation has its own
// bounded stream so the cost and diagnostics of a failed check stay local.
const batchSize=40_000;
for(let start=0;start<rows.length;start+=batchSize){
  const batch=rows.slice(start,start+batchSize);
  const input=batch.map(row=>JSON.stringify(row)).join("\n")+"\n";
  const result=spawnSync(lake,[...strictLean,"--run","UnifiedChecks.lean"],{
    cwd:formal,input,encoding:"utf8",windowsHide:true,maxBuffer:64*1024*1024,timeout:120_000,
  });
  const failure=()=>["UnifiedChecks from row "+start,result.error?.message??result.signal,
    result.stderr?.slice(-2048),result.stdout?.slice(-768)].filter(Boolean).join("\n");
  if(result.error||result.status!==0)throw Error(failure(),{cause:result.error});
  const replies=result.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.equal(replies.length,batch.length,"Reference produced an incomplete response stream at "+start);
  for(const [offset,actual] of replies.entries()){
    const i=start+offset;
    assert.ok(!("error" in actual),"Lean decoder failed at "+i+": "+JSON.stringify({input:rows[i],actual}));
    assert.deepEqual(actual,expected[i],"Lean/host disagreement at "+i+": "+JSON.stringify(rows[i]));
  }
}
// Use host key order after deep equality to avoid depending on the Lean JSON encoder's member order.
const corpus=observations(rows,expected);
pinObservations(process.argv[2]??"--check",resolve(root,"docs/unified/observations.json"),corpus);
const report={schemaVersion:1,counts,total:rows.length,routingMoves,contracts,corpus,
  claim:"Finite differential observations; not a proof of all TypeScript executions.",
  paths:["engine/health.ts","engine/usage.ts","engine/ledger.ts","engine/match.ts","engine/skill-dsl/compiler.ts","engine/atomic/lower.ts","engine/atomic/actions.ts","engine/atomic/queries.ts","engine/atomic/events.ts",
    "engine/atomic/projection.ts","engine/atomic/offer-payment.ts","engine/same-data.ts","engine/atomic/preparation-view.ts","engine/atomic/commands.ts","engine/atomic/access.ts","engine/atomic/apply.ts",
    "engine/atomic/physical-cost.ts","engine/atomic/record-check.ts","engine/atomic/record-wire.ts",
    "engine/atomic/comparison-check.ts","engine/atomic/comparison-wire.ts","engine/skill-dsl/challenge-book.ts",
    "engine/atomic/refunds.ts","engine/atomic/refund-check.ts","engine/skill-dsl/refund-book.ts",
    "engine/atomic/counters.ts","engine/atomic/counter-check.ts","engine/skill-dsl/counter-book.ts",
    "engine/atomic/stocks.ts","engine/atomic/stock-check.ts","engine/skill-dsl/stock-book.ts",
    "engine/atomic/delays.ts","engine/atomic/delay-check.ts","engine/atomic/delay-ledger.ts","engine/skill-dsl/delay-book.ts",
    "engine/atomic/judgments.ts","engine/atomic/judgment-check.ts","engine/atomic/judgment-ledger.ts","engine/skill-dsl/judgment-book.ts",
    "engine/atomic/suits.ts","engine/atomic/suit-check.ts","engine/skill-dsl/suit-book.ts",
    "engine/atomic/claims.ts","engine/atomic/claim-check.ts","engine/skill-dsl/claim-book.ts","engine/impact.ts",
    "engine/atomic/phase-offer.ts","engine/atomic/phase-costs.ts","engine/atomic/phase-check.ts","engine/skill-dsl/phase-book.ts",
    "engine/atomic/collections.ts","engine/atomic/collection-check.ts","engine/skill-dsl/collection-book.ts",
    "engine/atomic/sequences.ts","engine/atomic/sequence-check.ts","engine/skill-dsl/sequence-book.ts",
    "engine/atomic/decisions.ts","engine/atomic/decision-check.ts","engine/skill-dsl/decision-book.ts",
    "engine/atomic/strikes.ts","engine/atomic/strike-check.ts","engine/skill-dsl/strike-book.ts",
    "engine/atomic/staged.ts","engine/atomic/staged-check.ts","engine/skill-dsl/staged-book.ts",
    "engine/skill-dsl/grants.ts","engine/abilities/loadout.ts","engine/atomic/progress.ts","engine/atomic/progress-check.ts","engine/atomic/payment-check.ts","engine/skill-dsl/progress-book.ts",
    "engine/atomic/reserves.ts","engine/atomic/reserve-check.ts","engine/skill-dsl/reserve-book.ts",
    "engine/atomic/reactions.ts","engine/atomic/reaction-check.ts","engine/skill-dsl/reaction-book.ts",
    "engine/atomic/gifts.ts","engine/atomic/gift-check.ts","engine/atomic/gift-phase.ts","engine/atomic/gift-action.ts","engine/atomic/gift-return.ts","engine/skill-dsl/gift-book.ts",
    "engine/atomic/fields.ts","engine/atomic/field-check.ts","engine/skill-dsl/field-book.ts",
    "engine/atomic/offer-contract.ts","engine/atomic/offer-view.ts",
    "engine/atomic/offers.ts","engine/atomic/offer-check.ts","engine/atomic/distribution.ts","engine/skill-dsl/offer-book.ts","engine/atomic/sets.ts","engine/atomic/set-check.ts","engine/skill-dsl/set-book.ts","engine/atomic/history.ts","engine/atomic/transfers.ts","engine/atomic/transfer-check.ts","engine/skill-dsl/transfer-book.ts","engine/atomic/intercepts.ts","engine/skill-dsl/intercept-book.ts","engine/atomic/challenges.ts","engine/atomic/records.ts","engine/ruleset/core.ts","engine/ruleset/permissions.ts","engine/intent.ts"]};
writeFileSync(resolve(work,"differential.json"),JSON.stringify(report,null,2)+"\n");
console.log("Matched "+rows.length+" independent Lean/host observations: "+JSON.stringify(counts));
console.log("Checked "+routingMoves+" physical transfers and actual reply rollback/cold recovery.");
