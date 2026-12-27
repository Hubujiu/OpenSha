import { expect,test } from "nsh/test";
import { guanxing,kongcheng,zhuge } from "../engine/abilities/msgs-440.ts";
import { perspective } from "../engine/view.ts";
import type { Game } from "../engine/model.ts";
import { bench,fixture } from "./lab.ts";
import { can,choose,take } from "./position.ts";

const trigger=(g:Game,key=zhuge.guanxing)=>({owner:1,key,at:g.revision});
function opening(n:number){
  const g=bench(["张飞","诸葛亮","赵云","关羽"].slice(0,n));
  g.turn.seat=g.turn.anchor=1;
  g.turn.phase="prepare";
  g.stack.push({kind:"phase",phase:"play"},{kind:"phase",phase:"draw"},{kind:"phase",phase:"judge"});
  return g;
}

test("[msgs-440-classic/sk-3472] 观星 sees three or five privately, reorders and restores mid-choice",()=>{
  for(const n of [2,3,4]){
    const g=opening(n),count=n<4?3:5;
    const top=g.drawPile.slice(-count).reverse();
    let q=fixture(g,...guanxing(g,trigger(g),true)!);
    expect(q.resolving).toEqual(top);
    expect(perspective(q,0).prompt).toMatchObject({options:[]});
    expect(guanxing(q,trigger(q),true)).toBe(undefined);
    q=choose(q,2); // second card on top
    let restored=JSON.parse(JSON.stringify(q));
    for(let i=1;i<count;i++){
      q=choose(q,1);
      restored=choose(restored,1);
    }
    expect(q.drawPile).toEqual(restored.drawPile);
    expect(q.players[1].hand[0]).toBe(top[1]);
    expect(q.drawPile[0]).toBe(top[count-1]);
    q.turn.phase="end";
    expect(guanxing(q,trigger(q),true)).toBe(undefined);
  }
});

test("[msgs-440-classic/sk-3472] 观星 repeat only after all bottom, expiry and private decline",()=>{
  const g=opening(3),e=trigger(g),before=JSON.stringify(g);
  expect(guanxing(g,{...e,key:"msgs-1791-classic/sk-4682"},true)).toBe(undefined);
  expect(guanxing(g,{...e,at:-1},true)).toBe(undefined);
  expect(JSON.stringify(g)).toBe(before);
  const no=fixture(g,...guanxing(g,e,false)!);
  expect(no.events.some(x=>x.type==="skill"&&x.name==="观星")).toBe(false);
  no.turn.phase="end";
  no.turn.flags.push("尽置底");
  expect(guanxing(no,trigger(no),true)).toBe(undefined);
  let q=fixture(g,...guanxing(g,e,true)!);
  for(let i=0;i<3;i++)q=choose(q,1);
  expect(q.turn.flags.includes("尽置底")).toBe(true);
  q.turn.phase="end";
  const again=fixture(q,...guanxing(q,trigger(q),true)!);
  expect(again.resolving).toHaveLength(3);
  expect(guanxing(again,trigger(again),true)).toBe(undefined);
});

test("[msgs-440-classic/sk-3473] 空城 protects only against slashes and duel with no hand",()=>{
  const g=bench(["张飞","诸葛亮"],[["杀","火杀","雷杀","决斗","万箭齐发","桃"]]);
  const e={owner:1,at:g.revision,key:zhuge.kongcheng};
  const blocked=(card:number,as?:string)=>kongcheng(g,e,{actor:0,target:1,card,as});
  const ids=g.players[0].hand;
  expect(ids.map(c=>blocked(c))).toEqual([true,true,true,true,false,false]);
  expect(blocked(ids[5],"杀")).toBe(true);
  expect(blocked(ids[0],"过河拆桥")).toBe(false);
  expect(can(g,"杀",1)).toBe(false);
  expect(can(g,"决斗",1)).toBe(false);
  expect(kongcheng(g,{...e,key:zhuge.guanxing},{actor:0,target:1,card:ids[0]})).toBe(false);
  g.players[1].hand.push(take(g,"闪"));
  expect(blocked(ids[0])).toBe(false);
  expect(can(g,"决斗",1)).toBe(true);
});
