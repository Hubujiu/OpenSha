import {rankedVoices} from "../ui/ranked-voice.ts";
import {expect,test} from "nsh/test";
import {newMatch,submit,trySubmit,encode,perspective,legalActions,restore,chooseBotAction} from "../engine/index.ts";
import type {Match} from "../engine/match.ts";
import {s12Keys,s12Standard} from "../engine/contest/ranked-versions.ts";
import {contest} from "../standard/contest.ts";
import {wuPack} from "../engine/cards.ts";
import {basePack} from "../engine/generated.ts";
import {rankedEntries,rankedPairs} from "../standard/ranked.ts";
import {decide as decideH4} from "./h4.ts";
import {giftDecision} from "./gifts.ts";
import {rankedDecision} from "./ranked-pilot.ts";
import {load} from "../ui/session.ts";

function at(key:string,n:number,seed=5){
  let m=newMatch(rankedPairs(key),seed);
  while(m.state.revision<n)m=submit(m,rankedDecision(m.state));
  return m;
}
function choose(m:Match,index:number){
  return submit(m,{type:"choose",actor:m.state.prompt!.actor,at:m.state.revision,index});
}

test("pairs · every enabled revision uses ABBA, private disjoint offers and the original deal",()=>{
  for(const {versionKey,revision} of rankedEntries){
    const table=rankedPairs(versionKey);
    if(versionKey==="msgs-13406-classic"){
      expect(table.rulePack).toBe(wuPack());
      const hostBook=newMatch(table,5).state.rules.rules;
      const expected=[...basePack.rules,...JSON.parse(wuPack()).rules].sort((a,b)=>a.id-b.id);
      expect(hostBook.map(r=>r.id)).toEqual([1,2,3,4,5,6,7,8,134081,134082,134083,134084]);
      expect(hostBook).toEqual(expected);
      expect(s12Keys.includes(versionKey)).toBe(false);
      expect(()=>newMatch({...table,rulePack:undefined},5)).toThrow();
    }
    expect(table.id.endsWith(versionKey+"-"+revision)).toBe(true);
    const season=s12Keys.includes(versionKey);
    let m=newMatch(table,season?4:5);
    if(season)for(const h of m.state.draft!.pool.flat())
      expect(h.versionKey===versionKey || s12Standard.includes(h.name)).toBe(true);
    const names:string[]=[];
    for(let actor=0;actor<4;actor++){
      const own=perspective(m.state,actor);
      expect(own.candidates).toHaveLength(3);
      names.push(...own.candidates.map(h=>h.versionKey??h.name));
      for(const p of own.players)if(p.seat!==actor){
        expect(p.general).toBeUndefined();
        const other=perspective(m.state,p.seat);
        expect(other.candidates).toEqual([]);
        expect(other.actions).toEqual([]);
      }
      m=submit(m,rankedDecision(m.state));
    }
    expect(new Set(names).size).toBe(12);
    if(versionKey==="msgs-3956-classic"){
      const opening=m.state;
      expect(opening.players.map(p=>p.hand.length)).toEqual([4,4,4,5]);
      expect(opening.prompt).toMatchObject({kind:"pick",actor:0,title:"先辅 · 选择其他角色"});
      expect(legalActions(opening)).toHaveLength(3);
      expect(load(encode(m)).state).toEqual(opening);
      m=submit(m,legalActions(opening)[0]);
      expect(m.state.xi3956).toEqual({actor:0,target:1});
    }
    const g=m.state;
    expect(g.players[0].general?.versionKey).toBe(versionKey);
    expect(g.players.map(p=>p.team)).toEqual([0,1,1,0]);
    expect(g.players.map(p=>p.hand.length)).toEqual(versionKey==="msgs-2762-classic"?[8,4,4,5]:[5,4,4,5]);
    if(versionKey==="msgs-2762-classic"){
      expect(s12Keys.includes(versionKey)).toBe(false);
      expect(g.players[0].maxHp).toBe(3);
      expect(g.events.filter(e=>e.type==="skill" && e.origin?.versionKey===versionKey && e.origin.skillId==="sk-2773")).toHaveLength(1);
      expect(g.players.every(p=>p.role===undefined)).toBe(true);
    }
    expect(g.players.every(p=>!p.role && !p.partner)).toBe(true);
    expect(load(encode(m)).state).toEqual(g);
    expect(()=>restore(contest("pairs"),encode(m))).toThrow();
  }
});

test("pairs · no aliases, activity entries, foreign tables or forged subscriptions",()=>{
  for(const key of ["裴秀","msgs-4367","msgs-16322-classic","msgs-16746-classic","msgs-4084-classic","msgs-3522-classic","msgs-3602-classic","msgs-2200-classic"])
    expect(()=>rankedPairs(key)).toThrow();
  const s=rankedPairs("msgs-4367-classic");
  for(const change of [{contest:"reserves" as const},{id:"contest-1-pairs"},{ranked:undefined},
    {ranked:{...s.ranked!,skills:[]}}, {rulePack:"{}"}])
    expect(()=>newMatch({...s,...change},5)).toThrow();
  const ordinary=newMatch(contest("pairs"),5);
  expect(ordinary.state.draft!.pool.flat().some(h=>h.versionKey!==undefined)).toBe(false);
  expect(load(encode(ordinary)).state).toEqual(ordinary.state);
  const skipped=choose(newMatch(s,5),1);
  expect(skipped.state.players[0].general?.versionKey).toBeUndefined();
  expect(load(encode(skipped)).state).toEqual(skipped.state);
});

test("pairs · cancel 爵制 without spending, stale and foreign commands preserve the pending payment",()=>{
  const key="msgs-4367-classic",m=at(key,7),before=JSON.stringify(m.state);
  for(const change of [{actor:1},{at:6},{index:99}]){
    const result=trySubmit(m,{type:"choose",actor:0,at:7,index:3,...change});
    expect(result.accepted).toBe(false);
    expect(result.match===m).toBe(true);
    expect(JSON.stringify(m.state)).toBe(before);
  }
  const back=choose(m,legalActions(m.state).length-1);
  expect(back.state.players).toEqual(m.state.players);
  expect(back.state.events).toEqual(m.state.events);
  expect(back.state.rng).toBe(m.state.rng);
  expect(choose(load(encode(m)),3).state.players[0].hand).toEqual([80,35,86,130]);
});

test("pairs · the two sealed 怃戎 orders look identical to the responder until confirmation",()=>{
  const m=at("msgs-13237-classic",6);
  const strike=choose(m,0),appeal=choose(m,1);
  expect(perspective(strike.state,1)).toEqual(perspective(appeal.state,1));
  expect(perspective(strike.state,0).actions).toEqual([]);
  const hit=choose(load(encode(strike)),0),wound=choose(load(encode(appeal)),0);
  expect(hit.state.players[1].hp).toBe(m.state.players[1].hp-1);
  expect(wound.state.players[0].hp).toBe(m.state.players[0].hp-1);
  expect(hit.state.players[0].hand.length).toBe(m.state.players[0].hand.length+1);
});

test("pairs · 戎备 is limited, 明伐 keeps the other hand secret and enforces a lost duel",()=>{
  const key="msgs-3670-classic";
  const armed=at(key,6);
  expect(Object.keys(armed.state.players[0].equipment).length).toBeGreaterThan(0);
  expect(legalActions(armed.state).some(a=>a.type==="activate" && a.name===key+"/sk-3676")).toBe(false);
  const m=at(key,56);
  expect(perspective(m.state,0).prompt).toEqual({kind:"pick",actor:1,title:"选择中",options:[]});
  const lost=choose(load(encode(m)),0);
  expect(lost.state.commandHero?.restricted).toBe(lost.state.turn.number);
  expect(legalActions(lost.state).some(a=>a.type==="play" && a.target!=null && a.target!==0)).toBe(false);
});

test("pairs · 筑舰 pays each eligible seat once, 断索 releases before fire and partner aid is optional",()=>{
  const key="msgs-4743-classic";
  const build=at(key,32,1),paid=choose(build,1);
  expect(paid.state.players.map((p,i)=>p.hand.length-build.state.players[i].hand.length)).toEqual([1,1,0,0]);
  const cut=at(key,73,1),fire=choose(cut,0);
  expect(fire.state.events.slice(-2).map(e=>e.type)).toEqual(["link","damage"]);
  expect(fire.state.players[0].linked).toBe(false);
  expect(fire.state.players[0].hp).toBe(cut.state.players[0].hp-1);
  const aid=at(key,109,1);
  expect(aid.state.prompt).toMatchObject({title:"同伴阵亡",actor:3});
  expect(choose(aid,0).state.players[3].hand.length).toBe(choose(aid,1).state.players[3].hand.length+1);
});

test("pairs · only a fresh, visible, correctly owned skill reaches the empty approved voice catalog",()=>{
  const key="msgs-4367-classic";
  const m=at(key,7),last=m.state.sequence;
  const pending=perspective(m.state,1);
  expect(rankedVoices(pending,0)).toEqual([]);
  const canceled=choose(m,legalActions(m.state).length-1);
  expect(rankedVoices(perspective(canceled.state,1),last)).toEqual([]);
  const paid=choose(m,3),v=perspective(paid.state,1);
  const event=v.events.find(e=>e.type==="skill" && e.origin?.skillId==="sk-4368");
  if(event?.type!=="skill" || event.origin?.sourceId!=="printed")throw Error("missing public skill");
  const calls=rankedVoices(v,last);
  expect(calls).toHaveLength(1);
  expect(calls[0].available).toBe(false);
  expect(rankedVoices(perspective(load(encode(paid)).state,1),paid.state.sequence)).toEqual([]);
  expect(rankedVoices({...v,players:v.players.map(p=>({...p,general:undefined}))},last)).toEqual([]);
  for(const change of [{actor:2},{origin:{...event.origin,skillId:"sk-4745"}},
    {origin:{...event.origin,versionKey:"msgs-4743-classic"}},{origin:undefined}])
    expect(rankedVoices({...v,events:[{...event,...change}]},last)).toEqual([]);
});

import {caiDecision} from "./cai-pilot.ts";
import {windowDecision} from "./window-pilot.ts";
import {guoDecision} from "./guo-pilot.ts";
import {checkTransfers} from "../engine/ledger.ts";

function seasonAt(key:string,seed:number,n:number,decide:typeof caiDecision){
  let m=newMatch(rankedPairs(key),seed);
  while(m.state.revision<n)m=submit(m,decide(m.state));
  return load(encode(m));
}

test("S12 · 陈情 keeps payment sealed and grants a virtual 桃 only for four suits",()=>{
  const at=(n:number)=>seasonAt("msgs-3807-classic",17,n,caiDecision);
  const request=at(45),decline=choose(request,2);
  expect(decline.state.cai?.pending).toBeUndefined();
  expect(decline.state.events.some(e=>e.seq>request.state.sequence && e.type==="skill" && e.origin?.skillId==="sk-3808")).toBe(false);
  const paid=at(49);
  expect(perspective(paid.state,2).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const saved=choose(paid,0).state;
  expect(saved.players[3].hp).toBe(1);
  expect(saved.events.slice(-3).map(e=>e.type)).toEqual(["skill","play","heal"]);
  const failed=choose(at(64),0).state;
  expect(failed.players[1].life).toBe("dead");
  expect(failed.events.slice(-2)[0]).toMatchObject({type:"skill",origin:{branchId:"discard"}});
  const recall=at(35);
  const skipped=choose(recall,4);
  expect(skipped.state.events.some(e=>e.seq>recall.state.sequence && e.type==="skill" && e.origin?.skillId==="sk-3809")).toBe(false);
});

test("S12 · 奔袭 can be declined, only damage earns a draw",()=>{
  const at=(n:number)=>seasonAt("msgs-12409-classic",4,n,windowDecision);
  const pay=at(4),decline=choose(pay,5).state;
  expect(decline.raid).toBeUndefined();
  expect(decline.players[0].hand).toEqual(pay.state.players[0].hand);
  const hit=at(10).state,miss=at(59).state;
  expect(hit.raid).toMatchObject({settled:true,hit:1});
  expect(hit.events.slice(-2).map(e=>e.type)).toEqual(["damage","draw"]);
  expect(miss.raid).toMatchObject({settled:true,hit:0});
  expect(miss.events.slice(-2).map(e=>e.type)).toEqual(["heal","heal"]);
});

test("S12 · 忠纯 binds discard, end phase, recipient and the one private return command",()=>{
  const m=seasonAt("msgs-17464-classic",17,19,guoDecision);
  const g=m.state,a=guoDecision(g),t=submit(m,a).state;
  if(a.type!=="choose" || !t.guo?.use || !g.guo)throw Error("missing return choice");
  expect(t.guo.use.actor).toBe(g.turn.seat);
  expect(t.players[g.turn.seat].hand.includes(t.guo.use.card)).toBe(true);
  expect(choose(m,legalActions(g).length-1).state.guo?.use).toBeUndefined();
  checkTransfers(g,t,a);
  for(const change of [{index:99},{actor:g.turn.seat},{at:0}])
    expect(()=>checkTransfers(g,t,{...a,...change})).toThrow();
  expect(()=>checkTransfers({...g,guo:{...g.guo!,discards:{turn:g.turn.number,cards:[]}}},t,a)).toThrow();
  const use=t.guo.use;
  expect(()=>checkTransfers(g,{...t,guo:{...t.guo!,use:{...use,actor:a.actor}}},a)).toThrow();
});

import {caoDecision} from "./cao-pilot.ts";

test("historical SP Cao Ren · 伪溃 cancellation, private hand, virtual attack and forced discard",()=>{
  const at=(n:number)=>seasonAt("msgs-3833-classic",5,n,caoDecision);
  const prompt=at(5),skip=choose(prompt,3);
  expect(skip.state.players).toEqual(prompt.state.players);
  expect(skip.state.events).toEqual(prompt.state.events);
  const paid=choose(prompt,0);
  expect(paid.state.players[0].hp).toBe(prompt.state.players[0].hp-1);
  expect(perspective(paid.state,3).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const fail=trySubmit(paid,{type:"choose",actor:0,at:6,index:1});
  expect(fail.accepted).toBe(false);
  expect(fail.match===paid).toBe(true);
  const attack=choose(load(encode(paid)),0).state;
  expect(attack.events.slice(-2)[0]).toMatchObject({type:"skill",origin:{branchId:"slash"}});
  expect(attack.events.at(-1)).toMatchObject({type:"play",as:"杀",target:1});
  expect(attack.players[0].hand).toEqual(paid.state.players[0].hand);
  expect(attack.turn.flags.includes("feint/0/1/1")).toBe(true);
  const discard=choose(at(74),0).state;
  expect(discard.events.slice(-2)[0]).toMatchObject({type:"skill",origin:{branchId:"discard"}});
  expect(discard.events.at(-1)).toMatchObject({type:"discard",actor:2,card:81});
});

test("historical SP Cao Ren · 励战 grants only a selected wounded seat a card and supports declining",()=>{
  const m=seasonAt("msgs-3833-classic",5,16,caoDecision);
  const drawn=choose(m,0).state,pass=choose(m,1).state;
  expect(m.state.players[2].hp<m.state.players[2].maxHp).toBe(true);
  expect(drawn.players[2].hand.length).toBe(m.state.players[2].hand.length+1);
  expect(pass.players[2].hand).toEqual(m.state.players[2].hand);
  expect(pass.events.some(e=>e.seq>m.state.sequence && e.type==="skill" && e.origin?.skillId==="sk-3848")).toBe(false);
});

import {decideThird} from "./h3-third.ts";

function chengAt(seed:number,n:number){
  const key="msgs-3998-classic";
  return seasonAt(key,seed,n,g=>decideThird(g,key));
}

test("S12 · 设伏 is private, optional and bound to the living owner's pile",()=>{
  const payment=chengAt(0,15),g=payment.state;
  expect(perspective(g,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const skip=choose(payment,2).state;
  expect(skip.players[0].hand).toEqual(g.players[0].hand);
  expect(skip.lcTraps).toBeUndefined();
  const a=decideThird(g,"msgs-3998-classic"),t=submit(payment,a).state;
  expect(t.lcTraps).toEqual([{actor:0,name:"杀",card:63}]);
  expect(perspective(t,2).players[0].fields).toBeUndefined();
  checkTransfers(g,t,a);
  const moves=t.transfers.slice(),i=moves.findIndex(m=>m.dst===43);
  moves.splice(i,0,{...moves[i],dst:44},{...moves[i],src:44,dst:2});
  expect(()=>checkTransfers(g,{...t,transfers:moves},a)).toThrow();
  const match=chengAt(0,31);
  expect(choose(match,1).state.lcTraps).toEqual(t.lcTraps);
  const spent=choose(match,0).state;
  expect(spent.lcTraps).toEqual([]);
  expect(spent.events.some(e=>e.seq>match.state.sequence && e.type==="cancel" && e.card===22)).toBe(true);
  const dead=chengAt(7,142).state;
  expect(dead.players[0].life).toBe("dead");
  expect(dead.lcTraps).toEqual([]);
  expect(dead.transfers.some(m=>m.src===43 && m.dst===1)).toBe(true);
});

test("S12 · 贲育 restores pending costs, declines without payment or draws to match",()=>{
  const draw=chengAt(0,18),before=draw.state.players[0].hand;
  expect(choose(draw,1).state.players[0].hand).toEqual(before);
  expect(choose(draw,0).state.players[0].hand.length).toBe(before.length+2);
  const pay=chengAt(4,29);
  expect(choose(pay,1).state.players[0].hand).toEqual(pay.state.players[0].hand);
  const paid=choose(pay,0).state;
  expect(paid.transfers.filter(m=>m.src===3 && m.dst===1).length).toBe(3);
  expect(paid.events.some(e=>e.seq>pay.state.sequence && e.type==="damage" && e.source===0)).toBe(true);
});

test("historical 界周仓 · 忠勇 binds the physical dodge, optional gift and recipient to this payment",()=>{
  const m=seasonAt("msgs-2973-classic",5,49,windowDecision),g=m.state;
  expect(perspective(g,3).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const declined=choose(m,3).state;
  expect(declined.events).toEqual(g.events);
  expect(declined.discardPile.slice(-2)).toEqual([0,40]);
  const a=windowDecision(g,2),gift=submit(m,a).state;
  expect(gift.players[0].hand).toContain(0);
  expect(gift.players[3].hand).toContain(40);
  expect(gift.loyalty?.ban.cards).toEqual([0]);
  expect(choose(m,0).state.discardPile).toContain(40);
  checkTransfers(g,gift,a);
  for(const change of [{index:2},{index:0},{actor:1},{at:48},{index:4}]){
    expect(()=>checkTransfers(g,gift,{...a,...change})).toThrow();
  }
  for(const change of [{actor:1},{at:48},{index:4}]){
    const rejected=trySubmit(m,{...a,...change});
    expect(rejected.accepted).toBe(false);
    expect(rejected.match===m).toBe(true);
  }
  expect(g.loyalty?.ban.cards).toEqual([]);
});

test("historical 界周仓 · passing 闪 adds one attack, consumes bonus once and bans the recovered 杀",()=>{
  const m=seasonAt("msgs-2973-classic",5,49,windowDecision);
  const pass=load(encode(choose(m,2)));
  expect(pass.state.players[3].hand).toContain(0);
  expect(pass.state.loyalty?.window).toMatchObject({quota:1,boost:true});
  const hit=submit(pass,windowDecision(pass.state,1));
  expect(hit.state.turn.attacks).toBe(2);
  expect(hit.state.loyalty?.window.boost).toBe(false);
  expect(hit.state.events.some(e=>e.seq>pass.state.sequence && e.type==="damage" && e.amount===2)).toBe(true);
  const keep=choose(hit,0).state;
  expect(()=>checkTransfers(hit.state,keep,{type:"choose",actor:0,at:hit.state.revision,index:1})).toThrow();
  expect(keep.players[0].hand).toContain(32);
  expect(keep.loyalty?.ban.cards).toEqual([32]);
  expect(legalActions(keep).some(a=>a.type==="play" && a.card===32)).toBe(false);
});

import {decide07} from "./h207.ts";
function bowAt(n:number,seed=5){
  const key="msgs-3525-classic";
  return seasonAt(key,seed,n,g=>decide07(g,key));
}

test("historical 谋黄忠 · weapon controls 火杀 conversion and does not change the printed face",()=>{
  const m=bowAt(17,37),g=m.state;
  expect(g.scenario.cards[32].name).toBe("火杀");
  expect(legalActions(g)).toContainEqual({type:"play",actor:0,at:17,card:32,as:"杀",target:3});
  const armed=submit(m,{type:"play",actor:0,at:17,card:146,target:null});
  const attacks=legalActions(armed.state).filter(a=>a.type==="play" && a.card===32);
  expect(attacks.length>0 && attacks.every(a=>a.type==="play" && !a.as)).toBe(true);
  expect(trySubmit(armed,{type:"play",actor:0,at:18,card:32,as:"杀",target:3}).accepted).toBe(false);
});

test("historical 谋黄忠 · decline preserves suits, only recorded natural and converted dodges are blocked",()=>{
  const m=bowAt(38),g=m.state;
  expect(g.h207?.bow?.suits).toEqual(["♦","♣"]);
  expect(perspective(g,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const decline=choose(m,1).state;
  expect(decline.h207?.bow?.suits).toEqual(["♦","♣"]);
  expect(decline.events).toEqual(g.events);
  const dodges=legalActions(decline).filter(a=>a.type==="respond");
  expect(dodges.map(a=>a.card)).toEqual([44,63,40]);
  const active=load(encode(choose(m,0)));
  expect(active.state.events.at(-1)).toMatchObject({type:"reveal",card:20});
  expect(legalActions(active.state).filter(a=>a.type==="respond").map(a=>a.card)).toEqual([44]);
  for(const a of dodges.slice(1)){
    const result=trySubmit(active,a);
    expect(result.accepted).toBe(false);
    expect(result.match===active).toBe(true);
  }
  const end=submit(active,dodges[0]).state;
  expect(end.h207?.bow?.suits).toEqual([]);
  expect(end.h207?.bow?.active).toEqual([]);
});

test("historical 谋黄忠 · two matching reveals increase a single hit, then expire",()=>{
  const m=bowAt(54),t=choose(m,0).state;
  const events=t.events.filter(e=>e.seq>m.state.sequence);
  expect(events.flatMap(e=>e.type==="reveal"?[e.card]:[])).toEqual([50,81]);
  expect(events.at(-1)).toMatchObject({type:"damage",actor:1,source:0,amount:3});
  expect(t.h207?.bow?.suits).toEqual([]);
  expect(t.h207?.bow?.active).toEqual([]);
});

import {distance} from "../engine/rules.ts";
import {has} from "../engine/abilities/loadout.ts";

function riderOpening(){
  const key="msgs-3521-classic";
  return seasonAt(key,5,4,g=>decide07(g,key));
}

test("historical 谋马超 · 马术 changes only outgoing reach and remains silent",()=>{
  const m=riderOpening(),g=m.state,before=encode(m);
  expect([distance(g,0,2),distance(g,2,0),distance(g,0,1)]).toEqual([1,2,1]);
  expect(legalActions(g)).toContainEqual({actor:0,at:4,type:"play",card:35,target:2});
  expect(legalActions(bowAt(4).state).some(a=>a.type==="play" && a.card===35 && a.target===2)).toBe(false);
  expect(rankedVoices(perspective(g,0),0)).toEqual([]);
  expect(encode(m)).toBe(before);
  expect(()=>newMatch({...g.scenario,rulePack:undefined},5)).toThrow();
});

test("historical 谋马超 · 铁骑 hides plans, decline preserves dodges, blocked still suppresses 龙胆 and dodge",()=>{
  const offer=submit(riderOpening(),{actor:0,at:4,type:"play",card:35,target:1});
  const decline=choose(offer,1);
  expect(legalActions(decline.state).filter(a=>a.type==="respond").map(a=>a.card)).toEqual([44,63,29]);
  expect(decline.state.events.some(e=>e.type==="skill" && e.origin)).toBe(false);
  expect(has(decline.state.players[1],"龙胆")).toBe(true);
  const plan=choose(offer,0),raid=load(encode(choose(plan,0))),draw=choose(plan,1);
  expect(perspective(raid.state,1)).toEqual(perspective(draw.state,1));
  expect(perspective(raid.state,0).prompt).toEqual({kind:"pick",actor:1,title:"选择中",options:[]});
  expect(raid.state.events).toEqual(offer.state.events);
  const saved=encode(raid);
  for(const change of [{at:6},{actor:0},{index:2}]){
    const bad=trySubmit(raid,{type:"choose",actor:1,at:7,index:0,...change});
    expect(bad.accepted).toBe(false);
    expect(encode(bad.match)).toBe(saved);
  }
  const blocked=choose(raid,0);
  expect(blocked.state.events.at(-2)).toMatchObject({origin:{skillId:"sk-3523",branchId:"blocked"}});
  expect(blocked.state.events.at(-1)).toMatchObject({type:"damage",actor:1,amount:1});
  expect(blocked.state.players[0].hand).toEqual(plan.state.players[0].hand);
  expect(has(blocked.state.players[1],"龙胆")).toBe(false);
  expect(blocked.state.h207?.rider?.attacks).toEqual([]);
  const next=submit(blocked,{type:"end",actor:0,at:8});
  expect(has(next.state.players[1],"龙胆")).toBe(true);
  const reward=choose(draw,0).state;
  expect(reward.players[0].hand.length).toBe(plan.state.players[0].hand.length+2);
  const loot=choose(raid,1);
  expect(perspective(loot.state,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  const menu=perspective(loot.state,0).prompt;
  expect(menu?.kind==="pick" && menu.options.map(o=>o.label)).toEqual(["随机手牌"]);
  const taken=choose(load(encode(loot)),0).state;
  expect(taken.players[1].hand.length).toBe(plan.state.players[1].hand.length-1);
  expect(taken.players[0].hand.length).toBe(plan.state.players[0].hand.length+1);
});

test("pairs · Jie Guo Jia historic S12 only, exact final judgement and private two-card gift",()=>{
  const key="msgs-2048-classic", scenario=rankedPairs(key);
  const atH4=(step:number)=>{
    let m=newMatch(scenario,0);
    while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));
    return m;
  };
  expect(s12Keys.includes(key)).toBe(true);
  expect(scenario.id).toBe("contest-pairs-pilot-1-msgs-2048-classic-34830");
  const ordinary=newMatch(contest("pairs"),0);
  expect(ordinary.state.draft!.pool.flat().some(h=>h.versionKey===key)).toBe(false);
  expect(()=>rankedPairs("msgs-4084-classic")).toThrow();
  for(const step of [23,24,25,75]){
    const m=atH4(step),g=m.state, saved=encode(m);
    expect(g.prompt).toMatchObject({kind:"pick",actor:0});
    expect(perspective(g,1).actions).toEqual([]);
    expect(perspective(g,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
    const actions=legalActions(g),first=actions[0];
    for(const change of [{at:step-1},{actor:1},{index:actions.length}]){
      const result=trySubmit(m,{...first,...change});
      expect(result.accepted).toBe(false);
      expect(result.match===m).toBe(true);
      expect(encode(m)).toBe(saved);
    }
    const declined=submit(restore(scenario,saved),actions.at(-1)!);
    expect(declined.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key)).toBe(false);
    const committed=submit(restore(scenario,saved),first).state;
    const skill=committed.events.find(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key);
    expect(skill?.type==="skill"?skill.origin:null).toEqual({versionKey:key,skillId:step===75?"sk-3570":"sk-3572",sourceId:"printed",
      branchId:step===75?"base":step===23?"draw":"gift"});
    if(step===75)expect(committed.transfers[0]).toMatchObject({id:140,src:2,dst:3});
    if(step===23)expect(committed.transfers.map(m=>[m.src,m.dst,m.id])).toEqual([[0,3,11],[0,3,82]]);
    if(step===24)expect(committed.transfers[0]).toMatchObject({id:11,src:3,dst:7});
    if(step===25){
      expect(committed.transfers[0]).toMatchObject({id:82,src:3,dst:7});
      expect(committed.prompt?.kind==="pick" && committed.prompt.title.startsWith("遗计 · 可再分配")).toBe(false);
    }
  }
});

test("pairs · historical Jie Dian Wei pays weapon or hp, private choice and target lock",()=>{
  const key="msgs-1065-classic",scenario=rankedPairs(key);
  expect(s12Keys.includes(key)).toBe(false);
  expect(newMatch(contest("pairs"),0).state.draft!.pool.flat().some(h=>h.versionKey===key)).toBe(false);
  const sample=(step:number)=>{let m=newMatch(scenario,37);while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));return m;};
  for(const [step,index,branch] of [[18,1,"weapon"],[38,0,"hp"]] as const){
    const m=sample(step),g=m.state,encoded=encode(m);
    expect(g.prompt).toMatchObject({kind:"pick",actor:0,title:"强袭"});
    expect(perspective(g,1).actions).toEqual([]);
    const a=legalActions(g);
    for(const change of [{at:step-1},{actor:1},{index:a.length}]){
      expect(trySubmit(m,{...a[index],...change}).accepted).toBe(false);
      expect(encode(m)).toBe(encoded);
    }
    const declined=submit(restore(scenario,encoded),a.at(-1)!).state;
    expect(declined.players[0].hp).toBe(g.players[0].hp);
    expect(declined.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key)).toBe(false);
    const t=submit(restore(scenario,encoded),a[index]).state;
    expect(t.events.find(e=>e.seq>g.sequence&&e.type==="skill")).toMatchObject({actor:0,origin:{versionKey:key,skillId:"sk-4656",sourceId:"printed",branchId:branch}});
    expect(t.players[3].hp).toBe(g.players[3].hp-1);
    expect(t.players[0].hp).toBe(g.players[0].hp-(branch==="hp"?1:0));
    expect(t.turn.flags).toContain(key+"/sk-4656-3");
    if(branch==="weapon")expect(t.transfers[0]).toMatchObject({id:146,src:3,dst:1});
  }
  const locked=sample(42).state;
  expect(locked.prompt?.kind==="pick"?locked.prompt.options.map(o=>o.target):[]).not.toContain(3);
});

test("pairs · historical Jie Xun Yu private comparison, strict win and post-draw cap",()=>{
  const key="msgs-2153-classic",scenario=rankedPairs(key);
  expect(s12Keys.includes(key)).toBe(false);
  expect(newMatch(contest("pairs"),0).state.draft!.pool.flat().some(h=>h.versionKey===key)).toBe(false);
  const sample=(step:number)=>{let m=newMatch(scenario,5);while(m.state.revision<step)m=submit(m,decideH4(m.state,key,0));return m;};
  const first=sample(6),second=sample(7);
  expect(first.state.prompt).toMatchObject({kind:"pick",actor:0,title:"驱虎 · 拼点"});
  expect(second.state.prompt).toMatchObject({kind:"pick",actor:1,title:"驱虎 · 拼点"});
  expect(perspective(first.state,1).actions).toEqual([]);
  expect(perspective(second.state,0).actions).toEqual([]);
  for(const m of [first,second]){
    const encoded=encode(m),actor=m.state.prompt!.actor,a=legalActions(m.state);
    for(const change of [{at:m.state.revision-1},{actor:(actor+1)%4},{index:a.length}]){
      expect(trySubmit(m,{...a[0],...change}).accepted).toBe(false);
      expect(encode(m)).toBe(encoded);
    }
  }
  const noWin=submit(restore(scenario,encode(second)),decideH4(second.state,key,0)).state;
  expect(noWin.events.find(e=>e.seq>second.state.sequence&&e.type==="skill")).toMatchObject({origin:{versionKey:key,skillId:"sk-4658",branchId:"not-win"}});
  expect(noWin.transfers.map(m=>[m.id,m.src,m.dst])).toEqual([[80,3,1],[29,7,1]]);
  expect(noWin.players[0].hp).toBe(second.state.players[0].hp-1);
  const won=sample(45).state;
  expect(won.prompt).toMatchObject({kind:"pick",actor:0,title:"驱虎 · 指定受伤者"});
  expect(won.events.filter(e=>e.type==="skill"&&e.origin?.skillId==="sk-4658").at(-1)).toMatchObject({origin:{branchId:"win"}});
  expect(won.prompt?.kind==="pick"?won.prompt.options.map(o=>o.target):[]).not.toContain(3);
  const bonus=sample(46),g=bonus.state;
  expect(g.prompt).toMatchObject({kind:"pick",actor:0});
  for(const [index,branches] of [[1,["draw","bonus"]],[2,["draw"]],[4,[]]] as const){
    const t=submit(restore(scenario,encode(bonus)),legalActions(g)[index]).state;
    const result=t.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key).map(e=>e.type==="skill"?e.origin?.branchId:null);
    expect(result).toEqual(branches);
    if(index===2)expect(t.players[2].hand.length).toBe(t.players[2].maxHp);
    if(index===4)expect(t.players.map(p=>p.hand.length)).toEqual(g.players.map(p=>p.hand.length));
  }
  const menu=sample(42),declined=submit(restore(scenario,encode(menu)),legalActions(menu.state).at(-1)!).state;
  expect(declined.turn.flags).not.toContain(key+"/sk-4658");
  expect(declined.events.filter(e=>e.seq>menu.state.sequence&&e.type==="skill")).toEqual([]);
});

test("pairs · exact historical Mao Jie private blind/self-hand discard and silent cancel",()=>{
  const key="msgs-2828-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-2828-classic-38309");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,5);
  while(m.state.revision<60)m=submit(m,giftDecision(m.state,key,0));
  const g=m.state;
  if(g.prompt?.kind!=="pick")throw Error("No Mao Jie menu");
  const owner=g.prompt.actor,own=perspective(g,owner),other=perspective(g,(owner+1)%4),saved=encode(m);
  if(own.prompt?.kind!=="pick"||other.prompt?.kind!=="pick")throw Error("Wrong Mao Jie projection");
  expect(own.prompt.title).toBe("秉清 · 弃置一张牌");
  expect(other.prompt.options).toEqual([]);
  const blind=own.prompt.options.findIndex(o=>o.label.endsWith(" · 随机手牌"));
  const self=own.prompt.options.findIndex(o=>o.label.includes(" · 手牌 · "));
  expect(blind>=0&&self>=0).toBe(true);
  expect(own.prompt.options[blind].card).toBeUndefined();
  for(const index of [blind,self,own.actions.length-1]){
    const loaded=load(saved);
    expect(loaded.state).toEqual(g);
    const action=own.actions[index];
    expect(trySubmit(loaded,{...action,actor:(owner+1)%4}).accepted).toBe(false);
    const t=submit(loaded,action).state;
    if(index===own.actions.length-1){
      expect(t.sequence).toBe(g.sequence);expect(t.transfers).toEqual([]);
    }else expect(t.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===key&&e.origin.branchId==="discard")).toBe(true);
  }
});

test("pairs · exact historical Deng Zhi restores a three-card mandatory private return",()=>{
  const key="msgs-2797-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-2797-classic-37907");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,4);
  while(m.state.revision<26){
    const g=m.state,v=perspective(g,g.prompt!.actor);
    m=submit(m,v.prompt?.kind==="pick"&&/^(急盟|率言)/.test(v.prompt.title)?v.actions[0]:decide07(g,key));
  }
  const g=m.state,owner=g.turn.seat;
  expect(g.h108b?.pending?.count).toBe(3);
  const other=perspective(g,(owner+1)%4);
  expect(other.actions).toEqual([]);
  const saved=encode(m),loaded=load(saved),a=legalActions(loaded.state)[0];
  expect(loaded.state).toEqual(g);
  expect(trySubmit(loaded,{...a,actor:(owner+1)%4}).accepted).toBe(false);
  const step=submit(loaded,a),t=submit(step,legalActions(step.state)[0]);
  expect(step.state.transfers).toEqual([]);
  expect(t.state.transfers.filter(x=>x.dst===7&&x.src===15)).toHaveLength(3);
  expect(t.state.h108b?.pending).toBeUndefined();
});

test("pairs · historical Zhao brothers exact two-card payment preserves private state on rejected source",()=>{
  const key="msgs-2468-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-2468-classic-24282");
  expect(s12Keys.includes(key)).toBe(false);
  const m=at(key,4,5),g=m.state,owner=g.prompt!.actor;
  expect(g.players[owner].general?.versionKey).toBe(key);
  const a=legalActions(g).find(a=>a.type==="play"&&a.via&&a.as==="杀");
  if(!a||a.type!=="play"||!a.materials)throw Error("Missing exact conversion");
  const saved=encode(m),loaded=load(saved);
  expect(loaded.state).toEqual(g);
  expect(perspective(g,(owner+1)%4).actions).toEqual([]);
  for(const change of [{via:undefined},{at:a.at-1},{actor:(owner+1)%4},{materials:[a.materials[0],a.materials[0]]}]){
    expect(trySubmit(loaded,{...a,...change}).accepted).toBe(false);
    expect(encode(loaded)).toBe(saved);
  }
  const t=submit(loaded,a).state;
  expect(t.h108c?.uses).toBe(1);expect(t.h108c?.awake).toBe(false);
  expect(t.transfers.filter(x=>x.src===3+4*owner&&x.dst===2).map(x=>x.id)).toEqual(a.materials);
  expect(rankedVoices(perspective(t,(owner+1)%4),g.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-2469",sourceId:"printed",branchId:"base"},available:false}]);
});

test("pairs · exact historical Zhong Hui grants Paiyi only after Zili and restores source-bound payment",()=>{
  const key="msgs-263-classic",table=rankedPairs(key),name=key+"/sk-273";
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-263-classic-33703");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,1);
  while(m.state.revision<103)m=submit(m,decideThird(m.state,key,1));
  const g=m.state,owner=g.prompt!.actor;
  expect(g.prompt).toMatchObject({kind:"pick",title:"自立"});
  expect(legalActions(g).some(a=>a.type==="activate"&&a.name===name)).toBe(false);
  expect(trySubmit(m,{type:"activate",name,actor:owner,at:103}).accepted).toBe(false);
  m=submit(load(encode(m)),decideThird(g,key,1));
  expect(m.state.players[owner].spent).toContain(key+"/sk-265");
  expect(legalActions(m.state).some(a=>a.type==="activate"&&a.name===name)).toBe(true);
  m=submit(m,decideThird(m.state,key,1));
  const menu=m.state,chosen=decideThird(menu,key,1),saved=encode(m),resumed=load(saved);
  expect(resumed.state).toEqual(menu);
  expect(trySubmit(resumed,{...chosen,actor:(owner+1)%4}).accepted).toBe(false);
  expect(encode(resumed)).toBe(saved);
  const next=submit(resumed,chosen).state;
  expect(next.transfers.filter(t=>t.src===43+owner&&t.dst===1)).toHaveLength(1);
  const view=perspective(next,(owner+1)%4);
  expect(rankedVoices(view,menu.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-273",sourceId:"sk-265",branchId:"strike"},available:false}]);
  const seen=view.events.find(e=>e.type==="skill"&&e.origin?.skillId==="sk-273"&&e.seq>menu.sequence);
  if(!seen||seen.type!=="skill"||!seen.origin)throw Error("Missing derived event");
  expect(rankedVoices({...view,events:[{...seen,origin:{...seen.origin,sourceId:"printed"}}]},menu.sequence)).toEqual([]);
});

test("pairs · historic Du Ji posts a physical reward on another seat and restores private claim",()=>{
  const key="msgs-3776-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-3776-classic-7577");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,31);
  while(m.state.revision<101)m=submit(m,decideThird(m.state,key,1));
  const g=m.state,actor=g.prompt!.actor,bounty=g.duReward;
  if(!bounty)throw Error("Missing exact Du Ji reward");
  expect(bounty.owner).toBe(0);expect(bounty.holder).toBe(1);
  expect(actor).toBe(3);expect(g.players[bounty.holder].fields).toEqual(bounty.cards);
  expect(perspective(g,(actor+1)%4).actions).toEqual([]);
  const saved=encode(m),loaded=load(saved),a=legalActions(g)[0];
  expect(loaded.state).toEqual(g);
  expect(trySubmit(loaded,{...a,actor:bounty.holder}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  const t=submit(loaded,a).state;
  expect(t.transfers.slice(0,2).map(x=>[x.id,x.src,x.dst])).toEqual([[bounty.cards[0],44,2],[bounty.cards[0],2,15]]);
  expect(t.duReward).toBeUndefined();
  expect(rankedVoices(perspective(t,actor),g.sequence)).toMatchObject([{actor:bounty.owner,origin:{versionKey:key,skillId:"sk-3778",sourceId:"printed",branchId:"claim"},available:false}]);
});

test("pairs · historical Xi Zhicai restores a two-point aid mirror, one plan per point",()=>{
  const key="msgs-3956-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-3956-classic-22338");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,58);
  while(m.state.revision<14)m=submit(m,decideThird(m.state,key,0));
  const g=m.state,saved=encode(m),loaded=load(saved);
  expect(loaded.state).toEqual(g);
  const owner=g.xi3956?.actor;
  expect(owner).toBe(3);expect(g.xi3956?.target).toBe(0);
  expect(g.prompt).toMatchObject({kind:"pick",title:"筹策 · 是否判定",actor:3});
  expect(g.changes[0]).toContainEqual({kind:0,amount:2});
  expect(g.changes[3]).toContainEqual({kind:0,amount:2});
  expect(g.xiMirrorReceipts).toHaveLength(1);
  const choice=legalActions(g)[0];
  expect(trySubmit(loaded,{...choice,actor:0}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  m=submit(loaded,choice);
  for(let i=0;i<2;i++)m=submit(m,decideThird(m.state,key,0));
  expect(m.state.prompt).toMatchObject({kind:"pick",title:"筹策 · 是否判定",actor:3});
  expect(m.state.turn.flags.filter(f=>f.startsWith(key+"/sk-3964/"))).toHaveLength(1);
  const next=submit(load(encode(m)),decideThird(m.state,key,0)).state;
  expect(next.turn.flags.filter(f=>f.startsWith(key+"/sk-3964/"))).toHaveLength(2);
});

test("pairs · historical classic Guo Huai uses one current-phase count and can restore or decline",()=>{
  const key="msgs-2846-classic",skill=key+"/sk-2847",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-2846-classic-33756");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,5);
  while(m.state.prompt && !(m.state.prompt.kind==="pick"&&m.state.prompt.title.startsWith("精策")) && m.state.revision<1000){
    const g=m.state,v=perspective(g,g.prompt!.actor),i=v.candidates.findIndex(h=>h.versionKey===key);
    m=submit(m,g.draft&&i>=0?v.actions[i]:chooseBotAction(v));
  }
  const g=m.state,owner=g.prompt!.actor;
  expect(g.prompt).toMatchObject({kind:"pick",title:"精策 · 摸两张牌",actor:owner});
  expect(g.turn.flags.filter(f=>f.startsWith(skill+"/"))).toHaveLength(g.players[owner].hp);
  const a=legalActions(g)[0],saved=encode(m),loaded=load(saved);
  expect(loaded.state).toEqual(g);
  expect(perspective(g,(owner+1)%4).actions).toEqual([]);
  expect(trySubmit(loaded,{...a,at:a.at-1}).accepted).toBe(false);
  expect(trySubmit(loaded,{...a,actor:(owner+1)%4}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  const declined=choose(loaded,1).state;
  expect(declined.transfers.filter(t=>t.src===0&&t.dst===3+4*owner)).toHaveLength(0);
  expect(rankedVoices(perspective(declined,owner),g.sequence)).toEqual([]);
  const accepted=choose(loaded,0).state;
  expect(accepted.transfers.filter(t=>t.src===0&&t.dst===3+4*owner)).toHaveLength(2);
  expect(rankedVoices(perspective(accepted,owner),g.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-2847",sourceId:"printed",branchId:"draw"},available:false}]);
});

test("pairs · historical Sun Liu restores private payment and binds status nine to its spade",()=>{
  const key="msgs-1532-classic",table=rankedPairs(key),skill=key+"/sk-1550";
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-1532-classic-41621");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,1);
  while(m.state.prompt&&m.state.revision<600){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===key);
    if(q.kind==="pick"&&q.title==="讥谀 · 弃置一张手牌"&&g.scenario.cards[q.options[0].card!].suit==="♠")break;
    const a=g.draft&&i>=0?v.actions[i]:
      q.kind==="pick"&&q.title==="瑰藻"&&q.options[1]?.label==="回复一点体力"?v.actions[1]:
      q.kind==="pick"&&q.title==="讥谀 · 令一名角色弃牌"?v.actions.find((a,i)=>q.options[i]?.target!==undefined&&q.options[i]?.target!==q.actor)??v.actions[0]:
      q.kind==="pick"&&q.title==="讥谀 · 弃置一张手牌"?v.actions[0]:
      v.actions.find(a=>a.type==="activate"&&a.name===skill)??chooseBotAction(v);
    m=submit(m,a);
  }
  const g=m.state,q=g.prompt,owner=g.turn.seat;
  if(q?.kind!=="pick")throw Error("Missing genuine Sun Liu spade payment");
  const id=q.options[0].card!,target=q.actor;
  expect(g.scenario.cards[id].suit).toBe("♠");
  const saved=encode(m),loaded=load(saved);
  expect(loaded.state).toEqual(g);
  expect(perspective(g,(target+1)%4).actions).toEqual([]);
  const a=legalActions(g)[0];
  expect(trySubmit(loaded,{...a,actor:(target+1)%4}).accepted).toBe(false);
  expect(trySubmit(loaded,{...a,at:a.at-1}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  const t=submit(loaded,a).state;
  expect(t.edits[owner].filter(e=>e.kind===9)).toEqual([{kind:9,value:id}]);
  expect(t.changes[target].filter(e=>e.kind===1)).toEqual([{kind:1,amount:1}]);
  expect(t.transfers.filter(e=>e.id===id&&e.src===3+4*target&&e.dst===1)).toHaveLength(1);
  expect(rankedVoices(perspective(t,owner),g.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-1550",sourceId:"printed",branchId:"spade"},available:false}]);
});

test("pairs · historical Cao Xiu restores physical borrowed slash and weapon-count payment",()=>{
  const key="msgs-3170-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-3170-classic-27145");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,82);
  while(m.state.revision<41){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===key);
    m=submit(m,g.draft&&i>=0?v.actions[i]:q.kind==="pick"&&q.title.startsWith("倾袭")?v.actions[0]:chooseBotAction(v));
  }
  const g=m.state,q=g.prompt;
  if(q?.kind!=="pick")throw Error("Missing exact Qingxi payment");
  const step=q.options[0].steps[0];
  if(step.kind!=="caoXiu"||step.stage!=="bill"||!step.cards)throw Error("Missing physical payment choice");
  expect(step.hit.source).toBe(2);expect(step.hit.target).toBe(3);expect(step.hit.card).toBe(13);
  const weapon=g.players[2].equipment.weapon!;
  expect(weapon).toBe(137);expect(step.cards).toEqual([128,125]);
  expect(step.hit.ignoreArmor).toBe(true);
  const saved=encode(m),loaded=load(saved),a=legalActions(g)[0];
  expect(loaded.state).toEqual(g);
  expect(perspective(g,2).actions).toEqual([]);
  expect(trySubmit(loaded,{...a,actor:2}).accepted).toBe(false);
  expect(trySubmit(loaded,{...a,at:a.at-1}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  const t=submit(loaded,a).state;
  expect(t.transfers.slice(0,3).map(x=>[x.id,x.src,x.dst])).toEqual([[128,15,1],[125,15,1],[137,12,1]]);
  expect(t.changes[3].filter(x=>x.kind===0)).toEqual([{kind:0,amount:1}]);
  expect(rankedVoices(perspective(t,2),g.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-3174",sourceId:"printed",branchId:"discard"},available:false}]);
});

test("pairs · historical Chen Qun fixes private judgment, actual replacement and Faen source",()=>{
  const key="msgs-3338-classic",table=rankedPairs(key);
  expect(table.id).toBe("contest-pairs-pilot-1-msgs-3338-classic-33890");
  expect(s12Keys.includes(key)).toBe(false);
  let m=newMatch(table,17);
  while(m.state.revision<38 && m.state.prompt){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor),i=v.candidates.findIndex(h=>h.versionKey===key);
    const link=v.actions.find(a=>a.type==="play"&&(a.as??g.scenario.cards[a.card].name)==="铁索连环"&&a.target!==null&&!g.players[a.target!].linked);
    const a=g.draft&&i>=0?v.actions[i]:
      q.kind==="pick"&&/^(定品|法恩)/.test(q.title)?v.actions[0]:
      q.kind==="pick"&&g.chenDing&&q.options[0]?.steps[0]?.kind==="swapJudge"?v.actions[0]:
      link&&g.players.some(p=>p.general?.versionKey===key&&p.life==="alive")?link:
      v.actions.find(a=>a.type==="activate"&&a.name===key+"/sk-3339")??chooseBotAction(v);
    m=submit(m,a);
  }
  const g=m.state,q=g.prompt;
  if(q?.kind!=="pick"||q.options[0].steps[0]?.kind!=="swapJudge")throw Error("Missing genuine retrial");
  expect(g.chenDing?.card).toBe(11);
  const saved=encode(m),loaded=load(saved),a=legalActions(g)[0];
  expect(loaded.state).toEqual(g);
  expect(perspective(g,0).actions).toEqual([]);
  expect(trySubmit(loaded,{...a,actor:0}).accepted).toBe(false);
  expect(trySubmit(loaded,{...a,at:a.at-1}).accepted).toBe(false);
  expect(encode(loaded)).toBe(saved);
  const t=submit(loaded,a).state;
  expect(t.transfers.slice(0,2)).toEqual([{id:10,src:2,dst:1,bottom:false},{id:47,src:11,dst:2,bottom:false}]);
  expect(t.edits[0]).toEqual([{kind:8,value:47}]);
  expect(rankedVoices(perspective(t,0),g.sequence)).toMatchObject([{origin:{versionKey:key,skillId:"sk-3339",sourceId:"printed",branchId:"red"},available:false}]);
  expect(t.prompt).toMatchObject({kind:"pick",actor:0,title:"法恩 · 令该角色摸牌"});
});
