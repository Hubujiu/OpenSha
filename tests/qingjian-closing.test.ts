import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restoreAsync,checkState} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {project} from "../engine/kernel.ts";
const mode=pilotIdentity(5,"msgs-13676-classic");
async function run(seed:number,goal:"other"|"self"|"decline"|"round"|"ganglie",decline=false){
 let m=newMatch(mode,seed),steps=0,other=0,self=0,multi=0,repeated=0,roundReset=0,declined=0,ganglie=0;
 const previousRound=new Map<number,number>();
 while(m.state.prompt&&steps<1200){
  const g=m.state,q=g.prompt!,b=g.discardBatch,v=perspective(g,q.actor),actions=legalActions(g);
  const i=q.kind==="draft"?v.candidates.findIndex(c=>c.versionKey==="msgs-13676-classic"):-1;
  const a=i>=0?actions[i]:b?.pending?actions[decline?1:0]:chooseBotAction(v);
  if(b?.pending){
    expect(q.kind).toBe("pick");expect(b.initialOwed).toBe(1);expect(b.discarded.length).toBe(1);
    const card=b.pending.batch.cards[0],actor=b.actor,owner=b.pending.owner;
    expect(g.discardPile.includes(card)).toBe(true);expect(perspective(g,(q.actor+1)%g.players.length).actions.length).toBe(0);
    const t=submit(m,a),r=project(t.state).refund;
    if(decline){declined++;expect(t.state.transfers.some(x=>x.src===1&&x.dst===3+4*actor&&x.id===card)).toBe(false);}
    else{
      const previous=previousRound.get(actor);if(previous!==undefined&&previous!==g.turn.round)roundReset++;
      previousRound.set(actor,g.turn.round);
      expect(t.state.transfers[0]).toMatchObject({src:1,dst:3+4*actor,id:card});
      expect(t.state.prompt).toMatchObject({kind:"discard",actor,count:owner===actor?2:1});
      expect(r.used.includes(actor)).toBe(true);expect(r.eligible).toBe(false);
      expect(t.state.players[actor].hand.includes(card)).toBe(true);
      expect(t.state.players[owner].hand.length-g.players[owner].hand.length).toBe(owner===actor?2:1);
      if(owner===actor)self++;else other++;
    }
    expect(trySubmit(t,a).accepted).toBe(false);
    m=t;
  }else{
    m=submit(m,a);
    if(q.kind==="discard"&&q.count===1&&b&&b.initialOwed>1&&b.eligible.length){multi++;expect(m.state.discardBatch?.pending??null).toBe(null);}
    if(q.kind==="discard"&&q.count===1&&b&&project(g).refund.used.includes(q.actor)){repeated++;expect(m.state.discardBatch?.pending??null).toBe(null);}
  }
  ganglie+=m.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId==="sk-13702").length;
  checkState(m.state);steps++;
  if(steps%32===0)await yieldBetweenActions();
  if(goal==="other"&&other&&multi&&repeated||goal==="self"&&self||goal==="decline"&&declined||goal==="round"&&roundReset||goal==="ganglie"&&ganglie)break;
 }
 // A long prefix must yield between batches just like the live table.
 if(goal==="other"){
  const text=encode(m),resumed=await restoreAsync(mode,text);
  expect(encode(resumed)).toBe(text);
  expect(resumed.state).toEqual(m.state);
 }
 return {steps,other,self,multi,repeated,roundReset,declined,ganglie};
}
test("[sk-13704] 清俭 initial multi-card batch is not a single click; exact other return and token consumption",async()=>{
 const r=await run(0,"other");expect(r.other).toBeGreaterThan(0);expect(r.multi).toBeGreaterThan(0);expect(r.repeated).toBeGreaterThan(0);
});
test("[sk-13704] 清俭 same-owner return adds two compulsory cards and settles",async()=>{expect((await run(8,"self")).self).toBeGreaterThan(0);});
test("[sk-13704] 清俭 valid choice restored, decline does not credit a card",async()=>{expect((await run(1,"decline",true)).declined).toBeGreaterThan(0);});
test("[sk-13704] 清俭 same actor can receive again in a later round",async()=>{expect((await run(11,"round")).roundReset).toBeGreaterThan(0);});
test("[sk-13702] 刚烈 previous candidate continues in actual Qingjian identity pilot",async()=>{expect((await run(0,"ganglie")).ganglie).toBeGreaterThan(0);});
