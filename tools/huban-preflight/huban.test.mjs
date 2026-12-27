import {test} from "node:test";
import assert from "node:assert/strict";
import {bind,opening,select,prevent,recover,pay,key} from "./huban.mjs";
const f=()=>({identity:true,result:null,turn:0,revision:5,turnSeat:2,phase:"prepare",players:[
 {seat:0,versionKey:key,enabled:true,life:"alive",hp:3,maxHp:4},
 {seat:1,versionKey:"other",life:"dead"},{seat:2,life:"alive"},{seat:3,life:"alive"}]});
const choice={type:"choose",actor:0,at:5,index:1};
const init=()=>select(f(),bind(0),choice).state;
test("mandatory true target choice; never auto-select; stale, wrong seat, cancel and duplicate reject",()=>{
 const g=f(),s=bind(0);
 assert.deepEqual(opening(g,s),{actor:0,at:5,targets:[2,3]});
 for(const c of [null,{...choice,type:"pass"},{...choice,actor:2},{...choice,at:4},{...choice,index:-1},{...choice,index:2}])assert.equal(select(g,s,c),null);
 assert.equal(s.ward,null);
 const r=select(g,s,choice);
 assert.equal(r.state.ward,3);assert.equal(r.cue.branchId,"guard");
 assert.equal(select(g,r.state,choice),null);assert.equal(select({...g,turn:1},s,choice),null);
 assert.equal(select({...g,identity:false},s,choice),null);
 g.players[0].versionKey="wrong";assert.equal(select(g,s,choice),null);
});
test("only final positive hit reaches prevention; shield/armor zero and pre-window rejected",()=>{
 const g=f(),s=init(),h={stage:"post-mitigation-pre-hp",serial:10,target:3,amount:2};
 for(const x of [{...h,amount:0},{...h,stage:"raw"},{...h,target:2},{...h,serial:-1}])assert.equal(prevent(g,s,x),null);
 const r=prevent(g,s,h);assert.equal(r.cancelHp,2);assert.equal(r.state.marks,2);assert.equal(r.cue.branchId,"prevent");
 const denied=prevent(g,r.state,{...h,serial:11});assert.equal(denied.cue,null);assert.equal(denied.cancelHp,0);assert.equal(denied.state.marks,2);assert.equal(denied.state.before,11);
 assert.equal(s.marks,0);
});
test("committed source damage to another seat heals once; no self, raw, duplicate or full hp",()=>{
 const g=f(),s=init(),h={stage:"committed-hp-damage",serial:12,source:3,target:2,amount:3};
 for(const x of [{...h,source:null},{...h,target:3},{...h,amount:0},{...h,stage:"raw"}])assert.equal(recover(g,s,x),null);
 const r=recover(g,s,h);assert.equal(r.heal,1);assert.equal(r.cue.branchId,"recover");
 assert.equal(recover(g,r.state,h),null);g.players[0].hp=4;const full=recover(g,s,h);assert.equal(full.cue,null);assert.equal(full.heal,0);g.players[0].hp=3;assert.equal(recover(g,full.state,h),null);
});
test("settle only actual owner end; one private draw then exact HP cost; restore identical",()=>{
 const g=f(),h={stage:"post-mitigation-pre-hp",serial:10,target:3,amount:2},s=prevent(g,init(),h).state;
 const end={...g,turn:1,turnSeat:0,phase:"end"}; assert.equal(pay(end,prevent(g,s,{...h,serial:11}).state).state.before,11);
 assert.equal(pay(g,s),null);assert.equal(pay({...end,turnSeat:2},s),null);assert.equal(pay({...end,skippedEnd:true},s),null);
 const r=pay(end,s),restored=pay(end,JSON.parse(JSON.stringify(s)));
 assert.deepEqual(r,restored);assert.equal(r.draw,1);assert.equal(r.loseHp,2);assert.equal(r.state.marks,0);assert.equal(r.cue.branchId,"pay");
 assert.equal(pay(end,r.state),null);assert.equal(prevent(g,r.state,h),null);
 assert.equal(prevent(g,r.state,{...h,serial:11}).cancelHp,2);
});
