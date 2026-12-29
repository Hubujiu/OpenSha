import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {identity} from "../standard/identity.ts";
import {laboratory} from "../standard/lab.ts";
import {unifiedIdentity} from "../standard/unified-identity.ts";
import {act,createGame} from "../engine/game.ts";
import {checkState} from "../engine/invariants.ts";
import {locations} from "../engine/ledger.ts";
import {hand,table,trash} from "../engine/movement.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {cost,payment} from "../engine/abilities/payment.ts";
import {authorizeAtom,permitted} from "../engine/atomic/access.ts";
import {claimProcessing,discardOwned,recoverDiscard} from "../engine/atomic/apply.ts";

const checks=[],cases=new Map();
const stats={commit:0,expired:0,invalid:0,transfers:0,decisions:0,counterexamples:0};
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
      stats.decisions++;
    }
    state=act(state,chooseBotAction(perspective(state,state.prompt.actor)));
  }
}
assert.ok(stats.decisions>0);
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

function lake(args,input){
  const result=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
    cwd:fileURLToPath(new URL("../formal/",import.meta.url)),encoding:"utf8",windowsHide:true,
    maxBuffer:32*1024*1024,input,timeout:180_000,
  });
  if(result.error)throw result.error;
  assert.equal(result.status,0,(result.stderr??"")+(result.stdout??"").slice(0,4000));
  return result.stdout;
}
lake(["build","OpenSha.AtomicCommands"]);
const output=lake(["env","lean","-DautoImplicit=false","-DwarningAsError=true","--run","AtomicCommandChecks.lean"],
  checks.map(row=>JSON.stringify(row.input)).join("\n")+"\n");
const answers=output.trim().split(/\r?\n/).map(line=>JSON.parse(line));
assert.equal(answers.length,checks.length);
for(const [i,{label,observed,negative}] of checks.entries()){
  const expected=answers[i];
  if(negative!==undefined){
    assert.notEqual(expected.verdicts[negative],observed.verdicts[negative],"missed mutation "+label);
  }else assert.deepEqual(observed,expected,label);
}
console.log("ATOMIC_COMMANDS "+JSON.stringify(stats));
