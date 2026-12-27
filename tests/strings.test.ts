import {expect,test} from "nsh/test";
import {activate,bench,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,play,respond,run,take} from "./position.ts";
import type {Game} from "../engine/model.ts";
import {perspective} from "../engine/view.ts";

function select(g:Game,caption:string){
  if(g.prompt?.kind!=="pick")throw Error("missing "+caption);
  return choose(g,g.prompt.options.findIndex(o=>o.label===caption));
}

test("[olkongsheng] 箜声 deposits once, retrieves the non-equipment and lets the recipient order two pieces",()=>{
  const g=bench(["张飞","周妃","吕布","关羽"],[[],["桃","贯石斧","藤甲"],["酒"]]);
  const [peach,axe,armor]=g.players[1].hand;
  const q=pickCard(pickCard(pickCard(end(g),axe),armor),peach);
  expect(q.players[1].fields).toBe(undefined);
  const joint=select(q,"确定");
  expect(joint.players[1].fields).toEqual([axe,armor,peach]);
  expect(joint.prompt).toMatchObject({title:"良姻 · 各摸一张"});
  const t=select(joint,"放弃");
  expect(t.turn.phase).toBe("play");
  const back=end(t);
  expect(back.players[1].hand).toContain(peach);
  expect(back.prompt).toMatchObject({title:"良姻 · 各弃一张"});
  const to=pickSeat(select(back,"放弃"),2);
  expect(to.prompt).toMatchObject({title:"箜声 · 依次装备",actor:2});
  expect(perspective(to,0).prompt).toMatchObject({options:[]});
  const equipped=pickCard(to,armor);
  expect(equipped.players[2].equipment).toEqual({weapon:axe,armor});
  expect(equipped.players[2].hp).toBe(3);
  expect(equipped.players[1].fields).toEqual([]);
  expect(equipped.events.some(e=>e.type==="skill" && e.name==="急袭")).toBe(false);
  expect(equipped.events.filter(e=>e.type==="loseHp")).toHaveLength(1);
});

test("[olkongsheng] 箜声 keeps a collection made up entirely of equipment until an eligible end phase",()=>{
  const g=bench(["张飞","周妃","吕布"],[[],["贯石斧"]]);
  const q=select(choose(end(g)),"确定");
  const next=end(select(q,"放弃"));
  expect(next.turn.seat).toBe(2);
  expect(next.players[1].fields).toEqual(g.players[1].hand);
  expect(next.players[2].hp).toBe(4);
});

test("[olliangyin] 良姻 fires once per direction per turn and reads the hand after both draws and both payments",()=>{
  const g=bench(["张飞","周妃","吕布","关羽"],[[],["杀"],[],["桃"]]);
  g.players[1].hp=2;
  const start=select(choose(end(g)),"确定");
  const after=pickSeat(start,2);
  expect(after.prompt).toMatchObject({title:"良姻 · 回复"});
  expect(after.players[1].hand).toHaveLength(1);
  expect(after.players[2].hand).toHaveLength(1);
  const active=pickSeat(after,1);
  expect(active.players[1].hp).toBe(3);
  expect(active.players[1].hand).toHaveLength(3);
  const discard=pickSeat(end(active),2);
  expect(discard.prompt).toMatchObject({title:"良姻 · 0/1",actor:1});
  const done=choose(choose(discard));
  expect(done.players[1].hand).toHaveLength(3);
  expect(done.players[2].hand).toHaveLength(2);
  expect(done.events.filter(e=>e.type==="skill" && e.name==="良姻")).toHaveLength(2);
});

test("[olliangyin] 良姻 also observes another player's treasure without revealing its contents",()=>{
  const g=bench(["张飞","周妃","吕布"],[["无中生有"]]);
  equip(g,0,"木牛流马");
  const to=pickSeat(choose(activate(g,"木牛流马")),0);
  const q=to.prompt?.kind==="pick" && to.prompt.title!=="良姻 · 各摸一张"?choose(to):to;
  expect(q.prompt).toMatchObject({title:"良姻 · 各摸一张",actor:1});
  const v=perspective(q,1);
  expect(v.storage).toEqual([]);
  expect(v.players[0].stored).toBe(1);
  const active=select(q,"放弃");
  const back=run(active,a=>a.type==="play" && a.target===null,"use from storage");
  expect(back.players[0].storage).toHaveLength(0);
});

test("[olliangyin] 良姻 cannot consume the second axe payment when the first one releases cargo",()=>{
  const g=bench(["张飞","周妃","吕布"],[["杀"],["闪","桃"]]);
  equip(g,0,"贯石斧");
  equip(g,0,"木牛流马");
  equip(g,0,"藤甲");
  const {treasure,armor,weapon}=g.players[0].equipment;
  const cargo=take(g,"酒");
  g.players[0].storage=[cargo];
  const missed=respond(play(g,"杀",1),"闪");
  expect(missed.prompt).toMatchObject({title:"贯石斧"});
  const q=choose(missed);
  expect(q.players[0].equipment).toEqual({weapon});
  for(const id of [treasure,armor,cargo])expect(q.discardPile.filter(c=>c===id)).toHaveLength(1);
  expect(q.prompt).toMatchObject({title:"良姻 · 各弃一张"});
  const pay=choose(choose(pickSeat(q,0)));
  expect(pay.players[0].equipment).toEqual({});
  expect(pay.players[1].hp).toBe(2);
});
