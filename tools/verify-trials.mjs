import {writeFileSync,appendFileSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {trialFrame} from "../engine/abilities/certify.ts";
import {playRoster} from "./strain.mjs";
import {actors} from "../standard/lab.ts";

function record(names,seed) {
  const r={steps:[]};
  playRoster(names,seed,"mixed",(g,a)=>{
    if(a)r.steps.push({actor:a.actor,stamp:a.at,moves:g.transfers,next:trialFrame(g)});
    else Object.assign(r,{initialOrder:g.initialOrder,initialMoves:g.transfers,initialCaps:g.scenario.seats.map(p=>p.maxHp),initial:trialFrame(g)});
  });
  return r;
}

export function verifyTrials(runner,work) {
  const path=resolve(work,"bench.trace.ndjson"),bad=resolve(work,"bench-rejected.trace.ndjson");
  writeFileSync(path,"");
  let errors=0,checkedRights=false;
  function reject(record,edit,label) {
    const fake=structuredClone(record);
    edit(fake);
    writeFileSync(bad,JSON.stringify(fake)+"\n");
    const result=spawnSync(runner,["laboratory",bad],{encoding:"utf8",windowsHide:true});
    assert.equal(result.status,1,label);
    assert.match(result.stderr,/laboratory rejected/,label);
    errors++;
  }
  const names=actors.map(p=>p.name);
  for(let offset=0;offset<names.length;offset+=4) {
    const group=names.slice(offset,offset+4);
    while(group.length<4)group.push(names[group.length-1]);
    const r=record(group,offset+578);
    appendFileSync(path,JSON.stringify(r)+"\n");
    if(offset===0) {
      reject(r,v=>v.steps[0].stamp++,"command replay");
      reject(r,v=>v.steps[0].actor=4,"unseated actor");
      reject(r,v=>v.steps[0].next.seats[0].team=8,"changed allegiance");
      reject(r,v=>v.initialCaps[0]++,"bad initial health");
      reject(r,v=>v.steps[0].next.seats[0].hp--,"unsupported wound");
      reject(r,v=>v.initialOrder[0]=v.initialOrder[1],"non-permutation initial deck");
      reject(r,v=>v.initial.stock.reverse(),"reordered opening deck");
      reject(r,v=>v.steps[0].next.stock.reverse(),"reordered live deck");
      reject(r,v=>v.steps.find(s=>s.next.waste.length>1).next.waste.reverse(),"reordered discards");
      reject(r,v=>v.initialMoves.find(m=>m.src===0).bottom=true,"dealt from the wrong end");
      reject(r,v=>v.initialMoves.pop(),"missing opening transfer");
      reject(r,v=>v.steps.find(s=>s.moves.length).moves.pop(),"lost physical card");
      reject(r,v=>v.steps.at(-1).next.winners=[],"false winner");
      reject(r,v=>v.steps.push(v.steps.at(-1)),"postgame command");
      reject(r,v=>v.steps.pop(),"unfinished trace");
    }
    if(!checkedRights){
      const i=r.steps.findIndex((e,i)=>i<r.steps.length-1 && e.next.seats.some(t=>t.spent.length));
      if(i<0)continue;
      const j=r.steps[i].next.seats.findIndex(t=>t.spent.length);
      reject(r,v=>v.steps[i+1].next.seats[j].spent=[],"limited ability rearmed");
      reject(r,v=>v.steps[i].next.seats[j].spent.push(r.steps[i].next.seats[j].spent[0]),"double use");
      checkedRights=true;
    }
  }
  assert.ok(checkedRights,"Exercise a limited ability");
  const tactics=record(["夏侯渊","张郃","颜良文丑","蔡文姬"],4);
  const revoked=tactics.steps.findIndex(e=>e.next.curse!=null);
  assert.ok(revoked>0 && revoked<tactics.steps.length-1,"Exercise permanent skill loss");
  const killer=tactics.steps[revoked].next.curse;
  appendFileSync(path,JSON.stringify(tactics)+"\n");
  reject(tactics,v=>v.steps[revoked].next.curse=null,"missing owner of loss");
  reject(tactics,v=>v.steps[revoked].next.curse=3,"curse on the victim");
  reject(tactics,v=>v.steps[revoked+1].next.seats[killer].silenced=false,"revoked skill restored");
  reject(tactics,v=>v.steps[0].next.seats[0].silenced=true,"silenced without death");
  reject(tactics,v=>v.initial.seats[1].silenced=true,"silent opening");
  const orchard=record(["诸葛瞻","郝昭","陆绩","王平"],2);
  const payment=orchard.steps.findIndex(e=>e.next.tokens.some(m=>m.kind===2));
  const raid=orchard.steps.findIndex(e=>e.next.seats[3].raided.length);
  const prevent=orchard.steps.findIndex(e=>e.next.tokens.some(m=>m.kind===0));
  assert.ok(payment>0 && prevent>0 && raid>0,"Exercise protection, paid gift and contact history");
  appendFileSync(path,JSON.stringify(orchard)+"\n");
  reject(orchard,v=>v.initial.seats[2].oranges++,"free initial token");
  reject(orchard,v=>v.steps[prevent].next.tokens.pop(),"unreported prevention");
  reject(orchard,v=>v.steps[prevent].next.tokens[0].target=1,"foreign defense debit");
  reject(orchard,v=>v.steps[payment].next.tokens.shift(),"claim before payment");
  reject(orchard,v=>v.steps[payment].next.tokens[0].target=1,"claim for another recipient");
  reject(orchard,v=>v.steps[payment].next.tokens.push(v.steps[payment].next.tokens.at(-1)),"second redemption");
  reject(orchard,v=>v.steps[payment].next.tokens.unshift({kind:1,actor:1,target:1}),"foreign restock");
  reject(orchard,v=>v.steps[raid+1].next.seats[3].raided=[],"erased raid");
  reject(orchard,v=>v.steps[raid].next.seats[3].raided.push(3),"self raid");
  reject(orchard,v=>v.steps[raid].next.seats[3].raided.push(v.steps[raid].next.seats[3].raided[0]),"repeated initial contact");
  const ends=record(["许攸","伊籍","严颜","陈到"],1);
  const under=ends.steps.findIndex(s=>s.moves.some(m=>m.src===0 && m.bottom && m.dst===2));
  const book=ends.steps.findIndex(s=>s.moves.some(m=>m.src===2 && m.dst===0));
  assert.ok(under>=0 && book>=0,"Exercise both ends of the stock");
  appendFileSync(path,JSON.stringify(ends)+"\n");
  reject(ends,v=>v.initialMoves.find(m=>m.src===0 && m.bottom && m.dst===3).bottom=false,"bottom draw from top");
  reject(ends,v=>v.steps[under].moves.find(m=>m.src===0 && m.bottom).bottom=false,"private selection from top");
  reject(ends,v=>v.steps[book].moves.find(m=>m.src===2 && m.dst===0).bottom=true,"returned to wrong end");
  const granted=record(["刘禅","张飞","关羽","赵云"],4109);
  const captain=v=>v.initial.seats[0];
  assert.equal(captain(granted).changes.filter(d=>d.kind===5).length,1);
  appendFileSync(path,JSON.stringify(granted)+"\n");
  reject(granted,v=>captain(v).captain=false,"unlicensed promotion");
  reject(granted,v=>captain(v).changes.shift(),"omitted promotion");
  reject(granted,v=>captain(v).changes.unshift({kind:5,amount:1}),"repeated promotion");
  reject(granted,v=>captain(v).changes.find(d=>d.kind===5).amount=2,"double growth");
  reject(granted,v=>v.steps[0].next.seats[1].spent.push("魂姿"),"foreign ability");
  reject(granted,v=>v.steps[0].next.seats[0].captain=false,"changed leader");
  const deeds=record(["毌丘俭","卢植","许攸","张飞"],1);
  const earned=deeds.steps.findIndex(s=>s.next.seats[0].checkpoint!=null);
  assert.ok(earned>0,"Exercise the threshold at a real awakening");
  appendFileSync(path,JSON.stringify(deeds)+"\n");
  reject(deeds,v=>v.steps[earned].next.seats[0].checkpoint=null,"missing threshold");
  reject(deeds,v=>v.steps[earned].next.seats[0].checkpoint=v.steps[earned].moves.length+1,"unreachable prefix");
  reject(deeds,v=>v.steps[earned].next.seats[0].changes=[],"lost cost");
  reject(deeds,v=>v.steps[0].next.seats[0].checkpoint=0,"receipt without activation");
  reject(deeds,v=>{
    const falseGrant=v.steps[0].next.seats[0];
    falseGrant.checkpoint=0;
    falseGrant.spent.push("鸿举");
    falseGrant.changes.push({kind:3,amount:1});
    falseGrant.cap--;
    falseGrant.hp=Math.min(falseGrant.cap,falseGrant.hp);
  },"no attachments at the selected prefix");
  const zones=record(["陆抗","张绣","吕布","张飞"],3);
  appendFileSync(path,JSON.stringify(zones)+"\n");
  const locked=zones.steps.findIndex(s=>s.next.seats[1].areas.noJudge);
  const benefit=zones.steps.findIndex(s=>s.next.seats[0].areas.benefit);
  const restored=zones.steps.findIndex((s,i)=>i>locked && s.next.seats[1].areas.closed.length<5);
  assert.ok(locked>=0 && benefit>=0 && restored>locked,"Exercise slot closure and recovery");
  reject(zones,v=>v.steps[locked].next.seats[1].areas.closed.pop(),"missing simultaneous removal");
  reject(zones,v=>v.steps[locked+1].next.seats[1].areas.noJudge=false,"unsealed judgment zone");
  reject(zones,v=>v.steps[restored].next.seats[1].areas.closed.pop(),"extra recovery without a donor");
  reject(zones,v=>v.steps[benefit+1].next.seats[0].areas.benefit=null,"first slot bonus erased");
  reject(zones,v=>v.steps[benefit].next.seats[0].areas.closed.push("bogus"),"unknown slot");
  reject(zones,v=>v.initial.seats[2].areas.noJudge=true,"pre-closed judgment zone");
  const defiance=record(["周泰","蔡文姬","吕布","张飞"],10);
  const waiver=defiance.steps.findIndex(e=>e.next.seats[0].changes.some(d=>d.kind===6));
  const revokedScars=defiance.steps.findIndex(e=>e.next.seats[0].changes.some(d=>d.kind===7));
  assert.ok(waiver>0 && revokedScars>waiver && defiance.steps[revokedScars].next.seats[0].life===1,
    "Exercise a negative-HP survival and the loss of its supplying skill");
  appendFileSync(path,JSON.stringify(defiance)+"\n");
  reject(defiance,v=>v.steps[waiver].next.seats[0].changes.find(d=>d.kind===6).amount--,"missing scar");
  reject(defiance,v=>v.steps[waiver].next.seats[0].changes.find(d=>d.kind===6).amount+=1000,"future waiver");
  reject(defiance,v=>v.steps[waiver].next.seats[0].changes.push({kind:6,amount:2}),"waived while already active");
  reject(defiance,v=>v.steps[waiver].next.seats[1].changes.push({kind:6,amount:2}),"waived by wrong holder");
  reject(defiance,v=>v.steps[revokedScars].next.seats[0].changes=[],"ignored skill loss");
  reject(defiance,v=>v.steps[revokedScars].next.seats[0].changes[0].amount=1,"forged injury on skill loss");
  const oath=record(["于吉","张飞","关羽","曹操"],5);
  const first=kind=>oath.steps.findIndex(e=>e.next.oath?.state===kind);
  const pending=first("pending"),trust=first("trusted"),lie=first("false"),hit=first("honest");
  assert.ok([pending,trust,lie,hit].every(i=>i>=0),"Exercise both answers and unchallenged trust");
  appendFileSync(path,JSON.stringify(oath)+"\n");
  reject(oath,v=>v.steps[pending].next.oath.card=162,"substituted payment");
  reject(oath,v=>v.steps[pending].next.oath.face=161,"declared equipment");
  reject(oath,v=>v.steps[pending].next.oath.queue.shift(),"skipped judge");
  reject(oath,v=>v.steps[pending+1].next.oath.face++,"changed claim");
  reject(oath,v=>v.steps[hit].next.oath.judge=0,"challenged by claimant");
  reject(oath,v=>v.steps[hit].next.seats[v.steps[hit].next.oath.judge].resent=false,"unpaid challenge");
  reject(oath,v=>v.steps[lie].next.oath.state="honest","false challenge ruling");
  reject(oath,v=>v.steps[lie].next.seats[v.steps[lie].next.oath.judge].resent=true,"punished for correct challenge");
  reject(oath,v=>v.steps[trust].next.oath.judge=1,"unchallenged with judge");
  reject(oath,v=>v.steps[trust+1].next.oath=null,"erased declaration");
  const field=record(["张飞","邓艾","关羽","吕布"],60855);
  const turn=field.steps.findIndex(x=>x.moves.some(m=>m.dst>=43));
  assert.ok(turn>=0,"Exercise attachment ownership");
  appendFileSync(path,JSON.stringify(field)+"\n");
  reject(field,v=>v.steps[turn].moves.find(m=>m.dst>=43).dst=43+4,"out-of-range attachment");
  reject(field,v=>v.steps[turn].moves.find(m=>m.dst>=43).src=1,"discard as judgement");
  const use=field.steps.findIndex(x=>x.moves.some(m=>m.src>=43 && m.dst===2));
  assert.ok(use>turn,"Exercise an actual attachment payment");
  reject(field,v=>v.steps[use].moves.find(m=>m.src>=43 && m.dst===2).dst=7,"direct field claim");
  execFileSync(runner,["laboratory",path],{stdio:"inherit",windowsHide:true});
  console.log("Lean rejected "+errors+" modified laboratory records.");
}
