import {expect,test} from "nsh/test";
import {legalActions,newMatch,submit} from "../engine/index.ts";
import type {Action,Game,Match} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCaoDecision} from "./h4b-mou-cao-policy.ts";
import {guanDecision} from "./guan.ts";
import {kuaiDecision} from "./kuai.ts";

// All three windows follow a real draft. The same offer can be accepted or declined.
function reach(m:Match,title:string,decide:(g:Game)=>Action){
  for(let i=0;i<150&&m.state.prompt;i++){
    const q=m.state.prompt;
    if(q.kind==="pick"&&q.title===title)return {m,q};
    m=submit(m,decide(m.state));
  }
  throw Error("Missing window "+title);
}
const pick=(m:Match,index=0)=>submit(m,legalActions(m.state).at(index)!);
const fresh=(m:Match,r:Match)=>r.state.events.filter(e=>e.seq>m.state.sequence);

test("[sk-4645] [sk-4644] 清正加治世，奸雄收回并摸牌后才可移去治世",()=>{
  const versionKey="msgs-4647-classic",decide=(g:Game)=>mouCaoDecision(g,1,true,true);
  const {m,q}=reach(newMatch(pilotIdentity(5,versionKey),2),"清正 · 获得治世",decide);
  const actor=q.actor,marked=pick(m);
  expect(m.state.players[actor].mouMarks).toBe(1);
  expect(pick(m,-1).state.players[actor].mouMarks).toBe(1);
  expect(marked.state.players[actor].mouMarks).toBe(2);
  expect(fresh(m,marked)[0]).toMatchObject({type:"skill",actor,
    origin:{versionKey,skillId:"sk-4645",sourceId:"printed",branchId:"mark"}});
  const {m:remove}=reach(marked,"奸雄 · 移去治世",decide);
  expect(remove.state.events.slice(-2)).toMatchObject([
    {type:"skill",actor,origin:{versionKey,skillId:"sk-4644",sourceId:"printed",branchId:"reclaim"}},
    {type:"draw",actor,amount:2}
  ]);
  const reduced=pick(remove);
  expect(pick(remove,-1).state.players[actor].mouMarks).toBe(2);
  expect(reduced.state.players[actor].mouMarks).toBe(1);
  expect(fresh(remove,reduced)[0]).toMatchObject({type:"skill",actor,
    origin:{versionKey,skillId:"sk-4644",sourceId:"printed",branchId:"remove"}});
});

test("[sk-3122] [sk-3123] 鸿举摸牌、等量交换并减上限，清侧消耗荣弃置场上牌",()=>{
  const versionKey="msgs-3120-classic";
  const {m,q}=reach(newMatch(pilotIdentity(5,versionKey),14),"鸿举 · 等量替换",guanDecision);
  const actor=q.actor,before=m.state.players[actor],given=q.options[0].card!;
  expect(m.state.players.some(p=>p.life==="dead")).toBe(true);
  expect(before.fields).toHaveLength(3);
  expect(m.state.events.slice(-2)).toMatchObject([
    {type:"skill",actor,origin:{versionKey,skillId:"sk-3122",sourceId:"printed",branchId:"base"}},
    {type:"draw",actor,amount:3}
  ]);
  const offer=pick(m),take=offer.state.prompt;
  if(take?.kind!=="pick")throw Error("Expected 荣 selection");
  expect(take.options.map(o=>o.card)).toEqual(before.fields);
  const taken=take.options[0].card!,done=pick(pick(offer),-1),after=done.state.players[actor];
  expect(after.fields).toEqual([...before.fields!.slice(1),given]);
  expect(after.hand).toContain(taken);
  expect(after.maxHp).toBe(before.maxHp-1);
  expect(after.spent).toContain(versionKey+"/sk-3122");
  const {m:clear,q:menu}=reach(done,"清侧",guanDecision);
  const {card,target}=menu.options[0],r=pick(clear);
  expect(r.state.players[actor].fields).toEqual(after.fields!.filter(c=>c!==card));
  expect(r.state.discardPile).toContain(card);
  expect(fresh(clear,r).slice(0,2)).toMatchObject([
    {type:"skill",actor,origin:{versionKey,skillId:"sk-3123",sourceId:"sk-3122",branchId:"base"}},
    {type:"take",actor,target,obtain:false}
  ]);
});

test("[sk-3103] 审时阳面致死后，赏功只向存活且手牌不足四张者补牌",()=>{
  const versionKey="msgs-3101-classic",seed=13;
  const {m,q}=reach(newMatch(pilotIdentity(5,versionKey),seed),"审时 · 赏功",g=>kuaiDecision(g,seed));
  const actor=q.actor,target=q.options[0].target!,players=m.state.players;
  expect(m.state.events.slice(-4)).toMatchObject([
    {type:"skill",actor,origin:{versionKey,skillId:"sk-3103",sourceId:"printed",branchId:"yang"}},
    {type:"damage",source:actor},{type:"dying"},{type:"death"}
  ]);
  expect(q.options.slice(0,-1).map(o=>o.target)).toEqual(
    players.filter(p=>p.life==="alive"&&p.hand.length<4).map(p=>p.seat));
  expect(fresh(m,pick(m,-1)).some(e=>e.type==="skill"&&e.origin?.branchId==="reward")).toBe(false);
  const r=pick(m);
  expect(fresh(m,r).slice(0,2)).toMatchObject([
    {type:"skill",actor,origin:{versionKey,skillId:"sk-3103",sourceId:"printed",branchId:"reward"}},
    {type:"draw",actor:target,amount:4-players[target].hand.length}
  ]);
  expect(r.state.players[target].hand).toHaveLength(4);
});
