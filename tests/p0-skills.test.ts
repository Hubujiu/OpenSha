// Follow public commands from a real five-seat deal to the mapped windows.
// Compare two continuations from the same offer, including cold restoration.
import {test,expect} from "nsh/test";
import {chooseBotAction,encode,legalActions,newMatch,perspective,restore,submit} from "../engine/index.ts";
import type {Game,Match} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {kuaiDecision} from "./kuai.ts";

function reach(version:string,skill:string,title:string) {
  const scenario=pilotIdentity(5,version);
  let m=newMatch(scenario,0);
  for(let i=0;i<150&&m.state.prompt;i++){
    const g=m.state,q=g.prompt!,v=perspective(g,q.actor),a=v.actions;
    if(q.kind==="pick"&&q.title===title)return restore(scenario,encode(m));
    const index=v.candidates.findIndex(c=>c.versionKey===version);
    const start=a.find(x=>x.type==="activate"&&x.name===version+"/"+skill);
    if(start)return restore(scenario,encode(submit(m,start)));
    const next=version==="msgs-3101-classic"?kuaiDecision(g,0):
      g.draft&&index>=0?a[index]:chooseBotAction({...v,actions:a.filter(x=>x.type!=="activate"||!x.name.startsWith(version+"/"))});
    m=submit(m,next);
  }
  throw Error("No offer for "+version+"/"+skill);
}
const pick=(m:Match,index=0)=>submit(m,legalActions(m.state).at(index)!);
const fresh=(m:Match,g:Game)=>g.events.filter(e=>e.seq>m.state.sequence);

test("[sk-3102] 荐降 · post-payment ties, one draw or silent decline, then resume target",()=>{
  const m=reach("msgs-3101-classic","sk-3102","荐降"),q=m.state.prompt!;
  const players=m.state.players.filter(p=>p.life==="alive");
  const min=Math.min(...players.map(p=>p.hand.length));
  const ties=players.filter(p=>p.hand.length===min).map(p=>p.seat);
  expect(ties.length>1).toBe(true);
  expect(q.kind==="pick"&&q.options.slice(0,-1).map(o=>o.target)).toEqual(ties);
  expect(m.state.stack.at(-1)).toMatchObject({kind:"target",use:{advised:true}});
  const yes=pick(m).state,no=pick(m,-1).state;
  expect(fresh(m,yes)[0]).toMatchObject({type:"skill",origin:{versionKey:"msgs-3101-classic",skillId:"sk-3102"}});
  expect(fresh(m,yes)[1]).toMatchObject({type:"draw",actor:ties[0],amount:1});
  expect(fresh(m,no).some(e=>e.type==="skill"&&e.name==="荐降")).toBe(false);
  for(const g of [yes,no])expect(g.prompt?.kind==="pick"&&g.prompt.title==="荐降").toBe(false);
});

const yang="msgs-3664-classic",qian="msgs-12848-classic";
function compare(version:string,key:string,title:string){
  const m=reach(version,key,title+" · 选择拼点角色"),owner=m.state.prompt!.actor;
  const flag=version+"/"+key;
  expect(pick(m,-1).state.turn.flags.includes(flag)).toBe(false);
  const offered=pick(m),sealed=pick(offered),g=sealed.state;
  expect(g.turn.flags.includes(flag)).toBe(true);
  expect(g.players[owner].hand).toEqual(m.state.players[owner].hand);
  expect(fresh(offered,g).some(e=>e.type==="reveal")).toBe(false);
  expect(perspective(g,owner).actions).toEqual([]);
  const result=pick(restore(pilotIdentity(5,version),encode(sealed))).state;
  expect(result).toEqual(pick(sealed).state);
  const events=fresh(m,result);
  expect(events[0]).toMatchObject({type:"skill",origin:{versionKey:version,skillId:key}});
  expect(events.slice(1,3).map(e=>e.type)).toEqual(["reveal","reveal"]);
  return {result,owner,events};
}
test("[sk-3668] 扞难 · a loss damages the initiator and opens a real 借兵 window",()=>{
  const {result,owner,events}=compare(yang,"sk-3668","扞难");
  expect(result.compareOutcome?.loser).toBe(owner);
  expect(events[3]).toMatchObject({type:"damage",source:result.compareOutcome!.winner,actor:owner,amount:1});
  expect(result.prompt).toMatchObject({actor:owner,title:"借兵 · 选择其他角色"});
});
test("[sk-3667] 借兵 · exclude source, close once, reveal and play a legal equipment card",()=>{
  const m=reach(yang,"sk-3667","借兵 · 选择其他角色"),q=m.state.prompt!;
  if(q.kind!=="pick")throw Error("Expected donor choice");
  const step=q.options[0].steps[0];
  if(step.kind!=="yangBorrow")throw Error("Expected 借兵");
  const {seq,source}=step.hit;
  expect(q.options.some(o=>o.target===q.actor||o.target===source)).toBe(false);
  const take=pick(m).state,decline=pick(m,-1).state;
  for(const g of [take,decline])expect(g.yangBorrowClosed?.filter(x=>x===seq)).toEqual([seq]);
  expect(decline.yangReceipt).toMatchObject({seq,target:0,card:0,equip:false});
  expect(take.yangReceipt).toMatchObject({seq,target:step.target!+1,equip:true});
  const card=take.yangReceipt!.card-1;
  expect(fresh(m,take)[0]).toMatchObject({type:"reveal",actor:q.actor,card});
  expect(fresh(m,take)[1]).toMatchObject({type:"skill",origin:{versionKey:yang,skillId:"sk-3667"}});
  expect(fresh(m,take)[2]).toMatchObject({type:"play",actor:q.actor,card});
});
test("[sk-12853] 势吓 · losing instead discards a remaining card credited to 镇抚",()=>{
  const {result,owner,events}=compare(qian,"sk-12853","势吓");
  expect(result.qianOutcome?.loser).toBe(owner);
  const card=result.qianDiscard!.card;
  expect(result.qianOutcome!.cards.includes(card)).toBe(false);
  expect(events[3]).toMatchObject({type:"discard",actor:owner,card});
  expect(result.qianLoss?.at(-1)).toMatchObject({owner,card,seq:events[3].seq,kind:"discard"});
});
test("[sk-12854] 镇抚 · own-turn loss permits one shield or a closed decline",()=>{
  const m=reach(qian,"sk-12854","镇抚 · 选择获得护甲角色"),q=m.state.prompt!;
  if(q.kind!=="pick")throw Error("Expected shield choice");
  const target=q.options[0].target!,turn=m.state.turn.number,owner=q.actor;
  expect(m.state.qianLoss?.some(x=>x.owner===owner&&x.turn===turn)).toBe(true);
  const yes=pick(m).state,no=pick(m,-1).state;
  expect(no.qianShieldReceipt).toEqual({owner,turn,target:0});
  expect(yes.qianShieldReceipt).toEqual({owner,turn,target:target+1});
  expect(fresh(m,yes)[0]).toMatchObject({type:"skill",origin:{versionKey:qian,skillId:"sk-12854"}});
  expect(fresh(m,yes)[1]).toMatchObject({type:"shield",actor:target,amount:1});
  expect(fresh(m,no).some(e=>e.type==="shield")).toBe(false);
});
