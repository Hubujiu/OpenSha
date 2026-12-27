import {expect,test} from "nsh/test";
import {bench,activate,pickSeat,pickCard} from "./lab.ts";
import {can,choose,end,equip,play,run,take} from "./position.ts";
import {has,legalActions,slashBudget,turnLimit} from "../engine/rules.ts";
import {perspective} from "../engine/view.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import type {Game} from "../engine/model.ts";

const ready=(g:Game,name:string)=>legalActions(g).some(a=>a.type==="activate" && a.name===name);
function option(g:Game,text:string){
  if(g.prompt?.kind!=="pick")throw Error("missing "+text);
  return choose(g,g.prompt.options.findIndex(o=>o.label===text));
}

test("[drlt_qianjie] 谦节 refuses delays, being chained and comparisons including forced comparison choices",()=>{
  const g=bench(["太史慈","陆抗","张飞"],[["杀","铁索连环","乐不思蜀","兵粮寸断"],["酒"]]);
  expect(can(g,"乐不思蜀",1)).toBe(false);
  expect(can(g,"兵粮寸断",1)).toBe(false);
  expect(ready(g,"天义")).toBe(false);
  const q=play(g,"铁索连环",1,2);
  expect(q.players[1].linked).toBe(false);
  expect(q.players[2].linked).toBe(true);
});

test("[drlt_jueyan] 决堰 removes the weapon and prevents upgrades while granting three more attacks and a persistent one",()=>{
  const g=bench(["陆抗","张飞"],[["贯石斧","杀","杀"]]);
  equip(g,0,"青釭剑");
  const q=option(activate(g,"决堰"),"武器");
  expect(q.discardPile).toContain(g.players[0].equipment.weapon);
  expect(q.players[0].disabled).toEqual(["weapon"]);
  expect(can(q,"贯石斧")).toBe(false);
  expect(ready(q,"决堰")).toBe(false);
  expect(slashBudget(q,q.players[0]).limit).toBe(5);
  let t=end(end(q));
  expect(t.turn.seat).toBe(0);
  expect(slashBudget(t,t.players[0]).limit).toBe(2);
  const original=t.players[0].hand.length;
  t=option(activate(t,"决堰"),"防具");
  expect(t.players[0].hand).toHaveLength(original+3);
  expect(turnLimit(t,t.players[0])).toBe(7);
  t=run(end(t),a=>a.type==="discard","discard");
  expect(turnLimit(t,t.players[0])).toBe(4);
});

test("[drlt_jueyan] 决堰 disables both mount slots and grants distance freedom without changing public distance",()=>{
  const g=bench(["陆抗","张飞","吕布","关羽"],[["杀","赤兔","爪黄飞电"]]);
  equip(g,0,"大宛");
  equip(g,0,"绝影");
  const q=option(activate(g,"决堰"),"坐骑");
  expect(q.players[0].disabled).toEqual(["offensive","defensive"]);
  expect(can(q,"赤兔")).toBe(false);
  expect(can(q,"爪黄飞电")).toBe(false);
  expect(can(q,"杀",2)).toBe(true);
  expect(perspective(q,0).players[2].distance).toBe(2);
});

test("[rejizhi] 集智 from the treasure slot discards only the just drawn basic and grants one hand limit",()=>{
  const g=bench(["陆抗","张飞"],[["决斗"]]);
  const basic=take(g,"杀");
  g.drawPile.push(basic);
  const q=option(activate(g,"决堰"),"宝物");
  expect(publicSkills(q.players[0])).toContain("集智");
  const t=choose(play(q,"决斗",1));
  expect(t.prompt).toMatchObject({title:"集智 · 基本牌"});
  const r=choose(t,1);
  expect(r.players[0].hand).toHaveLength(0);
  expect(r.discardPile).toContain(basic);
  expect(turnLimit(r,r.players[0])).toBe(5);
  expect(turnLimit(end(r),r.players[0])).toBe(4);
});

test("[drlt_poshi] 破势 replaces 决堰 and [drlt_huairou] 怀柔 recasts hand or equipped cards without occupying a slot",()=>{
  const g=bench(["张飞","陆抗"],[[],["青釭剑"]]);
  equip(g,1,"八卦阵");
  g.players[1].hp=1;
  const q=end(g),p=q.players[1];
  expect(p.maxHp).toBe(3);
  expect(p.hand).toHaveLength(5);
  expect(p.spent).toEqual(["破势"]);
  expect(ready(q,"决堰")).toBe(false);
  expect(has(p,"怀柔")).toBe(true);
  expect(publicSkills(p).includes("决堰")).toBe(false);
  const t=run(q,a=>a.type==="recast" && a.card===p.equipment.armor,"worn armor");
  expect(t.players[1].equipment.armor).toBe(undefined);
  const u=run(t,a=>a.type==="recast" && a.card===p.hand[0],"hand weapon");
  expect(u.players[1].hand).toHaveLength(6);
});

test("[drlt_xiongluan] 雄乱 checks every extra target, closes five slots plus judgment and blocks hand response until turn end",()=>{
  const g=bench(["张绣","张飞","吕布","关羽"],[["杀","杀","贯石斧"],[],["闪","闪"],["乐不思蜀"]]);
  equip(g,0,"木牛流马");
  const storage=take(g,"桃"),delay=take(g,"兵粮寸断");
  g.players[0].storage.push(storage);
  g.players[0].delays.push({source:1,card:delay});
  const q=pickSeat(activate(g,"雄乱"),2);
  expect(q.players[0].disabled).toHaveLength(5);
  expect(q.players[0].noJudge).toBe(true);
  expect(q.discardPile).toContain(storage);
  expect(q.discardPile).toContain(delay);
  expect(can(q,"贯石斧")).toBe(false);
  const t=play(q,"杀",2);
  expect(can(t,"杀",2)).toBe(true);
  expect(can(t,"杀",1)).toBe(false);
  expect(ready(t,"雄乱")).toBe(false);
  const u=play(t,"杀",2);
  expect(u.players[2].hp).toBe(2);
  expect(u.players[2].hand).toHaveLength(2);
  const next=end(u);
  expect(next.turn.lockedHand).toBe(undefined);
  next.players[1].hand.push(take(next,"乐不思蜀"));
  expect(can(next,"乐不思蜀",0)).toBe(false);
});

test("[drlt_congjian] 从谏 only transfers to a fellow target and counts an equipment gift as two draws",()=>{
  const g=bench(["张飞","张绣","吕布"],[["铁索连环"],["贯石斧"]]);
  const id=g.players[1].hand[0];
  const q=play(g,"铁索连环",1,2);
  if(q.prompt?.kind!=="pick")throw Error("support");
  expect(q.prompt.title).toBe("从谏");
  expect(q.prompt.options.map(o=>o.target)).toEqual([2,undefined]);
  const t=pickCard(q,id);
  expect(t.players[2].hand).toContain(id);
  expect(t.players[1].hand).toHaveLength(2);
  expect(play(g,"铁索连环",1).players[1].hand).toEqual([id]);
});

test("[twjuxiang] 踞襄 restores one disabled slot through the hand, otherwise transfers the treasure with its private contents",()=>{
  const g=bench(["吕布","张绣"],[],1);
  equip(g,0,"木牛流马");
  g.players[0].storage.push(take(g,"酒"));
  const t=choose(activate(g,"踞襄"));
  expect(t.players[1].storage).toEqual(g.players[0].storage);
  expect(t.players[0].storage).toHaveLength(0);
  const h=bench(["吕布","张绣"],[],1);
  equip(h,0,"贯石斧");
  h.players[1].noJudge=true;
  h.players[1].spent=["雄乱"];
  h.players[1].disabled=["weapon","armor","offensive","defensive","treasure"];
  const r=choose(activate(h,"踞襄"));
  expect(r.players[1].hand).toEqual([h.players[0].equipment.weapon!]);
  expect(r.players[1].disabled).toEqual(["armor","offensive","defensive","treasure"]);
  expect(r.players[1].noJudge).toBe(true);
  expect(ready(r,"踞襄")).toBe(false);
});

test("Declining a gift leaves the action legal and the private bot hint visible only to the initiator",()=>{
  const g=bench(["华雄","张绣"],[],1);
  equip(g,0,"贯石斧");
  const q=activate(g,"踞襄");
  const t=choose(q,1);
  expect(ready(t,"踞襄")).toBe(true);
  expect(perspective(t,1).declined).toBe(undefined);
  expect(perspective(t,0).declined).toEqual(["踞襄"]);
  expect(chooseBotAction(perspective(t,0)).type).toBe("end");
  expect(end(t).attempts).toBe(undefined);
});
