import {expect,test} from "nsh/test";
import {setup,equip} from "./position.ts";
import {trialGeneral} from "../engine/abilities/h110.ts";
import {bindC,saveC,restoreC,benxi,benxiDistance,benxiChoices,benxiArmor,benxiPlay,benxiValidate,
  zhongyongReply,shizhiActions,shizhi,wurong} from "../engine/abilities/h110c.ts";
import {resolveEffect} from "../engine/effects.ts";
import {commit} from "../engine/use.ts";
import {answer,resolveReply} from "../engine/responses.ts";
import {legalActions} from "../engine/rules.ts";
import {settle} from "../engine/zones.ts";
import {perspective} from "../engine/view.ts";
import type {Game,Attack} from "../engine/model.ts";

function trial(page:number,cards:string[]=[],others:string[]=[]){
  const g=setup([cards,others,[],[],[]]);
  const key="msgs-"+page+"-classic";
  expect(bindC(g,0,key,"private")).toBe(false);
  g.players[0].general=trialGeneral(key);
  expect(bindC(g,0,key,"private-c10")).toBe(true);
  expect(bindC(g,0,key,"override")).toBe(false);
  expect(JSON.stringify(perspective(g,2)).includes("private-c10")).toBe(false);
  return g;
}
function restore(g:Game):Game{
  const raw=saveC(g)!,copy=JSON.parse(JSON.stringify(g));
  expect(restoreC(copy,raw)?.owner).toBe(0);
  expect(restoreC(copy,raw.replace("private-c10","other-match"))).toBe(undefined);
  copy.revision++;
  expect(restoreC(copy,raw)).toBe(undefined);
  copy.revision--;
  return copy;
}
test("[msgs-3345-classic-sk-3346] 奔袭 cumulative actual uses, two targets, armor bypass and turn expiry",()=>{
  const g=trial(3345,["无中生有","杀"]),[trick,card]=g.players[0].hand;
  equip(g,2,"藤甲");
  expect(benxiDistance(g,0,2)).toBe(2);
  expect(benxi(g,0)).toBe(false);
  expect(benxiArmor(g,0,2)).toBe(false);
  expect(benxiChoices(g,0).some(a=>a.type==="play" && a.card===card && a.target===2)).toBe(false);
  g.prompt=null;commit(g,{actor:0,card:trick,target:null});
  expect(benxi(g,0,g.sequence-1)).toBe(false);
  expect(benxi(g,0)).toBe(true);
  expect(benxi(g,0)).toBe(false);
  expect(benxiDistance(g,0,2)).toBe(1);
  g.prompt={kind:"play",actor:0};
  const copy=restore(g);
  const a=benxiChoices(g,0).find(a=>a.type==="play" && a.card===card && a.target===1 && a.extra?.[0]===2);
  if(a?.type!=="play")throw Error("missing extra target");
  for(const x of [g,copy]){
    expect(benxiPlay(x,0,{...a,extra:[2,3]},saveC(x)!)).toBe(false);
    expect(benxiPlay(x,0,a,saveC(x)!)).toBe(true);
    expect(restoreC(x,saveC(x)!)?.raid?.count).toBe(2);
    expect(benxiValidate(x,{actor:0,card,target:2})).toBe(true);
    expect(x.stack.some(e=>e.kind==="perform" && e.use.target===2)).toBe(true);
    expect(x.players[2].equipment.armor!==undefined).toBe(true);
    x.turn.number++;
    expect(benxiDistance(x,0,2)).toBe(2);
    expect(benxiArmor(x,0,2)).toBe(false);
  }
  expect(JSON.stringify(copy)).toBe(JSON.stringify(g));
});
test("[msgs-3345-classic-sk-3346] 奔袭 one distant seat blocks bonus, no cross-version activation",()=>{
  const g=trial(3345,["酒","杀"]),id=g.players[0].hand[0];
  equip(g,2,"的卢");
  g.prompt=null;commit(g,{actor:0,card:id,target:null});
  expect(benxi(g,0)).toBe(true);
  expect(benxiArmor(g,0,1)).toBe(false);
  g.players[0].general=trialGeneral("msgs-2938-classic");
  expect(benxi(g,0)).toBe(false);
  expect(saveC(g)).toBe(undefined);
});
function drain(g:Game){
  while(g.stack.at(-1)?.kind==="bus"){
    const e=g.stack.pop();
    if(e?.kind==="bus")resolveEffect(g,e);
  }
}
function dodge(){
  const g=trial(2938,["杀","火杀"],["闪"]),card=g.players[0].hand[0];
  g.prompt=null;
  commit(g,{actor:0,target:1,card});
  const attack:Attack={kind:"attack",source:0,target:1,card,nature:"normal",damage:1};
  const q={kind:"evade" as const,actor:1,source:0,card,damage:1,nature:"normal" as const,attack};
  g.prompt=q;
  const reply=legalActions(g).find(a=>a.type==="respond");
  if(reply?.type!=="respond")throw Error("missing dodge");
  g.prompt=null;
  answer(g,q,reply);
  drain(g);
  const step=g.stack.pop();
  if(step?.kind!=="resolveReply")throw Error("missing reply resolution "+step?.kind+":"+g.stack.map(e=>e.kind).join(","));
  expect(zhongyongReply(g,q,reply,0)).toBe(false);
  // Obtain the real miss continuation from a separate native resolution.
  // The host hook runs after defended() but just before that branch settles.
  const branch=restore(g);
  resolveReply(branch,q,reply);
  const miss=branch.stack.pop();
  if(miss?.kind!=="miss")throw Error("not dodged");
  g.stack.push(miss);
  return {g,q,reply};
}
test("[msgs-2938-classic-sk-2971] 忠勇 table-only receipt, self keeps dodge, no slash reclaim",()=>{
  const {g,q,reply}=dodge();
  expect(zhongyongReply(g,q,reply,1)).toBe(false);
  expect(zhongyongReply(g,q,{...reply,materials:[reply.card]},0)).toBe(false);
  expect(zhongyongReply(g,q,reply,0,g.players[0].hand[0])).toBe(false);
  expect(zhongyongReply(g,q,reply,0)).toBe(true);
  settle(g,reply.card);
  expect(g.players[0].hand.includes(reply.card)).toBe(true);
  expect(g.discardPile.includes(reply.card)).toBe(false);
  expect(g.resolving.includes(q.card)).toBe(true);
  expect(zhongyongReply(g,q,reply,0)).toBe(false);
});
test("[msgs-2938-classic-sk-2971] 忠勇 declined or stale dodge, third party and paid follow-up",()=>{
  const a=dodge(),before=JSON.stringify(perspective(a.g,3));
  expect(zhongyongReply(a.g,a.q,a.reply,null)).toBe(false);
  expect(zhongyongReply(a.g,a.q,a.reply,0)).toBe(false);
  expect(JSON.stringify(perspective(a.g,3))).toBe(before);
  const b=dodge();
  settle(b.g,b.reply.card);
  expect(zhongyongReply(b.g,b.q,b.reply,0)).toBe(false);
  const {g,q,reply}=dodge(),follow=g.players[0].hand[0];
  expect(zhongyongReply(g,q,reply,2,follow)).toBe(true);
  expect(g.players[2].hand).toEqual([reply.card]);
  const launch=g.stack.pop();
  if(launch?.kind!=="launch")throw Error("missing attack");
  expect(launch.use.target).toBe(2);
  resolveEffect(g,launch);
  expect(g.players[0].hand).toEqual([]);
  expect(g.resolving.includes(follow)).toBe(true);
});
test("[msgs-3369-classic-sk-3370] 怃戎 simultaneous reveals, discard then damage, private replay",()=>{
  const g=trial(3369,["雷杀"],["桃"]),[a]=g.players[0].hand,[b]=g.players[1].hand;
  const copy=restore(g);
  expect(wurong(g,0,null,a,b)).toBe(false);
  expect(wurong(g,0,1,a,a)).toBe(false);
  expect(wurong(g,0,1,a,b,"hand",g.sequence-1)).toBe(false);
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
  for(const x of [g,copy]){
    expect(wurong(x,0,1,a,b)).toBe("damage");
    const hit=x.stack.pop();
    if(hit?.kind!=="damage")throw Error("missing damage");
    resolveEffect(x,hit);
    drain(x);
    const step=x.stack.pop();
    if(step?.kind!=="applyDamage")throw Error("missing damage step");
    resolveEffect(x,step);
    expect(x.players[1].hp).toBe(3);
    expect(x.discardPile.includes(a)).toBe(true);
  }
  expect(JSON.stringify(g)).toBe(JSON.stringify(copy));
});
test("[msgs-3369-classic-sk-3370] 怃戎 opaque hand gain and both non-matching branches",()=>{
  const g=trial(3369,["闪"],["闪"]),[a]=g.players[0].hand,[b]=g.players[1].hand;
  g.players[0].hp=1;
  expect(wurong(g,0,1,a,b,b)).toBe(false);
  expect(wurong(g,0,1,a,b)).toBe("take");
  const take=g.stack.pop();
  if(take?.kind!=="take")throw Error("missing take");
  resolveEffect(g,take);
  expect(g.players[0].hand).toEqual([b]);
  for(const pair of [["杀","闪"],["桃","杀"]]){
    const x=trial(3369,[pair[0]],[pair[1]]),l=x.players[0].hand[0],r=x.players[1].hand[0];
    expect(wurong(x,0,1,l,r)).toBe("none");
    expect(x.players[0].hand).toEqual([l]);
    expect(wurong(x,0,1,l,r)).toBe(false);
  }
});
test("[msgs-3369-classic-sk-3371] 矢志 forced slash at exactly one HP for play and response",()=>{
  const g=trial(3369,["闪"]),card=g.players[0].hand[0];
  expect(shizhiActions(g,0).some(x=>x.type==="play" && x.card===card)).toBe(false);
  g.players[0].hp=1;
  const a=shizhiActions(g,0).find(x=>x.type==="play" && x.card===card && x.as==="杀");
  if(!a)throw Error("missing forced use");
  const copy=restore(g);
  const saved=saveC(copy)!;
  copy.players[0].hp=2;
  const expired=JSON.stringify(copy);
  expect(shizhi(copy,0,saved,a)).toBe(false);
  expect(shizhi(copy,0,saveC(copy)!,a)).toBe(false);
  expect(JSON.stringify(copy)).toBe(expired);
  copy.players[0].hp=1;
  expect(shizhi(copy,0,saveC(copy)!,null)).toBe(false);
  expect(shizhi(copy,0,saveC(copy)!,a)).toBe(true);
  expect(copy.resolving.includes(card)).toBe(true);
  const attack:Attack={kind:"attack",source:1,target:0,card:2,nature:"normal",damage:1};
  g.prompt={kind:"evade",actor:0,card:2,damage:1,nature:"normal",source:1,attack};
  expect(shizhiActions(g,0).some(a=>a.type==="respond")).toBe(false);
  g.players[0].hp=2;
  expect(shizhiActions(g,0).some(a=>a.type==="respond")).toBe(true);
  g.players[0].hp=1;
  g.prompt={kind:"duel",actor:0,source:1};
  const reply=shizhiActions(g,0).find(a=>a.type==="respond" && a.as==="杀")!;
  expect(shizhi(g,0,saveC(g)!,reply)).toBe(true);
  expect(g.players[0].hand.length).toBe(0);
});
test("[msgs-2938-classic-sk-2971] 忠勇 rejects missing costs, forged source and non-final defense",()=>{
  const {g,q,reply}=dodge();
  expect(zhongyongReply(g,{...q,source:2},reply,0)).toBe(false);
  q.attack.needed=2;
  expect(zhongyongReply(g,q,reply,0)).toBe(false);
  q.attack.needed=1;
  g.transfers=g.transfers.filter(t=>t.id!==reply.card);
  const before=JSON.stringify(g);
  expect(zhongyongReply(g,q,reply,0)).toBe(false);
  expect(JSON.stringify(g)).toBe(before);
});
