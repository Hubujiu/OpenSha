import {test,expect} from "nsh/test";
import {bench,fixture} from "./lab.ts";
import {choose} from "./position.ts";
import {isBlack} from "../engine/cards.ts";
import type {Jia1190} from "../engine/abilities/msgs-1190.ts";
import {jia1190,zhenlue,publicZhenlue,jianshu,answer1190,duelChoices,yongdi,empowered1190} from "../engine/abilities/msgs-1190.ts";

function table(mode="身份",rank=4){
  const g=bench(["张飞","曹操","刘备","赵云"],[[],["桃","闪"],[],["杀"]]);
  g.players[0].general=jia1190;
  const s:Jia1190={actor:0,mode};
  function give(seat:number,black:boolean,n:number){
    const i=g.drawPile.findIndex(id=>isBlack(g.scenario.cards[id])===black && g.scenario.cards[id].rank===n);
    if(i<0)throw Error("missing pip");
    const [id]=g.drawPile.splice(i,1);
    g.players[seat].hand.push(id);
    return id;
  }
  const gift=give(0,true,8),red=give(0,false,7),other=give(2,false,rank);
  return {g,s,gift,red,other,choice:{card:gift,left:1,right:2}};
}
test("[sk-1247] 缜略 distinguishes source and target, rejects hidden or unsupported versions",()=>{
  const {g,s}=table("欢乐");
  const ordinary=g.scenario.cards.find(c=>c.family==="锦囊")!;
  const delayed=g.scenario.cards.find(c=>c.family==="延时")!;
  expect(zhenlue(g,s,ordinary,0,"counter")).toBe(true);
  expect(zhenlue(g,s,ordinary,1,"counter")).toBe(false);
  expect(zhenlue(g,s,delayed,0,"counter")).toBe(false);
  expect(zhenlue(g,s,delayed,0,"target")).toBe(true);
  expect(zhenlue(g,{...s,mode:"国战"},delayed,0,"target")).toBe(false);
  expect(publicZhenlue(g,s,ordinary,0,"counter")?.address.skillId).toBe("sk-1247");
  g.players[0].concealed=true;
  expect(publicZhenlue(g,s,ordinary,0,"counter")).toBe(undefined);
  g.players[0].concealed=false;
  const wrong={...jia1190,versionKey:"msgs-487-classic"};
  g.players[0].general=wrong;
  expect(zhenlue(g,s,ordinary,0,"counter")).toBe(false);
});
test("[sk-1248] 间书 cancel, red, range, stale and timing reject without payment",()=>{
  const {g,s,choice,red}=table();
  const before=JSON.stringify(g);
  for(const input of [null,{...choice,card:red},{...choice,right:3},{...choice,right:0}, {...choice,left:2}])
    expect(jianshu(g,s,g.revision,input)).toBe(undefined);
  expect(jianshu(g,s,g.revision+1,choice)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.phase="discard";
  expect(jianshu(g,s,g.revision,choice)).toBe(undefined);
});
test("[sk-1248] 间书 sealed answer, replay, actual two discards and HP loss",()=>{
  const {g,s,gift,choice,other}=table();
  const cue=jianshu(g,s,g.revision,choice);
  expect(cue?.address.skillId).toBe("sk-1248");
  expect(g.players[1].hand.includes(gift)).toBe(true);
  const seq=g.sequence;
  expect(answer1190(g,s,g.revision,2,other)).toBe(false);
  expect(answer1190(g,s,g.revision,1,gift)).toBe(true);
  expect(g.sequence).toBe(seq);
  expect(duelChoices(g,s,0)).toEqual([]);
  expect(duelChoices(g,s,2)).toEqual([other]);
  const copy=JSON.parse(JSON.stringify({g,s}));
  expect(answer1190(g,s,g.revision,2,other)).toBe(true);
  expect(answer1190(copy.g,copy.s,g.revision,2,other)).toBe(true);
  expect(JSON.stringify({g,s})).toBe(JSON.stringify(copy));
  expect(jianshu(g,s,g.revision,choice)).toBe(undefined);
  const next=choose(choose(fixture(g,...g.stack.splice(0).reverse())));
  for(const id of g.players[1].hand)expect(next.discardPile.includes(id)).toBe(true);
  expect(next.players[2].hp).toBe(g.players[2].hp-1);
});
test("[sk-1248] 间书 tied ranks cost both HP",()=>{
  const {g,s,gift,choice,other}=table("欢乐",8);
  jianshu(g,s,g.revision,choice);
  answer1190(g,s,g.revision,1,gift);
  answer1190(g,s,g.revision,2,other);
  const next=fixture(g,...g.stack.splice(0).reverse());
  for(const seat of [1,2])expect(next.players[seat].hp).toBe(g.players[seat].hp-1);
});
test("[sk-1249] 拥嫡 requires afterDamage, grows once without healing, grants printed lord skills only",()=>{
  const {g,s}=table();
  const t=g.players[1],hp=t.hp,max=t.maxHp;
  t.general={...t.general!,skills:["护驾","奸雄"]};
  t.role="忠臣";
  const promote=(target:number|null)=>yongdi(g,s,g.revision,target,["护驾","激将"]);
  expect(promote(1)).toBe(undefined);
  g.stack.push({kind:"afterDamage",actor:0,source:1,amount:1});
  expect(promote(null)).toBe(undefined);
  expect(promote(0)).toBe(undefined);
  expect(promote(1)?.address.branchId).toBe("grant");
  expect(t.maxHp).toBe(max+1);
  expect(t.hp).toBe(hp);
  expect(empowered1190(s,t,"护驾")).toBe(true);
  expect(empowered1190(s,t,"奸雄")).toBe(false);
  expect(promote(2)).toBe(undefined);
});
test("[sk-1249] 拥嫡 excludes women and never duplicates a lord's authority",()=>{
  const {g,s}=table();
  const t=g.players[1];
  g.stack.push({kind:"afterDamage",actor:0,source:null,amount:1});
  t.general={...t.general!,gender:"女"};
  expect(yongdi(g,s,g.revision,1,[])).toBe(undefined);
  t.general={...t.general!,gender:"男",skills:["护驾"]};
  t.role="主公";
  expect(yongdi(g,s,g.revision,1,["护驾"])?.address.branchId).toBe("base");
  expect(s.promoted).toBe(undefined);
});
