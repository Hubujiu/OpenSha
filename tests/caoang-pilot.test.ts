import {expect,test} from "nsh/test";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {newMatch,submit,encode,restore,act,legalActions,checkState} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotRoster} from "../engine/generated.ts";
import {caoAng} from "../engine/abilities/caoang-binding.ts";
import {canKangKai} from "../engine/abilities/caoang.ts";
import {angDecision,runAngHeadless} from "./caoang-trial.ts";
import {take,equip} from "./position.ts";
function position(){let m=newMatch(pilotIdentity(5,caoAng),1);while(m.state.draft)m=submit(m,angDecision(m.state,"accept"));return m.state;}

test("Cao Ang exact version and all prior 32 registrations stay available",async()=>{
  assertPilotRosterContract();
  for(const [i,row] of pilotRoster.slice(0,32).entries()){const cfg=pilotIdentity(5,row.name),m=newMatch(cfg,0);expect(cfg.identity!.generals.at(-1)?.versionKey).toBe(row.name);expect(encode(restore(cfg,encode(m)))).toBe(encode(m));if(i%8===7)await new Promise<void>(resolve=>setTimeout(resolve,0));}
  for(const id of ["曹昂",caoAng+"-alt"]){expect(()=>pilotIdentity(5,id)).toThrow();}
  expect(()=>pilotIdentity(4,caoAng)).toThrow();expect(()=>pilotIdentity(5,caoAng,"{}")).toThrow();
  const cfg=pilotIdentity(5,caoAng),h=cfg.identity!.generals.at(-1)!;
  expect(h).toMatchObject({versionKey:caoAng,revision:38931,name:"曹昂",hp:4,skills:[caoAng+"/sk-3440"]});
  const wrong={...h,revision:0};expect(()=>newMatch({...cfg,identity:{...cfg.identity!,generals:[...cfg.identity!.generals.slice(0,-1),wrong]}},2)).toThrow();
});
test("[sk-3440] Cao Ang: true identity draw, physical gifts, recipient uses equipment, private restores and voice",async()=>{
  const r=(await runAngHeadless(0,"accept")).summary;
  expect(r.moves).toBe(304);expect(r.accept).toBe(14);expect(r.selfDraw).toBe(6);expect(r.otherDraw).toBe(8);
  expect(r.gift).toBe(8);expect(r.gearGift).toBe(2);expect(r.plainGift).toBe(6);expect(r.equipUse).toBe(2);
  expect(r.voice).toBe(14);expect(r.intro).toBe(1);expect(r.resultVoice).toBe(1);expect(r.restoreOffer+r.restoreGift+r.restoreEquip).toBe(3);
  expect(r.stale).toBe(r.moves);expect(r.foreign).toBe(r.moves);
});
test("Cao Ang: recipient can refuse physical equipment without losing gifted card or false play",async()=>{
  const r=(await runAngHeadless(1,"declineEquip")).summary;
  expect(r.moves).toBe(145);expect(r.accept).toBe(8);expect(r.gift).toBe(5);expect(r.gearGift).toBe(5);
  expect(r.equipDecline).toBe(5);expect(r.equipUse).toBe(0);expect(r.voice).toBe(8);expect(r.restoreEquip).toBe(1);
});
test("Cao Ang: declining every genuine target offer creates no skill, gift or speech",async()=>{
  const r=(await runAngHeadless(0,"decline")).summary;
  expect(r.moves).toBe(370);expect(r.offers).toBe(21);expect(r.decline).toBe(21);expect(r.accept+r.gift+r.voice).toBe(0);expect(r.death).toBe(1);
});
test("Cao Ang target eligibility is source exact, self/near vs distant, and only Slash",()=>{
  const g=position(),owner=g.players.find(p=>p.general?.versionKey===caoAng)!.seat,card=g.scenario.cards.findIndex(c=>c.name==="杀"),seq=g.sequence;
  expect(owner).toBe(0);expect(canKangKai(g,owner,{actor:3,target:owner,card})).toBe(true);
  expect(canKangKai(g,owner,{actor:3,target:1,card})).toBe(true);
  expect(canKangKai(g,owner,{actor:3,target:2,card})).toBe(false);
  expect(canKangKai(g,owner,{actor:3,target:1,card,as:"决斗"})).toBe(false);
  const p=g.players[owner],h=p.general!;p.general={...h,versionKey:"msgs-3439-alt"};
  expect(canKangKai(g,owner,{actor:3,target:1,card})).toBe(false);
  expect(g.sequence).toBe(seq);
});
test("Cao Ang: two genuine Halberd Slash target callbacks open two independent private offers",()=>{
  let g=position();const owner=g.players.find(p=>p.general?.versionKey===caoAng)!.seat;expect(owner).toBe(0);
  g.drawPile=g.scenario.cards.map((_,id)=>id);g.discardPile=[];g.resolving=[];
  for(const p of g.players){p.hand=[];p.equipment={};p.delays=[];p.storage=[];p.fields=[];}
  g.players[owner].hand=[take(g,"杀")];equip(g,owner,"方天画戟");checkState(g);
  const a=legalActions(g).find(a=>a.type==="play"&&a.target===1&&a.extra?.includes(4)&&a.extra.length===1);
  expect(!!a).toBe(true);if(!a)throw Error("missing genuine two-target Slash");
  g=act(g,a);const targets:number[]=[];
  while(g.prompt?.kind==="pick"&&g.prompt.title.startsWith("慷忾")){
    if(g.prompt.title==="慷忾"){const s=g.prompt.options[0].steps[0];if(s.kind!=="caoAng"||s.stage!=="accept")throw Error("invalid target window");targets.push(s.use.target!);}
    g=act(g,angDecision(g,"decline"));
  }
  expect(targets.sort()).toEqual([1,4]);checkState(g);
});
