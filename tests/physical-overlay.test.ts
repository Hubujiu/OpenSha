import {expect,test} from "nsh/test";
import {identity} from "../standard/identity.ts";
import {registry,emptyOverlay,grant,effective,weaponReach,decodeOverlay} from "../engine/abilities/physical-overlay.ts";
import type {Profile,Authority,Issued} from "../engine/abilities/physical-overlay.ts";
const cards=identity(5).cards;
// These synthetic test profiles deliberately make no assertion about Ma Jun's
// actual upgrade properties. Physical IDs are explicit, never name-searched.
const profile:Profile={id:"fixture/gear-135/v1",source:"fixture/skill",card:135,printed:{name:"诸葛连弩",suit:"♣",rank:1,slot:"weapon",value:1,consumable:false},ruleKey:"fixture/effective-gear",displayName:"测试器械",value:4};
const armor:Profile={id:"fixture/gear-148/v1",source:"fixture/skill",card:148,printed:{name:"八卦阵",suit:"♠",rank:2,slot:"armor",value:1,consumable:false},ruleKey:"fixture/effective-armor",displayName:"测试器械",value:2};
const r=registry(cards,[profile,armor]);
const zones=cards.map(()=>0);zones[135]=4;zones[148]=4;
const a:Authority={revision:7,zones,seats:5,owner:0,skill:profile.source};
const event:Issued={card:135,profile:profile.id,source:profile.source,issuer:0,at:7};
test("physical overlay is exact per-copy, effective value/rule vs display, no printed mutation",()=>{
 const empty=emptyOverlay(),saved=JSON.stringify(cards),next=grant(r,empty,a,event)!;
 expect(next.entries.length).toBe(1);expect(empty.entries.length).toBe(0);
 const view=effective(r,next,135,7,5);expect(view.physicalId).toBe(135);expect(view.printed).toBe(cards[135]);
 expect(view.card).toMatchObject({name:"诸葛连弩",rank:1,suit:"♣",effect:{kind:"equipment",slot:"weapon",value:4}});
 expect(view.rule).toEqual({kind:"overlay",key:profile.ruleKey});expect(view.displayName).toBe(profile.displayName);
 const copy=effective(r,next,136,7,5);expect(copy.card).toBe(cards[136]);expect(copy.rule.kind).toBe("printed");
 expect(JSON.stringify(cards)).toBe(saved);expect(cards.length).toBe(162);
});
test("physical overlay follows transfer by id and current owner/range; paid gear does not contribute",()=>{
 const next=grant(r,emptyOverlay(),a,event)!;
 expect(weaponReach(r,next,7,5,zones,0,135)).toBe(4);expect(weaponReach(r,next,7,5,zones,0,135,[135])).toBe(1);
 const moved=[...zones];moved[135]=1;
 expect(effective(r,next,135,8,5).rule.key).toBe(profile.ruleKey);expect(()=>weaponReach(r,next,8,5,moved,0,135)).toThrow();
 moved[135]=8;expect(weaponReach(r,next,9,5,moved,1,135)).toBe(4);expect(()=>weaponReach(r,next,9,5,moved,0,135)).toThrow();
 expect(next.entries[0].issuer).toBe(0);
});
test("physical overlay refuses stale or wrong issued card/owner/profile/source and duplicate id",()=>{
 const empty=emptyOverlay();
 for(const change of [{at:6},{issuer:1},{card:136},{profile:armor.id},{source:"other"},{card:0},{profile:profile.displayName}])
  expect(grant(r,empty,a,{...event,...change})).toBe(null);
 expect(grant(r,empty,{...a,zones:zones.map(()=>0)},event)).toBe(null);
 const next=grant(r,empty,a,event)!;expect(grant(r,next,a,event)).toBe(null);
 expect(()=>registry(cards,[{...profile,card:136}])).toThrow();expect(()=>registry(cards,[profile,profile])).toThrow();
});
test("physical overlay saves strict schema, unknown/current source validation and same display distinct rule key",()=>{
 const next=grant(r,emptyOverlay(),a,event)!,both=grant(r,next,a,{...event,profile:armor.id,card:148})!;
 const decoded=decodeOverlay(r,JSON.parse(JSON.stringify(both)),7,5)!;
 expect(decoded).toEqual(both);expect(decoded===both).toBe(false);
 expect(effective(r,decoded,135,7,5).displayName).toBe(effective(r,decoded,148,7,5).displayName);
 expect(effective(r,decoded,135,7,5).rule.key).not.toBe(effective(r,decoded,148,7,5).rule.key);
 for(const bad of [{...both,format:"other"},{...both,entries:[...both.entries,...both.entries]},{...both,entries:both.entries.map(e=>({...e,source:"bad"}))},{...both,entries:both.entries.map(e=>({...e,value:99}))},{...both,entries:both.entries.map(e=>({...e,at:8}))},{...both,entries:both.entries.map(e=>({...e,profile:"unknown"}))}])expect(decodeOverlay(r,bad,7,5)).toBe(null);
});
test("physical overlay empty view preserves all native stock card identities and exact weapon range",()=>{
 const empty=emptyOverlay();for(let id=0;id<cards.length;id++){const view=effective(r,empty,id,0,5);expect(view.card).toBe(cards[id]);expect(view.physicalId).toBe(id);expect(view.rule.kind).toBe("printed");}
 expect(weaponReach(r,empty,0,5,zones,0,135)).toBe(1);expect(weaponReach(r,empty,0,5,zones,0,undefined)).toBe(1);
});
