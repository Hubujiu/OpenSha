import {productCards} from "../standard/product-table.ts";
import { expect, open, test } from "nsh/test";
import type { App } from "nsh/test";
import { voices } from "../art/score.ts";
import { faces, smallFaces, portraits, smallPortraits, portraitTabs, voices as releasedVoices } from "../art/released.ts";
import { portraits as archive, smallPortraits as thumbnails } from "../art/assets.ts";
import { productHeroes } from "../standard/product-heroes.ts";
import { pack } from "../standard/pack.ts";
import { cardCue, moveCue } from "../ui/feedback.ts";
import { MEDIA_KEY } from "../ui/media.ts";
import { perspective } from "../engine/view.ts";
import { hero, play, run, setup } from "./position.ts";

const game = "../App.tsx";
const opts = {width:1140,height:760,clock:{time:1}};
const plays=(app:App,command:string,part:string)=>app.audio().filter(c=>c.command===command && c.src.includes(part));

test("162 physical cards, 45 faces, conversions and recasts use public cues",()=>{
  const names=new Set<string>(),equipment=new Set<string>(),tones=new Map<string,string>();
  for(const card of pack){
    const cue=cardCue(card);
    expect(cue.call).toBe(card.name);
    expect(cue.sound==="place").toBe(false);
    const key=cue.sound+"/"+cue.speed;
    expect(tones.get(key)??card.name).toBe(card.name);
    expect(cue.speed>=.5 && cue.speed<=2).toBe(true);
    tones.set(key,card.name);
    names.add(card.name);
    if(card.effect.kind==="equipment")equipment.add(card.name);
  }
  expect(pack.length).toBe(162);
  expect(names.size).toBe(45);
  expect(tones.size).toBe(45);
  expect([...equipment].sort()).toEqual(Object.keys(voices).sort());
  const a=setup([["桃"]]);hero(a,0,"关羽");
  const red=play(a,"杀",1);
  expect(moveCue(perspective(red,1),a.sequence)).toMatchObject({call:"杀",sound:"blade"});
  const b=setup([["铁索连环"]]);
  const next=run(b,x=>x.type==="recast","recast");
  expect(moveCue(perspective(next,1),b.sequence)).toMatchObject({call:"重铸",sound:"forge"});
  expect(moveCue(perspective(next,1),next.sequence)).toBe(undefined);
});

test("the public media bank excludes held portraits and preserves the original title atlas indices",()=>{
  const names=productHeroes.map(h=>h.general.name).sort();
  for(const media of [portraits,smallPortraits,portraitTabs])expect(Object.keys(media).sort()).toEqual(names);
  for(const name of names){
    expect(archive[name]).toBe(portraits[name]);
    expect(thumbnails[name]).toBe(smallPortraits[name]);
    expect(portraitTabs[name]).toBe(Object.keys(archive).indexOf(name));
  }
  const printing=[...new Set(productCards.map(card=>card.name))].sort();
  for(const bank of [faces,smallFaces])expect(Object.keys(bank).sort()).toEqual(printing);
  const gear=[...new Set(productCards.filter(c=>c.effect.kind==="equipment").map(c=>c.name))].sort();
  expect(Object.keys(releasedVoices).sort()).toEqual(gear);
  for(const name of gear)expect(releasedVoices[name]).toBe(voices[name]);
});

test("a legacy muted device never opens a stream on launch or foreground",async()=>{
  const app=await open(game,{...opts,storage:{[MEDIA_KEY]:"01"}});
  await app.setLifecycle("background");
  await app.setLifecycle("active");
  expect(app.audio().length).toBe(0);
  await app.press("id:title-mute");
  await app.waitUntil(()=>app.storage()[MEDIA_KEY]==="1111");
  expect(plays(app,"resume","river")).toHaveLength(1);
  await app.press("id:title-music");
  expect(plays(app,"close","river")).toHaveLength(1);
  await app.waitUntil(()=>app.storage()[MEDIA_KEY]==="1101");
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.press("id:general-0");
  await app.waitFor("id:board");
  expect(plays(app,"open","march")).toHaveLength(0);
  expect(plays(app,"play","wav").length>0).toBe(true);
});

test("one music stream survives view updates and stops when inactive",async()=>{
  const app=await open(game,opts);
  await app.waitUntil(()=>plays(app,"resume","river").length>0);
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.press("id:general-0");
  await app.waitFor("id:board");
  expect(plays(app,"close","river")).toHaveLength(1);
  expect(plays(app,"open","march")).toHaveLength(1);
  await app.press("id:menu");
  await app.press("id:motion");
  await app.press("id:voice");
  expect(plays(app,"open","march")).toHaveLength(1);
  await app.waitUntil(()=>app.storage()[MEDIA_KEY]==="1010");
  await app.setLifecycle("inactive");
  expect(plays(app,"close","march")).toHaveLength(1);
  await app.setLifecycle("background");
  await app.setLifecycle("active");
  expect(plays(app,"resume","march")).toHaveLength(2);
  await app.press("id:exit");
  expect(plays(app,"close","march")).toHaveLength(2);
  expect(plays(app,"resume","river")).toHaveLength(2);
});

test("gallery audition routes all released equipment voices and evicts old clips",async()=>{
  const app=await open("./AudioGallery.tsx",opts);
  const counts=()=>app.texts().find(t=>/^\d+( \/ \d+){5}$/.test(t))!.split(" / ").map(Number);
  const faces=new Set(productCards.map(c=>c.name));
  const names=Object.keys(voices).filter(name=>faces.has(name));
  expect(faces.size).toBe(44);
  expect(Object.keys(voices).filter(name=>!faces.has(name))).toEqual(["银月枪"]);
  for(let i=0;i<faces.size;i++){
    if(i && i%12===0)await app.press("id:next-page");
    await app.press("id:tile-"+i);
  }
  const [n,unique,live,peak]=counts();
  expect(unique).toBe(names.length);
  expect(live<=14 && peak<=16).toBe(true);
  await app.press("id:voice");
  await app.press("id:replay");
  expect(counts()[0]).toBe(n);
  expect(counts()[5]).toBe(0);
  await app.press("id:mute");
  const played=counts()[4];
  await app.press("id:replay");
  expect(counts()[4]).toBe(played);
  expect(counts()[2]).toBe(0);
});
