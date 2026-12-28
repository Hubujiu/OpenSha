import {expect,test} from "nsh/test";
import {setup,take,equip} from "./position.ts";
import {xunYou,qi,zhi,canQi,schemes,enact,disclose,tricks} from "../engine/abilities/msgs-2161.ts";
import type {Game} from "../engine/model.ts";
function fixture(){
  const g=setup([["闪","酒","桃"],["杀","闪"],["杀"],["桃"]]);
  const hero={name:"荀攸",versionKey:xunYou,hp:3,faction:"魏",gender:"男",skills:[qi,zhi]} as const;
  const [p,t]=g.players;
  p.general=hero;p.hp=p.maxHp=3;
  g.turn.phase="play";g.turn.seat=0;g.prompt=null;g.stack=[];
  return {g,p,t};
}
test("[sk-2162] legal faces and targets depend on real post-payment position",()=>{
  const {g,p,t}=fixture();
  expect(schemes(g,p).some(u=>u.as==="借刀杀人"||u.as==="桃园结义")).toBe(false);
  equip(g,1,"青釭剑");t.hp--;
  const all=schemes(g,p);
  expect([...new Set(all.map(u=>u.as))].sort()).toEqual([...tricks].sort());
  expect(all.some(u=>u.as==="铁索连环"&&u.extra?.length===1)).toBe(true);
  expect(all.some(u=>u.as==="借刀杀人"&&u.target===1&&u.extra?.[0]===0)).toBe(true);
  expect(all.some(u=>u.as==="火攻"&&(u.target===0||u.target===4))).toBe(false);
  expect(all.some(u=>u.as==="顺手牵羊"&&u.target===2)).toBe(false);
  expect(all.some(u=>u.as==="过河拆桥"&&u.target===2)).toBe(true);
});
test("[sk-2162] reject partial, stale, swapped, wrong seat and response-only costs atomically",()=>{
  const {g,p}=fixture(),u=schemes(g,p).find(u=>u.as==="决斗")!;
  const old=JSON.stringify(g);
  for(const wrong of [{...u,materials:p.hand.slice(0,2)},{...u,materials:[...p.hand].reverse()},
      {...u,actor:1},{...u,as:"无懈可击"},{...u,target:0},{...u,extra:[3]},{...u,as:"乐不思蜀"}]){
    expect(enact(g,p,wrong)).toBe(false);
    expect(JSON.stringify(g)).toBe(old);
  }
  p.hand.push(take(g,"杀"));
  expect(enact(g,p,u)).toBe(false);
  g.turn.phase="end";expect(canQi(g,p)).toBe(false);
  g.turn.phase="play";g.turn.seat=1;expect(canQi(g,p)).toBe(false);
});
test("[sk-2162] hand only, not gear or storage, once even after gaining cards",()=>{
  const {g,p}=fixture(),paid=p.hand.slice();
  equip(g,0,"木牛流马");p.storage.push(take(g,"杀"));
  expect(enact(g,p,schemes(g,p).find(u=>u.as==="无中生有")!)).toBe(true);
  expect(g.resolving).toEqual(paid);
  expect(p.hand).toEqual([]);
  expect(p.storage.length).toBe(1);
  expect(p.equipment.treasure).toBe(161);
  p.hand.push(take(g,"酒"));expect(canQi(g,p)).toBe(false);
  g.turn.flags=[];p.hand=[];expect(canQi(g,p)).toBe(false);
});
function opts(g:Game){
  if(g.prompt?.kind!=="pick")throw Error("missing hand choice");
  return g.prompt.options.map(o=>o.card);
}
test("[sk-2163] draw then reveal, one card counts, source chooses only hand",()=>{
  const {g,p,t}=fixture();g.drawPile.push(...p.hand);p.hand=[];
  equip(g,1,"青釭剑");
  const seq=g.sequence;
  disclose(g,p,1);
  expect(p.hand.length).toBe(1);
  expect(g.events.filter(e=>e.seq>seq).map(e=>e.type)).toEqual(["draw","reveal","skill"]);
  expect(opts(g)).toEqual(t.hand);
  expect(g.prompt?.actor).toBe(1);
});
test("[sk-2163] different suits of one color, mixed colors, empty or missing source",()=>{
  for(const source of [null,0,1,4]){
    const {g,p}=fixture();g.drawPile.push(...p.hand);p.hand=[take(g,"杀","♠")];
    g.drawPile.push(take(g,"杀","♣"));disclose(g,p,source);
    if(source===0||source===1)expect(opts(g)).toEqual(g.players[source].hand);
    else expect(g.prompt).toBe(null);
  }
  const {g,p}=fixture();g.drawPile.push(take(g,"杀","♠"));
  disclose(g,p,1);expect(g.prompt).toBe(null);
});
