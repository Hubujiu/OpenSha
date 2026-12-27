import {expect,test} from "nsh/test";
import {identity} from "../standard/identity.ts";
import {newMatch,submit,chooseBotAction,perspective} from "../engine/index.ts";
import type {Game,Action} from "../engine/model.ts";
import {emptyOverlay,effective,grant,grantPresented,registry,weaponReach} from "../engine/abilities/physical-overlay.ts";
import type {Overlay} from "../engine/abilities/physical-overlay.ts";
import {maJunVersion,maJunIdentity,jingxieKey,qiaosiKey,jingxieRevision,jingxieRegistry,jingxieChoices,planJingxie,resolveJingxie,jingxieTraits} from "../engine/abilities/jingxie-overlay.ts";
import type {JingxiePlan} from "../engine/abilities/jingxie-overlay.ts";
const mode=identity(5),cards=mode.cards,r=jingxieRegistry(cards);
const ids=[135,136,148,149,150,151,152,153];
// A controlled host-shaped fixture, not an actual selected registered Ma Jun
// game. The production roster and transition remain unchanged in this PR.
const hero={versionKey:maJunVersion,revision:jingxieRevision,name:"马钧",hp:3,faction:"魏" as const,gender:"男" as const,skills:[jingxieKey,qiaosiKey]};
function fixture():Game{
 const g=newMatch(mode,0).state,p=g.players[0],others=g.players.slice(1),held=[135,136,148,149,151,152,153,141];
 const own={...p,general:hero,hp:3,maxHp:3,life:"alive" as const,hand:held,equipment:{armor:150}};
 return {...g,scenario:{...mode,id:maJunIdentity,identity:{...mode.identity!,generals:[...mode.identity!.generals,hero]}},players:[own,...others],
  draft:null,revision:10,drawPile:g.drawPile.filter(x=>!held.includes(x)&&x!==150),turn:{...g.turn,number:1,round:1,phase:"play",seat:0},prompt:{kind:"play",actor:0},result:null};
}
const activation=(g:Game):Action=>({type:"activate",name:jingxieKey,actor:0,at:g.revision});
function opened(g:Game,p:JingxiePlan):Game{return {...g,revision:g.revision+1,prompt:{kind:"pick",actor:0,title:"精械",options:[...p.options]}};}
const choose=(g:Game,index:number):Action=>({type:"choose",actor:0,at:g.revision,index});
const traits=["crossbow","crossbow","bagua","bagua","shield","vine","vine","lion"];
test("source-backed Jingxie registry has exactly eight explicit physical copies and canonical deck",()=>{
 expect(r.profiles.map(p=>p.card)).toEqual(ids);expect(r.profiles.map(p=>p.displayName)).toEqual(["元戎精械弩","元戎精械弩","先天八卦阵","先天八卦阵","仁王金刚盾","桐油百韧甲","桐油百韧甲","照月狮子盔"]);
 expect(r.profiles[0].id).not.toBe(r.profiles[1].id);expect(r.profiles[0].ruleKey).toBe(r.profiles[1].ruleKey);
 expect(r.profiles.map(p=>p.value)).toEqual([3,3,1,1,1,1,1,1]);
 const swapped=[...cards];[swapped[135],swapped[136]]=[swapped[136],swapped[135]];expect(()=>jingxieRegistry(swapped)).toThrow();
 const changed=[...cards];changed[0]={...changed[0],rank:13};expect(()=>jingxieRegistry(changed)).toThrow();
});
test("Jingxie host fixture issues exact same-phase hand and equipped cards independently, including both duplicate copies",()=>{
 let g=fixture(),s:Overlay=emptyOverlay();const original=JSON.stringify(cards),hand=JSON.stringify(g.players[0].hand),equipment=JSON.stringify(g.players[0].equipment);
 for(const [i,card] of ids.entries()){
  expect(jingxieChoices(g,s)).toEqual(ids.slice(i));const plan=planJingxie(g,s,activation(g))!,q=opened(g,plan);
  expect(plan.ticket.ids[0]).toBe(card);
  const result=resolveJingxie(q,s,plan.ticket,choose(q,0));expect(result?.kind).toBe("upgrade");if(result?.kind!=="upgrade")throw Error("No receipt");
  expect(result.reveal).toEqual({actor:0,card});expect(result.receipt).toMatchObject({card,source:jingxieKey,issuer:0,at:q.revision+1});
  expect(s.entries.length).toBe(i);s=result.overlay;g={...g,revision:q.revision+1};
  expect(jingxieTraits(r,s,card,g.revision,5)?.kind).toBe(traits[i]);
  const view=effective(r,s,card,g.revision,5);expect(view.printed).toBe(cards[card]);expect(view.physicalId).toBe(card);
  expect(resolveJingxie(q,s,plan.ticket,choose(q,0))).toBe(null);
 }
 expect(jingxieChoices(g,s)).toEqual([]);expect(planJingxie(g,s,activation(g))).toBe(null);
 expect(jingxieTraits(r,s,135,g.revision,5)).toMatchObject({range:3,unlimitedAttack:true});
 expect(jingxieTraits(r,s,148,g.revision,5)).toMatchObject({dodgeOnNonSpade:true});
 expect(jingxieTraits(r,s,150,g.revision,5)).toMatchObject({immuneSlashSuits:["♠","♣","♥"]});
 expect(jingxieTraits(r,s,151,g.revision,5)).toMatchObject({immuneNormalSlash:true,immuneInvasion:true,immuneArchery:true,fireBonus:1,preventLinkEntry:true});
 expect(jingxieTraits(r,s,153,g.revision,5)).toMatchObject({maxDamage:1,lossHeal:1,lossDraw:2});
 expect(JSON.stringify(cards)).toBe(original);expect(JSON.stringify(g.players[0].hand)).toBe(hand);expect(JSON.stringify(g.players[0].equipment)).toBe(equipment);
});
test("Jingxie excludes every other owner's zone, ordinary weapon, and invalid board or identity",()=>{
 const g=fixture(),s=emptyOverlay(),p=g.players[0];
 expect(jingxieChoices(g,s)).not.toContain(141);
 const moved={...g,players:[{...p,hand:p.hand.filter(c=>c!==135)},{...g.players[1],hand:[135]},...g.players.slice(2)]};
 expect(jingxieChoices(moved,s)).not.toContain(135);
 const waste={...g,players:[{...p,hand:p.hand.filter(c=>c!==136)},...g.players.slice(1)],discardPile:[136]};
 expect(jingxieChoices(waste,s)).not.toContain(136);
 expect(jingxieChoices({...g,players:[{...p,hand:[...p.hand,150]},...g.players.slice(1)]},s)).toEqual([]);
 expect(jingxieChoices({...g,players:[{...p,equipment:{weapon:150}},...g.players.slice(1)]},s)).toEqual([]);
 expect(jingxieChoices({...g,scenario:{...g.scenario,attackLimit:2}},s)).toEqual([]);
 for(const bad of [{...g,turn:{...g.turn,phase:"draw" as const}},{...g,players:[{...p,silenced:true},...g.players.slice(1)]},{...g,players:[{...p,life:"dying" as const},...g.players.slice(1)]},{...g,players:[{...p,concealed:true},...g.players.slice(1)]},
  {...g,players:[{...p,general:{...hero,revision:1}},...g.players.slice(1)]},{...g,scenario:{...g.scenario,id:mode.id}},{...g,players:[{...p,general:{...hero,skills:[qiaosiKey,jingxieKey]}},...g.players.slice(1)]}])expect(planJingxie(bad,s,activation(bad))).toBe(null);
 expect(planJingxie(g,s,{type:"activate",name:"精械",actor:0,at:g.revision})).toBe(null);
 expect(planJingxie(g,s,{...activation(g),at:g.revision-1})).toBe(null);
});
test("Jingxie exact ticket/pick/revision, decline atomicity, no stale choice or forged menu",()=>{
 const g=fixture(),s=emptyOverlay(),p=planJingxie(g,s,activation(g))!,q=opened(g,p);
 const cancelled=resolveJingxie(q,s,p.ticket,choose(q,p.ticket.ids.length));expect(cancelled).toEqual({kind:"decline",overlay:s});
 expect(resolveJingxie(q,s,{...p.ticket,ids:[136,...p.ticket.ids.slice(1)]},choose(q,0))).toBe(null);
 expect(resolveJingxie(q,s,p.ticket,{...choose(q,0),at:q.revision-1})).toBe(null);
 expect(resolveJingxie(q,s,p.ticket,choose(q,p.ticket.ids.length+1))).toBe(null);
 const wrong={...q,prompt:{kind:"pick" as const,actor:0,title:"精械",options:[{...p.options[0],card:153},...p.options.slice(1)]}};
 expect(resolveJingxie(wrong,s,p.ticket,choose(wrong,0))).toBe(null);
 const moved={...q,players:[{...q.players[0],hand:q.players[0].hand.filter(x=>x!==135)},...q.players.slice(1)],discardPile:[135]};
 expect(resolveJingxie(moved,s,p.ticket,choose(moved,0))).toBe(null);expect(s.entries.length).toBe(0);
});
test("Jingxie presentation authority is separately scoped: basic grant remains gear-only, effective range by exact canonical profile",()=>{
 const z=cards.map(()=>0);z[135]=3;const p=r.profiles[0],a={revision:11,zones:z,seats:5,owner:0,skill:jingxieKey},receipt={card:135,profile:p.id,source:jingxieKey,issuer:0,at:11};
 expect(grant(r,emptyOverlay(),a,receipt)).toBe(null);const s=grantPresented(r,emptyOverlay(),a,receipt)!;expect(s.entries.length).toBe(1);
 z[135]=4;expect(weaponReach(r,s,11,5,z,0,135)).toBe(3);expect(weaponReach(r,s,11,5,z,0,135,[135])).toBe(1);
 z[135]=8;expect(weaponReach(r,s,11,5,z,1,135)).toBe(3);expect(jingxieTraits(r,s,136,11,5)).toBe(null);
 const wrong=registry(cards,[{...p,value:9}]);const forged=grantPresented(wrong,emptyOverlay(),{...a,zones:z.map((v,i)=>i===135?3:v)},receipt)!;
 expect(jingxieTraits(wrong,forged,135,11,5)).toBe(null);
});
test("ordinary real standard play boundary never exposes unregistered Jingxie authority",()=>{
 let m=newMatch(mode,0);while(m.state.prompt?.kind!=="play")m=submit(m,chooseBotAction(perspective(m.state,m.state.prompt!.actor)));
 const g=m.state,s=emptyOverlay();expect(jingxieChoices(g,s)).toEqual([]);expect(planJingxie(g,s,{type:"activate",actor:g.prompt!.actor,name:jingxieKey,at:g.revision})).toBe(null);
});
