import {expect,test} from "nsh/test";
import {activate,bench,fixture,hurt,pickCard,pickSeat} from "./lab.ts";
import {choose,end,equip,pass,play,respond,take} from "./position.ts";
import {has,item} from "../engine/rules.ts";
import {publicSkills} from "../engine/abilities/loadout.ts";
import type {Game} from "../engine/model.ts";

const strategist="司马懿·神",commander="张辽·神";
function options(g:Game) {
  if(g.prompt?.kind!=="pick")throw Error("Missing menu: "+JSON.stringify(g.prompt));
  return g.prompt.options;
}
const decline=(g:Game)=>choose(g,options(g).length-1);
const seize=(g:Game,name:string)=>choose(g,options(g).findIndex(o=>o.label===name+" · 废除武器"));

test("[drlt_duorui] 夺锐 borrows the sole 急援 subscription and [jilue_wansha] 完杀 mutes the loan only during dying",()=>{
  const g=bench([commander,strategist,"伊籍","张飞"],[[],[],[],["桃"]]);
  g.players[1].endurance=4;
  g.players[3].hp=1;
  g.drawPile.push(take(g,"杀"),take(g,"闪"));
  const loan=seize(fixture(g,hurt(2,0)),"急援");
  const ready=end(loan);
  expect(ready.turn.seat).toBe(1);
  const ordinary=fixture(ready,hurt(3,1));
  expect(ordinary.prompt).toMatchObject({actor:0,title:"急援"});
  expect(decline(ordinary).prompt).toMatchObject({actor:3,kind:"rescue"});
  const armed=choose(activate(ready,"极略 · 完杀"));
  const dying=fixture(armed,hurt(3,1));
  expect(dying.prompt).toMatchObject({actor:3,kind:"rescue"});
  expect(publicSkills(dying.players[0])).not.toContain("急援");
  expect(publicSkills(dying.players[0])).toContain("止啼");
  expect(has(dying.players[2],"急援")).toBe(false);
  const saved=respond(dying,"桃");
  expect(has(saved.players[0],"急援")).toBe(true);
  expect(has(saved.players[2],"急援")).toBe(false);
  const defeated=pass(dying);
  const bonus=choose(end(defeated));
  expect(bonus.turn).toMatchObject({seat:1,extra:true});
  expect(has(bonus.players[1],"完杀")).toBe(false);
  expect(has(bonus.players[0],"急援")).toBe(true);
});

test("[ol_wuqian] 无前 doubles duel responses, death restores armor before [lianpo] 连破 chooses an extra turn",()=>{
  const g=bench(["吕布·神",strategist,"张飞"],[["决斗"],["杀","杀"]]);
  equip(g,1,"白银狮子");
  g.players[0].rage=3;g.players[0].hp=1;
  const breach=pickSeat(activate(g,"无前"),1);
  expect(item(breach,breach.players[1],"armor")).toBe(undefined);
  const duel=choose(play(breach,"决斗",1));
  expect(duel.prompt).toMatchObject({kind:"duel",actor:1,needed:2});
  const q=respond(respond(duel,"杀"),"杀");
  expect(q.prompt).toMatchObject({actor:1,title:"连破"});
  expect(q.players[0].life).toBe("dead");
  expect(q.players[0].breaches).toBe(undefined);
  expect(item(q,q.players[1],"armor")).toBe("白银狮子");
  expect(choose(q).turn).toMatchObject({seat:1,extra:true,anchor:0});
  expect(decline(q).turn).toMatchObject({seat:1,extra:false,anchor:1});
});

test("[nzry_dinghuo] 绽火 removes armor first and settles [renjie] 忍戒 and [jilue_fangzhu] 放逐 before spreading",()=>{
  const g=bench(["张飞","陆逊·神",strategist,"吕布·神"]);
  const p=g.players[2];
  p.maxHp=3;p.hp=1;p.spent=["拜印"];p.linked=true;
  g.players[3].linked=true;g.players[1].strategy=1;
  equip(g,2,"白银狮子");
  const line=pickSeat(activate(decline(end(g)),"绽火"),2);
  expect(line.players[2].hp).toBe(2);
  const q=pickSeat(line,2);
  expect(q.prompt).toMatchObject({actor:2,title:"极略 · 放逐"});
  expect(q.players[2]).toMatchObject({hp:1,endurance:1});
  expect(q.players[3].rage).toBe(2);
  const done=pickSeat(q,1);
  expect(done.players[2].endurance).toBe(0);
  expect(done.players[1]).toMatchObject({strategy:2,faceDown:true});
  expect(done.players[3]).toMatchObject({hp:4,rage:3});
});

test("[drlt_xiongluan] 雄乱 denies a stolen [guicai] 鬼才 hand response and leaves [jilue_guicai] 极略 equipment legal",()=>{
  const g=bench([commander,"张绣","司马懿",strategist],[["闪"],["杀"],["杀"],["杀"]]);
  g.players[3].maxHp=g.players[3].hp=3;g.players[3].spent=["拜印"];g.players[3].endurance=1;
  equip(g,3,"青釭剑");
  equip(g,0,"八卦阵");
  const loan=seize(decline(fixture(g,hurt(2,0))),"鬼才");
  const turn=end(loan);
  const locked=pickSeat(activate(turn,"雄乱"),0);
  const q=choose(play(locked,"杀",0));
  expect(q.prompt).toMatchObject({actor:3,kind:"pick"});
  const resolved=decline(q);
  expect(resolved.players[0].hand).toEqual(g.players[0].hand);
  expect(resolved.prompt?.kind).toBe("play");
  const other=pickSeat(activate(turn,"雄乱"),3);
  const menu=choose(play(other,"杀",0));
  expect(options(menu).map(o=>o.card)).toEqual([g.players[3].equipment.weapon,undefined]);
  const changed=pickCard(menu,g.players[3].equipment.weapon!);
  expect(changed.players[3].endurance).toBe(0);
  expect(changed.prompt?.actor).toBe(0);
});

test("[drlt_xiongluan] 雄乱 preserves [guidao] 鬼道 black equipment and restores black hand cards next turn",()=>{
  const g=bench(["张绣","张角","张飞"],[[],["杀"]]);
  equip(g,1,"青釭剑");
  const locked=pickSeat(activate(g,"雄乱"),1);
  const judge=(g:Game)=>fixture(g,{kind:"judgeStart",judge:{actor:0,reason:"暴虐"}});
  const gear=g.players[1].equipment.weapon!;
  expect(options(judge(locked)).map(o=>o.card)).toEqual([gear,undefined]);
  const next=end(locked);
  expect(options(judge(next)).map(o=>o.card)).toContain(g.players[1].hand[0]);
});

test("[jilue_wansha] 完杀 suppresses stolen [guicai] 鬼才 and native [tiandu] 天妒 through [new_wuhun] 武魂 judgement",()=>{
  const g=bench([commander,strategist,"司马懿","关羽·神","郭嘉"],[["闪"],[],["杀"]]);
  g.players[1].endurance=4;
  const peach=take(g,"桃");
  g.drawPile.push(take(g,"闪"),take(g,"杀"),peach);
  const marked=fixture(g,hurt(3,4));
  const loan=seize(decline(fixture(marked,hurt(2,0))),"鬼才");
  const armed=choose(activate(end(loan),"极略 · 完杀"));
  const victim=fixture(armed,hurt(3,1,4));
  const q=pickSeat(pass(victim),4);
  expect(q.prompt).toMatchObject({kind:"pick",actor:1});
  expect(q.fate?.stage).toBe("chosen");
  expect(has(q.players[0],"鬼才")).toBe(false);
  expect(has(q.players[4],"天妒")).toBe(false);
  const done=pickCard(q,peach);
  expect(done.fate?.stage).toBe("spared");
  expect(done.players[1].endurance).toBe(2);
  expect(done.prompt?.kind).toBe("play");
  expect(done.discardPile).toContain(peach);
  expect(has(done.players[0],"鬼才")).toBe(true);
  expect(has(done.players[4],"天妒")).toBe(true);
  expect(end(done).prompt).toMatchObject({title:"连破",actor:1});
});
