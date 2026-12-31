// Bounded executable examples for the general Lean theorems. Pass only
// domain and input through the wire, never the fixture's expected report.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {policyCases} from "./verify-effect-policy.mjs";

function lake(args,input){
  const r=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
    cwd:fileURLToPath(new URL("../formal/",import.meta.url)),encoding:"utf8",
    input,windowsHide:true,timeout:180_000,maxBuffer:64*1024*1024,
  });
  if(r.error)throw r.error;
  assert.equal(r.status,0,(r.stderr??"")+(r.stdout??"").slice(-2000));
  return r.stdout;
}

export function checkEffectInputs(cases){
  assert.ok(cases.length>0,"No Effect examples");
  lake(["build","OpenSha.EffectTrace","OpenSha.EffectSettlement"]);
  const lines=cases.map(({domain,input})=>JSON.stringify({domain,input}));
  const output=lake(["env","lean","-DautoImplicit=false","-DwarningAsError=true","--run","EffectChecks.lean"],
    lines.join("\n")+"\n");
  const reports=output.trimEnd().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.equal(reports.length,lines.length,"Incomplete Effect report");
  return reports;
}

function stackCases(){
  const context={playerCount:5,cardCount:10,identity:true,training:false,contest:null};
  const frame=ticket=>({ticket,job:{kind:"draw",program:null,seats:[0],cards:[]}});
  const push=(...ids)=>({push:{jobs:ids.map(frame)}});
  const insert=(index,...ids)=>({insert:{index,jobs:ids.map(frame)}});
  const rows=[];
  function add(label,start,edits,pending,delivered=[]){
    const accepted=pending!==undefined;
    rows.push({domain:"stack",input:{context,pending:start.map(frame),edits},label,
      expected:{accepted,pending:accepted?pending:start,delivered}});
  }
  add("resume below interrupt",[0,1],[push(2,3),insert(2,4,5),"pop","pop","pop","pop"],[0,1],[3,2,5,4]);
  add("replace then erase",[0,1,2],[{replace:{index:1,job:frame(3)}},{erase:{index:0}},"pop"],[3],[2]);
  add("occurrences",[1],[push(1,2,1),"pop","pop"],[1,1],[1,2]);
  add("late invalid index",[1,2],["pop",insert(2,3)]);
  add("late underflow",[0],["pop","pop"]);
  add("empty batch",[],[push(),insert(0)],[]);
  add("mask too long",[0],[{retain:{keep:[true,false]}}]);
  add("mask too short",[0],[{retain:{keep:[]}}]);
  add("invalid replace",[1],[{replace:{index:1,job:frame(5)}}]);
  add("invalid erase",[1],[{erase:{index:1}}]);
  for(let n=0;n<=6;n++){
    const ids=Array.from({length:n},(_,i)=>i);
    for(let mask=0;mask<2**n;mask++){
      const keep=ids.map(i=>!!(mask&(1<<i)));
      const order=ids.filter(i=>keep[i]).reverse();
      add("retained "+n+"/"+mask,ids,[{retain:{keep}},...order.map(()=>"pop")],[],order);
    }
    for(let i=0;i<=n;i++){
      const expected=[...ids.slice(i).reverse(),9,8,...ids.slice(0,i).reverse()];
      add("insert "+n+"/"+i,ids,[insert(i,8,9),...expected.map(()=>"pop")],[],expected);
    }
  }
  return rows;
}

function physicalCases(){
  const rows=[];
  const job=(op,seat,card=0,required=false)=>({request:{op,seat,card},required});
  const push=(...jobs)=>({push:{jobs}});
  const life=(seat,value)=>({life:{seat,value}});
  const move=(id,src,dst)=>({id,src,dst,bottom:false});
  function add(label,board,pending,events,result){
    const input={board,pending,events};
    const expected=result?
      {accepted:true,...board,pending:[],popped:[],moves:[],verdicts:[],...result}:
      {accepted:false,...board,pending,popped:[],moves:[],verdicts:[]};
    rows.push({domain:"physical",label,input,expected});
  }
  const board={life:["alive","dying"],zones:[2,1,43]};
  const claim=job("claim",0), debit=job("discard",0,2,true), recover=job("recover",1,2);
  const recipient=job("recipient",1), address=job("address",1);
  add("interrupt saved stack",board,[debit],[push(recover,claim),"pop"],
    {zones:[3,1,43],pending:[recover,debit],popped:[claim],verdicts:["commit"],moves:[move(0,2,3)]});
  add("late recipient",board,[recipient,address],[life(1,"dead"),"pop","pop"],
    {life:["alive","dead"],popped:[recipient,address],verdicts:["expired","commit"]});
  add("pile payment then recovery",board,[recover],[push(debit),"pop","pop"],
    {zones:[2,1,7],popped:[debit,recover],verdicts:["commit","commit"],moves:[move(2,43,1),move(2,1,7)]});
  add("stale debit",board,[debit],[push(debit),"pop","pop"]);
  add("dead at debit",board,[debit],[life(0,"dead"),"pop"]);
  add("invalid snapshot",board,[job("claim",0,3)],[]);
  add("invalid interrupt",board,[claim],["pop",life(2,"dead")]);
  add("invalid batch",board,[claim],[push(job("recover",2),recipient)]);
  add("no recipient",board,[],["pop"]);
  add("outside seat model",{life:Array(11).fill("alive"),zones:[]},[],[]);
  for(const op of ["claim","recover"]){
    const card=op==="claim"?0:1,src=board.zones[card];
    for(const winner of [0,1])for(const other of [0,1])for(const required of [true,false]){
      const first=job(op,winner,card),later=job(op,other,card,required);
      const zones=board.zones.with(card,3+4*winner);
      add([op,winner,other,required].join("/"),board,[later],[push(first),"pop","pop"],required?undefined:{
        zones,popped:[first,later],verdicts:["commit","expired"],moves:[move(card,src,zones[card])]});
    }
  }
  return rows;
}

if(import.meta.main){
  const policy=policyCases(),stack=stackCases(),physical=physicalCases();
  const rows=[...policy,...stack,...physical],reports=checkEffectInputs(rows);
  for(const [i,{expected,label}] of rows.entries())assert.deepEqual(reports[i],expected,label);
  console.log("EFFECT_CHECKS "+JSON.stringify({
    policy:policy.length,stack:stack.length,physical:physical.length,
    accepted:reports.filter(r=>r.accepted).length,rejected:reports.filter(r=>!r.accepted).length,
  }));
}
