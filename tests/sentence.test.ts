import {expect,test} from "nsh/test";
import {bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {can,choose,equip,pass,play,respond,run,take} from "./position.ts";
import {legalActions} from "../engine/rules.ts";
import {certifyTrial} from "../engine/abilities/certify.ts";

test("[wushen] 武神 forces a normal strike, even from a fire slash or healing heart, and never spends quota",()=>{
  const g=bench(["关羽·神","张飞","关羽","刘备","马超","吕布"],[["酒"],[],[],["闪","闪"]]);
  const red=take(g,"火杀","♥");
  g.players[0].hp=4;
  g.players[0].hand.push(red,take(g,"桃","♥"),take(g,"杀","♠"));
  equip(g,0,"朱雀羽扇");
  expect(can(g,"桃")).toBe(false);
  expect(legalActions(g).some(a=>a.type==="play" && a.card===red && a.as!=="杀")).toBe(false);
  const first=play(play(g,"酒"),"杀",3);
  expect(first.players[3].hp).toBe(2);
  expect(first.players[3].hand).toHaveLength(2);
  expect(first.turn).toMatchObject({attacks:0,wine:false});
  expect(first.events.some(e=>e.type==="damage" && e.nature==="normal" && e.amount===2)).toBe(true);
  const paid=play(first,"火杀",1);
  expect(paid.turn.attacks).toBe(1);
  const next=play(paid,"杀",3);
  expect(next.turn.attacks).toBe(1);
  expect(next.players[3].hp).toBe(1);
});

test("[wushen] 武神 a heart cannot save the dying or evade but answers a challenge",()=>{
  const g=bench(["张飞","关羽·神","马超"],[["决斗","杀"]]);
  g.players[1].hand=[take(g,"闪","♥"),take(g,"桃","♥"),take(g,"桃","♦")];
  const hit=play(g,"杀",1);
  expect(hit.players[1].hp).toBe(4);
  const fought=respond(play(hit,"决斗",1),"杀");
  expect(fought.players[0].hp).toBe(3);
  const dying=fixture(fought,hurt(2,0,4));
  expect(legalActions(dying).filter(a=>a.type==="respond")).toHaveLength(1);
  const back=respond(dying,"桃");
  expect(back.players[1].hand).toEqual([g.players[1].hand[1]]);
});

test("[new_wuhun] 武魂 uses actual unabsorbed damage, ignores the unresolved final hit and forces the highest mark",()=>{
  const g=bench(["张飞","关羽·神","关羽","马超"]);
  g.players[1].shield=1;
  const q=fixture(g,hurt(1,0,3),hurt(1,2),hurt(1,3,4));
  expect(q.players.map(p=>p.nightmares??0)).toEqual([2,0,1,0]);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1});
  expect(legalActions(q)).toHaveLength(1);
  q.drawPile.push(take(q,"杀"));
  const next=pickSeat(q,0);
  expect(next.players[0]).toMatchObject({life:"dead",hp:0});
  expect(next.players[1].life).toBe("dead");
  expect(next.changes[0]).toEqual([{kind:8,amount:0}]);
  expect(next.events.some(e=>e.type==="dying" && e.actor===0)).toBe(false);
  expect(next.events.some(e=>e.type==="damage" && e.actor===0)).toBe(false);
  const action=legalActions(q)[0];
  expect(()=>certifyTrial(q,{...next,fate:{...next.fate!,target:2}},action)).toThrow();
  expect(()=>certifyTrial(q,{...next,verdictAt:0},action)).toThrow();
});

test("[new_wuhun] 武魂 tied creditors choose, 桃 and 桃园结义 spare, all other judgements bypass 不屈",()=>{
  for(const face of ["桃","桃园结义","杀"]){
    const g=bench(["张飞","关羽·神","周泰"]);
    const pending=fixture(g,hurt(1,0,2),hurt(1,2,2),hurt(1,null));
    expect(legalActions(pending)).toHaveLength(2);
    pending.drawPile.push(take(pending,face));
    const result=pickSeat(pending,2);
    expect(result.players[2].life).toBe(face==="杀"?"dead":"alive");
    expect(result.result).toBe(face==="杀"?0:null);
  }
});

test("[new_wuhun] 武魂 settles the final modified judgement through 鬼才, 天妒 pauses execution",()=>{
  const g=bench(["张飞","关羽·神","司马懿","郭嘉"],[[],[],["桃"]]);
  const pending=pass(fixture(g,hurt(1,3),hurt(1,null,4)));
  pending.drawPile.push(take(pending,"杀"));
  const judgement=pickSeat(pending,3);
  expect(judgement.fate?.stage).toBe("chosen");
  const saved=pickCard(judgement,g.players[2].hand[0]);
  expect(saved.fate?.stage).toBe("spared");
  expect(choose(saved).players[3].hand).toEqual(g.players[2].hand);
  const doomed=choose(judgement,1);
  expect(doomed.fate?.stage).toBe("doomed");
  const dead=choose(doomed);
  expect(dead.fate?.stage).toBe("dead");
  expect(dead.players[3].hand).toEqual([]);
  expect(dead.players[3].life).toBe("dead");
});

test("[new_wuhun] 武魂 with no marks cannot trigger and a two-seat double elimination is a draw",()=>{
  const g=bench(["张飞","关羽·神"]);
  expect(fixture(g,hurt(1,0,5)).result).toBe(0);
  const pending=fixture(g,hurt(1,0),hurt(1,0,4));
  pending.drawPile.push(take(pending,"闪"));
  const done=run(pending,a=>a.type==="choose","verdict");
  expect(done.result).toBe("draw");
  expect(done.winners).toEqual([]);
});
