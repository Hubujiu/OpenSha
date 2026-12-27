import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,perspective,chooseBotAction,encode,restore,trySubmit,checkState,legalActions} from "../engine/index.ts";
import {command,rankedFrame} from "../engine/kernel.ts";
import {rankedPairs} from "../standard/ranked.ts";
import {distance} from "../engine/rules.ts";
import {weaponBill} from "../engine/abilities/msgs-3170.ts";
import {rule} from "../engine/vm.ts";
export const caoXiuKey="msgs-3170-classic";
export const caoXiuSeeds=[37,82,36];
export function decideCaoXiu(g){
  const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===caoXiuKey);
  if(g.draft&&i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick"&&v.prompt.title.startsWith("倾袭"))return v.actions[0];
  return chooseBotAction(v);
}
const slot=(g,p,name)=>g.scenario.cards[p.equipment[name]]?.name;
function damages(g,hit,boost){
  const target=g.players[hit.target],amount=Math.max(0,hit.damage+Number(boost)-target.shield);
  const armor=slot(g,target,"armor");
  return hit.ignoreArmor||!armor?amount:rule("armor",amount,Number(armor==="藤甲"&&hit.nature==="fire"),Number(armor==="白银狮子"));
}
export function checkCaoXiu(g,t,a){
  if(g.draft)return [];
  const s=rankedFrame(g).pilot,f=rankedFrame(t).pilot,owner=g.players.findIndex(p=>p.general?.versionKey===caoXiuKey),p=g.players[owner],seen=[];
  assert.ok(owner>=0&&s.caoXiuAudit&&f.caoXiuAudit);
  assert.ok((t.caoXiuPlays??[]).every(r=>r.materials.some(id=>t.resolving.includes(id))));
  assert.ok((t.caoXiuBorrows??[]).every(r=>t.resolving.includes(r.card)));
  if(s.caoXiuAudit.plays.some(r=>!r.materials.some(id=>t.resolving.includes(id)))&&
    !f.caoXiuAudit.plays.some(r=>s.caoXiuAudit.plays.some(old=>old.card===r.card)))seen.push("retired-physical");
  const q=g.prompt,cues=t.events.filter(e=>e.seq>g.sequence&&e.origin?.versionKey===caoXiuKey);
  if(p.life==="alive"&&p.hp<p.maxHp){
    const full={...g,players:g.players.map((p,i)=>i===owner?{...p,hp:p.maxHp}:p)};
    const before=JSON.stringify(g);
    for(const x of g.players.filter(x=>x.seat!==owner&&x.life==="alive")){
      const d=distance(g,owner,x.seat),normal=distance(full,owner,x.seat);
      assert.equal(d,Math.max(1,normal-(p.maxHp-p.hp)));
      assert.equal(distance(g,x.seat,owner),distance(full,x.seat,owner));
      if(d<normal)seen.push("wounded-distance");
    }
    assert.equal(JSON.stringify(g),before);
  }
  if(cues.some(e=>e.origin.skillId==="sk-3173")){
    assert.ok(t.events.some(e=>e.seq>g.sequence&&e.actor===owner&&["damage","loseHp"].includes(e.type)));
    seen.push("base");
  }
  if(f.tag==="qingxiOffer"){
    const step=t.prompt.options[0].steps[0],b=weaponBill(t,step.hit),bill=f.caoXiuAudit.bill;
    assert.ok(b&&bill);assert.equal(b.actor,owner);assert.equal(b.id,bill.weapon);
    assert.equal(t.prompt.actor,owner);assert.equal(bill.source,owner);assert.equal(bill.damage,step.hit.damage);
    const src=f.caoXiuAudit.plays.find(x=>x.card===bill.card);
    assert.ok(src&&src.targets.includes(bill.target)&&src.materials.every(id=>t.resolving.includes(id)));
    seen.push("offer");if(src.materials.length===2)seen.push("converted");if(a.type==="respond"&&q.kind==="borrow")seen.push("borrow");
    if(bill.damage>1)seen.push("wine");if(bill.ignoreArmor)seen.push("ignoreArmor");
  }
  if(s.tag==="qingxiOffer"||s.tag==="qingxiPay"){
    const step=q.options[a.index].steps[0],b=weaponBill(g,step.hit),bill=s.caoXiuAudit.bill;
    assert.ok(b&&bill);
    if(step.kind==="applyDamage"){
      assert.equal(cues.filter(e=>e.origin.skillId==="sk-3174").length,0);
      assert.equal(t.changes[bill.target].filter(e=>e.kind===0).reduce((n,e)=>n+e.amount,0),damages(g,step.hit,false));
      seen.push("decline");
    }else if(step.stage==="collect"){
      assert.equal(f.tag,"qingxiPay");assert.equal(t.prompt.actor,bill.target);assert.deepEqual(f.caoXiuAudit.bill.selected,step.cards);
      assert.deepEqual(t.transfers,[]);assert.equal(cues.filter(e=>e.origin.skillId==="sk-3174").length,0);
      seen.push("collect");
    }else{
      assert.equal(step.stage,"bill");
      const pay=step.cards;
      if(pay){
        assert.equal(pay.length,b.count);assert.equal(new Set(pay).size,b.count);
        assert.deepEqual(t.transfers.slice(0,pay.length+1),[...pay.map(id=>({id,src:3+4*bill.target,dst:1,bottom:false})),{id:b.id,src:4+4*owner,dst:1,bottom:false}]);
      }
      assert.equal(t.changes[bill.target].filter(e=>e.kind===0).reduce((n,e)=>n+e.amount,0),damages(g,step.hit,!pay));
      assert.deepEqual(cues.filter(e=>e.origin.skillId==="sk-3174").map(e=>e.origin.branchId),[pay?"discard":"boost"]);
      seen.push(pay?"discard":"boost");
    }
  }
  return seen;
}
export function caoXiuPrefixes(s){
  let m=newMatch(s,37),seen=false;
  while(m.state.prompt){
    const g=m.state,q=g.prompt,decline=seen&&q.kind==="pick"&&q.title==="倾袭 · 令目标选择";
    const a=decline?legalActions(g).at(-1):decideCaoXiu(g);
    m=submit(m,a);const cov=checkCaoXiu(g,m.state,a);
    if(cov.includes("boost")||cov.includes("discard"))seen=true;
    if(decline){assert.ok(cov.includes("decline"));return [{seed:37,inputs:m.moves}];}
  }
  throw Error("no genuine decline");
}
export function verifyCaoXiuHost(s=rankedPairs(caoXiuKey)){
  const receipts=[],coverage=new Set();
  for(const seed of caoXiuSeeds){
    let m=newMatch(s,seed),seen=new Set(),frames=[],resumes=0;
    while(m.state.prompt&&m.state.revision<1200){
      const g=m.state,q=g.prompt,a=decideCaoXiu(g),saved=encode(m);
      if(q.kind==="pick"&&q.title.startsWith("倾袭")){
        const other=perspective(g,(a.actor+1)%4);assert.deepEqual(other.actions,[]);assert.deepEqual(other.prompt.options,[]);
        m=restore(s,saved);assert.deepEqual(m.state,g);resumes++;
        for(const bad of [{actor:(a.actor+1)%4},{at:a.at-1},{index:9999}]){
          assert.equal(trySubmit(m,{...a,...bad}).accepted,false);assert.equal(encode(m),saved);
        }
      }
      m=submit(m,a);checkState(m.state);for(const x of checkCaoXiu(g,m.state,a))seen.add(x);
      frames.push({action:command(a),next:rankedFrame(m.state)});
    }
    const t=m.state,seat=t.players.findIndex(p=>p.general?.versionKey===caoXiuKey),result=t.winners.includes(seat)?"win":"loss";
    assert.ok(seat>=0&&t.result!==null&&resumes>0&&seen.has("base")&&seen.has("boost")&&seen.has("discard"));
    assert.deepEqual(restore(s,encode(m)).state,t);
    coverage.add(result);for(const x of seen)coverage.add(x);
    receipts.push({seed,seat,result,winner:t.result,death:t.players[seat].life==="dead",moves:t.revision,resumes,coverage:[...seen],hostSha256:createHash("sha256").update(JSON.stringify(frames)).digest("hex")});
  }
  for(const x of ["win","loss","base","wounded-distance","discard","boost","converted","borrow","wine","ignoreArmor","collect","retired-physical"])assert.ok(coverage.has(x),x);
  return {receipts,prefixes:caoXiuPrefixes(s).map(r=>({seed:r.seed,moves:r.inputs.length}))};
}
if(process.argv[1]?.endsWith("ranked-caoxiu.mjs"))console.log(JSON.stringify(verifyCaoXiuHost(),null,2));
