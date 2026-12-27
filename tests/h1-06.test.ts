import {expect,test} from "nsh/test";
import {h1Trials} from "../engine/abilities/h1-06.ts";
import {openGate,replayGate} from "../standard/h1-06.ts";
import {perspective} from "../engine/view.ts";

test("H1 06 seeded gate uses one owner through choice, dying, rescue pass, death and aftermath",()=>{
  for(const [i,row] of h1Trials.entries())for(const seed of [0,41,4294967295]){
    const c={...row,matchId:"first",seed},actor=i===0?1:0;
    const options=openGate(c)!.menuFor(actor)!.options;
    for(const choice of options){
      const gate=openGate(c)!,g=gate.game;
      expect(gate.menuFor(2)).toBe(undefined);
      expect(gate.menuFor(1-actor)).toBe(undefined);
      const menu=gate.menuFor(actor)!;
      const input={actor,cursor:0,skillId:menu.skillId,choice};
      const before=JSON.stringify(g);
      expect(gate.submit({...input,actor:2})).toBe(undefined);
      expect(gate.submit({...input,cursor:1})).toBe(undefined);
      expect(gate.submit({...input,skillId:row.skills[0][0]})).toBe(undefined);
      expect(gate.submit({...input,choice:i===0?null:0})).toBe(undefined);
      expect(JSON.stringify(g)).toBe(before);
      const r=gate.submit(input)!;
      expect(gate.submit(input)).toBe(undefined);
      expect(gate.menuFor(actor)).toBe(undefined);
      expect(r.binding.cursor).toBe(1);
      expect(g.stack.length).toBe(0);
      expect(g.players[0].life).toBe("dead");
      const at=g.events.findIndex(e=>e.type==="death" && e.actor===0);
      expect(at>0 && g.events[at-1].type==="dying").toBe(true);
      const death=g.events[at+1];
      expect(death.type==="skill" && death.name===row.skills[2][1]).toBe(true);
      const origins=g.events.flatMap(e=>"origin" in e?[e.origin]:[]);
      expect(origins.length).toBe(choice===null?1:2);
      expect(origins.at(-1)).toEqual({versionKey:row.versionKey,skillId:row.skills[2][0],sourceId:"printed",branchId:"base"});
      if(i===1){
        for(const seat of [1,2])expect(g.players[seat].hp).toBe(3-Number(choice===seat));
      }else expect(g.players[1].hand.length).toBe(0);
      const restored=replayGate(c,input,r.checkpoint,r.snapshot)!;
      expect(JSON.stringify(restored.game)).toBe(JSON.stringify(g));
      expect("h1Stage06" in perspective(g,2)).toBe(false);
      const mid=JSON.parse(r.checkpoint).state.game;
      expect(mid.players[0].life).toBe("alive");
      expect(mid.players[0].hp).toBe(i===0?4:5);
      expect(mid.events.some((e:{type:string})=>e.type==="death")).toBe(false);
      if(i===0 && typeof choice==="number"){
        expect(mid.players[0].hand.includes(choice)).toBe(true);
        expect(mid.events.some((e:{card?:number})=>e.card===choice)).toBe(false);
      }
      if(i!==0 && choice!==null)expect(mid.events.some((e:{type:string;nature?:string;actor:number})=>
        e.type==="damage" && e.actor===choice && e.nature===(i===1?"fire":"thunder"))).toBe(true);
    }
  }
});

test("H1 06 restore rejects substituted boss, wrong mode, altered hidden effects or trusted choice",()=>{
  const c={...h1Trials[1],seed:41,matchId:"first"};
  expect(openGate({...c,stage:2})).toBe(undefined);
  expect(openGate({...c,mode:"身份"})).toBe(undefined);
  const gate=openGate(c)!;
  const d={actor:0,skillId:"sk-16313",cursor:0,choice:1};
  const {checkpoint,snapshot}=gate.submit(d)!;
  for(const patch of [{matchId:"other"},{seed:1},h1Trials[2],{revision:36387}]){
    expect(replayGate({...c,...patch},d,checkpoint,snapshot)).toBe(undefined);
  }
  for(const choice of [2,null])expect(replayGate(c,{...d,choice},checkpoint,snapshot)).toBe(undefined);
  const x=JSON.parse(snapshot);
  x.state.game.drawPile.reverse();
  expect(replayGate(c,d,checkpoint,JSON.stringify(x))).toBe(undefined);
  expect(replayGate(c,d,snapshot,snapshot)).toBe(undefined);
});
