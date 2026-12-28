import {expect,test} from "nsh/test";
import {confirm2200,options2200,outcome2200,pang,riding} from "../engine/abilities/msgs-2200.ts";

const foe={seat:2,alive:true,range:true,cards:1};
const w={version:pang,mode:"identity",revealed:true,alive:true,phase:"play",actor:1,owner:1,
  revision:3,hand:["火杀","雷杀","杀","闪"].map((name,id)=>({id,name})),others:[foe]};
test("[sk-2201] 马术 exact subscription and [sk-2202] 决死 public targets",()=>{
  expect(riding.bindTo.skill.name).toBe("msgs-2200-classic/sk-2201");
  for(const mode of ["identity","happy"])
    expect(options2200({...w,mode}).map(x=>x.cost)).toEqual([0,1,2]);
  for(const patch of [{version:"庞德"},{mode:"national"},{phase:"end"},{actor:2},{owner:2},
    {alive:false},{revealed:false},{hand:[]}])expect(options2200({...w,...patch})).toEqual([]);
  for(const patch of [{seat:1},{alive:false},{range:false},{cards:0}])
    expect(options2200({...w,others:[{...foe,...patch}]})).toEqual([]);
});
test("[sk-2202] 决死 cancellation, stale or forged request, replay",()=>{
  const a=options2200(w)[0];
  expect(confirm2200(w,null)).toBe(null);
  for(const patch of [{skill:"决死"},{revision:4},{target:3},{cost:3},{actor:2}])
    expect(confirm2200(w,{...a,...patch})).toBe(undefined);
  expect(confirm2200(JSON.parse(JSON.stringify(w)),a)).toEqual(a);
  expect(JSON.stringify(a).includes("hand")).toBe(false);
});
test("[sk-2202] 决死 compares after payment, no repeat cap",()=>{
  for(const face of ["杀","火杀","雷杀"])expect(outcome2200(face,1,4,true)).toBe("slash");
  expect(outcome2200("闪",3,2,true)).toBe("higher");
  expect(outcome2200("闪",2,2,true)).toBe("duel");
  expect(outcome2200("八卦阵",1,2,true)).toBe("duel");
  expect(outcome2200("闪",1,2,false)).toBe("blocked");
  expect(options2200({...w,hand:w.hand.slice(1),revision:6})).toHaveLength(2);
});
