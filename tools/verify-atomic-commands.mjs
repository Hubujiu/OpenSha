import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {identity} from "../standard/identity.ts";
import {laboratory} from "../standard/lab.ts";
import {unifiedIdentity} from "../standard/unified-identity.ts";
import {act,createGame} from "../engine/game.ts";
import {resolveEffect} from "../engine/effects.ts";
import {readPack} from "../engine/ruleset/pack.ts";
import {atom} from "../engine/atomic/commands.ts";
import {checkState} from "../engine/invariants.ts";
import {locations} from "../engine/ledger.ts";
import {hand,table,trash} from "../engine/movement.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {authorizeAtom,permitted} from "../engine/atomic/access.ts";
import {claimProcessing,discardOwned,recoverDiscard} from "../engine/atomic/apply.ts";

const checks=[],cases=new Map();
const stats={commit:0,expired:0,invalid:0,transfers:0,decisions:0,gift:0,take:0,blind:0,blocked:0,counterexamples:0};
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
    assert.throws(run,/Invalid (atomic authority|gift selection|take selection)/,label);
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

// Fork real, legally reached decisions. The private branch compares delivery
// against Lean without feeding synthetic decisions back into the match.
const full=unifiedIdentity();
for(const seed of [14,324,475]){
  let state=createGame(full,seed);
  for(let i=0;state.prompt&&i<130;i++){
    checkState(state);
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
      stats.decisions++;
    }
    state=act(state,chooseBotAction(perspective(state,state.prompt.actor)));
  }
}
assert.ok(stats.decisions>0);
for(const family of ["take","gift"])for(const seed of [14,324,475])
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
function corruptTransfer(label,field,edit){
  const row=cases.get(label),input=structuredClone(row.input);
  edit(input);
  checks.push({...row,input,field});
  stats.counterexamples++;
}
corruptTransfer("gift/mixed/324","moves",({cards})=>cards.reverse());
corruptTransfer("gift/mixed/324","verdict",({cards})=>cards[2]=cards[0]);
corruptTransfer("gift/single/324","verdict",({board,cards})=>board.zones[cards[0]]=hand(1));
corruptTransfer("gift/dead/324","verdict",({board})=>board.life[1]="alive");
corruptTransfer("obtain/blind/324","rng",({pick})=>pick.rng++);
corruptTransfer("obtain/blind/324","moves",({pick})=>pick.pool.push(pick.pool.shift()));
corruptTransfer("obtain/blind/324","published",({pick})=>pick.obtain=false);
corruptTransfer("obtain/blocked/324","verdict",({pick})=>pick.allowed=true);
corruptTransfer("discard/gear/324","verdict",({board,pick})=>board.zones[pick.card]=hand(2));
corruptTransfer("obtain/dead/324","moves",({board})=>board.life[1]="alive");
corruptTransfer("obtain/hidden/324","verdict",({pick})=>pick.card=null);

function lake(args,input){
  const result=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
    cwd:fileURLToPath(new URL("../formal/",import.meta.url)),encoding:"utf8",windowsHide:true,
    maxBuffer:32*1024*1024,input,timeout:180_000,
  });
  if(result.error)throw result.error;
  assert.equal(result.status,0,(result.stderr??"")+(result.stdout??"").slice(0,4000));
  return result.stdout;
}
lake(["build","OpenSha.AtomicTransfers"]);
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
