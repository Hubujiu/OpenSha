import { expect,test } from "nsh/test";
import type { Definition } from "../engine/ruleset/pack.ts";
import { actOn,askOwner,definePack,sequence } from "../engine/ruleset/pack.ts";
import { choose,run,end,play,respond,setup } from "./position.ts";
import type { Game,Timing } from "../engine/model.ts";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";

const draw=(n:number)=>actOn({draw:{who:"owner",n}});
const windows=(...points:Timing[]):Definition[]=>points.map((point,i)=>({
  id:720+i,title:point,point,bindTo:"actor",body:actOn("announce")
}));
const notices=(g:Game)=>g.events.flatMap(e=>e.type==="skill"?[e.name]:[]);
const nested:Definition[]=[
  {id:741,title:"取粮",point:"主动发动",bindTo:"actor",body:sequence(actOn({mark:{n:741}}),draw(2),actOn("announce"))},
  {id:742,title:"再取",point:"获得牌后",bindTo:"actor",requireAll:[{marked:{n:741}}],body:askOwner(draw(1))},
];

test("a draw is one blind post-transfer window, including inside an active ability",()=>{
  const g=setup([],nested);
  const wait=run(g,a=>a.type==="activate","resource");
  expect(wait.players[0].hand.length).toBe(2);
  expect(wait.prompt).toMatchObject({kind:"pick",actor:0,title:"再取"});
  expect(perspective(wait,1).prompt).toMatchObject({options:[]});
  const begins=wait.journal.flatMap(t=>typeof t==="object" && "begin" in t?[t.begin.event]:[]);
  expect(begins[begins.length-1]).toEqual({point:"获得牌后",actor:0,target:null,name:"",family:"",amount:2,card:null});
  const accepted=choose(wait);
  expect(accepted.players[0].hand.length).toBe(3);
  expect(accepted.prompt?.kind).toBe("play");
  expect(accepted.journal[accepted.journal.length-1]).toBe("finish");
  expect(choose(wait,1).players[0].hand.length).toBe(2);
});

test("health reactions see actual deltas and may not report healing past the cap",()=>{
  const defs:Definition[]=[...windows("体力流失后","回复体力后"),
    {id:743,title:"整军",point:"主动发动",bindTo:"actor",body:sequence(
      actOn({loseHp:{who:"owner",n:1}}),actOn({heal:{who:"owner",n:3}}),actOn({heal:{who:"owner",n:1}}))}];
  const x=run(setup([],defs),a=>a.type==="activate","heal");
  expect(notices(x).slice(-2)).toEqual(["体力流失后","回复体力后"]);
  expect(x.players[0].hp).toBe(x.players[0].maxHp);
  const deltas=x.journal.flatMap(t=>typeof t==="object" && "begin" in t?[t.begin.event.amount]:[]);
  expect(deltas).toEqual([743,1,1]);
});

test("the mandatory countdown has one notification outside the discard phase",()=>{
  const defs:Definition[]=windows("出牌阶段结束时","弃牌阶段结束时","回合结束时","回合开始时","准备阶段结束时",
    "判定阶段结束时","摸牌阶段结束时");
  defs.push({id:753,point:"失去牌后",bindTo:"actor",title:"弃毕",body:askOwner(draw(1))});
  const g=setup([["闪","桃","杀","杀","酒","酒","决斗"]],defs);
  let x=end(g);
  for(const n of [2,1]){
    expect(x.prompt).toMatchObject({kind:"discard",count:n});
    x=run(x,a=>a.type==="discard","forced");
  }
  expect(x.prompt).toMatchObject({kind:"pick",actor:0,title:"弃毕"});
  expect(x.turn.phase).toBe("end");
  expect(x.turn.compulsory).toBe(2);
  const next=choose(x);
  expect(next.players[0].hand.length).toBe(6);
  expect(notices(next).slice(-7)).toEqual(["出牌阶段结束时","弃牌阶段结束时","回合结束时","回合开始时",
    "准备阶段结束时","判定阶段结束时","摸牌阶段结束时"]);
  for(const point of ["discard","出牌阶段结束时"] as const){
    expect(()=>definePack([{...defs[0],point,body:askOwner(draw(2))}])).toThrow();
    expect(()=>definePack([{...defs[0],point,body:draw(2)}])).toThrow();
  }
});

test("response windows refer to the same card without consuming it twice",()=>{
  const defs=windows("打出时","打出后","装备后","置入判定区后");
  const g=setup([["贯石斧","乐不思蜀","杀"],["闪"]],defs);
  let x=play(play(g,"贯石斧"),"乐不思蜀",1);
  x=respond(play(x,"杀",1),"闪");
  expect(notices(x).slice(-4)).toEqual(["装备后","置入判定区后","打出时","打出后"]);
  const id=g.players[1].hand[0];
  expect(x.discardPile.filter(i=>i===id).length).toBe(1);
  expect(legalActions(x).length>0).toBe(true);
});
