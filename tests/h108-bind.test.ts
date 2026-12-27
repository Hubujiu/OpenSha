import {test,expect} from "nsh/test";
import {exactSeat,trialGeneral,versions} from "../engine/abilities/h108.ts";
import {laboratory} from "../standard/lab.ts";
import {createGame} from "../engine/index.ts";
for(const {versionKey} of versions)test(versionKey+" · reject empty, foreign, derived or partial loadouts",()=>{
  const g=createGame(laboratory(["张飞","黄盖","赵云","吕布"]),44);
  const h=trialGeneral(versionKey);
  g.players[0].general=h;
  expect(exactSeat(g,0,versionKey)).toBe(true);
  for(const skills of [[],h.skills.slice(1),[...h.skills,versionKey+"/sk-3007"],["msgs-0-classic/sk-1"],[h.name]]){
    g.players[0].general={...h,skills};
    expect(exactSeat(g,0,versionKey)).toBe(false);
  }
});
