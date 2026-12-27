import { expect,test } from "nsh/test";
import type { Game } from "../engine/model.ts";
import { firstRange,offerWanglie,permits,voice,wanglie } from "../engine/abilities/msgs-2872.ts";
import { perspective } from "../engine/view.ts";
import { bench } from "./lab.ts";
import { choose,end,respond } from "./position.ts";

const bind=(g:Game)=>({owner:0,key:wanglie,at:g.revision});
function declare(g:Game,target:number|null){
  const q:Game={...g,prompt:null};
  expect(offerWanglie(q,bind(g),{actor:0,card:g.players[0].hand[0],target})).toBe("offer");
  return q;
}

test("2872/2877: first use includes self, decline commits the card but keeps later offers",()=>{
  const g=bench(["陈到","张飞","关羽","吕布"],[["酒","杀"],["闪"]]);
  expect(firstRange(g,bind(g),0)).toBe(true);
  const q=declare(g,null);
  expect(q.players[0].hand).toHaveLength(2);
  expect(perspective(q,1).prompt).toEqual({kind:"pick",actor:0,title:"选择中",options:[]});
  expect(perspective(q,0).prompt).toMatchObject({options:[{label:"此牌不可响应，本回合不能再使用牌"},{label:"正常使用"}]});
  const t=choose(q,1);
  expect(t.turn.played).toBe(1);
  expect(t.turn.directed??0).toBe(0);
  expect(firstRange(t,bind(t),0)).toBe(false);
  expect(firstRange(t,bind(t),0,1)).toBe(true);
  expect(t.events.some(e=>voice("m",bind(t),e))).toBe(false);
  const next=declare(t,1);
  expect(respond(choose(next,1),"闪").players[1].hp).toBe(4);
  expect(choose(next).players[1].hp).toBe(2);
});

test("2872/2877: all targets, no counter, one public address and one use after restore",()=>{
  const g=bench(["陈到","张飞","关羽"],[["万箭齐发","无中生有"],["闪"],["无懈可击"]]);
  const q=declare(g,null);
  expect(choose(q,1).prompt).toMatchObject({kind:"counter"});
  const t=choose(q);
  const {turn,prompt,stack}=q;
  const restored=choose({...q,...JSON.parse(JSON.stringify({turn,prompt,stack}))});
  expect(restored).toEqual(t);
  expect(t.turn.played).toBe(1);
  for(const seat of [1,2]){
    expect(t.players[seat].hp).toBe(3);
    expect(t.players[seat].hand).toEqual(g.players[seat].hand);
  }
  const events=t.events.map(e=>voice("m",bind(t),e)).filter(Boolean);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({matchId:"m",committed:true,visibility:"public",
    address:{versionKey:"msgs-2872-classic",kind:"skill",skillId:"sk-2877",sourceId:"printed",branchId:"insist"}});
  expect(offerWanglie({...t,prompt:null},bind(t),{actor:0,card:t.players[0].hand[0],target:null})).toBe("reject");
  expect(permits(t,bind(t),1,"use")).toBe(true);
  const saved={...t,turn:JSON.parse(JSON.stringify(t.turn))};
  expect(permits(saved,bind(saved),0,"use")).toBe(false);
  const late:Game={...t,turn:{...t.turn,phase:"end"}};
  expect(permits(late,bind(late),0,"use")).toBe(false);
  expect(permits(late,bind(late),0,"playOut")).toBe(true);
  expect(permits(late,bind(late),0,"recast")).toBe(true);
  const next=end(t);
  expect(next.turn.seat).toBe(1);
  expect(permits(next,bind(next),0,"use")).toBe(true);
});

test("2872/2877: reject foreign binding, stale choice and injected insist without spending",()=>{
  const g=bench(["陈到","张飞"],[["杀"]]);
  const use={actor:0,card:g.players[0].hand[0],target:1};
  const q:Game={...g,prompt:null};
  for(const b of [{...bind(g),key:"dcwanglie"},{...bind(g),at:g.revision+1}]){
    expect(firstRange(g,b,0)).toBe(false);
    expect(offerWanglie(q,b,use)).toBe("reject");
  }
  expect(offerWanglie(q,bind(q),{...use,insist:true})).toBe("reject");
  expect(firstRange(g,bind(g),1)).toBe(false);
  g.players[0].silenced=true;
  expect(offerWanglie(q,bind(q),use)).toBe("normal");
  expect(q.players[0].hand).toEqual([use.card]);
  expect(q.prompt).toBe(null);
});


test("2872/2877: distance waiver supports a distant snatch and expires on commitment",()=>{
  const g=bench(["陈到","张飞","关羽","吕布"],[["顺手牵羊","杀"],[],["闪"]]);
  expect(firstRange(g,bind(g),0)).toBe(true);
  const t=choose(choose(declare(g,2),1));
  expect(t.players[2].hand).toHaveLength(0);
  expect(t.players[0].hand).toContain(g.players[2].hand[0]);
  expect(firstRange(t,bind(t),0)).toBe(false);
});
