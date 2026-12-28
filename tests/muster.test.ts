import { expect, open, test } from "nsh/test";
import { perspective } from "../engine/view.ts";
import { generals } from "../standard/identity.ts";
import { layouts, load, localDecision, nominatedTable, SAVE_KEY, serialize } from "../ui/session.ts";
import { MEDIA_KEY } from "../ui/media.ts";

const game="../App.tsx";
const silent={ [MEDIA_KEY]:"0000" };

test("a nomination deploys as primary and replays in every lobby mode",()=>{
  for(const [i,mode] of layouts.entries()){
    const wanted=generals[i%generals.length];
    let m=nominatedTable(i,437+i,mode.contest==="auction"?2:0,wanted);
    for(let step=0;step<7 && m.state.draft;step++){
      const v=perspective(m.state,0);
      if(v.contest?.bidding)expect(v.contest.recruits.some(h=>h.name===wanted.name)).toBe(true);
      else expect(v.players[0].general?.name).toBe(wanted.name);
      const result=localDecision(m,v.actions[0],wanted);
      expect(result.accepted).toBe(true);
      m=result.match;
    }
    expect(m.state.draft).toBe(null);
    expect(load(serialize(m)).state.players[0].general?.name).toBe(wanted.name);
  }
});

test("multi-character search combines with faction and applies to only one new game",async()=>{
  const app=await open(game,{width:390,height:844,storage:silent,clock:{time:1}});
  await app.press("id:title-muster");
  await app.press("id:faction-神");
  expect(app.texts().includes("当前标准将池暂无可用神将")).toBe(true);
  await app.press("id:faction-蜀");
  await app.type("id:muster-search","诸葛亮");
  expect(app.value("id:muster-search")).toBe("诸葛亮");
  expect(app.shows("id:nominate-刘备")).toBe(false);
  await app.press("id:nominate-诸葛亮");
  await app.press("id:muster-confirm");
  await app.press("启动游戏");
  await app.press("id:new");
  await app.waitFor("id:board");
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  expect(load(app.storage()[SAVE_KEY]).state.players[0].general!.name).toBe("诸葛亮");
  await app.press(app.shows("id:prompt-menu")?"id:prompt-menu":"id:menu");
  await app.press("id:exit");
  await app.press("id:new");
  await app.press("id:replace");
  await app.waitFor("id:general-0");
});

test("a reserved primary survives cancelled selection and can be cleared",async()=>{
  const app=await open(game,{width:844,height:390,storage:silent,clock:{time:1}});
  await app.press("启动游戏");
  await app.press("id:lobby-muster");
  await app.type("id:muster-search","龙胆");
  await app.press("id:nominate-赵云");
  await app.press("id:muster-confirm");
  await app.press("id:group-5");
  await app.press("id:mode-31");
  await app.press("id:new");
  expect(app.texts().some(t=>t.includes("已选 赵云"))).toBe(true);
  await app.press("id:draft-back");
  await app.press("id:lobby-muster");
  await app.press("id:muster-clear");
  await app.press("id:new");
  expect(app.texts().some(t=>t.includes("已选 赵云"))).toBe(false);
});

test("candidates stay in one row and skills are disclosed on hover and long press",async()=>{
  const app=await open(game,{platform:"windows",width:1280,height:720,storage:silent,clock:{time:1}});
  await app.press("启动游戏");
  await app.press("id:group-1");
  await app.press("id:mode-9");
  await app.press("id:new");
  expect(app.shows("id:skill-preview")).toBe(false);
  await app.hover("id:general-2");
  expect(app.shows("id:skill-preview")).toBe(true);
  await app.hover("id:draft-back");
  expect(app.shows("id:skill-preview")).toBe(false);
  await app.setViewport(320,568);
  expect(app.layout("id:general-0")!.y).toBe(app.layout("id:general-5")!.y);
  await app.longPress("id:general-4");
  expect(app.shows("id:skill-preview")).toBe(true);
  expect(app.shows("id:board")).toBe(false);
});
