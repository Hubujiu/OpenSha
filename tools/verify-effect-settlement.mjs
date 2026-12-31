// Differential check of OpenSha.EffectSettlement.check against two host
// interfaces. Only initial facts and scheduled requests cross the Lean wire.
import assert from "node:assert/strict";
import {atom} from "../engine/atomic/commands.ts";
import {cost} from "../engine/abilities/payment.ts";
import {checkEffectInputs} from "./verify-effect-port.mjs";
import {card,fixture,changeLife,job,recover,reserved,runFrames,runSubmission,runSuspendedPrice,runLifeWindows} from "./effect-settlement-runtime.mjs";

const push=(...jobs)=>({push:{jobs}});
const life=(seat,value)=>({life:{seat,value}});
const pop="pop",lives=["alive","dying","dead"];
const {table,waste,hand,second,other,field,cargo,stock,weapon,delay}=card;

function frameCases(rows){
  // Both ends of the seat range, all five debit zones, the public piles,
  // processing, the deck, and a different owner's hand. Raw life probes
  // precede any death cleanup or rescue-prompt scheduling.
  for(const owner of [0,9])for(const seat of [owner,1])for(const value of lives){
    function probe(op,id=0,required=false){
      const g=fixture(owner);
      changeLife(g,{seat,value});
      runFrames(rows,[op,owner,seat,value,id,required].join("/"),g,[job(op,seat,id,required)],[pop]);
    }
    probe("address");probe("recipient");
    for(const id of [hand,weapon,delay,cargo,field,other,table,waste,stock]){
      probe("discard",id);
      for(const op of ["claim","recover"])for(const strict of [false,true])probe(op,id,strict);
    }
  }
  for(const op of ["claim","recover"]){
    const id=op==="claim"?table:waste;
    for(const first of [0,1])for(const next of [0,1])for(const value of lives)for(const strict of [false,true]){
      const label=[op,first,next,value,strict].join("/");
      const early=job(op,first,id),late=job(op,next,id,strict);
      runFrames(rows,"race/"+label,fixture(),[late],[push(early),pop,life(next,value),pop]);
      runFrames(rows,"interrupt/"+label,fixture(),[late],[push(early),life(first,value),pop,pop]);
    }
  }
  const debit=job("discard",0,hand,true),claim=job("claim",2,table),address=job("address",1);
  function add(label,pending,...events){runFrames(rows,label,fixture(),pending,events);}
  add("saved intervening frames",[debit,address],push(claim,address),push(job("recover",1,waste)),pop,pop);
  add("revived at pop",[debit],life(0,"dying"),push(job("recipient",0)),pop,life(0,"alive"),pop);
  add("dead at debit",[debit],push(claim),pop,life(0,"dead"),pop);
  add("dead recipient then address",[job("recipient",2),job("address",2)],life(2,"dead"),pop,pop);
  add("stale debit",[debit],push(debit),pop,pop);
  add("reacquired debit",[debit],push(job("recover",0,hand,true),debit),pop,pop,pop);
  add("different owner at debit",[debit],push(job("recover",1,hand,true),debit),pop,pop,pop);
  add("late discard recovery",[job("recover",2,hand,true)],push(debit),pop,pop);
  add("empty batch",[address],push());
  add("late underflow",[claim],pop,pop);
  add("bad saved card",[address,job("claim",1,11)]);
  add("bad saved seat",[job("recipient",4)]);
  add("bad interrupt address",[claim],pop,life(4,"dying"));
  add("bad batch seat",[claim],pop,push(debit,job("discard",4,hand)));
  add("bad batch card",[claim],pop,push(address,job("recover",0,11)));
}

function submissionCases(rows){
  const pay=(ids,after=[])=>({...cost(0,"settle",ids),after});
  const take=atom.claim(0,table);
  function submit(label,...steps){runSubmission(rows,label,fixture(),steps);}
  for(const first of [0,1])for(const second of [0,1]){
    const win=atom.claim(first,table);
    submit("optional late claim "+first+second,win,atom.claim(second,table));
    submit("required late claim "+first+second,win,reserved(second,table));
    submit("reserved winner "+first+second,reserved(first,table),atom.claim(second,table));
    submit("late recovery "+first+second,take,recover(first,waste),recover(second,waste));
    submit("new debit "+first+second,win,atom.discard(second,table));
    submit("payment after recovery "+first+second,take,recover(first,waste),cost(second,"debit",[waste]));
  }
  for(const a of [hand,second,weapon])for(const b of [hand,second,weapon,other]){
    submit("ordered exact price "+a+b,take,pay([a,b],[recover(2,b),recover(1,a)]));
    submit("nested exact price "+a+b,pay([a],[take,pay([b])]));
  }
  submit("spent twice after transfer",take,pay([hand,weapon]),atom.discard(0,weapon));
  submit("required stale after payment",pay([hand,weapon],[take,reserved(1,table)]));
  submit("reacquired twice",take,pay([hand],[recover(0,hand),pay([hand],[recover(1,hand)])]));
  submit("recovered by another",take,pay([hand],[recover(1,hand),pay([hand])]));
  submit("stale optional continues",take,pay([hand],[recover(1,hand),recover(2,hand),pay([weapon])]));
  submit("late invalid seat",take,atom.claim(4,table));
  submit("late invalid card",take,pay([hand],[recover(1,11)]));
  submit("all debit zones",take,...[hand,weapon,delay,cargo,field].map(id=>atom.discard(0,id)));
  for(const value of ["alive","dead"]){
    const g=fixture();
    changeLife(g,{seat:2,value});
    runSubmission(rows,"live checks "+value,g,[atom.announce(2,"activity"),atom.draw(2,0),
      atom.claim(2,table),take,recover(2,waste),recover(1,waste)]);
  }
}

function compare(row,report){
  const {observed,label}=row;
  if(row.events){
    const {popped,verdicts,...published}=report;
    assert.deepEqual(observed,published,label);
    // These public actions leave ordered events in addition to the transfer
    // ledger. Acquisitions have no corresponding public event.
    const notices=[];
    let index=0;
    for(const event of report.accepted?row.input.events:[]){
      if(event.push)continue;
      if(event.life){
        const {seat,value}=event.life;
        if(value==="alive")notices.push(["heal",seat,1]);
        else notices.push(["loseMaxHp",seat,4],["death",seat,undefined]);
        continue;
      }
      const i=index++,{op,seat,card}=popped[i].request;
      if(verdicts[i]!=="commit")continue;
      if(op==="discard")notices.push(["discard",seat,card]);
      if(op==="recipient")notices.push(["draw",seat,0]);
      if(op==="address")notices.push(["skill",seat,undefined]);
    }
    assert.equal(index,popped.length,label);
    assert.deepEqual(row.events.map(e=>[e.type,e.actor,e.card??e.amount]),notices,label+" public events");
  }else if(observed.accepted)assert.deepEqual(observed,report,label);
  else assert.equal(report.accepted,false,label+" rejected: "+row.reason);
}

const rows=[];
frameCases(rows);
submissionCases(rows);
runSuspendedPrice(rows);
runLifeWindows(rows);
const reports=checkEffectInputs(rows);
for(const [i,row] of rows.entries())compare(row,reports[i]);

const frames=rows.filter(row=>!row.events);
const submissions=rows.filter(row=>row.events);
const failures=submissions.filter(row=>!row.observed.accepted);
const receipts=frames.flatMap(row=>row.observed.verdicts??[]);
const count=(xs,p)=>xs.filter(p).length;
assert.ok(receipts.includes("expired")&&receipts.includes("commit"));
for(const reason of ["Expired reserved material","Invalid private payment","Repeated effect list entry violates authority"])
  assert.ok(failures.some(row=>row.reason===reason),reason);
assert.ok(submissions.some(row=>row.observed.moves.length>=5),"Missing ordered transfer batch");
console.log("EFFECT_SETTLEMENT "+JSON.stringify({
  cases:rows.length,frames:frames.length,prefixes:count(frames,row=>row.prefix),
  frameRejections:count(frames,row=>!row.observed.accepted),receipts:receipts.length,
  expiries:count(receipts,v=>v==="expired"),submissions:submissions.length,rollbacks:failures.length,
  moves:rows.reduce((n,row)=>n+(row.observed.moves?.length??0),0),
  excluded:["death with collateral cleanup or resurrection","collateral treasure loss","escrow and market aliases",
    "subscriber side effects","required draw recipients","private prices outside exact hand/equipment sets"],
}));
