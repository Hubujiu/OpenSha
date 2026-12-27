import {expect,test} from "nsh/test";
import {andong,canAndong,claim3776,claimable,duJi,heartExempt,post3776,preview3776,recover3776} from "../engine/abilities/msgs-3776.ts";
import {perspective} from "../engine/view.ts";
import {damage} from "../engine/damage.ts";
import {wounds} from "../engine/abilities/jobs.ts";
import {locations} from "../engine/ledger.ts";
import {attached,hand} from "../engine/movement.ts";
import {setup,take} from "./position.ts";
import type {Game} from "../engine/model.ts";

function position(){
  const g=setup([[],[],[],[],[]]),[du,a]=g.players;
  du.general=duJi;du.maxHp=du.hp=3;
  a.hand=[take(g,"桃","♥"),take(g,"杀","♠"),take(g,"闪","♥")];
  du.hand=[take(g,"杀","♥"),take(g,"酒","♠")];
  du.equipment.weapon=take(g,"麒麟弓","♥");
  g.stack=[];g.prompt=null;
  return g;
}
test("[sk-3777] 安东拒绝无来源、自伤、失效与取消，不泄露手牌",()=>{
  const g=position(),e=wounds(1,0),before=JSON.stringify(g);
  expect(canAndong(g,wounds(0,0))).toBe(false);
  expect(canAndong(g,wounds(null,0))).toBe(false);
  expect(preview3776(g,e,2)).toEqual([]);
  expect(andong(g,e,1,g.sequence,null)).toBe(false);
  expect(andong(g,e,2,g.sequence,"prevent")).toBe(false);
  expect(andong(g,e,1,g.sequence-1,"inspect")).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].concealed=true;
  expect(canAndong(g,e)).toBe(false);
});
test("[sk-3777] 安东防止整个伤害，红桃豁免随回合标记消失",()=>{
  const g=position(),p=g.players[1],before=p.hand.slice();
  expect(andong(g,wounds(1,0,2),1,g.sequence,"prevent")).toBe(true);
  expect(g.players[0].hp).toBe(3);
  expect(p.hand).toEqual(before);
  expect(p.hand.map(id=>heartExempt(g,1,id))).toEqual([true,false,true]);
  g.turn.flags=[];
  expect(heartExempt(g,1,before[0])).toBe(false);
});
test("[sk-3777] 安东私看后仅拿红桃，原伤害继续，公开事件无卡号",()=>{
  const g=position(),[p,t]=g.players,e=wounds(1,0),[a,b,c]=t.hand;
  expect(preview3776(g,e,0)).toEqual(t.hand);
  const seq=g.sequence;
  expect(andong(g,e,1,seq,"inspect")).toBe(true);
  expect(t.hand).toEqual([b]);
  expect(p.hand.slice(-2)).toEqual([a,c]);
  expect(perspective(g,2).events.filter(x=>x.seq>seq).some(x=>"card" in x)).toBe(false);
  damage(g,e);expect(p.hp).toBe(2);
  expect(locations(g)[b]).toBe(hand(1));
});
test("[sk-3778] 应势所有红桃含装备，拒绝己方自身、错误时机与重复",()=>{
  const g=position(),p=g.players[0],before=JSON.stringify(g);
  for(const target of [null,0,99])expect(post3776(g,0,g.sequence,target)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.turn.phase="draw";expect(post3776(g,0,g.sequence,2)).toBe(false);
  g.turn.phase="play";
  const ids=[p.hand[0],p.equipment.weapon!];
  expect(post3776(g,0,g.sequence,2)).toBe(true);
  expect(g.players[2].fields).toEqual(ids);
  expect(p.equipment.weapon).toBe(undefined);
  expect(p.hand.length).toBe(1);
  expect(ids.map(i=>locations(g)[i])).toEqual([attached(2),attached(2)]);
  p.hand.push(take(g,"闪","♥"));
  expect(post3776(g,0,g.sequence,3)).toBe(false);
});
test("[sk-3778] 应势仅杀伤可领一张，死亡余酬归主，断点恢复一致",()=>{
  const g=position(),e={...wounds(1,2),slash:true};
  post3776(g,0,g.sequence,2);
  const [a,b]=g.players[2].fields!,before=JSON.stringify(g);
  expect(claimable(g,{...e,slash:false})).toEqual([]);
  expect(claim3776(g,e,g.sequence,1,null)).toBe(false);
  expect(claim3776(g,e,g.sequence,3,a)).toBe(false);
  expect(claim3776(g,e,g.sequence,1,999)).toBe(false);
  expect(recover3776(g,g.players[2])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  const restored:Game=JSON.parse(before);
  for(const x of [g,restored]){
    const seq=x.sequence;
    expect(claim3776(x,e,seq,1,a)).toBe(true);
    expect(claim3776(x,e,seq,1,b)).toBe(false);
    x.players[2].life="dead";
    expect(recover3776(x,x.players[2])).toBe(true);
    expect(recover3776(x,x.players[2])).toBe(false);
    expect([locations(x)[a],locations(x)[b]]).toEqual([hand(1),hand(0)]);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(restored));
});
