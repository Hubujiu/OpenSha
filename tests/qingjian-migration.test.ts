import {expect,test} from "nsh/test";
import {newMatch,restore,encode} from "../engine/index.ts";
import {project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {assertPilotRosterContract} from "./pilot-roster-contract.ts";
import {pilotRoster} from "../engine/generated.ts";
const previous=["msgs-3986-classic","msgs-2762-classic","msgs-2828-classic","msgs-3101-classic","msgs-2048-classic","msgs-1065-classic","msgs-2153-classic","msgs-2797-classic","msgs-2468-classic","msgs-3004-classic","msgs-3990-classic","msgs-3998-classic","msgs-3956-classic","msgs-4084-classic","msgs-3776-classic","msgs-263-classic","msgs-4743-classic","msgs-4367-classic","msgs-13237-classic","msgs-3670-classic","msgs-12409-classic","msgs-2973-classic","msgs-3807-classic","msgs-3833-classic","msgs-3602-classic","msgs-2200-classic","msgs-3521-classic","msgs-3525-classic","msgs-13406-classic","msgs-17464-classic","msgs-1541-classic","msgs-3345-classic","msgs-3439-classic","msgs-2938-classic"];
const xia="msgs-13676-classic";
test("Qingjian migration retains exact original34 roster order, registry, isolation and round defaults",async()=>{
  assertPilotRosterContract();
  expect(pilotRoster.slice(0,35).map(x=>x.name)).toEqual([...previous,xia]);
  expect(pilotRoster.slice(35).map(x=>x.name)).toEqual(["msgs-12405-classic"]);
  for(const [i,key] of previous.entries()){
    const table=pilotIdentity(5,key),m=newMatch(table,1);expect(table.identity!.generals.at(-1)?.versionKey).toBe(key);
    expect(project(m.state).qing).toEqual({used:[],initial:0,card:0,eligible:false});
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
