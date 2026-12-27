import { expect,test } from "nsh/test";
import { channel } from "../ui/audio-bank.ts";
import type { Sample } from "../ui/audio-bank.ts";

function mock(n:number) {
  const played:string[]=[],released:string[]=[],started:string[]=[];
  const ready:((value:Sample)=>void)[]=[];
  const bank=channel(n,name=>new Promise<Sample>(give=>{
    started.push(name);
    ready.push(give);
  }));
  async function complete(i:number){
    const name=started[i];
    ready[i]({play:()=>played.push(name),dispose:()=>released.push(name),stop:()=>{}});
    for(let j=0;j<12;j++)await Promise.resolve();
  }
  return {played,released,started,complete,bank,play:(name:string)=>bank.play(name,1,.5)};
}

test("a saturated audio bank coalesces pending work and retains the latest request",async()=>{
  const m=mock(2);
  for(const src of ["a","b","c","d","e"])m.play(src);
  expect(m.started).toEqual(["a","b"]);
  await m.complete(1);
  expect(m.started).toEqual(["a","b","e"]);
  await m.complete(2);
  await m.complete(0);
  expect(m.played).toEqual(["e"]);
  expect(m.released).toEqual(["b"]);
  m.bank.release();
  expect(m.released.sort()).toEqual(["a","b","e"]);
});

test("mute invalidates a queued voice and late completion cannot dispose a new request",async()=>{
  const m=mock(1);
  m.play("a");
  m.play("b");
  m.bank.release();
  m.play("a");
  m.play("a");
  await m.complete(0);
  expect(m.released).toEqual(["a"]);
  expect(m.started).toEqual(["a","a"]);
  expect(m.played).toEqual([]);
  await m.complete(1);
  expect(m.played).toEqual(["a"]);
  m.play("a");
  expect(m.played).toEqual(["a","a"]);
  m.bank.release();
  expect(m.released).toEqual(["a","a"]);
});

test("stopping without disposing preserves the cache and still cancels the latest pending clip",async()=>{
  const m=mock(1);
  m.play("a");m.play("b");
  m.bank.stop();
  await m.complete(0);
  expect(m.started).toEqual(["a"]);
  expect(m.played).toHaveLength(0);
  m.play("a");
  expect(m.played).toEqual(["a"]);
  m.bank.release();
});
