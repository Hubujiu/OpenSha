import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { answer,cues,designate,fa,giftMenu,injury,repay,resent,slashMenu,startFa,targets,thanks,xuanhuo } from "../engine/abilities/msgs-1659.ts";
import { bench,fixture } from "./lab.ts";
import { equip,pass } from "./position.ts";

function make(){
  const g=bench(["张飞","关羽","赵云","吕布"],[[],["杀","酒"]]);
  const draw:Game={...g,turn:{...g.turn,phase:"draw"}};
  return {g:draw,s:startFa(0)};
}
test("1659/4723: optional replacement once, wrong binding and self rejected",()=>{
  const {g,s}=make();
  expect(xuanhuo(g,s,fa.enyuan,g.revision,1)).toBe(undefined);
  expect(xuanhuo(g,s,fa.xuanhuo,g.revision,0)).toBe(undefined);
  expect(xuanhuo(g,s,fa.xuanhuo,g.revision,null)).toEqual({replace:false});
  expect(xuanhuo(g,s,fa.xuanhuo,g.revision,1)).toBe(undefined);
  expect(g.players[1].hand).toHaveLength(2);
});

test("1659/4723: public range, private slash options and native attack instead of surrender",()=>{
  const {g,s}=make();
  expect(xuanhuo(g,s,fa.xuanhuo,g.revision,1)?.address).toEqual(cues.expose);
  expect(g.players[1].hand).toHaveLength(4);
  expect(targets(g,s)).toEqual([2]);
  expect(designate(g,s,0,g.revision,3)).toBe(false);
  expect(designate(g,s,0,g.revision,2)).toBe(true);
  expect(slashMenu(g,s,0)).toEqual([]);
  expect(slashMenu(g,s,1)[0].kind).toBe("launch");
  const attack=answer(g,s,1,g.revision,0)!;
  let t=fixture({...g,turn:{...g.turn,phase:"play"}},...attack.steps);
  if(t.prompt?.kind==="evade")t=pass(t);
  expect(t.players[2].hp).toBe(3);
  expect(t.players[0].hand).toEqual([]);
});

test("1659/4723/4725: hidden hand cannot be named, blind pair replays, one reward for one batch",()=>{
  const a=make(),b=make();
  for(const {g,s} of [a,b]){
    xuanhuo(g,s,fa.xuanhuo,g.revision,1);
    designate(g,s,0,g.revision,2);
  }
  const {g,s}=a;
  expect(answer(g,s,1,g.revision,null,[g.players[1].hand[0]])).toBe(undefined);
  const batch=answer(g,s,1,g.revision,null)!.batch!;
  expect(answer(b.g,JSON.parse(JSON.stringify(b.s)),1,b.g.revision,null)?.batch).toEqual(batch);
  expect(g.players[0].hand).toEqual(b.g.players[0].hand);
  expect(g.players[0].hand).toHaveLength(2);
  expect(thanks(g,s,fa.enyuan,{...batch,end:batch.from+1},true)).toBe(undefined);
  expect(thanks(g,s,fa.enyuan,{...batch,source:2},true)).toBe(undefined);
  const reward=thanks(g,s,fa.enyuan,batch,true)!;
  expect(reward.address).toEqual(cues.thanks);
  expect(thanks(g,s,fa.enyuan,batch,true)).toBe(undefined);
  const t=fixture({...g,turn:{...g.turn,phase:"play"}},reward.step);
  expect(t.players[1].hand).toHaveLength(3);
});

test("1659/4725: separate optional decisions per damage point, no equipment or suit restriction on hand",()=>{
  const g=bench(["张飞","关羽","吕布"],[[],["杀"]]),s=startFa(0);
  equip(g,1,"青釭剑");
  expect(injury(g,s,fa.enyuan,1,0,null,1)).toBe(false);
  expect(injury(g,s,fa.enyuan,1,0,1,3)).toBe(true);
  expect(resent(g,s,0,g.revision,false)).toBe(undefined);
  expect(resent(g,s,0,g.revision,true)).toEqual(cues.resent);
  expect(giftMenu(g,s,2)).toEqual([]);
  expect(giftMenu(g,s,1)).toEqual(g.players[1].hand);
  expect(repay(g,s,1,g.revision,g.players[1].equipment.weapon!)).toBe(undefined);
  const copy=JSON.parse(JSON.stringify(s)),card=g.players[1].hand[0];
  const pay=repay(g,s,1,g.revision,card)!;
  expect(repay(g,copy,1,g.revision,card)).toEqual(pay);
  const t=fixture(g,pay);
  expect(t.players[0].hand).toEqual([card]);
  resent(t,s,0,t.revision,true);
  const done=fixture(t,repay(t,s,1,t.revision,null)!);
  expect(done.players[1].hp).toBe(3);
  expect(s.debt).toBe(undefined);
  expect(injury(done,s,fa.enyuan,1,0,1,3)).toBe(false);
});
