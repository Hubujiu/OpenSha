import {expect,test} from "nsh/test";
import {setup,equip} from "./position.ts";
import {damage,lose} from "../engine/damage.ts";
import {emit} from "../engine/zones.ts";
import {fall} from "../engine/identity.ts";
import {perspective} from "../engine/view.ts";
import {hero,bind,opening,remember,resolve,death,choose,type Board} from "../engine/abilities/wz.ts";

function start(){
  const g:Board=setup([["杀","闪"],["桃","杀"],["酒"]]);
  g.scenario={...g.scenario,id:"identity-pilot-1-5-"+hero.versionKey};
  g.players[0].general=hero;
  g.turn.seat=g.first;
  g.turn.number=1;
  g.prompt=null;
  g.stack=[];
  expect(bind(g,0)).toBe(true);
  emit(g,{type:"turn",actor:g.first});
  expect(opening(g)).toBe(true);
  return g;
}
function boundary(g:Board){
  const q=g.prompt;
  if(q?.kind!=="pick")throw Error("missing Xunyi choice");
  g.revision++;
  g.prompt=null;
  return q;
}
function marked(){
  const g=start();
  expect(choose(g,boundary(g),0)).toBe(true);
  expect(g.wz?.partner).toBe(1);
  return g;
}
function hit(g:Board,source:number|null,target:number,n=1){
  damage(g,{kind:"damage",source,target,damage:n,nature:"normal",spread:false});
  const e=g.stack.pop();
  if(e?.kind!=="afterDamage")throw Error("missing damage");
  return {seq:e.wzSeq,e};
}
test("[msgs-570-classic-sk-612] 殉义 mandatory opening, exact version, actor and revision",()=>{
  const g=start(),q=boundary(g),saved=JSON.stringify(g);
  expect(q.options.map(o=>o.target)).toEqual([1,2,3,4]);
  expect(choose(g,q,q.options.length)).toBe(false);
  expect(choose(g,{...q,actor:2},0)).toBe(false);
  expect(choose(g,{...q,options:[{label:"self",target:0,steps:[]}]},0)).toBe(false);
  expect(JSON.stringify(g)).toBe(saved);
  g.revision++;
  expect(choose(g,q,0)).toBe(false);
  g.revision--;
  g.players[0].general={...hero,revision:35256} as typeof hero;
  expect(choose(g,q,0)).toBe(false);
  g.players[0].general=hero;
  expect(choose(g,q,0)).toBe(true);
  expect(choose(g,q,0)).toBe(false);
  expect(opening(g)).toBe(false);
});
test("[msgs-570-classic-sk-612] 殉义 both source directions, damage after armor, exactly once",()=>{
  for(const source of [0,1]){
    const g=marked(),other=1-source,p=g.players[other],n=p.hand.length;
    if(source===1)equip(g,2,"白银狮子");
    const {e,seq}=hit(g,source,2,2);
    const before=JSON.stringify(g);
    expect(resolve(g,{...e,amount:3},seq)).toBe(false);
    expect(resolve(g,e,seq!+1)).toBe(false);
    expect(JSON.stringify(g)).toBe(before);
    expect(resolve(g,e,seq)).toBe(true);
    expect(p.hand.length).toBe(n+(source===1?1:2));
    expect(resolve(g,e,seq)).toBe(false);
  }
});
test("[msgs-570-classic-sk-612] 殉义 mutual hits, unrelated damage, HP loss and full prevention do not trigger",()=>{
  for(const [a,b] of [[0,1],[1,0],[2,3]]){
    const g=marked(),{seq,e}=hit(g,a,b);
    expect(resolve(g,e,seq)).toBe(false);
    expect(remember(g)).toBe(undefined);
    expect(g.prompt).toBe(null);
  }
  const g=marked();
  lose(g,{kind:"loseHp",target:1,amount:1});
  expect(remember(g)).toBe(undefined);
  g.players[0].shield=1;
  damage(g,{kind:"damage",target:0,source:2,damage:1,nature:"normal",spread:false});
  expect(remember(g)).toBe(undefined);
});
test("[msgs-570-classic-sk-612] 殉义 victim mirror, no source, private forced payment and restore",()=>{
  for(const victim of [0,1]){
    const g=marked(),payer=1-victim;
    equip(g,payer,"青釭剑");
    const {seq,e}=hit(g,victim===0?null:2,victim,2);
    expect(resolve(g,e,seq)).toBe(true);
    const view=perspective(g,victim);
    expect("wz" in view).toBe(false);
    expect(view.prompt?.kind==="pick" && view.prompt.options.length===0).toBe(true);
    const copy:Board=JSON.parse(JSON.stringify(g));
    for(const t of [g,copy]){
      const q=boundary(t),before=JSON.stringify(t);
      expect(q.actor).toBe(payer);
      expect(choose(t,q,q.options.length)).toBe(false);
      expect(choose(t,{...q,actor:victim},0)).toBe(false);
      expect(JSON.stringify(t)).toBe(before);
      const weapon=t.players[payer].equipment.weapon!;
      expect(choose(t,q,q.options.findIndex(o=>o.card===weapon))).toBe(true);
      expect(t.discardPile.at(-1)).toBe(weapon);
      expect(choose(t,boundary(t),0)).toBe(true);
      expect(t.prompt).toBe(null);
      expect(t.players[payer].hand.length).toBe(1);
    }
    expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
  }
});
test("[msgs-570-classic-sk-612] 殉义 death, decline, replacement and old receipt invalidation",()=>{
  for(const decline of [true,false]){
    const g=marked(),old=hit(g,2,1);
    expect(death(g,1)).toBe(false);
    lose(g,{kind:"loseHp",target:1,amount:3});
    expect(g.players[1].life).toBe("dying");
    fall(g,g.players[1],null);
    expect(g.wz?.pending?.stage).toBe("replace");
    const q=boundary(g);
    expect(q.options.map(o=>o.target)).toEqual([2,3,4,undefined]);
    expect(choose(g,q,decline?3:0)).toBe(true);
    expect(g.wz?.partner).toBe(decline?undefined:2);
    expect(resolve(g,old.e,old.seq)).toBe(false);
    expect(death(g,1)).toBe(false);
    expect(g.prompt).toBe(null);
  }
});
test("[msgs-570-classic-sk-612] 殉义 no payment from empty zones and no reassignment on unrelated death",()=>{
  const g=marked();
  g.drawPile.push(...g.players[1].hand.splice(0));
  const {seq,e}=hit(g,2,0);
  expect(resolve(g,e,seq)).toBe(false);
  expect(g.prompt).toBe(null);
  lose(g,{kind:"loseHp",target:3,amount:4});
  fall(g,g.players[3],null);
  expect(death(g,3)).toBe(false);
  expect(g.wz?.partner).toBe(1);
  lose(g,{kind:"loseHp",target:0,amount:4});
  fall(g,g.players[0],null);
  expect(death(g,0)).toBe(false);
  expect(g.wz?.partner).toBe(undefined);
  expect(opening(g)).toBe(false);
});
