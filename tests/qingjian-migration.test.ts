import {expect,test} from "nsh/test";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotRoster} from "../engine/generated.ts";
const previous=["msgs-3986-classic","msgs-2762-classic","msgs-2828-classic","msgs-3101-classic","msgs-2048-classic","msgs-1065-classic","msgs-2153-classic","msgs-2797-classic","msgs-2468-classic","msgs-3004-classic","msgs-3990-classic","msgs-3998-classic","msgs-3956-classic","msgs-4084-classic","msgs-3776-classic","msgs-263-classic","msgs-4743-classic","msgs-4367-classic","msgs-13237-classic","msgs-3670-classic","msgs-12409-classic","msgs-2973-classic","msgs-3807-classic","msgs-3833-classic","msgs-3602-classic","msgs-2200-classic","msgs-3521-classic","msgs-3525-classic","msgs-13406-classic","msgs-17464-classic","msgs-1541-classic","msgs-3345-classic","msgs-3439-classic","msgs-2938-classic"];
const xia="msgs-13676-classic";
test("Qingjian migration retains exact original34 roster order, registry, isolation and round defaults",async()=>{
  assertPilotRosterContract();
  expect(pilotRoster.slice(0,35).map(x=>x.name)).toEqual([...previous,xia]);
  expect(pilotRoster.slice(35).map(x=>x.name)).toEqual(["msgs-4647-classic","msgs-1990-classic","msgs-12405-classic","msgs-2475-classic","msgs-2611-classic","msgs-14396-classic","msgs-2846-classic","msgs-1642-classic","msgs-3300-classic","msgs-3170-classic","msgs-14393-classic","msgs-2731-classic","msgs-1532-classic","msgs-3338-classic","msgs-3664-classic","msgs-12848-classic","msgs-1556-classic","msgs-2224-classic","msgs-3120-classic"]);
  for(const [i,key] of previous.entries()){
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
