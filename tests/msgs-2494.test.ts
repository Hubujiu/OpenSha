import {expect,test} from "nsh/test";
import {setup,equip,take} from "./position.ts";
import {resolveEffect} from "../engine/effects.ts";
import {ji2494,tuneMenu,tune,last2494,clubs2494,inherit2494,canyun} from "../engine/abilities/msgs-2494.ts";
function start(){
  const g=setup([["杀","闪","桃"],[],["杀"],[],[]]);
  g.players[0].general=ji2494;
  g.players[0].hp=g.players[0].maxHp=3;
  g.prompt=null;g.stack=[];
  return g;
}
test("[sk-2507] 清弦 all comparisons after costs, full target count draws owner once",()=>{
  const g=start();
  equip(g,0,"八卦阵");equip(g,2,"青釭剑");equip(g,3,"诸葛连弩");equip(g,3,"仁王盾");
  g.players[1].hp=2;
  const hp=g.players[3].hp;
  expect(tune(g,0,g.revision,g.players[0].hand.slice(),[3,1,2])).toBe(true);
  while(g.stack.length){
    const e=g.stack.pop()!;
    if(e.kind==="draw" || e.kind==="loseHp" || e.kind==="heal" || e.kind==="bus")resolveEffect(g,e);
    else throw Error(e.kind);
  }
  expect(g.players[1].hp).toBe(3);
  expect(g.players[2].hand).toHaveLength(2);
  expect(g.players[3].hp).toBe(hp-1);
  expect(g.players[0].hand).toHaveLength(1);
  expect(tuneMenu(g,0)).toBe(undefined);
});
test("[sk-2507] 清弦 decline, wrong count, duplicate, self, stale and hidden",()=>{
  const g=start(),[a,b]=g.players[0].hand,before=JSON.stringify(g);
  expect(tune(g,0,g.revision,null,[1])).toBe(false);
  expect(tune(g,0,g.revision,[a],[1,2])).toBe(false);
  expect(tune(g,0,g.revision,[a,b],[1,1])).toBe(false);
  expect(tune(g,0,g.revision,[a,a],[1,2])).toBe(false);
  expect(tune(g,0,g.revision,[a],[0])).toBe(false);
  expect(tune(g,0,g.revision+1,[a],[1])).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
  g.players[0].concealed=true;
  expect(tuneMenu(g,0)).toBe(undefined);
});
test("[sk-2508] 绝响 killer punishment and voluntary club transfer replay",()=>{
  const g=start();
  equip(g,1,"八卦阵");
  const card=take(g,"兵粮寸断","♣");
  g.players[3].delays.push({card,source:2});
  expect(last2494(g,0,1,2)).toBe(false);
  g.players[0].hp=0;g.players[0].life="dying";
  expect(last2494(g,0,1,2)).toBe(true);
  expect(last2494(g,0,1,2)).toBe(false);
  expect(g.players[1].equipment).toEqual({});
  expect(g.stack.some(e=>e.kind==="loseHp" && e.target===1)).toBe(true);
  expect(clubs2494(g,1)).toEqual([]);
  const saved=JSON.parse(JSON.stringify(g));
  for(const state of [g,saved]){
    expect(inherit2494(state,2,g.revision,state.players[2].hand[0])).toBe(false);
    expect(inherit2494(state,2,g.revision,card)).toBe(true);
    expect(state.players[3].delays).toHaveLength(0);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(saved));
});
test("[sk-2509] 残韵 derived only, a previous target cannot be chosen next turn",()=>{
  const g=start();
  g.players[0].hp=0;g.players[0].life="dying";
  expect(last2494(g,0,null,2)).toBe(true);
  g.turn.seat=2;
  expect(tuneMenu(g,2)?.key).toBe(canyun);
  expect(tune(g,2,g.revision,[g.players[2].hand[0]],[3])).toBe(true);
  expect(g.events.at(-1)).toMatchObject({type:"skill",origin:{skillId:"sk-2509",sourceId:"sk-2508"}});
  g.turn.flags=[];g.turn.number++;
  g.players[2].hand.push(take(g,"闪"));
  expect(tuneMenu(g,2)?.targets.includes(3)).toBe(false);
});
