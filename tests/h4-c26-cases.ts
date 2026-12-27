import {guoVersion,dianVersion,xunVersion,h4Heroes,tiandu,yiji,qiangxi,quhu,jieming,owns,tianduChoice,
  damageWindows,yijiGifts,validateGift,assaultChoices,validateAssault,tigerTargets,comparison,
  tigerVictims,jiemingTargets,jiemingBonus} from "../engine/abilities/h4-c26.ts";
import type {Window,H4Skill} from "../engine/abilities/h4-c26.ts";
function eq(a:unknown,b:unknown) {
  if(JSON.stringify(a)!==JSON.stringify(b))throw Error("Expected "+JSON.stringify(b)+", got "+JSON.stringify(a));
}
function window(skill:H4Skill,more:Partial<Window>={}):Window {
  return {versionKey:skill.versionKey,skills:[skill.key],mode:"identity",revealed:true,alive:true,owner:0,actor:0,revision:9,phase:"play",...more};
}
const recipients=[{seat:0,alive:true},{seat:1,alive:true},{seat:2,alive:true},{seat:3,alive:true},{seat:4,alive:false}];
const costs=[{card:null,inRangeAfterCost:[1,2,3,4]},{card:100,inRangeAfterCost:[1]},{card:200,inRangeAfterCost:[1,2,3]}];
export const h4Cases=[
  ["fixed classic profiles and S12 qualification distinguish base and boundary versions",()=>{
    eq(h4Heroes.map(h=>[h.versionKey,h.revision,h.hp,h.ranked]),[[guoVersion,34830,3,true],[dianVersion,35226,4,false],[xunVersion,34070,3,false]]);
    eq(owns(window(yiji,{mode:"ranked"}),yiji),true);
    eq(owns(window(qiangxi,{mode:"ranked"}),qiangxi),false);
    eq(owns(window(jieming,{mode:"ranked"}),jieming),false);
    eq(owns(window(yiji,{skills:["遗计"]}),yiji),false);
  }],
  ["sk-3570 receives own effective judgment card only while available",()=>{
    const w=window(tiandu,{actor:2,phase:"judge"});
    eq(tianduChoice(w,0,12,[12]),12);
    eq(tianduChoice(w,1,12,[12]),null);
    eq(tianduChoice(w,0,12,[11]),null);
    eq(tianduChoice({...w,revealed:false},0,12,[12]),null);
  }],
  ["sk-3572 each actual damage point opens one prompt; cancel is zero transfers",()=>{
    const w=window(yiji,{actor:3});
    eq(damageWindows(w,yiji,0,2),2);
    eq(damageWindows(w,yiji,0,0),0);
    eq(damageWindows(w,yiji,3,2),0);
    eq(damageWindows({...w,alive:false},yiji,0,2),0);
  }],
  ["sk-3572 after drawing may give any hand card, optional and up to two",()=>{
    const w=window(yiji);
    eq(yijiGifts(w,[10,11,12,13],recipients,0).length,12);
    const a={actor:0,target:2,card:10,revision:9}; // existing card, not necessarily newly drawn
    eq(validateGift(w,[10,11,12,13],recipients,0,a),true);
    eq(validateGift(w,[11,12,13],recipients,1,a),false);
    eq(yijiGifts(w,[11,12,13],recipients,2),[]);
    eq(validateGift(w,[10],recipients,0,{...a,target:0}),false);
    eq(validateGift(w,[10],recipients,0,{...a,target:4}),false);
    eq(validateGift({...w,revision:10},[10],recipients,0,a),false);
  }],
  ["sk-4656 per-target restriction, no invented two-use total; cost-dependent range",()=>{
    const w=window(qiangxi);
    const a=assaultChoices(w,recipients,costs,[1,2]);
    eq(a.map(c=>[c.target,c.card]),[[3,null],[3,200]]);
    eq(validateAssault(w,recipients,costs,[],{actor:0,target:2,card:100,revision:9}),false);
    eq(validateAssault(w,recipients,costs,[],{actor:0,target:2,card:200,revision:9}),true);
    eq(validateAssault(w,recipients,costs,[2],{actor:0,target:2,card:null,revision:9}),false);
    eq(assaultChoices({...w,phase:"draw"},recipients,costs,[]),[]);
    eq(assaultChoices({...w,actor:1},recipients,costs,[]),[]);
    eq(assaultChoices({...w,revealed:false},recipients,costs,[]),[]);
    eq(validateAssault({...w,revision:10},recipients,costs,[],{actor:0,target:2,card:null,revision:9}),false);
  }],
  ["sk-4658 only higher HP with legal comparison; failed or tied comparison loses",()=>{
    const w=window(quhu);const targets=[
      {seat:1,alive:true,hp:4,handCount:1,canCompare:true},
      {seat:2,alive:true,hp:3,handCount:2,canCompare:true},
      {seat:3,alive:true,hp:4,handCount:0,canCompare:true},
      {seat:4,alive:true,hp:5,handCount:1,canCompare:false},
    ];
    eq(tigerTargets(w,3,1,false,targets),[1]);
    eq(tigerTargets(w,3,1,true,targets),[]);
    eq(tigerTargets(w,3,0,false,targets),[]);
    eq(comparison(13,12),"win");eq(comparison(12,12),"not-win");eq(comparison(1,12),"not-win");
    eq(tigerVictims(1,[{seat:0,alive:true,inRange:true},{seat:1,alive:true,inRange:true},{seat:2,alive:true,inRange:false},{seat:3,alive:false,inRange:true}]),[0]);
  }],
  ["sk-4660 actual damage point, any living recipient including self; post-draw cap condition",()=>{
    const w=window(jieming,{actor:2});
    eq(damageWindows(w,jieming,0,2),2);
    eq(jiemingTargets(w,recipients),[0,1,2,3]);
    eq(jiemingBonus(w,3,4),1);eq(jiemingBonus(w,4,4),0);eq(jiemingBonus(w,5,4),0);
    eq(jiemingBonus({...w,alive:false},3,4),0);
  }],
] as const;
