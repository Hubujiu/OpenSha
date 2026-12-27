import {expect,test} from "nsh/test";
import {setup,equip} from "./position.ts";
import {emit} from "../engine/zones.ts";
import {commit} from "../engine/use.ts";
import type {Game} from "../engine/model.ts";
import {danlao,jilei,jileiBlocked,yang,yangSkills} from "../engine/abilities/msgs-4084.ts";

function fixture(){
  const g=setup([["杀","决斗","乐不思蜀","八卦阵","铁索连环"],[]]);
  const general={name:"杨修",versionKey:yang,skills:yangSkills.map(s=>s.key),hp:3,gender:"男",faction:"魏"} as const;
  g.players[1].general=general;
  g.prompt=null;
  return g;
}
function hit(g:Game,source:number|null=0){
  emit(g,{type:"damage",actor:1,source,amount:2,nature:"normal"});
  return g.events.at(-1)!;
}

test("[sk-4085] only own target is removed from committed trick; cancellation, restore and single draw",()=>{
  const g=fixture(),card=g.players[0].hand[4];
  const use={actor:0,card,target:1,extra:[2],chosen:[1,2]};
  commit(g,use);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    const seq=h.sequence;
    expect(danlao(h,1,use,false)).toBe(false);
    expect(h.sequence).toBe(seq);
    expect(danlao(h,1,use,true)).toBe(true);
    expect(danlao(h,1,use,true)).toBe(false);
    expect(h.players[1].hand).toHaveLength(1);
    expect(h.stack.filter(e=>e.kind==="target")).toHaveLength(1);
    expect(h.stack.find(e=>e.kind==="target")).toMatchObject({use:{target:2}});
    expect(h.stack.filter(e=>e.kind==="settle")).toHaveLength(1);
    expect(h.events.at(-2)).toMatchObject({origin:{versionKey:yang,skillId:"sk-4085",branchId:"base"}});
    expect(h.events.at(-1)).toMatchObject({type:"draw",actor:1,amount:1});
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[sk-4085] reject singleton trick, delay, slash, concealed and non-identity seats",()=>{
  for(const index of [0,1,2,4]){
    const g=fixture(),use={actor:0,card:g.players[0].hand[index],target:1,chosen:index===1?[1]:[1,2]};
    commit(g,use);
    if(index===4)g.players[1].concealed=true;
    expect(danlao(g,1,use,true)).toBe(false);
    g.players[1].concealed=false;
    g.scenario={...g.scenario,identity:undefined};
    expect(danlao(g,1,use,true)).toBe(false);
  }
});
test("[sk-4086] damage counts once, declaration stacks by family, covers delays and later hand cards, expires",()=>{
  const g=fixture(),e=hit(g),hand=g.players[0].hand;
  equip(g,0,"仁王盾");
  expect(jilei(g,1,e,"锦囊")).toBe(true);
  expect(jilei(g,1,e,"基本")).toBe(false);
  expect(hand.map(id=>jileiBlocked(g,0,id))).toEqual([false,true,true,false,true]);
  const copy:Game=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(jilei(h,1,hit(h),"装备")).toBe(true);
    expect(jileiBlocked(h,0,h.players[0].equipment.armor!)).toBe(false);
    expect(jileiBlocked(h,0,hand[3])).toBe(true);
    expect(jilei(h,1,hit(h),"基本")).toBe(true);
    expect(jileiBlocked(h,0,hand[0])).toBe(true);
    expect(h.events.at(-1)).toMatchObject({origin:{skillId:"sk-4086",branchId:"basic"}});
    h.turn.number++;
    expect(jileiBlocked(h,0,hand[0])).toBe(false);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[sk-4086] reject null source, wrong skill, expired and forged events; passing makes no public event",()=>{
  const g=fixture();
  expect(jilei(g,1,hit(g,null),"装备")).toBe(false);
  const e=hit(g);
  expect(jilei(g,1,{...e,seq:-1},"基本")).toBe(false);
  expect(jilei(g,1,e,null)).toBe(true);
  expect(g.sequence).toBe(e.seq);
  expect(jilei(g,1,e,"基本")).toBe(false);
  const old=hit(g);
  g.turn.number++;
  expect(jilei(g,1,old,"装备")).toBe(false);
  g.players[1].general={...g.players[1].general!,skills:[yangSkills[0].key]};
  expect(jilei(g,1,hit(g),"基本")).toBe(false);
});
