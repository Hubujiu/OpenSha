import {expect,open,test} from "nsh/test";
import {studioRecords} from "../art/studio-records.ts";
import {b01Records} from "../art/b01-records.ts";
import {MEDIA_KEY} from "../ui/media.ts";

for(const [width,height] of [[1280,720],[844,390],[390,844]]){
  test("the separate review surface shows all Studio selections at "+width,async()=>{
    const app=await open("./Studio.tsx",{width,height,clock:{time:1},storage:{[MEDIA_KEY]:"0000"}});
    await app.press("启动游戏");
    await app.waitFor("id:gallery-open");
    await app.press("id:gallery-open");
    await app.press("id:tab-3");
    await app.waitFor("id:studio-gallery");
    expect(app.shows("id:studio-preview")).toBe(true);
    expect(app.texts()).toContain("甄姬");
    expect(app.texts()).toContain("评审稿 · 使用权限待核");
    await app.press("id:studio-background");
    await app.press("id:studio-card-size");
    expect(app.texts()).toContain("卡位 112×160");
    const portraits=[...studioRecords,...b01Records];
    for(let i=1;i<portraits.length;i++){
      await app.press("id:studio-next");
      expect(app.texts()).toContain(portraits[i].name);
      expect(app.texts()).toContain((i+1)+" / "+portraits.length);
      expect(app.shows("id:studio-preview")).toBe(true);
      if(i>=studioRecords.length){
        expect(app.texts()).toContain("原创候审稿 · CC BY 4.0");
        await app.press("id:studio-layer");
        expect(app.texts()).toContain("人物层");
        await app.press("id:studio-layer");
        expect(app.texts()).toContain("纸底层");
      }
    }
    await app.press("id:studio-prev");
    expect(app.texts()).toContain("神司马懿");
    await app.press("id:studio-exit");
    expect(app.shows("id:gallery")).toBe(true);
    await app.press("id:gallery-exit");
    expect(app.shows("id:new")).toBe(true);
  });
}
