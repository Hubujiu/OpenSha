import {expect,test} from "nsh/test";
import {setup,take} from "./position.ts";
import {emit} from "../engine/zones.ts";
import {dong,scheme,escort,grantVeils,takeVeils,giveVeils,veilExempt,strategy,noteTrick,invite,escortStart} from "../engine/abilities/msgs-14304.ts";

function fixture(){
  const g=setup([["杀"],["桃"],["闪"]]);
  const hero={name:"势董昭",versionKey:dong,hp:3,gender:"男",faction:"魏",skills:[scheme,escort]} as const;
  g.players[0].general=hero;
  return g;
}
test("[sk-14287] no minting on standard deck; expanded fixture grants both named cards, hidden ordered exchange",()=>{
  const g=fixture(),n=g.scenario.cards.length;
  g.turn.phase="prepare";
  expect(grantVeils(g,0)).toBe(false);
  const cards=(["♥","♦"] as const).map(suit=>({name:"瞒天过海",family:"锦囊" as const,rank:5,suit,effect:{kind:"program" as const,aim:"other" as const}}));
  g.scenario={...g.scenario,cards:[...g.scenario.cards,...cards]};
  g.drawPile.push(n,n+1);
  expect(grantVeils(g,0)).toBe(true);
  expect(grantVeils(g,0)).toBe(false);
  expect(veilExempt(g,n)).toBe(true);
  g.turn.phase="play";
  const one=g.players[1].hand[0],two=g.players[2].hand[0];
  expect(takeVeils(g,0,g.sequence,n,[{target:1,id:one}])).toBe(false);
  expect(takeVeils(g,0,g.sequence,n,[{target:2,id:null},{target:1,id:null}])).toBe(true);
  expect(g.events.filter(e=>e.type==="take" && e.card!==null)).toHaveLength(0);
  const copy:typeof g=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(giveVeils(h,0,h.sequence,[one,one])).toBe(false);
    expect(giveVeils(h,0,h.sequence,[two,one])).toBe(true);
    expect(h.players[1].hand).toEqual([two]);
    expect(h.players[2].hand).toEqual([one]);
    expect(h.discardPile).toContain(n);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[sk-14287] once per damage event; named searches preserve pile order without revealing skipped IDs",()=>{
  for(const choice of [0,1,4,7]){
    const g=fixture(),id=take(g,"过河拆桥");
    g.discardPile.push(id);
    const prior=g.drawPile.slice();
    emit(g,{type:"damage",actor:0,amount:2,nature:"normal",source:2});
    const e=g.events.at(-1)!;
    expect(strategy(g,0,{...e,seq:-1},choice)).toBe(false);
    expect(strategy(g,0,e,choice)).toBe(true);
    expect(strategy(g,0,e,choice)).toBe(false);
    expect(g.events.some(v=>v.type==="reveal")).toBe(false);
    if(choice===7)expect(g.sequence).toBe(e.seq);
    else if(choice===0)expect(g.stack.at(-1)).toMatchObject({kind:"draw",count:2});
    else{
      const gained=g.players[0].hand.at(-1)!;
      expect(g.scenario.cards[gained].name).toBe("过河拆桥");
      expect(g.drawPile).toEqual(prior.filter(i=>i!==gained));
      expect(gained===id).toBe(choice===4);
    }
  }
});
test("[sk-14290] same name required, stale and foreign cost refused, next extra turn draws exactly two",()=>{
  const g=fixture(),card=take(g,"决斗"),pay=g.players[0].hand[0];
  g.stack.push({kind:"next",after:0});
  noteTrick(g,{actor:0,target:1,card});
  noteTrick(g,{actor:0,target:1,card:take(g,"过河拆桥")});
  expect(invite(g,0,g.sequence,pay,1)).toBe(false);
  noteTrick(g,{actor:0,target:2,card:take(g,"决斗")});
  expect(invite(g,0,-1,pay,1)).toBe(false);
  expect(invite(g,0,g.sequence,g.players[2].hand[0],1)).toBe(false);
  expect(invite(g,0,g.sequence,pay,1)).toBe(true);
  expect(g.stack.some(e=>e.kind==="extraTurn" && e.target===1)).toBe(true);
  expect(escortStart(g)).toBe(false);
  g.turn.seat=1;g.turn.extra=true;
  const copy:typeof g=JSON.parse(JSON.stringify(g));
  for(const h of [g,copy]){
    expect(escortStart(h)).toBe(true);
    expect(h.players[1].hand).toHaveLength(3);
    expect(escortStart(h)).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
