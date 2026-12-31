import {replayUntil} from "./replay-until.ts";
import {test,expect} from "nsh/test";
import {submit,trySubmit,restore,encode,perspective} from "../engine/index.ts";
import {brothersAt,brothersDecision,brothers,brothersMode} from "./yizan-pilot.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {loadAsync} from "../standard/archive-session.ts";

test("[sk-2469] 翊赞 · public skill without exposing private choices or charging invalid commands",()=>{
  const m=brothersAt(1,5),a=brothersDecision(m.state),saved=encode(m);
  expect(()=>pilotIdentity(4,brothers)).toThrow();
  expect(()=>pilotIdentity(5,brothers,"{}")).toThrow();
  expect(m.state.players[0].general?.versionKey).toBe(brothers);
  expect(perspective(m.state,1).actions).toEqual([]);
  if(a.type!=="play" || !a.materials)throw Error("Missing payment");
  for(const bad of [{...a,via:undefined},{...a,materials:[a.card,a.card]},{...a,actor:1},{...a,at:4}]){
    expect(trySubmit(m,bad).accepted).toBe(false);
    expect(encode(m)).toBe(saved);
  }
  const t=submit(m,a);
  expect(t.state.paymentTracks).toEqual([{owner:0,program:1400003,uses:1,discount:0}]);
  const view=perspective(t.state,1);
  expect("h108c" in view).toBe(false);
  expect("conversion" in view).toBe(false);
  expect("paymentTracks" in view).toBe(false);
  expect(view.events.some(e=>e.type==="skill" && e.origin?.skillId==="sk-2469")).toBe(true);
  const forged=JSON.parse(encode(t));
  forged.moves[5][2]=2;
  expect(()=>restore(brothersMode,JSON.stringify(forged))).toThrow();
});

test("[sk-2470] 龙渊 · third payment waits until preparation, single material after cold restore",async()=>{
  const charged=brothersAt(1,38);
  expect(charged.state.paymentTracks).toEqual([{owner:0,program:1400003,uses:3,discount:0}]);
  const preparation=await replayUntil(charged,70,brothersDecision);
  const awake=await loadAsync(encode(preparation));
  expect(awake.state.paymentTracks).toEqual([{owner:0,program:1400003,uses:3,discount:1400004}]);
  const a=brothersDecision(awake.state);
  if(a.type!=="play" || !a.via)throw Error("No awakened action");
  expect(a.materials).toEqual([a.card]);
  expect(trySubmit(awake,{...a,materials:[a.card,awake.state.players[0].hand[1]]}).accepted).toBe(false);
  expect(submit(awake,a).state.paymentTracks).toEqual([{owner:0,program:1400003,uses:4,discount:1400004}]);
});
