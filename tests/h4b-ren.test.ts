import {expect,test} from "nsh/test";
import {newMatch,submit,trySubmit,encode,restore,restoreAsync,legalActions,perspective} from "../engine/index.ts";
import {yieldBetweenActions} from "./yield.ts";
import {renHero,renSkill} from "./h4b-ren-profile.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {identity} from "../standard/identity.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
import {renDecision} from "./h4b-ren-policy.ts";
const mode=pilotIdentity(5,renHero.versionKey);
async function offer(){
  for(let seed=0;seed<30;seed++){
    let m=newMatch(mode,seed);
    for(let i=0;i<500&&m.state.prompt;i++){
      if(m.state.prompt.kind==="pick"&&m.state.prompt.title==="据守 · 摸三张并翻面")return m;
      m=submit(m,renDecision(m.state));
      if(m.state.revision%16===0)await yieldBetweenActions();
    }
  }
  throw Error("No exact classic Cao Ren offer");
}
test("[sk-1991] actual identity pilot draft, cancellation, exact accepted draw/flip and public origin",async()=>{
  const m=await offer(),g=m.state,actor=g.turn.seat;
  expect(g.players[actor].general?.versionKey).toBe(renHero.versionKey);
  expect(g.players[actor].general?.name).toBe("曹仁");
  const other=perspective(g,(actor+1)%g.players.length);
  expect(other.prompt).toMatchObject({kind:"pick",title:"选择中",options:[]});
  expect(other.actions).toEqual([]);
  expect(encode(await restoreAsync(mode,encode(m)))).toBe(encode(m));
  const skipped=submit(m,renDecision(g,false));
  expect(skipped.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey===renHero.versionKey)).toEqual([]);
  const a=renDecision(g,true),done=submit(m,a);
  expect(done.state.players[actor].hand.length-g.players[actor].hand.length).toBe(3);
  expect(done.state.players[actor].faceDown).toBe(!g.players[actor].faceDown);
  const address={versionKey:renHero.versionKey,kind:"skill" as const,skillId:renSkill.id,sourceId:"printed",branchId:"base"};
  const events=publicVoiceEvents("h4b",perspective(done.state,(actor+1)%g.players.length).events.filter(e=>e.seq>g.sequence));
  expect(events.filter(e=>e.address).map(e=>e.address)).toEqual([address]);
  const q=heroVoiceQueue([]);
  q.reset("h4b");q.observe(events);expect(q.take()).toBe(undefined);
  expect(trySubmit(done,a).accepted).toBe(false);
  expect(encode(await restoreAsync(mode,encode(done)))).toBe(encode(done));
});
test("Cao Ren identity pilot rejects wrong edition, old generic name, wrong mode and edited skill",()=>{
  for(const key of ["曹仁","msgs-1993-classic","msgs-1990-guozhan"])
    expect(()=>pilotIdentity(5,key)).toThrow();
  expect(()=>pilotIdentity(4,renHero.versionKey)).toThrow();
  expect(()=>pilotIdentity(5,renHero.versionKey,"{}")).toThrow();
  expect(()=>newMatch({...mode,identity:{...mode.identity!,generals:[...mode.identity!.generals.slice(0,-1),{...mode.identity!.generals.at(-1)!,skills:["据守"]}]}},0)).toThrow();
  expect(()=>restore(identity(5),encode(newMatch(mode,0)))).toThrow();
});
