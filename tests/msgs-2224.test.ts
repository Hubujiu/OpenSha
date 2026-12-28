import {expect,test} from "nsh/test";
import {setup,equip} from "./position.ts";
import {canPress,press,answerYue,queueYue,yueKey,xiaoKey} from "../engine/abilities/msgs-2224.ts";
import {resolveEffect} from "../engine/effects.ts";
import type {Game,Option} from "../engine/model.ts";

function fixture(){
  const g=setup([["仁王盾","决斗"],["闪","桃","过河拆桥"]]);
  const hero={name:"乐进",versionKey:yueKey,hp:4,faction:"魏",gender:"男",skills:[xiaoKey]} as const;
  g.players[1].general=hero;
  g.turn.phase="end";
  g.turn.seat=0;
  g.prompt=null;g.stack=[];
  return g;
}
function options(g:Game){
  if(g.prompt?.kind!=="pick")throw Error("Missing private decision");
  return g.prompt.options;
}
function settle(g:Game,o:Option){
  g.prompt=null;
  for(const e of o.steps){
    if(e.kind!=="discard" && e.kind!=="draw" && e.kind!=="logSkill" && e.kind!=="damage")
      throw Error("Unexpected settlement step");
    resolveEffect(g,e);
  }
}
test("[sk-2227] other end, exact version, alive, skill present and active",()=>{
  const g=fixture(),p=g.players[1],legacy={...p.general!,versionKey:"msgs-2224-guozhan"};
  expect(canPress(g,p,0)).toBe(true);
  for(const other of [{...p,general:legacy},{...p,silenced:true},{...p,life:"dead" as const},
      {...p,general:{...p.general!,skills:["骁果"]}}])expect(canPress(g,other,0)).toBe(false);
  expect(canPress(g,p,3)).toBe(false);
  g.turn.phase="play";queueYue(g);expect(g.stack).toEqual([]);
  g.turn.phase="end";g.turn.seat=1;queueYue(g);expect(g.stack).toEqual([]);
  g.turn.seat=0;g.players[0].life="dead";queueYue(g);expect(g.stack).toEqual([]);
});
test("[sk-2227] basic only, equipment excluded, costless cancel and no basic",()=>{
  const g=fixture(),p=g.players[1];
  equip(g,1,"赤兔");
  const before=[...p.hand];
  press(g,p,0);
  expect(options(g).map(o=>o.card)).toEqual([before[0],before[1],undefined]);
  expect(options(g).at(-1)?.steps).toEqual([]);
  expect(p.hand).toEqual(before);
  g.prompt=null;p.hand=[before[2]];
  press(g,p,0);expect(g.prompt).toBe(null);
});
for(const table of [false,true]){
  test("[sk-2227] "+(table?"installed":"held")+" equipment pays one, only Yue draws",()=>{
    const g=fixture(),p=g.players[0],y=g.players[1];
    equip(g,0,"赤兔");
    const id=table?p.equipment.offensive!:p.hand[0],n=y.hand.length,hp=p.hp;
    answerYue(g,p,1);
    const opts=options(g);
    expect(opts.map(o=>o.card)).toEqual([p.hand[0],p.equipment.offensive,undefined]);
    settle(g,opts[+table]);
    expect(p.hp).toBe(hp);
    expect(g.discardPile.includes(id)).toBe(true);
    expect(y.hand.length).toBe(n+1);
    expect(p.hand.length).toBe(table?2:1);
  });
}
test("[sk-2227] no equipment forces ordinary sourced damage",()=>{
  const g=fixture(),p=g.players[0];
  p.hand=[p.hand[1]];
  answerYue(g,p,1);
  expect(g.prompt).toBe(null);
  expect(g.stack[0]).toMatchObject({kind:"damage",source:1,target:0,damage:1,nature:"normal"});
});
