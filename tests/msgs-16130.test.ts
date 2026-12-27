import {expect,test} from "nsh/test";
import {dengAi,lost16130,grow16130,canSpend,spend16130,track16130,raidCosts,payRaid,resolveRaid,paidTargets} from "../engine/abilities/msgs-16130.ts";
import {locations} from "../engine/ledger.ts";
import {perspective} from "../engine/view.ts";
import type {Game} from "../engine/model.ts";
import {setup,take} from "./position.ts";

function board(n=0){
  const g=setup([["杀","桃"],["闪"],["无懈可击"],[],[]]),p=g.players[0];
  p.general=dengAi;p.hp=p.maxHp=4;p.endurance=p.strategy=n;
  g.prompt=null;g.stack=[];
  return g;
}
test("[sk-16132] 屯田初始零满蓄，损失非伤害牌才加蓄力，满值不溢出",()=>{
  const g=board(),p=g.players[0];g.turn.phase="prepare";
  expect(grow16130(g,p)).toBe(true);
  expect([p.hand.length,p.strategy,p.endurance]).toEqual([3,0,1]);
  expect(lost16130(g,p,p.hand[0])).toBe(false);
  expect(lost16130(g,p,999)).toBe(false);
  expect(lost16130(g,p,p.hand[1])).toBe(true);
  expect(lost16130(g,p,p.hand[1])).toBe(false);
  expect(grow16130(g,p)).toBe(false);
  g.turn.number++;g.turn.seat=1;g.turn.flags=[];
  expect(grow16130(g,p)).toBe(true);
  expect([p.hand.length,p.strategy,p.endurance]).toEqual([4,1,2]);
});
test("[sk-16132] 屯田取消、超额、错座位、过期及重复目标无变化，红桃私得",()=>{
  const g=board(2),seq=g.sequence,before=JSON.stringify(g);
  for(const xs of [null,[],[0,0],[0,1,2],[9]])expect(spend16130(g,0,seq,2,xs)).toBe(false);
  expect(spend16130(g,0,seq,3,[0])).toBe(false);
  expect(spend16130(g,1,seq,1,[1])).toBe(false);
  expect(spend16130(g,0,seq+1,2,[1])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  expect(spend16130(g,0,seq,2,[2,1])).toBe(true);
  for(const t of [1,2])expect(g.scenario.cards[g.players[t].hand.at(-1)!].suit).toBe("♥");
  expect(canSpend(g,g.players[0])).toBe(false);
  expect(perspective(g,3).events.some(e=>e.seq>seq && "card" in e)).toBe(false);
  locations(g);
});
test("[sk-16134] 凿险三档累积，少一不触发，存档恢复保持相同牌序与蓄力",()=>{
  for(const n of [2,3,4,5,6,7]){
    const g=board(n),ids=["无中生有","无懈可击","五谷丰登"].map(name=>take(g,name));
    g.discardPile.push(...ids);
    const saved:Game=JSON.parse(JSON.stringify(g));
    for(const x of [g,saved]){
      expect(spend16130(x,0,x.sequence,n,[1])).toBe(true);
      expect(x.players[0].hand.slice(2)).toEqual(ids.filter((_,i)=>n>=3+2*i));
      expect(x.players[0].strategy).toBe(0);
      expect(spend16130(x,0,x.sequence,n,[2])).toBe(false);
      locations(x);
    }
    expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
  }
});
test("[sk-16132] 牌堆无红桃才回收弃牌堆红桃",()=>{
  const g=board(1),heart=take(g,"桃","♥");
  g.discardPile.push(heart,...g.drawPile.filter(i=>g.scenario.cards[i].suit==="♥"));
  g.drawPile=g.drawPile.filter(i=>g.scenario.cards[i].suit!=="♥");
  expect(spend16130(g,0,g.sequence,1,[1])).toBe(true);
  expect(g.players[1].hand.at(-1)).toBe(heart);locations(g);
});
test("[sk-16133] 急袭限本回合目标，手牌成本不公开，虚拟顺手牵羊覆盖所选目标",()=>{
  const g=board(),p=g.players[0];g.turn.phase="end";
  expect(raidCosts(g,p)).toEqual([]);
  track16130(g,{actor:0,target:1,card:p.hand[0]},[1,2]);
  const before=JSON.stringify(g);
  for(const ts of [[],[0],[1,1],[3]])expect(resolveRaid(g,0,p.hand[1],ts)).toBe(false);
  expect(payRaid(g,0,g.sequence,999)).toBe(undefined);
  expect(payRaid(g,0,g.sequence-1,p.hand[1])).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const id=p.hand[1];
  expect(payRaid(g,0,g.sequence,id)).toBe(id);
  const paid=JSON.stringify(g);
  for(const ts of [[],[0],[1,1],[3]])expect(resolveRaid(g,0,id,ts)).toBe(false);
  expect(JSON.stringify(g)).toBe(paid);
  expect(resolveRaid(g,0,id,[1,2])).toBe(true);
  expect(resolveRaid(g,0,id,[1,2])).toBe(false);
  expect(g.stack.at(-1)).toMatchObject({kind:"launch",use:{actor:0,as:"顺手牵羊",materials:[],target:1,extra:[2]}});
  expect(g.discardPile).toContain(id);
  expect(raidCosts(g,p)).toEqual([]);
  const other=board();other.turn.phase="end";other.turn.seat=1;
  track16130(other,{actor:0,target:2,card:0},[2]);
  expect(raidCosts(other,other.players[0])).toEqual([null]);
});

test("[sk-16133] 弃掉当前角色最后手牌后重新检查，恢复时不重复支付",()=>{
  const g=board();g.turn.phase="end";g.turn.seat=1;
  track16130(g,{actor:0,target:1,card:0},[1]);
  const id=payRaid(g,0,g.sequence,null)!;
  expect(g.discardPile).toContain(id);
  expect(g.players[1].hand).toEqual([]);
  const restored:Game=JSON.parse(JSON.stringify(g));
  for(const t of [g,restored]){
    expect(payRaid(t,0,t.sequence,null)).toBe(undefined);
    expect(paidTargets(t,t.players[0],id)).toEqual([]);
    expect(resolveRaid(t,0,id,[1])).toBe(false);
    expect(resolveRaid(t,0,id,[])).toBe(true);
    expect(t.stack.some(e=>e.kind==="launch")).toBe(false);
    locations(t);
  }
  expect(restored).toEqual(g);
});
