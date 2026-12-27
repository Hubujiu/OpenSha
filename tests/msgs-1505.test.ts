import { expect,test } from "nsh/test";
import { bench } from "./lab.ts";
import { take } from "./position.ts";
import { checkState } from "../engine/invariants.ts";
import { checkPiles,checkTransfers } from "../engine/ledger.ts";
import { processCard } from "../engine/movement.ts";
import { perspective } from "../engine/view.ts";
import { detach } from "../engine/zones.ts";
import type { EnvoyState } from "../engine/abilities/msgs-1505.ts";
import { chooseZongshi,envoyTargets,jianyong,permitsEnvoyUse,privateChoices,qiaoshuo,zongshi } from "../engine/abilities/msgs-1505.ts";

function setup(rankA=13,rankB=1){
  const g=bench(["刘备","马超","关羽"],[["杀","无中生有","乐不思蜀","八卦阵"]]);
  const s:EnvoyState={actor:0,versionKey:jianyong.versionKey};
  const rank=(seat:number,n:number)=>{
    const i=g.drawPile.findIndex(id=>g.scenario.cards[id].rank===n);
    if(i===-1)throw Error("Missing rank");
    const id=g.drawPile.splice(i,1)[0];
    g.players[seat].hand.push(id);
    return id;
  };
  const left=rank(0,rankA),right=rank(1,rankB);
  g.transfers=[];
  const top=g.drawPile.at(-1)!;
  const use=(index:number)=>({actor:0,target:1,card:g.players[0].hand[index]});
  const start=()=>qiaoshuo(g,s,5,g.revision,1,left,right);
  const choose=(id:number|null)=>chooseZongshi(g,s,0,g.revision,s.peek!.seq,id);
  return {g,s,left,right,top,start,choose,use};
}

test("msgs-1505-classic [sk-4802] 巧说 sealed cards, stale revision and wrong print have no effects",()=>{
  const {g,s,left,right}=setup();
  const before=perspective(g,2);
  expect(qiaoshuo(g,s,5,g.revision,1,left,null)).toBe(undefined);
  expect(qiaoshuo(g,s,5,g.revision,1,null,right)).toBe(undefined);
  expect(qiaoshuo(g,s,5,g.revision-1,1,left,right)).toBe(undefined);
  expect(qiaoshuo(g,s,5,g.revision,1,right,left)).toBe(undefined);
  expect(qiaoshuo(g,{...s,versionKey:"msgs-1505-other"},5,g.revision,1,left,right)).toBe(undefined);
  expect(perspective(g,2)).toEqual(before);
  expect(s.peek).toBe(undefined);
  checkState(g);
});

test("msgs-1505-classic [sk-4802] 巧说 first basic or trick only, amendment optional and bounded",()=>{
  for(const op of ["add","remove",null] as const){
    const {g,s,start,choose,use}=setup();
    expect(start()?.branchId).toBe("win");
    expect(choose(null)).toEqual({declined:true});
    const at=g.revision;
    expect(envoyTargets(g,s,5,at,use(3),[0],[],null)).toEqual([0]);
    expect(envoyTargets(g,s,5,at,use(2),[1],[],null)).toEqual([1]);
    expect(envoyTargets(g,s,5,at,use(0),[1],[],{op:"add",seat:2})).toBe(undefined);
    expect(envoyTargets(g,s,5,at,use(0),[1],[1],{op:"add",seat:1})).toBe(undefined);
    const result=envoyTargets(g,s,5,at,use(op==="remove"?1:0),op==="remove"?[1,2]:[1],
      [2],op?{op,seat:2}:null);
    expect(result).toEqual(op==="add"?[1,2]:[1]);
    expect(envoyTargets(g,s,5,at,use(0),[1],[2],{op:"add",seat:2})).toBe(undefined);
    checkState(g);
  }
});

test("msgs-1505-classic [sk-4802] 巧说 ties count as losses and bar ordinary and delayed tricks only in this phase",()=>{
  for(const rank of [1,8]){
    const {g,s,start,choose,use}=setup(rank,8);
    expect(start()?.branchId).toBe("loss");
    choose(null);
    expect(permitsEnvoyUse(g,s,5,use(0))).toBe(true);
    expect(permitsEnvoyUse(g,s,5,use(1))).toBe(false);
    expect(permitsEnvoyUse(g,s,5,use(2))).toBe(false);
    expect(permitsEnvoyUse(g,s,5,use(3))).toBe(true);
    expect(permitsEnvoyUse(g,s,6,use(1))).toBe(true);
    expect(permitsEnvoyUse(g,s,5,{...use(1),actor:1})).toBe(true);
    g.players[1].hand.push(take(g,"闪"));
    expect(qiaoshuo(g,s,5,g.revision,1,use(0).card,g.players[1].hand[0])).toBe(undefined);
    checkState(g);
  }
});

test("msgs-1505-classic [sk-4805] 纵适 private top, smaller comparison card, cancel and reload",()=>{
  for(const choice of ["deck","lower","cancel"]){
    const {g,s,left,right,top,start}=setup();
    const before=setup().g;
    start();
    const replay:EnvoyState=JSON.parse(JSON.stringify(s));
    const seq=replay.peek!.seq;
    expect(privateChoices(replay,1)).toBe(undefined);
    expect(privateChoices(replay,0)).toEqual({seq,comparison:[right],top});
    expect(g.events.filter(e=>e.type==="reveal"&&e.card===top)).toEqual([]);
    expect(chooseZongshi(g,replay,1,g.revision,seq,top)).toBe(undefined);
    expect(chooseZongshi(g,replay,0,g.revision-1,seq,top)).toBe(undefined);
    expect(chooseZongshi(g,replay,0,g.revision,seq,left)).toBe(undefined);
    const id=choice==="deck"?top:choice==="lower"?right:null;
    expect(chooseZongshi(g,replay,0,g.revision,seq,id)).toBeDefined();
    expect(chooseZongshi(g,replay,0,g.revision,seq,id)).toBe(undefined);
    expect(g.drawPile.at(-1)===top).toBe(choice!=="deck");
    expect(g.players[0].hand.includes(right)).toBe(choice==="lower");
    expect(g.players[0].hand.includes(top)).toBe(choice==="deck");
    checkPiles(before,g);
    checkTransfers(before,g);
    checkState(g);
  }
});

test("msgs-1505-classic [sk-4805] 纵适 on another player's comparison, both cards eligible on a tie",()=>{
  for(const index of [0,1]){
    const {g,s,left,right,top,choose}=setup(8,8);
    for(const [p,c] of [[0,left],[1,right]])processCard(g,c,detach(g,g.players[p],c));
    g.turn.phase="end";
    expect(zongshi(g,s,{actor:1,other:0,cards:[right,left],ranks:[8,8],seq:g.sequence})).toBe(true);
    expect(privateChoices(s,0)?.comparison).toEqual([right,left]);
    const picked=[right,left][index];
    expect(choose(picked)).toMatchObject({skillId:"sk-4805",branchId:"take"});
    expect(g.players[0].hand.includes(picked)).toBe(true);
    expect(g.drawPile.at(-1)).toBe(top);
  }
});
