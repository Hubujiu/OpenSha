import {test} from "nsh/test";
import {heroVoiceQueue,voiceCatalog} from "../ui/hero-voice.ts";
import type {VoiceAddress,VoiceAsset,VoiceEvent} from "../ui/hero-voice.ts";
const skill = (props: Partial<VoiceAddress> = {}): VoiceAddress =>
  ({kind:"skill",versionKey:"msgs-1-classic",sourceId:"printed",skillId:"sk-2",branchId:"base",...props} as VoiceAddress);
const asset = (address=skill(), take=1, approved=true): VoiceAsset =>
  ({address,take,approved,audio:"/fixture/"+take+".wav",subtitle:"fixture "+take});
const event = (seq=1, options: Partial<VoiceEvent> = {}): VoiceEvent =>
  ({seq,matchId:"match-1",committed:true,visibility:"public",address:skill(),...options});
function eq(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error("Expected "+String(expected)+", got "+String(actual));
}
function throws(fn: ()=>unknown) {
  let rejected=false;
  try {fn()} catch {rejected=true}
  eq(rejected,true);
}
test("hero voices match exact public version, source, skill and branch",()=>{
  const resolve=voiceCatalog([asset(skill(),2),asset(skill(),1),asset(skill(),3,false)]);
  eq(resolve(event())?.take,1);
  for(const a of [skill({versionKey:"msgs-1-guozhan"}),skill({sourceId:"granted"}),
    skill({skillId:"sk-3"}),skill({branchId:"alt"}),skill({kind:"death"})])
    eq(resolve(event(1,{address:a})),undefined);
  eq(resolve(event(1,{address:undefined})),undefined);
  eq(resolve(event(1,{visibility:"private"})),undefined);
  eq(resolve(event(1,{committed:false})),undefined);
  eq(resolve(event(0)),undefined);
  eq(resolve(event(1,{matchId:""})),undefined);
  eq(voiceCatalog([asset(skill(),1,false)])(event()),undefined);
});
test("approved catalog rejects duplicates and missing explicit identity or audio",()=>{
  throws(()=>voiceCatalog([asset(),asset()]));
  throws(()=>voiceCatalog([asset(skill({versionKey:"曹操"}))]));
  throws(()=>voiceCatalog([asset(skill({branchId:""}))]));
  throws(()=>voiceCatalog([{...asset(),audio:" "}]));
  throws(()=>voiceCatalog([asset(skill(),0)]));
});
test("queue serializes distinct events and never repeats a sliding public window",()=>{
  const queue=heroVoiceQueue([asset()]);
  queue.reset("match-1");
  queue.observe([event(1),event(2),event(3,{address:undefined}),event(4),event(4)]);
  queue.observe([event(1),event(2),event(3),event(4)]);
  const first=queue.take()!;
  eq(first.seq,1);eq(queue.take(),undefined);
  queue.finish(first);
  const second=queue.take()!;
  eq(second.seq,2);queue.finish(first);eq(queue.isCurrent(second),true);
  queue.finish(second);const third=queue.take()!;eq(third.seq,4);
  queue.finish(third);eq(queue.take(),undefined);
});
test("private, wrong match, and rejected events never enqueue; retry of uncommitted seq works",()=>{
  const queue=heroVoiceQueue([asset()]);
  queue.reset("match-1");
  queue.observe([event(99,{matchId:"other"}),event(1,{visibility:"private"}),
    event(1),event(2,{committed:false}),event(2)]);
  const ticket=queue.take()!;
  eq(ticket.seq,2);queue.finish(ticket);eq(queue.take(),undefined);
});
test("mute invalidates decode tickets and consumes muted events without catch-up",()=>{
  const queue=heroVoiceQueue([asset()]);
  queue.reset("match-1");queue.observe([event(1),event(2)]);
  const old=queue.take()!;
  queue.setMuted(true);eq(queue.isCurrent(old),false);eq(queue.take(),undefined);
  queue.observe([event(3)]);queue.setMuted(false);
  queue.observe([event(1),event(2),event(3),event(4)]);
  const fresh=queue.take()!;eq(fresh.seq,4);
  queue.finish(old);eq(queue.isCurrent(fresh),true);
  queue.finish(fresh);eq(queue.take(),undefined);
});
test("restore and exit invalidate even same match or repeated event ID tickets",()=>{
  const queue=heroVoiceQueue([asset()]);
  queue.reset("match-1");queue.observe([event(1)]);const old=queue.take()!;
  queue.reset("match-1",1);queue.observe([event(1),event(2)]);
  const restored=queue.take()!;
  eq(restored.seq,2);eq(queue.isCurrent(old),false);
  queue.exit();eq(queue.isCurrent(restored),false);
  queue.observe([event(3)]);eq(queue.take(),undefined);
  queue.reset("match-2");queue.observe([event(2),event(1,{matchId:"match-2"})]);
  const next=queue.take()!;eq(next.matchId,"match-2");eq(next.seq,1);
});
test("bounded backlog drops overflow permanently, not later as old speech",()=>{
  const queue=heroVoiceQueue([asset()],1);
  queue.reset("match-1");queue.observe([event(1),event(2)]);
  const first=queue.take()!;eq(first.seq,1);queue.finish(first);
  queue.observe([event(2),event(3)]);const third=queue.take()!;
  eq(third.seq,3);queue.finish(third);eq(queue.take(),undefined);
});
