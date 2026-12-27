import {test,expect} from "nsh/test";
import {startClosing,discardStep,answerReturn,singleDiscard,owed,remaining,validClosing,startLedger,rollLedger,availableOwners,closingWithLedger,answerWithLedger} from "../engine/abilities/discard-budget.ts";
import type {ClosingBatch,DiscardStep,ReturnAnswer,DiscardBatch} from "../engine/abilities/discard-budget.ts";
function drop(s:ClosingBatch,offerOwner:number|null=null,card=s.hand[0]):DiscardStep{
  return {revision:s.revision,card,handAfter:s.hand.filter(id=>id!==card),move:{card,from:"hand",to:"discard",seat:s.actor},offerOwner,trash:[card]};
}
function decline(s:ClosingBatch):ReturnAnswer{
 const p=s.pending!;return {revision:s.revision,owner:p.owner,actor:s.actor,round:s.round,turn:s.turn,anchor:p.batch.anchor,card:p.batch.cards[0],accept:false,handAfter:s.hand};
}
function accept(s:ClosingBatch,drawn:number|null):ReturnAnswer{
 const a=decline(s),r={card:a.card,from:"discard" as const,to:"hand" as const,seat:s.actor};
 const d=drawn===null?undefined:{card:drawn,from:"deck" as const,to:"hand" as const,seat:a.owner};
 return {...a,accept:true,returned:r,drawn:d,drawEmpty:drawn===null,handAfter:[...s.hand,a.card,...(d&&a.owner===s.actor?[d.card]:[])]};
}
test("zero return budget retains exact legacy owed, completes after precisely three physical discards",()=>{
 let s=startClosing(1,1,3,20,[0,1,2,3,4,5],3,[]);
 expect(remaining(s)).toBe(3);
 for(let i=2;i>=0;i--){
  s=discardStep(s,drop(s))!;expect(remaining(s)).toBe(i);expect(validClosing(s)).toBe(true);
 }
 expect(s.closed).toBe(true);expect(discardStep(s,drop(s))).toBe(null);
});
test("multi-card compulsory obligation cannot become a false single discard on the last click",()=>{
 const s=startClosing(1,1,3,0,[1,2,3,4],2,[2]);
 expect(discardStep(s,drop(s,2))).toBe(null);
 const middle=discardStep(s,drop(s))!;
 expect(owed(middle)).toBe(1);expect(middle.discarded).toEqual([1]);
 expect(discardStep(middle,drop(middle,2))).toBe(null);
 const end=discardStep(middle,drop(middle))!;
 expect(end.closed).toBe(true);expect(end.discarded).toEqual([1,2]);
 expect(end.eligible).toEqual([2]);
});
test("self-return and draw increase overflow by two, consume one exact budget, then discard exactly two",()=>{
 const s=startClosing(1,3,10,70,[1,2,3],2,[1]);
 expect(remaining(s)).toBe(6);
 const pending=discardStep(s,drop(s,1))!;
 expect(remaining(pending)).toBe(5);expect(pending.hand).toEqual([2,3]);expect(pending.pending?.batch.cards).toEqual([1]);
 const a=accept(pending,4),after=answerReturn(pending,a)!;
 expect(after.hand).toEqual([2,3,1,4]);expect(after.eligible).toEqual([]);expect(remaining(after)).toBe(2);
 expect(answerReturn(after,a)).toBe(null);expect(discardStep(after,drop(after,1))).toBe(null);
 const m=discardStep(after,drop(after))!;const end=discardStep(m,drop(m))!;
 expect(end.closed).toBe(true);expect(remaining(end)).toBe(0);
});
test("other-owner draws never inflate target hand and old round token cannot reappear",()=>{
 let s=startClosing(0,3,8,4,[1,2],1,[1,2]);
 const pending=discardStep(s,drop(s,1))!;
 s=answerReturn(pending,accept(pending,3))!;
 expect(s.hand).toEqual([2,1]);expect(owed(s)).toBe(1);expect(s.eligible).toEqual([2]);
 expect(discardStep(s,drop(s,1))).toBe(null);
 const pending2=discardStep(s,drop(s,2))!;
 s=answerReturn(pending2,accept(pending2,4))!;
 expect(s.eligible).toEqual([]);expect(remaining(s)).toBe(1);
 expect(discardStep(s,drop(s))?.closed).toBe(true);
});
test("decline closes exact batch without consuming the round token or allowing repeated prompt",()=>{
 const s=startClosing(0,1,1,0,[1],0,[2]);
 const pending=discardStep(s,drop(s,2))!,a=decline(pending);
 const end=answerReturn(pending,a)!;
 expect(end.eligible).toEqual([2]);expect(end.closed).toBe(true);expect(remaining(end)).toBe(0);
 expect(answerReturn(end,a)).toBe(null);expect(discardStep(end,drop(end,2))).toBe(null);
});
test("forged stale/round/seat/physical card/batch/duplicate receipts and fake draw are rejected",()=>{
 const s=startClosing(0,1,1,9,[1,2],1,[2]);
 const valid=drop(s,2);
 expect(discardStep(s,{...valid,revision:8})).toBe(null);
 expect(discardStep(s,{...valid,handAfter:[1]})).toBe(null);
 expect(discardStep(s,{...valid,move:{...valid.move,seat:3}})).toBe(null);
 expect(discardStep(s,{...valid,trash:[]})).toBe(null);
 const p=discardStep(s,valid)!,a=accept(p,3);
 for(const invalid of [
   {...a,revision:9},{...a,owner:1},{...a,actor:1},{...a,round:2},{...a,turn:2},{...a,anchor:8},{...a,card:2},
   {...a,returned:{...a.returned!,card:2}},{...a,drawn:{...a.drawn!,seat:0}},
   {...a,drawn:{...a.drawn!,card:1}},{...a,drawn:{...a.drawn!,card:2}},{...a,handAfter:[2,1,3]},{...a,drawn:undefined,drawEmpty:false}
 ])expect(answerReturn(p,invalid)).toBe(null);
 expect(()=>startClosing(0,1,1,9,[1,1],1,[2])).toThrow();
 expect(()=>startClosing(0,1,1,9,[1,2],1,[2,2])).toThrow();
});
test("single receipt denies use, recast, death, equipment replacement, multi-card or unavailable card",()=>{
 const batch:DiscardBatch={actor:1,round:2,turn:5,anchor:42,cards:[9],cause:"discard"};
 expect(singleDiscard(batch,[9])).toBe(9);expect(singleDiscard(batch,[])).toBe(null);
 for(const cause of ["use","recast","death","equip","other"] as const)expect(singleDiscard({...batch,cause},[9])).toBe(null);
 expect(singleDiscard({...batch,cards:[9,10]},[9,10])).toBe(null);
 expect(singleDiscard({...batch,cards:[9,9]},[9])).toBe(null);
});
test("exhaustive bounded state exploration: all accepted steps decrease measure and every path closes within budget",()=>{
 let transitions=0,leaves=0;
 function walk(s:ClosingBatch,steps:number,budget:number){
  expect(validClosing(s)).toBe(true);expect(steps+remaining(s)<=budget).toBe(true);
  if(s.closed){leaves++;return;}
  const next:ClosingBatch[]=[];
  if(s.pending){
   const no=answerReturn(s,decline(s));if(no)next.push(no);
   for(const draw of [null,1000+s.revision]){
    const yes=answerReturn(s,accept(s,draw));if(yes)next.push(yes);
   }
  }else{
   for(const choice of [null,...s.eligible]){
    const n=discardStep(s,drop(s,choice));if(n)next.push(n);
   }
  }
  expect(next.length>0).toBe(true);
  for(const t of next){expect(remaining(t)<remaining(s)).toBe(true);transitions++;walk(t,steps+1,budget);}
 }
 for(let n=0;n<=6;n++)for(let k=0;k<=3;k++){
   const s=startClosing(0,5,10,0,Array.from({length:n+2},(_,i)=>i),2,[0,1,2].slice(0,k));
   walk(s,0,remaining(s));
 }
 expect(transitions>100).toBe(true);expect(leaves>50).toBe(true);
});


test("persistent round ledger: same owner and actor cannot regain token across distinct turns; new actor/new round valid",()=>{
 const l=startLedger(3),s=closingWithLedger(l,0,8,40,[1,2],1,[1,2]);
 const p=discardStep(s,drop(s,1))!;
 const cancelled=answerWithLedger(l,p,decline(p))!;
 expect(cancelled.ledger).toEqual(l);
 const out=answerWithLedger(l,p,accept(p,4))!;
 expect(out.ledger.used).toEqual([{owner:1,actor:0}]);
 expect(availableOwners(out.ledger,0,[1,2])).toEqual([2]);
 expect(availableOwners(out.ledger,1,[1,2])).toEqual([1,2]);
 expect(answerWithLedger(out.ledger,p,accept(p,4))).toBe(null);
 const nextTurn=closingWithLedger(out.ledger,0,9,80,[4,5],1,[1,2]);
 expect(nextTurn.eligible).toEqual([2]);
 expect(rollLedger(out.ledger,2)).toBe(null);
 expect(availableOwners(rollLedger(out.ledger,4)!,0,[1,2])).toEqual([1,2]);
});
