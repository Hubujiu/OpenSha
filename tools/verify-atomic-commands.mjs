import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {identity} from "../standard/identity.ts";
import {laboratory} from "../standard/lab.ts";
import {installedIdentity} from "../standard/unified-identity.ts";
import {act,createGame} from "../engine/game.ts";
import {statusChange} from "../engine/status.ts";
import {resolveEffect} from "../engine/effects.ts";
import {windowCases} from "./atomic-window-probes.mjs";
import {sampleCard,hasArea,sampleArea} from "../engine/atomic/sampling.ts";
import {listens} from "../engine/ruleset/core.ts";
import {definePack,readPack} from "../engine/ruleset/pack.ts";
import {atom} from "../engine/atomic/commands.ts";
import {checkState} from "../engine/invariants.ts";
import {locations} from "../engine/ledger.ts";
import {settle} from "../engine/zones.ts";
import {hand,table,trash} from "../engine/movement.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {authorizeAtom,permitted} from "../engine/atomic/access.ts";
import {gainMatching,placePile,reservePile} from "../engine/atomic/pile.ts";
import {enterProcessing,payReservedUse,reserveUse} from "../engine/atomic/materials.ts";
import {reservePrograms} from "../engine/skill-dsl/installed.ts";
import {thirdAt} from "../tests/h3-third.ts";
import {claimProcessing,discardOwned,recoverDiscard} from "../engine/atomic/apply.ts";

const checks=[],cases=new Map();
const stats={commit:0,expired:0,invalid:0,transfers:0,decisions:0,gift:0,take:0,blind:0,blocked:0,
  samples:0,sampleAreas:0,sampleRolls:0,sampleDeferred:0,sampleMatches:0,
  pileSearches:0,pilePlacements:0,pileCommitted:0,pileNoops:0,pileRejected:0,pileMoves:0,pileMatches:0,
  materialOrders:0,materialPaid:0,materialRejected:0,materialMoves:0,materialMatches:0,
  statusTraces:0,statusApplied:0,statusRejected:0,counterexamples:0};
const zones=g=>Array.from(locations(g));
const request=(op,seat,card=0)=>({op,seat,card});
const clone=g=>({...structuredClone(g),scenario:g.scenario,rules:g.rules});
const board=g=>({life:g.players.map(p=>p.life),zones:zones(g)});

function observe(g,steps,label,execute){
  const input={board:board(g),steps};
  const start=g.transfers.length;
  const verdicts=[];
  if(execute){
    // A batch is submitted once. Its receipt must cover the whole ordered
    // sequence of debits, including any loss of a treasure's cargo.
    execute();
    for(const _ of steps)verdicts.push("commit");
  }else for(const {op,seat,card} of steps){
    const args=op==="address"||op==="recipient"?[op,seat]:[op,seat,card];
    const verdict=authorizeAtom(g,...args);
    const run=()=>{
      if(op==="discard"){discardOwned(g,seat,card);return true;}
      if(op==="claim")return claimProcessing(g,seat,card);
      if(op==="recover")return recoverDiscard(g,seat,card);
      return permitted(g,...args);
    };
    if(verdict==="commit")assert.equal(run(),true,label);
    else{
      const before=JSON.stringify(g);
      if(verdict==="invalid")assert.throws(run,/Invalid atomic authority/,label);
      else assert.equal(run(),false,label);
      assert.equal(JSON.stringify(g),before,label+" mutated after rejection");
    }
    verdicts.push(verdict);
  }
  const observed={verdicts,moves:g.transfers.slice(start),zones:zones(g)};
  for(const verdict of verdicts)stats[verdict]++;
  stats.transfers+=observed.moves.length;
  const row={label,input,observed};
  checks.push(row);
  cases.set(label,row);
}

function fromDeck(g,predicate=()=>true){
  const i=g.drawPile.findIndex(id=>predicate(g.scenario.cards[id].effect));
  assert.ok(i>=0);
  return g.drawPile.splice(i,1)[0];
}

function seatStatus(g,seat,life){
  const p=g.players[seat];
  p.life=life;
  if(life!=="alive")p.hp=0;
  if(life==="dying")g.stack.push({kind:"rescue",source:null,target:seat,seats:g.players.map(q=>q.seat)});
}

const stock=identity(5);
const lab=laboratory(["张飞","关羽","吕布","马超"]);
for(const source of ["deck","waste","processing","hand","equipment","delays","storage","fields"])
  for(const owner of [0,1,2,3]){
    const g=createGame(source==="fields"?lab:stock,324);
    const p=g.players[owner];
    const card=source==="deck"?g.drawPile.at(-1):
      source==="equipment"?fromDeck(g,e=>e.kind==="equipment"&&e.slot==="weapon"):
      source==="delays"?fromDeck(g,e=>e.kind==="delay"):fromDeck(g);
    switch(source){
      case "deck":break;
      case "waste":g.discardPile.push(card);break;
      case "processing":g.resolving.push(card);break;
      case "hand":p.hand.push(card);break;
      case "equipment":p.equipment.weapon=card;break;
      case "delays":p.delays.push({actor:owner,card});break;
      case "storage":
        p.equipment.treasure=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="treasure");
        p.storage.push(card);break;
      case "fields":p.fields=[card];break;
    }
    checkState(g);
    const n=g.players.length,other=(owner+1)%n;
    observe(g,[request("claim",owner,card),request("claim",other,card),
      request("discard",other,card),request("discard",owner,card),request("discard",owner,card),
      request("claim",owner,card),request("claim",n,card),request("discard",owner,g.scenario.cards.length),
      request("recover",owner,card),request("recover",other,card)],
      source+"/"+owner);
    checkState(g);
  }

for(const life of ["alive","dying","dead"]){
  const g=createGame(stock,324);
  const card=fromDeck(g),discarded=fromDeck(g);
  g.resolving.push(card);
  g.discardPile.push(discarded);
  seatStatus(g,1,life);
  checkState(g);
  observe(g,[request("address",1),request("recipient",1),request("claim",1,card),
    request("claim",2,card),request("claim",3,card),request("address",5),request("recipient",5),
    request("recover",1,discarded),request("recover",2,discarded)],
    "life/"+life);
  checkState(g);
}

for(const size of [1,2,4,7]){
  const g=createGame(stock,324),p=g.players[2];
  const cards=Array.from({length:size},()=>fromDeck(g));
  p.hand.push(...cards);
  checkState(g);
  observe(g,cards.map(id=>request("discard",2,id)),"payment/"+size,
    ()=>payment(g,cost(2,"支付",cards)));
  checkState(g);

  const treasure=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="treasure");
  p.equipment.treasure=treasure;
  p.storage=Array.from({length:size},()=>fromDeck(g));
  checkState(g);
  observe(g,[...p.storage,treasure].map(id=>request("discard",2,id)),"treasure/"+size,
    ()=>discardOwned(g,2,treasure));
  assert.deepEqual(p.storage,[]);
  checkState(g);
}

// Permission is an independent fixture. Lean receives only that Boolean,
// the original physical ledger, the request, and the hidden hand in order.
// Neither the chosen card nor a random index comes from the implementation.
function observeTransfer(g,access,label,allowed=true){
  const [domain,actor,target,value,obtain]=access,rng=g.rng;
  if(!allowed){
    assert.equal(domain,"take");
    g.rules=readPack(JSON.stringify({version:1,rules:[{
      id:502,point:obtain?"@canGain":"@canDiscard",bindTo:"target",
      order:{layer:0,priority:0,later:false},requireAll:[],replace:{fix:{n:0}},body:"skip",
    }],labels:[{id:502,title:"禁止取得",description:""}]}));
  }
  const input=domain==="gift"
    ?{domain,board:board(g),actor,target,cards:value,rng}
    :{domain,board:board(g),pick:{actor,target,card:value,obtain,allowed,rng,
      pool:g.players[target]?.hand.slice()??[]}};
  const verdict=authorizeAtom(g,...access);
  const start=g.transfers.length,sequence=g.sequence;
  const run=()=>resolveEffect(g,domain==="gift"?atom.gift(actor,target,value):atom.take(actor,target,value,obtain));
  if(verdict==="invalid"){
    const before=JSON.stringify(g);
    // The port rejects invalid addresses before the live ownership check.
    // Require the corresponding specific failure, not just any exception.
    const cards=domain==="gift"?value:value===null?[]:[value];
    const failure=actor>=g.players.length||target>=g.players.length?/^Invalid effect seat authority$/:
      cards.some(id=>id>=g.scenario.cards.length)?/^Invalid effect card authority$/:
      /^Invalid (atomic authority|gift selection|take selection)/;
    assert.throws(run,error=>failure.test(error.message),label);
    assert.equal(JSON.stringify(g),before,label);
  }else if(verdict==="expired"||!allowed){
    const before=JSON.stringify(g);
    run();
    assert.equal(JSON.stringify(g),before,label);
  }else run();
  const moves=g.transfers.slice(start),log=g.events.filter(e=>e.seq>sequence&&e.type==="take");
  const committed=verdict==="commit"&&allowed;
  assert.equal(log.length,+(domain==="take"&&committed),label);
  if(log.length){
    assert.equal(log[0].actor,actor,label);
    assert.equal(log[0].target,target,label);
    assert.equal(log[0].obtain,obtain,label);
    assert.ok(Object.hasOwn(log[0],"card"),label);
  }
  const observed={verdict:verdict==="commit"&&!allowed?"blocked":verdict,moves,rng:g.rng,
    published:log.length?log[0].card:null,zones:zones(g)};
  if(domain==="take"&&committed&&value===null)stats.blind++;
  stats[domain]++;
  stats[observed.verdict]++;
  stats.transfers+=moves.length;
  const row={label,input,observed};
  checks.push(row);
  cases.set(label,row);
}

for(const seed of [0,1,42,324,4294967295]){
  const g=createGame(stock,324),p=g.players[2];
  const gear=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="weapon");
  const delay=fromDeck(g,e=>e.kind==="delay");
  p.equipment.weapon=gear;
  p.delays.push({actor:2,card:delay});
  p.hand=Array.from({length:5},()=>fromDeck(g));
  if(seed%2)p.hand.reverse();
  const [one,two]=p.hand,foreign=fromDeck(g),spent=fromDeck(g);
  g.players[3].hand.push(foreign);
  g.discardPile.push(spent);
  g.rng=seed;
  checkState(g);
  function probe(tag,access,allowed=true){
    const copy=clone(g);
    observeTransfer(copy,access,tag+"/"+seed,allowed);
    checkState(copy);
  }
  for(const [name,cards] of Object.entries({
    single:[one],mixed:[two,gear,one],empty:[],duplicate:[one,one],foreign:[one,foreign],
    delay:[one,delay],expired:[gear,spent],missing:[one,g.scenario.cards.length],
  }))probe("gift/"+name,["gift",2,1,cards]);
  probe("gift/self",["gift",2,2,[one]]);
  probe("gift/noTarget",["gift",2,5,[one]]);
  for(const obtain of [true,false]){
    const tag=obtain?"obtain/":"discard/";
    for(const [name,card] of Object.entries({gear,delay,blind:null,hidden:one,foreign,spent,missing:g.scenario.cards.length}))
      probe(tag+name,["take",1,2,card,obtain]);
    probe(tag+"noHand",["take",1,4,null,obtain]);
    probe(tag+"noTarget",["take",1,5,null,obtain]);
    probe(tag+"own",["take",2,2,null,obtain]);
    probe(tag+"ownGear",["take",2,2,gear,obtain]);
    probe(tag+"blocked",["take",1,2,null,obtain],false);
    probe(tag+"forbidden",["take",1,2,gear,obtain],false);
  }
  for(const life of ["dying","dead"]){
    seatStatus(g,1,life);
    probe("gift/"+life,["gift",2,1,[two,one]]);
    probe("obtain/"+life,["take",1,2,null,true]);
    probe("obtain/target"+life,["take",2,1,null,true]);
    g.stack=g.stack.filter(e=>e.kind!=="rescue");
  }
}

// The oracle sees only the original ownership ledger and the ordered
// request. Collateral cards, their order and notices come from execution.
function observeMaterial(g,mode,owner,cards,label,target=owner){
  const wallet={board:board(g),cargo:g.players.map(p=>p.storage.slice()),fields:g.players.map(p=>p.fields?.slice()??[])};
  const order={mode,owner,target,cards:cards.slice()},input={domain:"material",wallet,order};
  const start=g.transfers.length,mark=g.resolving.length,before=JSON.stringify(g);
  let paid=true;
  try{
    switch(mode){
      case "play":payReservedUse(g,reserveUse(g,owner,cards));break;
      case "response":enterProcessing(g,owner,"response",cards);break;
      case "commitHand":enterProcessing(g,owner,"commitHand",cards[0]);break;
      case "compareRanks":enterProcessing(g,owner,"compareRanks",cards[0],target,cards[1]);break;
      default:throw Error("Unknown material mode");
    }
  }catch(error){
    assert.match(error.message,/^(Invalid (atomic authority|material (source|set)|comparison price)|Stale material set)/,label);
    assert.equal(JSON.stringify(g),before,label+" mutated after rejection");
    paid=false;
  }
  const observed={paid,moves:g.transfers.slice(start),processing:g.resolving.slice(mark),zones:zones(g)};
  assert.deepEqual(observed.processing,paid?cards:[],label);
  stats.materialOrders++;
  stats[paid?"materialPaid":"materialRejected"]++;
  stats.materialMoves+=observed.moves.length;
  if(label.startsWith("material/match/"))stats.materialMatches++;
  const row={label,input,observed};
  checks.push(row);
  cases.set(label,row);
}

for(const size of [1,2,4]){
  const g=createGame(stock,324),p=g.players[2];
  const treasure=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="treasure");
  const weapon=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="weapon");
  const delay=fromDeck(g,e=>e.kind==="delay");
  Object.assign(p.equipment,{treasure,weapon});
  p.storage=Array.from({length:size},()=>fromDeck(g));
  p.delays=[{source:2,card:delay}];
  const one=fromDeck(g),two=fromDeck(g),foreign=fromDeck(g),spent=fromDeck(g),pending=fromDeck(g);
  p.hand.push(one,two);
  g.players[1].hand.push(foreign);
  g.discardPile.push(spent);
  g.resolving.push(pending);
  seatStatus(g,3,"dead");
  checkState(g);
  function probe(mode,tag,cards,target=2,owner=2){
    const trial=clone(g);
    observeMaterial(trial,mode,owner,cards,"material/"+mode+"/"+tag+"/"+size,target);
    checkState(trial);
  }
  for(const mode of ["play","response"]){
    for(const [tag,cards] of Object.entries({
      virtual:[],hand:[two,one],gear:[one,weapon],stored:[p.storage[0]],treasure:[treasure],
      prior:[one,p.storage[0],treasure],late:[one,treasure,p.storage[0]],duplicate:[one,two,one],
      foreign:[one,foreign],delay:[delay],discard:[one,spent],resolving:[pending],
      missing:[g.scenario.cards.length],
    }))probe(mode,tag,cards);
    probe(mode,"dead",[one],3,3);
    probe(mode,"badSeat",[],5,5);
  }
  for(const [tag,id] of Object.entries({one,weapon,treasure,cargo:p.storage[0],foreign,spent}))
    probe("commitHand",tag,[id]);
  probe("compareRanks","valid",[one,foreign],1);
  probe("compareRanks","self",[one,two]);
  probe("compareRanks","missing",[one,spent],1);
  probe("compareRanks","sameCard",[one,one],1);
  probe("compareRanks","wrongOwner",[one,foreign],0);
  probe("compareRanks","gear",[weapon,foreign],1);
  seatStatus(g,2,"dying");
  probe("response","dying",[one]);
}
{
  const g=createGame(lab,324),id=fromDeck(g);
  g.players[2].fields=[id];
  checkState(g);
  observeMaterial(g,"response",2,[id],"material/field");
  settle(g,id);
  checkState(g);
}
{
  // Use an actual accepted public escrow. Its physical zone number is
  // identical to a field, but the holder has no authority to spend it.
  const version=reservePrograms.find(a=>a.trigger==="playStart").versionKey;
  const g=clone(thirdAt(version,1,10).state);
  const {holder,cards}=g.reserveStock;
  checkState(g);
  assert.ok(cards.length);
  observeMaterial(g,"response",holder,[cards[0]],"material/escrow");
  assert.equal(cases.get("material/escrow").observed.paid,false);
  checkState(g);
}

// Supply only the pre-action stock and the bound query. Lean derives
// candidate membership, random index, skipped cards and restoration order.
const searchQuery=(actor,kind,value)=>({domain:"search",query:{
  actor,kind,number:kind==="slot"?0:value,slot:kind==="slot"?value:"",
}});
const placement=(top,low=[],returnUse=false)=>({domain:"placement",placement:{top,low,returnUse}});
function observePile(g,spec,label){
  const supply={board:board(g),stock:g.drawPile.slice(),waste:g.discardPile.slice(),rng:g.rng,
    processing:g.resolving.slice(),market:g.market.slice()};
  const input={...spec,supply},start=g.transfers.length,before=JSON.stringify(g);
  let completed=true,committed=false,selected=null;
  try{
    if(spec.domain==="search"){
      const {actor,kind,number,slot}=spec.query;
      selected=gainMatching(g,actor,kind,kind==="slot"?slot:number)??null;
      committed=selected!==null;
      if(committed)assert.equal(g.players[actor].hand.at(-1),selected,label);
    }else{
      const {returnUse,top,low}=spec.placement;
      committed=returnUse?placePile(g,"returnUse",top):placePile(g,"arrangeTop",top,low);
    }
  }catch(error){
    assert.match(error.message,/^(Invalid (atomic authority|stock query)|(Repeated|Expired) pile selection)/,label);
    completed=false;
  }
  if(!committed)assert.equal(JSON.stringify(g),before,label+" mutated on a miss or refusal");
  assert.deepEqual(g.discardPile,supply.waste,label);
  assert.deepEqual(g.market,supply.market,label);
  const observed={completed,committed,selected,stock:g.drawPile.slice(),processing:g.resolving.slice(),
    moves:g.transfers.slice(start),rng:g.rng,zones:zones(g)};
  stats[spec.domain==="search"?"pileSearches":"pilePlacements"]++;
  stats[committed?"pileCommitted":completed?"pileNoops":"pileRejected"]++;
  stats.pileMoves+=observed.moves.length;
  if(label.includes("/match/"))stats.pileMatches++;
  const row={label,input,observed};
  checks.push(row);
  cases.set(label,row);
}
for(const seed of [0,1,42,324,4294967295]){
  const g=createGame(stock,324);
  g.rng=seed;
  if(seed%2)g.drawPile.reverse();
  seatStatus(g,4,"dead");
  checkState(g);
  for(const [kind,values] of Object.entries({
    group:[0,1,2,3],rank:[0,1,7,13,14],slot:["weapon","armor","offensive","defensive","treasure","cloak"],
  }))for(const value of values){
    const trial=clone(g);
    observePile(trial,searchQuery(2,kind,value),"search/"+kind+"/"+value+"/"+seed);
    checkState(trial);
  }
  observePile(clone(g),searchQuery(4,"rank",7),"search/dead/"+seed);
  observePile(clone(g),searchQuery(5,"group",1),"search/missing/"+seed);
  g.discardPile=g.drawPile;
  g.drawPile=[];
  observePile(g,searchQuery(2,"rank",7),"search/empty/"+seed);
  checkState(g);
}
for(const n of [1,2,5,7]){
  const g=createGame(stock,324);
  const cards=reservePile(g,"top",n),[market]=reservePile(g,"market");
  const stale=g.drawPile.at(-1);
  checkState(g);
  const probe=(tag,p)=>{
    const trial=clone(g);
    observePile(trial,p,"placement/"+tag+"/"+n);
    checkState(trial);
  };
  for(let k=0;k<=n;k++){
    const ids=k%2?cards.slice().reverse():cards;
    probe("split/"+k,placement(ids.slice(0,k),ids.slice(k)));
  }
  probe("use",placement(cards,[],true));
  probe("duplicate",placement(cards,[cards[0]]));
  probe("market",placement([...cards,market]));
  probe("stale",placement([...cards,stale]));
  probe("lateUse",placement([...cards,stale],[],true));
}

// Give the independent sampler the pre-state, the ordered zones, and the
// policy specified by the fixture. Derive masks from the rules' literals,
// never from the host candidates or the selected record.
const sampleAreas={handFirst:"手牌区",gearFirst:"装备区",delayFirst:"判定区"};
const sampleKinds=["sampleHand","blindHand","sampleOwned","obtainable","discardRandom",...Object.keys(sampleAreas)];
function observeSample(g,owner,actor,query,label,policy="open"){
  const p=g.players[owner],held=p.hand.slice(),gear=Object.values(p.equipment),delays=p.delays.map(d=>d.card);
  let allowHand=true,barred=[],protectedCards=[];
  if(policy==="open"){
    assert.equal(listens(g.rules.rules,"@canGain"),false);
    assert.equal(listens(g.rules.rules,"@discardable"),false);
  }else{
    const closed=policy==="closed";
    assert.ok(closed||policy==="filter");
    const face=id=>g.scenario.cards[id].name;
    const ban=(id,point,name)=>({id,point,title:"限制",bindTo:"actor",
      requireAll:name?[{isCard:{name}}]:[],replace:{fix:{n:0}}});
    const gains=closed?[null]:[face(held[0]),face(gear[0])];
    const costs=closed?[null]:[face(held[1]),face(gear[1])];
    g.rules=readPack(definePack([
      ...gains.map((name,i)=>ban(510+i,"@canGain",name)),
      ...costs.map((name,i)=>ban(520+i,"@discardable",name)),
    ]));
    allowHand=!closed;
    barred=[...gear,...delays].filter(id=>closed||gains.includes(face(id)));
    protectedCards=[...held,...gear].filter(id=>closed||costs.includes(face(id)));
  }
  const area=Object.hasOwn(sampleAreas,query),rng=g.rng;
  const scope={board:board(g),owner,actor,rng,held,gear,delays,allowHand,barred,protectedCards};
  const input={domain:area?"sampleArea":"sample",scope,query};
  const before=JSON.stringify(g);
  let result;
  if(area){
    const offers=hasArea(g,actor,owner,sampleAreas[query]);
    assert.equal(JSON.stringify(g),before,"preview wrote state "+label);
    result=sampleArea(g,actor,owner,sampleAreas[query]);
    assert.equal(result!==undefined,offers,label);
    stats.sampleAreas++;
  }else{
    result=query==="obtainable"?sampleCard(g,owner,query,actor):sampleCard(g,owner,query);
    stats.samples++;
  }
  assert.equal(JSON.stringify({...g,rng}),before,"sampling changed more than RNG "+label);
  const observed={selected:result??null,deferred:result===null,rng:g.rng};
  if(result===null)stats.sampleDeferred++;
  if(g.rng!==rng)stats.sampleRolls++;
  if(label.startsWith("sample/match/"))stats.sampleMatches++;
  const row={input,label,observed};
  checks.push(row);
  cases.set(label,row);
}

for(const seed of [0,1,324,4294967295]){
  const g=createGame(stock,324),p=g.players[2];
  g.rng=seed;
  function probe(tag,policy="open"){
    checkState(g);
    for(const q of sampleKinds)observeSample(clone(g),2,1,q,"sample/"+tag+"/"+q+"/"+seed,policy);
  }
  probe("empty");
  p.hand.push(fromDeck(g));
  probe("single");
  p.hand.push(fromDeck(g),fromDeck(g),fromDeck(g));
  p.equipment.weapon=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="weapon");
  p.equipment.armor=fromDeck(g,e=>e.kind==="equipment"&&e.slot==="armor");
  p.delays.push({card:fromDeck(g,e=>e.kind==="delay"),actor:2});
  probe("mixed");
  probe("filter","filter");
  probe("closed","closed");
  p.hand.reverse();
  probe("reordered");
  g.drawPile.push(...p.hand);
  p.hand=[];
  probe("visible");
  seatStatus(g,2,"dying");
  probe("dying");
  g.stack=g.stack.filter(e=>e.kind!=="rescue");
  seatStatus(g,2,"dead");
  for(const q of sampleKinds)observeSample(clone(g),2,1,q,"sample/dead/"+q+"/"+seed);
}

const flags=p=>({linked:p.linked,faceDown:p.faceDown,shield:p.shield});

function observeStatus(g,seat,commands,label){
  const p=g.players[seat],start=g.edits[seat].length;
  const scope={life:g.players.map(q=>q.life),seat,cards:g.scenario.cards.length,
    active:g.resolving.slice(),discarded:g.discardPile.slice(),receipts:g.receipts?.slice()??[]};
  const steps=commands.map(([action,value=0])=>({action,value:
    action!=="release"?value:value==="thunder"?2:1}));
  const input={domain:"status",scope,initial:flags(p),steps};
  const events=[],accepted=[];
  for(const c of commands){
    const sequence=g.sequence;
    const before={...flags(p),count:g.edits[seat].length,sequence};
    let notice;
    try{
      notice=statusChange(g,seat,...c);
    }catch(error){
      assert.match(error.message,/^Invalid (status|atomic) authority/,label);
      assert.deepEqual({...flags(p),count:g.edits[seat].length,sequence:g.sequence},before,label);
      accepted.push(false);
      stats.statusRejected++;
      continue;
    }
    assert.equal(g.edits[seat].length,before.count+1,label);
    accepted.push(true);
    stats.statusApplied++;
    for(const e of g.events)if(e.seq>sequence&&(e.type==="flip"||e.type==="link")){
      assert.equal(e.actor,seat,label);
      events.push([e.type,Number(e.active)]);
    }
    // Damage receipts and scheduled orders must precede the public shield
    // notice. The status command returns it to the caller at this point.
    if(notice){
      assert.equal(notice.type,"shield");
      assert.equal(notice.actor,seat);
      events.push([notice.type,notice.amount]);
    }
  }
  const observed={status:flags(p),edits:g.edits[seat].slice(start),accepted,events};
  const row={label,input,observed};
  checks.push(row);
  cases.set(label,row);
  stats.statusTraces++;
}

for(const life of ["alive","dying","dead"])for(const linked of [false,true])
  for(const faceDown of [false,true])for(const shield of [0,1,3]){
    if(life==="dead"&&(linked||faceDown||shield))continue;
    const g=createGame(stock,324),seat=1,p=g.players[seat];
    const chain=fromDeck(g,e=>e.kind==="status"&&e.flag==="linked");
    const mask=fromDeck(g,e=>e.kind!=="status"),other=fromDeck(g,e=>e.kind!=="status");
    const paid=fromDeck(g);
    g.resolving.push(chain,mask,other);
    g.receipts=[{id:mask,kind:5},{id:other,kind:4}];
    g.discardPile.push(paid);
    seatStatus(g,seat,life);
    Object.assign(p,{linked,faceDown,shield});
    checkState(g);
    observeStatus(g,seat,[
      ["restoreStatus"],["release","selection"],["faceUp"],["turnOver"],["faceUp"],
      ["overlapCost"],["turnTarget",0],["turnTarget",1],["turnTarget",g.players.length],
      ["turnOnFailure",other],["turnOnFailure",paid],["penalizeSuit",paid],["penalizeSuit",other],
      ["chain",chain,null],["release","fire"],["release","thunder"],["chain",mask,"铁索连环"],
      ["release","selection"],["chain",other,"铁索连环"],["chain",paid,null],["chain",999,null],
      ["shield",1],["shield",2],["absorb",0],["absorb",2],["absorb",5],["absorb",1],
    ],"status/"+life+"/"+[+linked,+faceDown,shield].join("-"));
    checkState(g);
  }

// Fork real, legally reached decisions. The private branch compares delivery
// against Lean without feeding synthetic decisions back into the match.
const windows=windowCases(board,row=>{
  assert.ok(!cases.has(row.label),"duplicate window "+row.label);
  cases.set(row.label,row);
  checks.push(row);
});
const full=installedIdentity();
for(const seed of [14,324,475]){
  let state=createGame(full,seed);
  for(let i=0;state.prompt&&i<130;i++){
    checkState(state);
    windows.live(state,seed);
    const owner=state.players.find(p=>p.life!=="dead"&&p.hand.length);
    const material=state.resolving.find(card=>!state.market.includes(card));
    if(owner&&(material!==undefined||i%9===0)){
      const g=clone(state),who=owner.seat,other=(who+1)%g.players.length;
      const card=owner.hand[0];
      const steps=[request("discard",other,card),request("discard",who,card),request("discard",who,card)];
      const discarded=state.discardPile.at(-1);
      if(discarded!==undefined)steps.push(request("recover",who,discarded),request("recover",other,discarded));
      if(material!==undefined)steps.unshift(request("claim",who,material),request("claim",other,material));
      observe(g,steps,"match/"+seed+"/"+i);
      if(state.players[other].life!=="dead"){
        observeTransfer(clone(state),["gift",who,other,[card]],"gift/match/"+seed+"/"+i);
        observeTransfer(clone(state),["take",other,who,null,true],"take/match/"+seed+"/"+i);
      }
      if(i%3===0){
        for(const query of ["sampleOwned","discardRandom","obtainable","gearFirst"])
          observeSample(clone(state),who,other,query,"sample/match/"+seed+"/"+query+"/"+i);
        observePile(clone(state),searchQuery(who,"rank",state.scenario.cards[card].rank),
          "search/match/"+seed+"/"+i);
        if(material!==undefined)observePile(clone(state),placement([material],[],true),
          "placement/match/"+seed+"/"+i);
        observeMaterial(clone(state),"play",who,[card],"material/match/"+seed+"/play/"+i);
        if(state.players[other].hand.length)observeMaterial(clone(state),"compareRanks",who,
          [card,state.players[other].hand[0]],"material/match/"+seed+"/compare/"+i,other);
      }
      if(i%3===0)observeStatus(clone(state),who,[
        ["release","thunder"],["faceUp"],["turnTarget",other],
        ["shield",1],["absorb",1],["absorb",2],["restoreStatus"],
      ],"status/match/"+seed+"/"+i);
      stats.decisions++;
    }
    state=act(state,chooseBotAction(perspective(state,state.prompt.actor)));
  }
}
Object.assign(stats,windows.stats);
assert.ok(stats.liveRescues>0&&stats.liveDuels>2&&stats.liveRedirects>=2);
assert.ok(stats.decisions>0);
for(const seed of [14,324,475])assert.ok([...cases.values()].some(({label,observed})=>
  label.startsWith("status/match/"+seed+"/")&&observed.edits.length>0));
for(const seed of [14,324,475])for(const query of ["sampleOwned","discardRandom","obtainable","gearFirst"])
  assert.ok([...cases.values()].some(({label,observed})=>
    label.startsWith("sample/match/"+seed+"/"+query+"/")&&(observed.deferred||observed.selected!==null)));
for(const family of ["take","gift","material","search","placement"])for(const seed of [14,324,475])
  assert.ok([...cases.values()].some(({label,observed})=>
    label.startsWith(family+"/match/"+seed+"/")&&observed.moves.length>0));
assert.ok([...cases.values()].some(row=>row.label.startsWith("match/")&&row.observed.moves.some(m=>m.src===table)));

function mismatch(label,edit,index){
  const row=cases.get(label),input=structuredClone(row.input);
  edit(input);
  checks.push({...row,input,negative:index});
  stats.counterexamples++;
}
// Mutate only the evidence seen by the independent specification. A changed
// ledger on its own is insufficient. The selected verdict must change too.
mismatch("processing/0",({board,steps})=>board.zones[steps[0].card]=trash,0);
mismatch("processing/0",({steps})=>steps[1].card=999,1);
mismatch("life/dead",({board})=>board.life[1]="alive",1);
mismatch("life/dying",({board})=>board.life[1]="dead",2);
mismatch("hand/2",({board,steps})=>board.zones[steps[0].card]=hand(3),2);
mismatch("equipment/3",({steps})=>steps[3].seat=4,3);
mismatch("fields/1",({steps})=>steps[3].seat=2,3);
mismatch("waste/1",({board,steps})=>board.zones[steps[0].card]=0,8);
mismatch("life/dead",({board})=>board.life[1]="alive",7);
mismatch("payment/4",({steps})=>steps[3].card=steps[0].card,3);
mismatch("treasure/2",({board,steps})=>board.zones[steps[0].card]=table,0);

// Require the specific outcome, disclosure, RNG or movement to disagree.
// A stale request cannot pass simply by differing in an untouched zone.
function corruptProjection(label,field,edit){
  const row=cases.get(label),input=structuredClone(row.input);
  edit(input);
  checks.push({...row,input,field});
  stats.counterexamples++;
}
corruptProjection("gift/mixed/324","moves",({cards})=>cards.reverse());
corruptProjection("gift/mixed/324","verdict",({cards})=>cards[2]=cards[0]);
corruptProjection("gift/single/324","verdict",({board,cards})=>board.zones[cards[0]]=hand(1));
corruptProjection("gift/dead/324","verdict",({board})=>board.life[1]="alive");
corruptProjection("obtain/blind/324","rng",({pick})=>pick.rng++);
corruptProjection("obtain/blind/324","moves",({pick})=>pick.pool.push(pick.pool.shift()));
corruptProjection("obtain/blind/324","published",({pick})=>pick.obtain=false);
corruptProjection("obtain/blocked/324","verdict",({pick})=>pick.allowed=true);
corruptProjection("discard/gear/324","verdict",({board,pick})=>board.zones[pick.card]=hand(2));
corruptProjection("obtain/dead/324","moves",({board})=>board.life[1]="alive");
corruptProjection("obtain/hidden/324","verdict",({pick})=>pick.card=null);


corruptProjection("material/play/treasure/4","moves",({wallet})=>wallet.cargo[2].reverse());
corruptProjection("material/play/prior/2","paid",({order})=>order.cards.reverse());
corruptProjection("material/response/hand/2","processing",({order})=>order.cards.reverse());
corruptProjection("material/play/gear/1","paid",({order})=>order.cards[1]=order.cards[0]);
corruptProjection("material/response/dying/1","paid",({wallet})=>wallet.board.life[2]="dead");
corruptProjection("material/compareRanks/valid/1","paid",({order})=>order.target=0);
corruptProjection("material/field","paid",({wallet})=>wallet.fields[2]=[]);
corruptProjection("material/escrow","paid",({wallet,order})=>wallet.fields[order.owner]=order.cards);

corruptProjection("search/group/1/324","selected",({query})=>query.number=3);
corruptProjection("search/rank/7/324","rng",({supply})=>supply.rng++);
corruptProjection("search/slot/treasure/324","moves",({supply})=>supply.stock.reverse());
corruptProjection("search/slot/weapon/324","moves",({query})=>query.actor=3);
corruptProjection("search/dead/324","committed",({supply})=>supply.board.life[4]="alive");
corruptProjection("search/rank/0/324","completed",({query})=>query.number=1);
corruptProjection("placement/split/2/5","stock",({placement})=>placement.top.reverse());
corruptProjection("placement/split/2/5","moves",({placement})=>placement.low.reverse());
corruptProjection("placement/use/5","committed",({placement})=>placement.top.push(placement.top[0]));
corruptProjection("placement/market/5","committed",({supply})=>supply.market=[]);
corruptProjection("placement/lateUse/5","completed",({placement})=>placement.returnUse=false);

corruptProjection("sample/mixed/sampleHand/324","selected",({scope})=>scope.held.reverse());
corruptProjection("sample/mixed/obtainable/324","selected",({scope})=>scope.allowHand=false);
corruptProjection("sample/mixed/discardRandom/324","selected",({scope})=>scope.protectedCards=[...scope.held,...scope.gear]);
corruptProjection("sample/mixed/handFirst/324","deferred",({scope})=>scope.allowHand=false);
corruptProjection("sample/mixed/gearFirst/324","rng",({scope})=>scope.barred=scope.gear.slice(1));
corruptProjection("sample/mixed/delayFirst/324","selected",input=>input.query="gearFirst");
corruptProjection("sample/closed/obtainable/324","rng",({scope})=>scope.allowHand=true);
corruptProjection("sample/dead/sampleOwned/324","rng",({scope})=>scope.board.life[scope.owner]="alive");
corruptProjection("sample/dying/obtainable/324","rng",({scope})=>scope.board.life[scope.owner]="alive");
corruptProjection("sample/single/blindHand/324","rng",({scope})=>scope.rng++);
corruptProjection("sample/single/handFirst/324","deferred",({scope})=>scope.board.life[scope.actor]="dead");

corruptProjection("checkpoint/0/accepted","host",input=>input.checkpoint="prevent");
corruptProjection("checkpoint/0/paid","gates",input=>input.checkpoint="redirect");
corruptProjection("checkpoint/redirect/0","gates",input=>input.checkpoint="start");
corruptProjection("duel/lab/2","next",({duel})=>duel.needed--);
corruptProjection("duel/lab/1","next",input=>input.count=2);
corruptProjection("duel/alive/1/1/invasion","next",({duel})=>duel.invasion=false);
corruptProjection("duel/alive/4/1/card","verdict",({duel})=>duel.needed++);
corruptProjection("duel/sourceDeath","verdict",({board})=>board.life[1]="dead");
corruptProjection("rescue/dying/3/null","actor",({rescue})=>rescue.seats.reverse());
corruptProjection("rescue/dying/3/0","rest",({rescue})=>rescue.seats.pop());
corruptProjection("rescue/dying/4/0","action",({rescue})=>rescue.seats.pop());
corruptProjection("rescue/alive/0/0","action",({board})=>board.life[1]="dying");

const activeStatus="status/alive/1-1-1";
corruptProjection(activeStatus,"events",({initial})=>initial.linked=false);
corruptProjection(activeStatus,"edits",({steps})=>steps.find(r=>r.action==="overlapCost").action="turnOver");
corruptProjection(activeStatus,"accepted",({scope})=>scope.receipts[0].kind=4);
corruptProjection(activeStatus,"accepted",({scope})=>scope.discarded=[]);
corruptProjection(activeStatus,"accepted",({scope})=>scope.active=[]);
corruptProjection(activeStatus,"accepted",({scope})=>scope.life[scope.seat]="dead");
corruptProjection(activeStatus,"accepted",({steps})=>steps.find(r=>r.action==="turnTarget").value=1);
corruptProjection(activeStatus,"accepted",({steps})=>steps.find(r=>r.action==="shield").value=2);
corruptProjection(activeStatus,"status",({initial})=>initial.shield=8);

function lake(args,input){
  const result=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
    cwd:fileURLToPath(new URL("../formal/",import.meta.url)),encoding:"utf8",windowsHide:true,
    maxBuffer:32*1024*1024,input,timeout:180_000,
  });
  if(result.error)throw result.error;
  assert.equal(result.status,0,(result.stderr??"")+(result.stdout??"").slice(0,4000));
  return result.stdout;
}
lake(["build","OpenSha.AtomicTransfers","OpenSha.AtomicStatus","OpenSha.AtomicMaterials","OpenSha.AtomicPiles","OpenSha.AtomicSamples","OpenSha.AtomicWindows"]);
const output=lake(["env","lean","-DautoImplicit=false","-DwarningAsError=true","--run","AtomicCommandChecks.lean"],
  checks.map(row=>JSON.stringify(row.input)).join("\n")+"\n");
const answers=output.trim().split(/\r?\n/).map(line=>JSON.parse(line));
assert.equal(answers.length,checks.length);
for(const [i,{label,observed,negative,field}] of checks.entries()){
  const expected=answers[i];
  if(field){
    assert.notDeepEqual(expected[field],observed[field],"missed corruption "+label+"/"+field);
  }else if(negative!==undefined){
    assert.notEqual(expected.verdicts[negative],observed.verdicts[negative],"missed mutation "+label);
  }else assert.deepEqual(observed,expected,label);
}
console.log("ATOMIC_COMMANDS "+JSON.stringify(stats));
