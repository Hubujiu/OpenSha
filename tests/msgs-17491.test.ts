import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { checkPiles,checkTransfers } from "../engine/ledger.ts";
import { lose } from "../engine/damage.ts";
import { perspective } from "../engine/view.ts";
import { finishZuilun,fuyin,zhugezhan,zuilunChoices,zuilunEnd,zuilunPrepare } from "../engine/abilities/msgs-17491.ts";
import type { ZhanState } from "../engine/abilities/msgs-17491.ts";

function setup(){
  const g=bench(["刘备","关羽","马超"],[[],["杀","闪"],["杀","闪"]]);
  const s:ZhanState={versionKey:zhugezhan.versionKey,actor:0};
  g.turn.phase="prepare";
  g.transfers=[];
  return {g,s,at:g.revision};
}

test("[msgs-17491-classic/sk-17626] 罪论 decline differs from zero; reject stale, silenced, wrong version and skipped timing",()=>{
  const {g,s,at}=setup();
  expect(zuilunPrepare(g,s,at,-1)).toBe(undefined);
  expect(zuilunPrepare(g,s,at,4)).toBe(undefined);
  expect(zuilunPrepare(g,s,at-1,2)).toBe(undefined);
  expect(zuilunPrepare(g,{...s,versionKey:"msgs-17491-alt"},at,2)).toBe(undefined);
  g.players[0].silenced=true;
  expect(zuilunPrepare(g,s,at,1)).toBe(undefined);
  g.players[0].silenced=false;
  g.turn.skipped.push("prepare");
  expect(zuilunPrepare(g,s,at,1)).toBe(undefined);
  g.turn.skipped=[];
  expect(zuilunPrepare(g,s,at,null)).toBe(undefined);
  expect(zuilunPrepare(g,s,at,3)).toBe(undefined);
  expect(g.players[0].hand).toHaveLength(0);
  g.turn.phase="end";
  expect(zuilunEnd(g,s,at)).toBe(false);
});

test("[msgs-17491-classic/sk-17626] 罪论 zero draw, minimum hand, up to three, private reordering and replay",()=>{
  const {g,s,at}=setup(),before=setup().g;
  const [a,b,c]=g.drawPile.slice(-3).reverse();
  expect(zuilunPrepare(g,s,at,0)?.branchId).toBe("prepare");
  g.turn.phase="end";
  g.turn.harm=1;
  expect(zuilunEnd(g,s,at)).toBe(true);
  expect(zuilunEnd(g,s,at)).toBe(false);
  expect(zuilunChoices(s,1)).toBe(undefined);
  expect(zuilunChoices(s,0)).toEqual({cards:[a,b,c],limit:3,penalty:false});
  expect(g.events.some(e=>e.type==="reveal")).toBe(false);
  expect("resolving" in perspective(g,1)).toBe(false);
  const saved=JSON.parse(JSON.stringify(s));
  expect(finishZuilun(g,saved,1,at,[b],[c,a],null)).toBe(undefined);
  expect(finishZuilun(g,saved,0,at-1,[b],[c,a],null)).toBe(undefined);
  expect(finishZuilun(g,saved,0,at,[b],[a,a],null)).toBe(undefined);
  expect(finishZuilun(g,saved,0,at,[b],[c,a],null)?.address.branchId).toBe("gain");
  expect(g.players[0].hand).toEqual([b]);
  expect(g.drawPile.slice(-2)).toEqual([a,c]);
  expect(finishZuilun(g,saved,0,at,[b],[c,a],null)).toBe(undefined);
  checkPiles(before,g);
  checkTransfers(before,g);
});

test("[msgs-17491-classic/sk-17626] 罪论 inclusive equality keeps up to score AND resolves two HP losses",()=>{
  const {g,s,at}=setup();
  zuilunPrepare(g,s,at,2);
  expect(g.players[0].hand).toHaveLength(2);
  g.turn.phase="end";
  zuilunEnd(g,s,at);
  const {cards,limit,penalty}=zuilunChoices(s,0)!;
  expect([limit,penalty]).toEqual([2,true]);
  expect(finishZuilun(g,s,0,at,cards,[],1)).toBe(undefined);
  expect(finishZuilun(g,s,0,at,[],cards,0)).toBe(undefined);
  const done=finishZuilun(g,s,0,at,cards.slice(0,2),cards.slice(2),1)!;
  expect(done.address.branchId).toBe("both");
  expect(g.players[0].hand).toHaveLength(4);
  const hp=g.players.map(p=>p.hp);
  for(const e of done.effects)if(e.kind==="loseHp")lose(g,e);
  expect(g.players.map(p=>p.hp)).toEqual([hp[0]-1,hp[1]-1,hp[2]]);
  expect(g.events.some(e=>e.type==="damage")).toBe(false);
});

test("[msgs-17491-classic/sk-17626] 罪论 fewer conditions than draws forbid gain and arbitrary reordering",()=>{
  const {g,s,at}=setup();
  zuilunPrepare(g,s,at,3);
  g.turn.threw=true;
  g.turn.phase="end";
  const order=g.drawPile.slice();
  zuilunEnd(g,s,at);
  const {cards,limit}=zuilunChoices(s,0)!;
  expect(limit).toBe(0);
  expect(finishZuilun(g,s,0,at,[],cards.slice().reverse(),1)).toBe(undefined);
  expect(finishZuilun(g,s,0,at,[],cards,1)?.address.branchId).toBe("penalty");
  expect(g.drawPile).toEqual(order);
});

test("[msgs-17491-classic/sk-17624] 父荫 failed comparison leaves charge available; first qualifying slash or duel only",()=>{
  const {g,s,at}=setup();
  const duel={actor:1,target:0,card:take(g,"决斗")};
  const slash={actor:2,target:0,card:take(g,"杀")};
  g.resolving.push(duel.card,slash.card);
  for(let i=0;i<3;i++)g.players[0].hand.push(take(g,"闪"));
  expect(fuyin(g,s,at,1,duel)).toBe(undefined);
  g.drawPile.push(g.players[0].hand.pop()!);
  expect(fuyin(g,s,at,1,duel)).toBe(undefined);
  expect(fuyin(g,s,at-1,2,slash)).toBe(undefined);
  expect(fuyin(g,s,at,2,{...slash,target:1})).toBe(undefined);
  expect(fuyin(g,s,at,2,{...slash,as:"万箭齐发"})).toBe(undefined);
  expect(fuyin(g,s,at,2,slash)?.skillId).toBe("sk-17624");
  expect(fuyin(g,JSON.parse(JSON.stringify(s)),at,3,duel)).toBe(undefined);
  expect(g.events.filter(e=>e.type==="immune")).toHaveLength(1);
  g.turn.number++;
  expect(fuyin(g,s,at,4,duel)?.branchId).toBe("ward");
});
