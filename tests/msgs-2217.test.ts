import {expect,test} from "nsh/test";
import {setup} from "./position.ts";
import type {Game,Effect} from "../engine/model.ts";
import {dian,xun,wang,askXun,queueWang,askWang} from "../engine/abilities/msgs-2217.ts";
import {stars} from "../engine/skills.ts";
import {draw} from "../engine/zones.ts";

function fixture(){
  const g=setup([]);
  const hero={name:"李典",versionKey:dian,hp:3,faction:"魏",gender:"男",skills:[xun,wang]} as const;
  const p=g.players[2];
  p.general=hero;p.hp=p.maxHp=3;
  g.turn.phase="draw";g.turn.seat=2;g.prompt=null;g.stack=[];
  return {g,p};
}
function options(g:Game){
  if(g.prompt?.kind!=="pick")throw Error("expected private prompt");
  return g.prompt.options;
}
function step(g:Game,index:number){
  const jobs=options(g)[index].steps;g.prompt=null;
  for(const e of jobs){
    if(e.kind==="stars")stars(g,e);
    if(e.kind==="draw")draw(g,g.players[e.actor],e.count);
  }
}
function next(g:Game){
  const e:Effect|undefined=g.stack.pop();
  if(e?.kind!=="trait")throw Error("missing trait");
  askWang(g,e);
}
test("[sk-2220] no peek after refusal, skipped phase or legacy name",()=>{
  const {g,p}=fixture(),stock=g.drawPile.slice();
  askXun(g,p);step(g,1);
  expect(g.drawPile).toEqual(stock);
  expect(g.resolving).toEqual([]);
  g.turn.phase="play";askXun(g,p);
  expect(g.prompt).toBe(null);
  g.turn.phase="draw";g.turn.seat=1;askXun(g,p);
  expect(g.prompt).toBe(null);
  g.turn.seat=2;p.general={...p.general!,skills:["恂恂","忘隙"]};
  askXun(g,p);queueWang(g,1,2,1);
  expect(g.prompt).toBe(null);
  expect(g.stack).toEqual([]);
});
test("[sk-2220] every permutation keeps two ordered cards on each side",()=>{
  const {g,p}=fixture(),stock=g.drawPile.slice(),ids=stock.slice(-4).reverse();
  askXun(g,p);step(g,0);
  expect(g.resolving).toEqual(ids);
  // Select top twice, then bottom twice. Four factorial distinct plans.
  for(const i of [0,2,4,6])for(const j of [0,2,4])for(const k of [0,1]){
    const h={...g,resolving:g.resolving.slice(),drawPile:g.drawPile.slice(),transfers:[]};
    const left=ids.slice(),a=left.splice(i/2,1)[0],b=left.splice(j/2,1)[0],c=left.splice(k,1)[0];
    step(h,i);step(h,j);
    expect(options(h).every(o=>o.label.startsWith("底"))).toBe(true);
    step(h,k);step(h,0);
    expect(h.drawPile).toEqual([...left,c,...stock.slice(0,-4),b,a]);
    expect(h.resolving).toEqual([]);
  }
});
for(const [source,target] of [[0,2],[2,0]])test("[sk-2221] per point opt out and wrap seat order "+source,()=>{
  const {g,p}=fixture(),[a,b]=g.drawPile.slice(-2).reverse();
  g.turn.seat=4;queueWang(g,source,target,2);
  next(g);step(g,1);
  expect(p.hand).toEqual([]);
  next(g);step(g,0);
  expect(g.players[0].hand).toEqual([a]);
  expect(p.hand).toEqual([b]);
  expect(g.stack).toEqual([]);
});
test("[sk-2221] no source, self, prevented or dead participant",()=>{
  const {g,p}=fixture();
  queueWang(g,null,2,1);queueWang(g,2,2,2);queueWang(g,1,2,0);
  expect(g.stack).toEqual([]);
  queueWang(g,2,0,2);g.players[0].life="dead";next(g);
  expect(g.stack).toEqual([]);
  expect(g.prompt).toBe(null);
  queueWang(g,1,2,1);p.life="dead";next(g);
  expect(g.prompt).toBe(null);
});
