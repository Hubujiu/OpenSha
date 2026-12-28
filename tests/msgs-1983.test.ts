import {test,expect} from "nsh/test";
import {setup,equip,take} from "./position.ts";
import {hong,yuan,jue,again,repeat,fly,availableMounts,payMount,grant,restoreMount,
  destinations,supplies,place,eligible,treasure,neighbors} from "../engine/abilities/msgs-1983.ts";

function fixture(){
  const g=setup([["仁王盾","青釭剑","闪"],["杀"],["过河拆桥"]]);
  const hero={name:"曹洪",versionKey:hong,hp:4,faction:"魏",gender:"男",skills:[yuan,jue]} as const;
  const [p,t,u]=g.players;
  p.general=hero;g.turn.phase="play";g.turn.seat=0;
  g.prompt=null;g.stack=[];
  return {g,p,t,u};
}
test("[sk-15408] occupied, disabled, wrong owner, false card and stale target",()=>{
  const {g,p,t,u}=fixture();
  equip(g,1,"八卦阵");u.disabled=["armor"];
  const [id,,bad]=p.hand;
  expect(destinations(g,p,id).map(x=>x.seat)).toEqual([0,3,4]);
  const before=JSON.stringify(g);
  expect(place(g,p,id,t.seat)).toBe(false);
  expect(place(g,p,id,u.seat)).toBe(false);
  expect(place(g,p,bad,3)).toBe(false);
  expect(place(g,t,id,0)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(place(g,p,id,0)).toBe(true);
  expect(supplies(g,p)).toEqual([]);
  g.turn.phase="end";
  expect(place(g,p,id,3)).toBe(false);
  g.turn.flags.push(again);
  expect(place(g,p,id,3)).toBe(true);
  expect(p.equipment.armor).toBeUndefined();
  expect(g.players[3].equipment.armor).toBe(id);
  expect(g.turn.flags.includes(repeat)).toBe(true);
  expect(supplies(g,p)).toEqual([]);
});
test("[sk-15408] bonus is inclusive OR after effect, weapon uses carrier distance",()=>{
  const {g,p,t,u}=fixture();
  p.hp=2;t.hp=3;t.hand.push(take(g,"闪"),take(g,"桃"));
  expect(eligible(p,t)).toBe(true);
  t.hand.push(take(g,"杀"));
  expect(eligible(p,t)).toBe(false);
  t.hp=2;
  expect(eligible(p,t)).toBe(true);
  expect(place(g,p,p.hand[1],1)).toBe(true);
  expect(neighbors(g,0,1)).toEqual([p,u]);
});
for(const basic of [true,false])test("[sk-15408] treasure top matches and stable skipped stock "+basic,()=>{
  const {g,p,t}=fixture();
  const skip=take(g,"绝影"),delay=take(g,"闪电"),one=take(g,"酒"),two=take(g,"决斗");
  g.drawPile.push(one,two,delay,skip);
  const stock=g.drawPile.slice(0,-4);
  treasure(g,p,t,basic);
  expect(p.hand.at(-1)).toBe(basic?one:two);
  expect(t.hand.at(-1)).toBe(basic?two:one);
  expect(g.drawPile).toEqual([...stock,delay,skip]);
  expect(g.resolving).toEqual([]);
});
test("[sk-15409] close only paid slot, clear delays, one grant, exact death restores once",()=>{
  const {g,p,t,u}=fixture();
  equip(g,0,"赤兔");equip(g,0,"绝影");
  const id=take(g,"乐不思蜀");
  t.delays.push({card:id,source:0});
  expect(grant(g,p,"offensive",1)).toBe(false);
  expect(payMount(g,p,"offensive")).toBe(true);
  expect(p.equipment.offensive).toBeUndefined();
  expect(p.equipment.defensive).toBeDefined();
  expect(availableMounts(g,p)).toEqual([]);
  expect(grant(g,p,"defensive",1)).toBe(false);
  expect(grant(g,p,"offensive",1)).toBe(true);
  expect(t.noJudge).toBe(true);
  expect(t.delays).toEqual([]);
  expect(g.discardPile.includes(id)).toBe(true);
  expect(t.spent?.includes(fly)).toBe(true);
  expect(grant(g,p,"offensive",2)).toBe(false);
  u.life="dead";restoreMount(g,u);restoreMount(g,t);
  expect(p.disabled).toEqual(["offensive"]);
  t.life="dead";restoreMount(g,t);
  expect(p.disabled).toEqual([]);
  expect(payMount(g,p,"defensive")).toBe(false);
});
