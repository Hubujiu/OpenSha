import assert from "node:assert/strict";
import {test} from "node:test";
import {heroCatalog} from "../content/hero-catalog.ts";
import {checkTrainingLoadout,trainingLoadout as book} from "../engine/abilities/loadout-policy.ts";
import {fromDraft,loanOptions,maskOptions,maskPool,talents} from "../engine/abilities/acquisition.ts";
import {has,learned,publicSkills} from "../engine/abilities/loadout.ts";
import {maskPriority,masksLegal} from "../engine/abilities/masks.ts";
import {insightLimit,slotBonus} from "../engine/abilities/slots.ts";
import {progressions,roster,seizable} from "../engine/generated.ts";
import {newMatch,submit,encode,restore} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {actors,laboratory} from "../standard/lab.ts";
import {installedIdentity,heroScenarioById} from "../standard/unified-identity.ts";
import {challengePrograms,eventPrograms,interceptPrograms,progressPrograms,reactionPrograms,reservePrograms} from "../engine/skill-dsl/installed.ts";
import {challengeActions} from "../engine/atomic/challenges.ts";
import {eventCondition,startEvent} from "../engine/atomic/events.ts";
import {distanceCredit,distanceCue,offerGate,runGate} from "../engine/atomic/intercepts.ts";
import {conversionForms,countExits} from "../engine/atomic/progress.ts";
import {recordSuit} from "../engine/atomic/reactions.ts";
import {endChoices} from "../engine/atomic/records.ts";
import {alternateActive} from "../engine/atomic/reserves.ts";
import {gear,trash} from "../engine/movement.ts";
import {swapJudge} from "../engine/judge.ts";

function seat(name,patch={}){
  const general=actors.find(h=>h.name===name);
  assert(general);
  return {general,hp:general.hp,seat:0,...patch};
}

test("the loadout book has finite, unambiguous grants, payments and scores",()=>{
  checkTrainingLoadout(structuredClone(book));
  assert(Object.isFrozen(book) && Object.isFrozen(book.slots.disable.groups[2].members));
  assert(Object.isFrozen(talents) && Object.isFrozen(maskPool[0].skills));
  let touched=false;
  const reject=change=>{
    const edited=structuredClone(book);
    change(edited);
    assert.throws(()=>checkTrainingLoadout(edited),/Invalid skill DSL/);
  };
  for(const change of [
    b=>b.grants.push(b.grants[1]),
    b=>b.grants[0].source="奸雄",
    b=>b.grants[0].grant="foreign/sk-7",
    b=>b.grants.at(-1).revoke="谦节",
    b=>b.temporary.pop(),
    b=>b.temporary[1].source="拜印",
    b=>b.temporary[0].when="sentinel",
    b=>b.temporary.at(-1).slot="weapon",
    b=>b.locked.push("unknown"),
    b=>b.talents.push("护驾"),
    b=>b.masks.collect="倾国",
    b=>b.masks.exclude.pop(),
    b=>b.masks.scores[0].keys.push("激将"),
    b=>b.masks.scores[0].keys.push("倾国"),
    b=>b.masks.scores[0].start=Infinity,
    b=>b.masks.scores[0].start=()=>true,
    b=>Object.defineProperty(b.masks,"gain",{get(){touched=true;return "新生"}}),
    b=>b.slots.disable.groups[2].members.push("weapon"),
    b=>b.slots.disable.groups[2].members.pop(),
    b=>b.slots.disable.groups[0].draw=-1,
    b=>b.slots.insight.cost="鬼才",
    b=>b.slots.insight.onUse.push("outside"),
    b=>b.slots.share.effect="unbound",
  ])reject(change);
  assert.equal(touched,false);
  const scoring=structuredClone(book);
  scoring.masks.scores[0].start=4;
  checkTrainingLoadout(scoring);
});

test("every product retains its print under forged training receipts and admits only its own progression",()=>{
  const receipts={spent:book.grants.map(r=>r.source),finalBlow:true,benefit:"treasure",breaches:[2],
    seized:{owner:0,target:1,skill:"制衡"}};
  for(const {general} of heroCatalog){
    const p={general,hp:general.hp,seat:0,...receipts};
    assert.deepEqual(publicSkills(p),general.skills);
    for(const key of [...general.skills,...book.grants.map(r=>r.grant),"制衡","集智","无双","完杀"]){
      assert.equal(has(p,key),general.skills.includes(key),general.name+"/"+key);
      assert(!learned(p,key));
    }
    if(general.versionKey)assert(!has({...p,resent:true},"缠怨"));
  }
  for(const r of progressions){
    const general=heroCatalog.find(h=>h.versionKey===r.version).general;
    const holder={...receipts,general,spent:[...receipts.spent,r.source]};
    assert(has(holder,r.grant) && learned(holder,r.grant));
    assert.deepEqual(publicSkills(holder),general.skills.filter(s=>s!==r.revoke).concat(r.grant));
    assert(!has({...holder,general:{...general,versionKey:"foreign"}},r.grant));
  }
  const labels=["极略","无双","集智","化身"];
  const portable={...receipts,hp:4,general:{...seat("左慈").general,portable:labels}};
  assert.deepEqual(publicSkills(portable),labels);
  for(const name of labels)assert(!has(portable,name) && !learned(portable,name));
});

test("printed sources, revocations, conditional locks and external silence share the same display order",()=>{
  for(const {source,grant,revoke} of book.grants){
    const general=actors.find(h=>h.skills.includes(source));
    assert(general);
    const p={general,spent:[source]};
    assert(!has({general},grant));
    assert(learned(p,grant) && has(p,grant) && publicSkills(p).includes(grant));
    if(revoke)assert(!has(p,revoke) && !publicSkills(p).includes(revoke));
    for(const patch of [{concealed:true},{withheld:grant},{silenced:true},
      {general:{...general,versionKey:"foreign"}},{general:{...general,skills:[]}}]){
      const q={...p,...patch};
      assert(!learned(q,grant) && !has(q,grant) && !publicSkills(q).includes(grant));
    }
  }
  for(const patch of [{pressure:true},{mountedSilence:true}]){
    const p=seat("孙策",{...patch,spent:["魂姿"]});
    assert.deepEqual(publicSkills(p),["魂姿","英姿"]);
    assert(has(p,"英姿") && !has(p,"英魂"));
    assert(!has(seat("周瑜",{...patch,spent:["魂姿"]}),"英姿"));
  }
  const paid=seat("司马懿·神",{spent:["拜印"],finalBlow:true,resent:true});
  assert.deepEqual(publicSkills(paid).slice(-3),["完杀","缠怨","极略"]);
  assert(!has({...paid,spent:[]},"完杀"));
  const muted={...paid,hp:1};
  assert.deepEqual(publicSkills(muted),["缠怨"]);
  assert(has(muted,"缠怨") && !learned(muted,"缠怨") && !has(muted,"完杀"));
  assert(has(seat("吕布·神",{breaches:[1]}),"无双"));
});

test("loans and masks only transfer eligible prints, never modified or portable versions",()=>{
  for(const [name,keys] of seizable){
    const {general}=seat(name);
    assert.deepEqual(loanOptions(general),keys);
    for(const patch of [{portable:keys},{versionKey:"other"},{skills:[...general.skills,"foreign"]},{hp:99}]){
      const forged={...general,...patch};
      assert.deepEqual(loanOptions(forged),[]);
      assert(!fromDraft(forged));
    }
  }
  assert(roster.every(fromDraft));
  for(const [id,h] of maskPool.entries())
    assert.deepEqual(maskOptions(id),h.skills.filter(k=>!["护驾","激将","救援"].includes(k)));
  const seized={owner:0,target:1,skill:"制衡"};
  assert(has(seat("张辽·神",{seized}),"制衡"));
  assert(!has(seat("张辽",{seized}),"制衡"));
  for(const patch of [{owner:2},{target:0}]){
    const forged=seat("张辽·神",{seized:{...seized,...patch}});
    assert(!has(forged,"制衡") && !publicSkills(forged).includes("制衡"));
  }
  assert(!has(seat("张辽·神",{seized:{...seized,skill:"激将"}}),"激将"));
  assert.deepEqual(publicSkills(seat("孙权",{withheld:"制衡"})),["救援"]);
});

function play(m,pick){
  const a=legalActions(m.state).find(pick);
  assert(a);
  const next=submit(m,a),text=encode(next),resumed=restore(m.state.scenario,text);
  assert.equal(encode(resumed),text);
  assert.deepEqual(resumed.state,next.state);
  return resumed;
}

test("private masks retain their offer order, scores and authorized holder across a save",()=>{
  const m=newMatch(laboratory(["张飞","左慈","吕布","夏侯惇"]),20);
  assert.deepEqual(m.state.prompt.options.map(o=>o.label),["马超 · 马术","马超 · 铁骑","刘备 · 仁德"]);
  assert.equal(perspective(m.state,0).masks,undefined);
  const t=play(m,a=>a.type==="choose" && a.index===0).state;
  assert.deepEqual(publicSkills(t.players[1]),["化身","新生","马术"]);
  const forged={...t,players:t.players.map((p,i)=>i===1?{...p,general:{...p.general,name:"曹操"}}:p)};
  assert(!masksLegal(m.state,forged));
  const healthy={hp:3,maxHp:3};
  assert.equal(maskPriority("青囊",true,healthy),0);
  assert.equal(maskPriority("青囊",true,{...healthy,hp:2}),5);
  assert.equal(maskPriority("倾国",true,healthy),1);
  assert.equal(maskPriority("倾国",false,healthy),3);
  assert.equal(maskPriority("英姿",true,healthy),3);
  assert.equal(maskPriority("英姿",false,healthy),0);
});

test("slot decisions keep their wire order, first reward and per-seat hand limit",()=>{
  const m=newMatch(laboratory(["陆抗","张飞"]),41);
  const paid=play(m,a=>a.type==="activate" && a.name==="决堰");
  assert.deepEqual(paid.state.prompt.options.map(o=>[o.label,o.priority]),
    [["武器",2],["防具",3],["坐骑",1],["宝物",1],["放弃",undefined]]);
  const t=play(paid,a=>a.type==="choose" && a.index===3).state;
  assert.equal(t.players[0].benefit,"treasure");
  assert(has(t.players[0],"集智"));
  assert.equal(slotBonus(t,t.players[0],"skill"),1);
  assert.equal(slotBonus(t,{...t.players[0],silenced:true},"skill"),0);
  assert.equal(slotBonus(t,{...t.players[0],general:seat("张飞").general},"skill"),0);
  const receipt={...t,turn:{...t.turn,flags:["集智-0","集智-1","集智-0"]}};
  assert.equal(insightLimit(receipt,0),2);
  assert.equal(insightLimit(receipt,1),1);
  const foreign={...receipt,scenario:{...t.scenario,training:undefined}};
  assert.equal(insightLimit(foreign,0),0);
  assert.equal(slotBonus(foreign,t.players[0],"skill"),0);
});

function draft(...pages){
  const table=installedIdentity(pages.map(id=>"msgs-"+id+"-classic"));
  let m=newMatch(table,6103);
  while(m.state.draft)m=submit(m,legalActions(m.state)[0]);
  return m;
}

// Bind these real match fixtures to a print, independent of installation order.
function printed(programs,key){
  const row=programs.find(a=>a.key===key);
  assert(row,key);
  return row;
}

// None of the injected suppressions is persisted in a command save. Probe
// each boundary on its own copy of a real, fully drafted game.
function authority(state,skill,phase,available,setup=()=>{}){
  for(const [patch,enabled] of [[{},true],[{withheld:skill.title},true],
      [{withheld:skill.key},false],[{silenced:true},false],[{concealed:true},false]]){
    const g=structuredClone(state);
    const p=g.players.find(x=>x.general.versionKey===skill.versionKey);
    setup(g,p);
    Object.assign(p,patch);
    g.prompt=null;
    Object.assign(g.turn,{seat:p.seat,phase});
    const label=skill.key+" "+JSON.stringify(patch);
    assert.equal(has(p,skill.key),enabled,label);
    assert.equal(publicSkills(p).includes(skill.key),enabled,label);
    assert.equal(available(g,p),enabled,label);
  }
}

test("two printed 潜袭 keep separate keys across a real offer, decision and cold restore",()=>{
  const m=draft(1556,1541,1065,3101,2611),g=m.state,q=g.prompt;
  const gate=printed(interceptPrograms,"msgs-1556-classic/sk-4780");
  const other=printed(interceptPrograms,"msgs-1541-classic/sk-1540");
  const peer=g.players.find(p=>p.general.versionKey===other.versionKey);
  const offer=q.options.flatMap(o=>o.steps).find(e=>e.kind==="gateReply"&&e.accept);
  assert.equal(offer.id,gate.id);
  assert.equal(gate.title,other.title);
  assert.notEqual(gate.key,other.key);
  assert.notEqual(q.actor,peer.seat);
  for(const withheld of [gate.title,other.key,gate.key]){
    const t=structuredClone(g);
    t.prompt=null;
    t.players[q.actor].withheld=withheld;
    assert(has(t.players[peer.seat],other.key));
    offerGate(t,t.players[q.actor]);
    assert.equal(t.prompt?.kind==="pick",withheld!==gate.key);
    if(withheld===gate.key)assert.throws(()=>runGate(t,offer));
  }
  const wrong=structuredClone(g);
  wrong.prompt=null;
  wrong.turn.seat=peer.seat;
  assert.throws(()=>runGate(wrong,{...offer,actor:peer.seat}));
  const cold=restore(heroScenarioById(g.scenario.id),encode(m));
  assert.deepEqual(cold.state,g);
  const paid=play(cold,a=>a.type==="choose"&&cold.state.prompt.options[a.index].steps.some(s=>s.id===gate.id&&s.accept));
  const log=paid.state.events.findLast(e=>e.type==="skill");
  assert.equal(log.name,gate.title);
  assert.equal(log.actor,q.actor);
  assert.equal(log.origin.versionKey,gate.versionKey);
  assert.equal(log.origin.versionKey+"/"+log.origin.skillId,gate.key);
  assert.equal(paid.state.materialGate.program,gate.id);
});

test("distance, challenge, reserve and recorded choices share exact-key suppression",()=>{
  const {state:g}=draft(1556,1541,1065,3101,2611);
  const distance=printed(interceptPrograms,"msgs-1556-classic/sk-4778");
  authority(g,distance,"prepare",(t,p)=>{
    const active=distanceCredit(t,p.seat)>0;
    assert.equal(distanceCue(t,p.seat,"opening"),active);
    return active;
  },(_,p)=>{p.pressure=1;p.mountedSilence=true;});
  const challenge=printed(challengePrograms,"msgs-1065-classic/sk-4656");
  authority(g,challenge,"play",(t,p)=>challengeActions(t,p).includes(challenge.key));
  const reserve=printed(reservePrograms,"msgs-3101-classic/sk-3103");
  authority(g,reserve,"play",(t,p)=>alternateActive(t,p).includes(reserve.key));
  const record=printed(eventPrograms,"msgs-2611-classic/sk-2649");
  authority(g,record,"end",(t,p)=>{
    endChoices(t,p);
    return t.prompt?.options.some(o=>o.steps.some(s=>s.id===record.id))??false;
  });
});

test("progress, derived 枭姬, event and suit receipts follow their own printed source",()=>{
  const {state:g}=draft(3004,1602,2468,2828,2153);
  const conversion=printed(progressPrograms,"msgs-2468-classic/sk-2469");
  authority(g,conversion,"play",(t,p)=>conversionForms(t,p).some(form=>form.via===conversion.key));
  const growth=printed(progressPrograms,"msgs-3004-classic/sk-3642");
  const grant={...growth.grant,versionKey:growth.versionKey};
  authority(g,grant,"play",(t,p)=>{
    const base=t.players.find(x=>x.general.skills.includes(grant.title));
    assert(has(base,grant.title));
    assert(!has({...base,withheld:grant.title},grant.title));
    assert(has({...base,withheld:grant.key},grant.title));
    countExits(t,gear(p.seat),trash);
    return t.rewards.losses===1;
  },(_,p)=>{p.spent=[growth.key]});
  const suit=printed(reactionPrograms,"msgs-2828-classic/sk-2829");
  authority(g,suit,"play",(t,p)=>recordSuit(t,{actor:p.seat,card:p.hand[0],target:null})?.id===suit.id);
  const event=printed(eventPrograms,"msgs-2153-classic/sk-4660");
  const owner=g.players.find(p=>p.general.versionKey===event.versionKey);
  const ctx={actor:owner.seat,id:event.id,amount:1};
  const foreign=structuredClone(g);
  foreign.players[owner.seat].general.versionKey=g.players.find(p=>p!==owner).general.versionKey;
  assert.throws(()=>startEvent(foreign,ctx),/owner/);
  assert.doesNotThrow(()=>startEvent(structuredClone(g),ctx));
  const block=event.blocks.findIndex(body=>body.some(op=>op[0]==="ifHandBelow"));
  const index=event.blocks[block].findIndex(op=>op[0]==="ifHandBelow");
  const continuation={kind:"eventCondition",...ctx,block,index,recipient:owner.seat};
  assert.throws(()=>eventCondition(foreign,continuation),/Unowned condition/);
  assert.doesNotThrow(()=>eventCondition(structuredClone(g),continuation));
});

test("training loans still suppress the literal print and restore it on release",()=>{
  const scenario=laboratory(["张辽·神","孙尚香","张飞"]);
  let m=newMatch(scenario,8);
  m=play(m,a=>a.type==="play"&&a.target===1&&scenario.cards[a.card].name==="杀");
  if(m.state.prompt.kind==="evade")m=play(m,a=>a.type==="pass");
  const q=m.state.prompt;
  m=play(m,a=>a.type==="choose"&&q.options[a.index].steps.some(s=>s.choice?.skill==="枭姬"));
  assert.equal(m.state.players[1].withheld,"枭姬");
  assert(!has(m.state.players[1],"枭姬")&&has(m.state.players[0],"枭姬"));
  for(let i=0;i<20&&m.state.players[1].withheld;i++){
    const action=legalActions(m.state).find(a=>a.type==="end")??legalActions(m.state)[0];
    m=submit(m,action);
  }
  const restored=restore(scenario,encode(m)).state;
  assert.equal(restored.players[1].withheld,undefined);
  assert(has(restored.players[1],"枭姬")&&!has(restored.players[0],"枭姬"));
});

test("stock retrial keeps the untagged save format and rechecks the owner, price and card",()=>{
  const current=draft(2027,1166,458,679,1931);
  const previous=heroScenarioById(current.state.scenario.id.replace("pool-3-","pool-2-"));
  let old=newMatch(previous,6103);
  while(old.state.draft)old=submit(old,legalActions(old.state)[0]);
  const first=a=>a.type==="choose"&&a.index===0;
  for(const m of [current,old]){
    const offered=play(m,first),g=offered.state;
    const step=g.prompt.options[0].steps[0];
    assert.equal(step.kind,"swapJudge");
    assert.equal(step.name,"鬼才");
    assert(!Object.hasOwn(step,"queryId"));
    for(const change of [
      (_,e)=>e.name="伪造",(_,e)=>e.obtain=true,(_,e)=>e.queryId=123456,
      (t,e)=>{e.actor=t.turn.seat;e.card=t.players[e.actor].hand[0]},
      (t,e)=>t.players[e.actor].withheld=e.name,
      (t,e)=>t.players[e.actor].general.versionKey="foreign",
      (t,e)=>t.players[e.actor].hand=[],
    ]){
      const t=structuredClone(g),e={...step};
      change(t,e);
      const before=structuredClone(t);
      assert.throws(()=>swapJudge(t,e),/Expired retrial source/);
      assert.deepEqual(t,before);
    }
    const settled=play(offered,first).state;
    assert(!settled.players[step.actor].hand.includes(step.card));
    const log=settled.events.findLast(e=>e.type==="skill"&&e.actor===step.actor);
    assert.equal(log.name,step.name);
    assert.equal(log.origin,undefined);
  }
  // The training-only second retrial takes the replaced card.
  let lab=newMatch(laboratory(["甄姬","司马懿","张角"]),6103);
  lab=play(play(lab,first),first);
  const reply=lab.state.prompt.options[0].steps[0];
  assert.equal(reply.name,"鬼道");
  assert(reply.obtain);
  for(const patch of [{obtain:false},{name:"鬼才"},{queryId:0}]){
    const copy=structuredClone(lab.state);
    assert.throws(()=>swapJudge(copy,{...reply,...patch}),/Expired retrial source/);
    assert.deepEqual(copy,lab.state);
  }
  assert(play(lab,first).state.players[reply.actor].hand.includes(reply.old));
});
