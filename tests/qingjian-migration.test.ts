import {expect,test} from "nsh/test";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotRoster} from "../engine/generated.ts";
const xia="msgs-13676-classic";
test("Each registered pilot opens with isolated Qingjian round state and restores exactly",async()=>{
  assertPilotRosterContract();
  for(const [i,{name:key}] of pilotRoster.entries()){
    const table=pilotIdentity(5,key),m=newMatch(table,1);expect(table.identity!.generals.at(-1)?.versionKey).toBe(key);
    expect(project(m.state).refund).toEqual({program:0,owner:0,anchor:0,used:[],initial:0,card:0,eligible:false});
    expect(encode(restore(table,encode(m)))).toBe(encode(m));if(i%8===7)await new Promise<void>(r=>setTimeout(r,0));
  }
});
test("Qingjian exact version and separate five-seat opt-in, rejects mixed pilot and custom rule pack",()=>{
  const table=pilotIdentity(5,xia),h=table.identity!.generals.at(-1)!;
  expect(h).toMatchObject({name:"谋夏侯惇",versionKey:xia,revision:39231,hp:4,skills:[xia+"/sk-13702",xia+"/sk-13704"]});
  expect(()=>pilotIdentity(4,xia)).toThrow();expect(()=>pilotIdentity(5,xia,"{}")).toThrow();expect(()=>pilotIdentity(5,"谋夏侯惇")).toThrow();
  const wrong={...h,revision:0};expect(()=>newMatch({...table,identity:{...table.identity!,generals:[...table.identity!.generals.slice(0,-1),wrong]}},1)).toThrow();
  const other=pilotIdentity(5,"msgs-2938-classic").identity!.generals.at(-1)!;
  expect(()=>newMatch({...table,identity:{...table.identity!,generals:[...table.identity!.generals,other]}},1)).toThrow();
});

test("Cumulative append keeps both exact versions separate from old names, modes, revisions and skills",()=>{
  const candidates=[
    {versionKey:"msgs-4647-classic",name:"谋曹操",revision:37645,hp:4,skills:["msgs-4647-classic/sk-4644","msgs-4647-classic/sk-4645","msgs-4647-classic/sk-4646"]},
    {versionKey:"msgs-1990-classic",name:"曹仁",revision:34822,hp:4,skills:["msgs-1990-classic/sk-1991"]},
  ];
  for(const exact of candidates){
    const key=exact.versionKey,table=pilotIdentity(5,key),cfg=table.identity!,h=cfg.generals.at(-1)!;
    expect(h).toMatchObject(exact);
    expect(()=>pilotIdentity(4,key)).toThrow();expect(()=>pilotIdentity(5,key,"{}")).toThrow();
    expect(()=>pilotIdentity(5,key+"-alt")).toThrow();expect(()=>pilotIdentity(5,exact.name)).toThrow();
    for(const changed of [{...h,revision:0},{...h,skills:[]}]){
      expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals.slice(0,-1),changed]}},1)).toThrow();
    }
    const other=candidates.find(c=>c.versionKey!==key)!;
    const otherGeneral=pilotIdentity(5,other.versionKey).identity!.generals.at(-1)!;
    expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals,otherGeneral]}},1)).toThrow();
    expect(()=>newMatch({...table,identity:{...cfg,generals:[...cfg.generals,h]}},1)).toThrow();
    const m=newMatch(table,1);
    expect(encode(restore(table,encode(m)))).toBe(encode(m));
  }
  expect(pilotIdentity(5,"msgs-3833-classic").identity!.generals.at(-1)?.skills)
    .toEqual(["msgs-3833-classic/sk-3845","msgs-3833-classic/sk-3848"]);
});
