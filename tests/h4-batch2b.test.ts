import {expect,test} from "nsh/test";
import {zhengu,equalize,choose as order,resolve,targets} from "../engine/abilities/h4-batch2b/hao-zhao.ts";
import {jushou,accept} from "../engine/abilities/h4-batch2b/cao-ren.ts";
import {shanjia,initial,record,activate,settle} from "../engine/abilities/h4-batch2b/cao-chun.ts";
import type {HeroSkill,Window} from "../engine/abilities/h4-batch2b/context.ts";
import {publicAddress} from "../engine/abilities/h4-batch2b/context.ts";
import {rule} from "../engine/vm.ts";
import {gear,hand,trash} from "../engine/movement.ts";
import {pack} from "../standard/pack.ts";
import {bench,pickSeat} from "./lab.ts";
import {choose,end,run} from "./position.ts";
import {identity} from "../standard/identity.ts";
import {probes} from "../standard/probes.ts";
import {newMatch,restore,submit,encode,trySubmit} from "../engine/match.ts";
import {legalActions} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";

const window=(s:HeroSkill,over:Partial<Window>={}):Window=>({
  versionKey:s.versionKey,skills:[s.key],mode:"identity",owner:0,actor:0,
  phase:"end",phaseSerial:1,alive:true,revealed:true,revision:0,...over});
const seats=[{seat:0,alive:true,handCount:7},{seat:1,alive:true,handCount:8},
  {seat:2,alive:true,handCount:1},{seat:3,alive:false,handCount:1}];
test("[sk-2649] classic hand equalization distinguishes draw ceiling and discard target",()=>{
  for(let n=0;n<=12;n++)for(let m=0;m<=12;m++){
    const change=equalize(n,m);
    if(m>n)expect(m+change).toBe(n);
    else if(m<Math.min(n,5))expect(m+change).toBe(Math.min(n,5));
    else expect(change).toBe(0);
  }
  expect(equalize(7,8)).toBe(-1);
  expect(equalize(7,6)).toBe(0);
  // Existing formal VM deliberately documents different historical behavior.
  expect(rule("equalize",5,7,8)).toBe(-3);
  expect(rule("equalize",5,7,6)).toBe(-1);
});
test("[sk-2649] candidate rejects self/dead/wrong exact version and settles two turn boundaries",()=>{
  const w=window(zhengu);
  expect(targets(w,seats)).toEqual([1,2]);
  expect(order(w,seats,0,1,0)).toBe(null);
  expect(order(w,seats,3,1,0)).toBe(null);
  expect(order(w,seats,1,1,1)).toBe(null);
  expect(order({...w,versionKey:"msgs-2611-alt"},seats,1,1,0)).toBe(null);
  const o=order(w,seats,1,1,0)!;
  const first=resolve(w,o,0,1,seats);
  expect(first.delta).toBe(-1);
  expect(resolve(w,first.order!,2,2,seats).delta).toBe(0);
  const second=resolve(w,first.order!,1,3,[{...seats[0],handCount:2},{...seats[1],handCount:4}]);
  expect(second).toEqual({delta:-2,order:null});
  expect(resolve({...w,alive:false},o,0,1,seats)).toEqual({delta:0,order:null});
});
test("[drlt_zhengu] current training uses actual legal offer, cancellation and accepted public name, not exact origin",()=>{
  const q=end(bench(["郝昭","张飞"],[["闪","桃","酒"]]));
  expect(q.prompt).toMatchObject({kind:"pick",title:"镇骨"});
  if(q.prompt?.kind!=="pick")throw Error("missing option");
  const skip=q.prompt.options.findIndex(o=>o.target===undefined);
  const cancelled=choose(q,skip);
  expect(cancelled.players[0].orders?.length??0).toBe(0);
  expect(cancelled.events.some(e=>e.type==="skill"&&e.name==="镇骨")).toBe(false);
  const accepted=pickSeat(q,1);
  expect(accepted.players[0].orders).toHaveLength(1);
  const event=accepted.events.find(e=>e.type==="skill"&&e.name==="镇骨");
  expect(event).toBeDefined();
  expect("origin" in event!).toBe(false);
});
test("[sk-1991] candidate uses only classic end phase and accepted revision",()=>{
  const w=window(jushou);
  expect(accept(w,true,0)).toEqual({draw:3,flip:true});
  expect(accept(w,false,0)).toBe(null);
  expect(accept(w,true,1)).toBe(null);
  expect(accept({...w,versionKey:"msgs-1993-classic"},true,0)).toBe(null);
  expect(accept({...w,phase:"play"},true,0)).toBe(null);
  expect(publicAddress(w,jushou,true,"base")).toEqual({versionKey:jushou.versionKey,skillId:jushou.id,kind:"skill",sourceId:"printed",branchId:"base"});
  expect(publicAddress({...w,revealed:false},jushou,true,"base")).toBe(undefined);
  expect(publicAddress(w,jushou,false,"base")).toBe(undefined);
});
test("[jushou] real training accepts three draw and flip, cancellation does not announce",()=>{
  const q=end(bench(["曹仁","张飞"]));
  const yes=choose(q),no=choose(q,1);
  expect(yes.players[0].hand).toHaveLength(3);
  expect(yes.players[0].faceDown).toBe(true);
  expect(no.players[0].hand).toHaveLength(0);
  expect(no.players[0].faceDown).toBe(false);
  expect(no.events.some(e=>e.type==="skill"&&e.name==="据守")).toBe(false);
  expect(yes.events.some(e=>e.type==="skill"&&e.name==="据守")).toBe(true);
  expect(end(yes).players[0].faceDown).toBe(false);
});
const transfer=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
const card=(family:string)=>pack.findIndex(c=>c.family===family);
test("[sk-2476] actual departure ledger counts only own equipment zone and never double counts revision",()=>{
  const e=card("装备");
  let l=record(initial(),0,1,[transfer(e,hand(0),gear(0)),transfer(e,gear(0),trash),transfer(e,gear(1),trash)])!;
  expect(l.lost).toBe(1);
  expect(record(l,0,1,[])).toBe(null);
  expect(record(l,0,3,[])).toBe(null);
  l=record(l,0,2,[transfer(e,gear(0),hand(1)),transfer(e,hand(1),gear(0)),transfer(e,gear(0),trash)])!;
  expect(l.lost).toBe(3);
  expect(record(l,0,3,[transfer(e,gear(0),trash)])?.lost).toBe(3);
});
test("[sk-2476] candidate once per play phase, freezes cost before draw",()=>{
  const w=window(shanjia,{phase:"play",revision:1});
  const l=record(initial(),0,1,[transfer(card("装备"),gear(0),trash)])!;
  const a=activate(w,l,1)!;
  expect(a.draw).toBe(3);expect(a.activation.cost).toBe(2);
  expect(activate(w,a.ledger,1)).toBe(null);
  expect(activate({...w,phase:"end"},l,1)).toBe(null);
  expect(activate({...w,mode:"rank"},l,1)).toBe(null);
  expect(activate({...w,skills:["缮甲"]},l,1)).toBe(null);
  expect(activate({...w,revision:2},a.ledger,2)).toBe(null);
  const later=record(a.ledger,0,2,[transfer(card("装备"),gear(0),trash)])!;
  expect(activate({...w,phaseSerial:2,revision:2},later,2)?.activation.cost).toBe(1);
});
test("[sk-2476] candidate exact committed payment distinguishes four benefit combinations",()=>{
  const b=card("基本"),t=card("锦囊"),d=card("延时"),e=card("装备");
  const w=window(shanjia,{phase:"play"});
  const a=activate(w,{...initial(),lost:1},0)!.activation;
  const pay=(chosen:number[])=>settle(w,a,chosen,chosen.map(id=>transfer(id,hand(0),trash)),pack);
  expect(pay([b,t])).toEqual({freeSlash:false,unlimitedTrickRange:false});
  expect(pay([b,e])).toEqual({freeSlash:false,unlimitedTrickRange:true});
  expect(pay([d,e])).toEqual({freeSlash:true,unlimitedTrickRange:false});
  const e2=pack.findIndex((c,i)=>i!==e&&c.family==="装备");
  expect(pay([e,e2])).toEqual({freeSlash:true,unlimitedTrickRange:true});
  expect(pay([b,b])).toBe(null);
  expect(pay([e])).toBe(null);
  expect(settle(w,a,[e,e2],[transfer(e,hand(1),trash),transfer(e2,gear(0),trash)],pack)).toBe(null);
  const zero=activate(w,{...initial(),lost:3},0)!.activation;
  expect(settle(w,zero,[],[],pack)).toEqual({freeSlash:true,unlimitedTrickRange:true});
});
test("identity kernel rejects unregistered hero pool even with a matching legacy probe",()=>{
  const base=identity(4);
  for(const name of ["曹仁","郝昭"]){
    const hero=probes.find(p=>p.name===name)!;
    const scenario={...base,id:"h4b-diagnostic-only",identity:{...base.identity!,generals:[...base.identity!.generals,hero]}};
    expect(()=>newMatch(scenario,0)).toThrow("Identity kernel rejected draft");
  }
  const chun={name:"曹纯",faction:"魏" as const,gender:"男" as const,hp:4,skills:["缮甲"]};
  expect(()=>newMatch({...base,id:"h4b-diagnostic-only",identity:{...base.identity!,generals:[...base.identity!.generals,chun]}},0)).toThrow("Identity kernel rejected draft");
});
test("unchanged standard identity still completes and restores real legal move log",()=>{
  const scenario=identity(4);
  let m=newMatch(scenario,0);
  const first=legalActions(m.state)[0];
  expect(trySubmit(m,{...first,at:-1}).accepted).toBe(false);
  while(m.state.draft)m=submit(m,legalActions(m.state)[0]);
  const start=m;
  for(let i=0;i<5000&&m.state.result===null;i++){
    const actor=m.state.prompt?.actor;
    if(actor===undefined)throw Error("missing actor");
    m=submit(m,chooseBotAction(perspective(m.state,actor)));
  }
  expect(m.state.result).not.toBe(null);
  expect(encode(restore(scenario,encode(m)))).toBe(encode(m));
  expect(encode(restore(scenario,encode(start)))).toBe(encode(start));
});
