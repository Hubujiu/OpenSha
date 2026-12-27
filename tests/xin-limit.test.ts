import {expect,test} from "nsh/test";
import {encode,submit,trySubmit,perspective} from "../engine/index.ts";
import {turnLimit} from "../engine/rules.ts";
import {load} from "../ui/session.ts";
import {fifthAt,decideFifth} from "./h3-fifth.ts";

const key="msgs-2752-classic";
test("忠鉴失配后上限为零，弃完四张，末张前恢复",()=>{
  let m=fifthAt(key,false,0,353,81);
  const g=m.state,p=g.players[4];
  expect(p.general?.versionKey).toBe(key);
  expect(p.hp).toBe(1);
  expect(p.spent).toEqual(["xin/minus"]);
  expect(p.hand.length).toBe(4);
  expect(perspective(g,0).players[4].limit).toBe(0);
  expect(turnLimit(g,{...p,spent:["xin/minus","xin/minus"]})).toBe(0);
  expect(turnLimit(g,{...p,spent:["xin/minus","xin/plus"]})).toBe(1);
  const other=g.players[0];
  expect(turnLimit(g,{...other,spent:["xin/minus"]})).toBe(turnLimit(g,other));
  m=submit(m,decideFifth(g,key,81));
  for(let count=4;count>0;count--){
    expect(m.state.prompt).toMatchObject({kind:"discard",actor:4,count});
    expect(m.state.players[4].hand.length).toBe(count);
    expect(perspective(m.state,0).actions).toEqual([]);
    const a=decideFifth(m.state,key,81),before=encode(m);
    expect(trySubmit(m,{...a,actor:0}).accepted).toBe(false);
    expect(encode(m)).toBe(before);
    m=submit(m,a);
    if(count===1)expect(encode(submit(load(before),a))).toBe(encode(m));
  }
  expect(m.state.players[4].hand).toEqual([]);
});
