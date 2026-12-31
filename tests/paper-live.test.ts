import { expect, open, test } from "nsh/test";
import { submit } from "../engine/match.ts";
import { legalActions } from "../engine/rules.ts";
import { perspective } from "../engine/view.ts";
import { pack } from "../standard/pack.ts";
import { draftBots, SAVE_KEY, serialize, startProductTable } from "../ui/session.ts";

test("the real five-player board binds paper layers to the public view",async()=>{
  const opening=startProductTable(1);
  const match=draftBots(submit(opening,legalActions(opening.state)[0]));
  const view=perspective(match.state,0);
  const app=await open("../App.tsx",{width:390,height:844,clock:{time:1},
    storage:{[SAVE_KEY]:serialize(match)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.waitFor("id:board");
  for(const player of view.players){
    const id="seat-"+player.seat+"-paper";
    for(const layer of ["paper","binding","name","faction","hp","role"])
      expect(app.shows("id:"+id+"-"+layer)).toBe(true);
    expect(app.accessibility("id:"+id+"-role")?.label)
      .toBe("身份 · "+(player.role??"未公开"));
    expect(app.shows("id:"+id+"-team")).toBe(false);
    const frame=app.layout("id:seat-"+player.seat)!;
    const seal=app.layout("id:"+id+"-role")!;
    expect(seal.hidden||seal.clipped).toBe(false);
    expect(seal.x>=frame.x && seal.y>=frame.y &&
      seal.x+seal.width<=frame.x+frame.width+1 && seal.y+seal.height<=frame.y+frame.height+1).toBe(true);
  }
  for(const n of view.hand){
    const card=view.scenario.cards[n],id="print-"+card.name+"-"+card.suit+card.rank;
    for(const layer of ["paper","art","rank","suit","title","family"])
      expect(app.shows("id:"+id+"-"+layer)).toBe(true);
  }
});

test("held and unregistered illustrations keep their own names without borrowing sample art",async()=>{
  const app=await open("./fixtures/live-paper.tsx",{width:960,height:280});
  await app.waitFor("id:known-paper-portrait");
  expect(app.shows("id:known-paper-portrait")).toBe(true);
  expect(app.shows("id:held-paper-portrait")).toBe(false);
  expect(app.shows("id:held-paper-portrait-label")).toBe(true);
  expect(app.texts().some(t=>t.replace(/\s/g,"")==="曹操")).toBe(true);
  expect(app.shows("id:missing-paper-portrait")).toBe(false);
  expect(app.shows("id:missing-paper-portrait-label")).toBe(true);
  expect(app.texts().some(t=>t.replace(/\s/g,"")==="未登记武将")).toBe(true);
  for(const id of ["known","held","missing"]){
    expect(app.shows("id:"+id+"-paper-hp")).toBe(true);
    expect(app.shows("id:"+id+"-paper-shield")).toBe(true);
    expect(app.accessibility("id:"+id+"-paper-role")?.label).toBe("身份 · 未公开");
  }
  const card=pack.find(c=>c.name==="杀")!,suffix="-"+card.suit+card.rank;
  expect(app.shows("id:print-杀"+suffix+"-art")).toBe(true);
  expect(app.shows("id:print-未登记牌"+suffix+"-art")).toBe(false);
  expect(app.shows("id:print-未登记牌"+suffix+"-title")).toBe(true);
  expect(app.texts().includes("未登记牌")).toBe(true);
});
