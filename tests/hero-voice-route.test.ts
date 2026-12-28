import {test} from "nsh/test";
import {pilotSpeech} from "../ui/hero-voice.ts";
import type {VoiceAddress,VoiceAsset} from "../ui/hero-voice.ts";
import {voicePlayback} from "../ui/voice-playback.ts";
import type {PlaybackReceipt,VoiceCallbacks} from "../ui/voice-playback.ts";
import {openingVoices,deathVoices,resultVoices,voiceMode} from "../engine/voice-origin.ts";
import type {Game} from "../engine/model.ts";

const printed:VoiceAddress={kind:"skill",versionKey:"msgs-263-classic",sourceId:"printed",skillId:"sk-265",branchId:"heal"};
const granted:VoiceAddress={kind:"skill",versionKey:"msgs-263-classic",sourceId:"sk-265",skillId:"sk-273",branchId:"strike"};
const derived:VoiceAddress={kind:"skill",versionKey:"msgs-3004-classic",sourceId:"derived",skillId:"sk-3007",branchId:"base"};
const hero=(kind:"intro"|"death"|"win"|"loss"|"draw"):VoiceAddress=>({kind,versionKey:"msgs-263-classic",sourceId:"hero",branchId:"base"});
const fixture=(address:VoiceAddress,approved=true):VoiceAsset=>({address,approved,take:1,audio:"test-only-unplayed.wav",subtitle:"test only"});
const assets=[printed,granted,derived,...(["intro","death","win","loss","draw"] as const).map(hero)].map(a=>fixture(a));
const p={seat:0,life:"alive",general:{versionKey:printed.versionKey,skills:[printed.versionKey+"/sk-265"]},spent:[printed.versionKey+"/sk-265"]};
type V=Parameters<ReturnType<typeof pilotSpeech>["observe"]>[0];
const view=(events:unknown[],opts:Record<string,unknown>={}):V=>({events,players:[p],viewer:0,result:null,winners:[],prompt:{kind:"play"},...opts} as unknown as V);
const skill=(seq:number,address:VoiceAddress=printed)=>({seq,turn:1,type:"skill",actor:0,name:"not an identity",origin:address});
const life=(seq:number,type:"selected"|"death"|"result",kind:Parameters<typeof hero>[0],more:Record<string,unknown>={})=>({
  seq,turn:1,type,actor:0,voiceOrigins:[{actor:0,...hero(kind)}],...more
});
function eq(actual:unknown,expected:unknown){if(actual!==expected)throw Error("Expected "+String(expected)+", got "+String(actual))}
function ready(){const q=pilotSpeech(assets);q.reset("fixture",0);return q}
test("printed and named upstream grant use exact approved version, skill, branch and ownership",()=>{
  let q=ready();
  eq(q.observe(view([skill(1),skill(2,granted)]),0).length,2);
  const a=q.take()!;eq(a.address.branchId,"heal");q.finish(a);
  const b=q.take()!;eq(b.address.sourceId,"sk-265");q.finish(b);eq(q.take(),undefined);
  q=ready();
  eq(q.observe(view([skill(1,granted)],{players:[{...p,spent:[]}]}),0).length,0);
  eq(q.observe(view([skill(2,{...granted,sourceId:"granted"})]),0).length,0);
  eq(q.observe(view([skill(3,{...printed,branchId:"unknown"})]),0)[0].available,false);
  eq(q.take(),undefined);
  eq(q.observe(view([skill(4)],{players:[{...p,concealed:true}]}),0).length,0);
  eq(q.observe(view([skill(4)]),0).length,0);
});
test("exact derived case does not grant arbitrary derived or wrong version",()=>{
  const q=ready(),players=[{...p,general:{versionKey:derived.versionKey,skills:[derived.versionKey+"/sk-3642"]},spent:[derived.versionKey+"/sk-3642"]}];
  eq(q.observe(view([skill(1,derived)],{players}),0)[0].available,true);
  const t=q.take()!;eq(t.address.sourceId,"derived");q.finish(t);
  eq(q.observe(view([skill(2,{...derived,branchId:"other"})],{players}),0).length,0);
  eq(q.observe(view([skill(3,{...derived,skillId:"sk-999"})],{players}),0).length,0);
  eq(q.observe(view([skill(4,derived)]),0).length,0);
  eq(q.observe(view([skill(5,derived)],{players:[{...players[0],spent:[]}]}),0).length,0);
});
test("lifecycle metadata only routes completed opening, confirmed death and engine result",()=>{
  let q=ready();
  eq(q.observe(view([life(1,"selected","intro")],{prompt:{kind:"draft"}}),0).length,0);
  eq(q.observe(view([life(2,"selected","intro")]),0)[0].available,true);
  let t=q.take()!;eq(t.address.kind,"intro");q.finish(t);
  eq(q.observe(view([life(3,"death","death")]),0).length,0);
  eq(q.observe(view([life(4,"death","death")],{players:[{...p,life:"dead"}]}),0)[0].available,true);
  t=q.take()!;eq(t.address.kind,"death");q.finish(t);
  for(const [kind,result,winners] of [["win","主忠",[0]],["loss","反贼",[1]],["draw","draw",[]]] as const){
    q=ready();
    eq(q.observe(view([life(1,"result",kind,{winner:result})],{result,winners}),0)[0].available,true);
    eq(q.take()?.address.kind,kind);
  }
  q=ready();
  eq(q.observe(view([life(1,"result","win",{winner:"反贼"})],{result:"反贼",winners:[1]}),0).length,0);
  eq(q.observe(view([{seq:2,turn:1,type:"death",actor:0}],{players:[{...p,life:"dead"}]}),0).length,0);
  eq(q.observe(view([life(3,"death","death")],{players:[{...p,life:"dead",concealed:true}]}),0).length,0);
});
test("lifecycle event production excludes draft, concealed, non-target and partner choices",()=>{
  const g={scenario:{id:"identity-pilot-x",identity:{}},players:[p,{...p,seat:1,concealed:true}],draft:{order:[0,1]},result:null} as unknown as Game;
  eq(openingVoices(g).length,0);g.draft!.order=[0];eq(openingVoices(g).length,1);
  eq(openingVoices(g)[0].actor,0);
  eq(deathVoices(g,g.players[0]).length,0);g.players[0].life="dead";eq(deathVoices(g,g.players[0])[0].kind,"death");
  eq(resultVoices(g,"draw",[]).length,0);g.result="draw";eq(resultVoices(g,"draw",[])[0].kind,"draw");
  eq(voiceMode({id:"other"} as Game["scenario"]),false);
});
test("request/end without actual playing is never an audible-start or subtitle receipt",async()=>{
  const q=ready();q.observe(view([skill(1)]),0);
  let cb:VoiceCallbacks|undefined,disposed=0;
  const receipts:PlaybackReceipt[]=[];
  const player=voicePlayback(q,(_t,c)=>{cb=c;return {play:()=>Promise.resolve(),dispose:()=>{disposed++}}},()=>true,r=>receipts.push(r));
  player.pump();await Promise.resolve();
  eq(receipts.map(r=>r.stage).join(","),"request,accepted");
  cb!.end();eq(disposed,1);eq(receipts.at(-1)?.stage,"ended");
  eq(receipts.some(r=>r.started||r.subtitle),false);
  cb!.playing();eq(receipts.length,3);
});
test("actual host callback signals subtitle once, stops on cancel and ignores stale callbacks",async()=>{
  const q=ready();q.observe(view([skill(1),skill(2,granted)]),0);
  let callbacks:VoiceCallbacks[]=[];let disposed=0;
  const receipts:PlaybackReceipt[]=[];
  const player=voicePlayback(q,(_t,c)=>{callbacks.push(c);return {play:()=>Promise.resolve(),dispose:()=>{disposed++}}},()=>true,r=>receipts.push(r));
  player.pump();const first=callbacks[0];first.playing();first.playing();await Promise.resolve();
  eq(receipts.map(r=>r.stage).join(","),"request,playing");eq(receipts.at(-1)?.subtitle,"test only");
  first.end();eq(disposed,1);eq(callbacks.length,2);first.error();
  const second=callbacks[1];second.playing();player.stop();
  eq(disposed,2);eq(receipts.at(-1)?.stage,"cancelled");eq(receipts.at(-1)?.subtitle,undefined);
  const count=receipts.length;second.end();await Promise.resolve();eq(receipts.length,count);
  q.reset("fixture",2);q.observe(view([skill(1),skill(2)]),2);player.pump();eq(callbacks.length,2);
});
test("unapproved assets, wrong match and cancelled/hidden events produce no host request",()=>{
  const q=pilotSpeech([fixture(printed,false)]);q.reset("fixture",0);
  let requests=0;
  const player=voicePlayback(q,()=>{requests++;throw Error("must not play")},()=>true,()=>{});
  q.observe(view([skill(1)]),0);player.pump();
  q.observe(view([skill(2)],{players:[{...p,concealed:true}]}),1);player.pump();
  q.observe(view([{seq:3,turn:1,type:"cancel",actor:0,card:1}]),2);player.pump();
  eq(requests,0);
});
