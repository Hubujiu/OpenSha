// Use only full matches just produced and accepted by the compulsory-discard
// driver. Keep every unrelated entry and require the first rejection at i.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {certify} from "../engine/kernel.ts";
import {refundTransition} from "../engine/atomic/refund-check.ts";
import {checkRefundChoices} from "./choice-controls.mjs";

export function verifyRefunds(runs,dir){
  const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  const {count}=checkRefundChoices(runs,dir);
  const verified=new Set();
  function mutate(name,select,edit){
    assert(!verified.has(name));
    for(const run of runs){
      const i=run.moves.findIndex(({next,action},i)=>select(next.refund,next,i?run.moves[i-1].next:run.initial,action));
      if(i===-1)continue;
      const s=i?run.moves[i-1].next:run.initial,entry=structuredClone(run.moves[i]),t=entry.next;
      certify(s,t,entry.action);
      edit(t.refund,t,s);
      assert.equal(refundTransition(s,t,entry.action),"invalid",name);
      assert.throws(()=>certify(s,t,entry.action),undefined,name);
      const moves=run.moves.slice();moves[i]=entry;
      const path=dir+"/refund-rejected.ndjson";
      writeFileSync(path,JSON.stringify({initial:run.initial,moves})+"\n");
      const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
      if(result.error)throw result.error;
      assert.equal(result.status,1,name+" "+result.stderr);
      assert.match(result.stderr+result.stdout,new RegExp("rejected after revision "+i+","),name);
      verified.add(name);return;
    }
    assert.fail("missing case "+name);
  }
  const offer=w=>w.card>0;
  const paid=(_w,_t,s,c)=>s.refund.card&&c.choice===0;
  const pass=(_w,t,s,c)=>s.refund.card&&c.choice===1&&s.round===t.round;
  const advance=(_w,t,s)=>s.round!==t.round&&s.refund.used.length>0;
  const multi=(w,t)=>t.prompt===4&&w.initial>1&&t.count===1&&w.eligible;
  const start=(w,t,s)=>t.prompt===4&&w.initial&&s.prompt!==4&&w.eligible;
  for(const field of ["program","owner","initial","card","anchor"])
    mutate("offer-"+field,offer,w=>w[field]++);
  mutate("missing-ballot",offer,w=>w.card=0);
  mutate("other-actor",offer,(_,t)=>t.actor=(t.actor+1)%5);
  mutate("offer-in-play",offer,(_,t)=>t.phase=3);
  mutate("more-options",offer,(_,t)=>t.count++);
  mutate("not-eligible",offer,w=>w.eligible=false);
  mutate("prepaid",offer,(w,t)=>w.used.push(t.owner));
  mutate("unobserved-card",offer,(_,t)=>t.discard.pop());
  mutate("debit-owner",offer,(_,t)=>t.transfers[0].src+=4);
  mutate("debit-bottom",offer,(_,t)=>t.transfers[0].bottom=true);
  mutate("lost-debit",offer,(_,t)=>t.transfers=[]);
  mutate("multi-last-click",multi,w=>w.initial=1);
  mutate("multi-reset",multi,(w,t)=>{w.initial=1;w.anchor=t.revision+1;});
  mutate("early-batch",start,w=>{w.initial++;w.anchor--;});
  mutate("reset-on-pay",paid,w=>w.used=[]);
  mutate("repeated-credit",paid,(w,t)=>w.used.push(t.owner));
  mutate("wrong-credit",paid,w=>w.used[w.used.length-1]=(w.used.at(-1)+1)%5);
  mutate("debit-on-pass",pass,(w,_t,s)=>w.used.push(s.owner));
  mutate("expired-credit",advance,(w,_t,s)=>w.used=[...s.refund.used]);
  mutate("reset-reward",paid,w=>w.eligible=true);
  mutate("absent-physical-card",paid,(_,t)=>t.transfers.shift());
  mutate("wrong-card",paid,(_,t)=>t.transfers[0].id++);
  mutate("wrong-recipient",paid,(_,t)=>t.transfers[0].dst+=4);
  mutate("missing-reward",paid,(_,t)=>t.transfers.pop());
  mutate("wrong-reward",paid,(_,t)=>t.transfers.at(-1).dst+=4);
  mutate("duplicate-reward",paid,(_,t)=>t.transfers.push({...t.transfers.at(-1)}));
  mutate("reverse-order",paid,(_,t)=>t.transfers.reverse());
  mutate("recipient-hand",paid,(_,t)=>t.people[t.owner].hand.pop());
  mutate("no-debt",paid,(_,t)=>t.prompt=1);
  mutate("self-debt",(w,t,s,c)=>paid(w,t,s,c)&&s.actor===s.owner,(w,t)=>{t.count=1;w.initial=1;});
  mutate("extra-debt",(w,t,s,c)=>paid(w,t,s,c)&&s.actor!==s.owner,(w,t)=>{t.count=2;w.initial=2;});
  console.log("REFUND_REPLAY",JSON.stringify({matches:runs.length,choices:count,mutations:verified.size}));
}
