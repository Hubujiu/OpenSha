// The lab uses the project's own printed values and descriptions. These
// fictional table snapshots never read or write the live game or its save.
import { identity, generals } from "../standard/identity.ts";
import { pack } from "../standard/pack.ts";
import { describe } from "../ui/labels.ts";
import { toFace, toSeat } from "../ui/paper/project.ts";
import type { SeatView } from "../ui/paper/model.ts";

const table = identity(5);
const general=generals.find(g=>g.name==="夏侯惇")!;
const liveCard=(suit:string,rank:number) => toFace(
  pack.find(c=>c.name==="雷杀"&&c.rank===rank&&c.suit===suit)!,describe);
export const hand=[liveCard("♣",5),liveCard("♠",8)];
const find=(name:string)=>pack.findIndex(c=>c.name===name);
const pair={weapon:find("青釭剑"),armor:find("八卦阵")};
const every={weapon:find("青龙偃月刀"),armor:find("仁王盾"),
  offensive:find("赤兔"),defensive:find("的卢"),treasure:find("木牛流马")};
const core={general,team:0,maxHp:general.hp,hp:general.hp,shield:0,equipment:{}};
const teamName=(n:number)=>n===0?"虎":"龙";
export const scenes:readonly SeatView[]=[
  toSeat(table,core,describe,teamName)!,
  toSeat(table,{...core,role:"忠臣",hp:3,shield:2,equipment:pair},describe,teamName)!,
  toSeat({cards:pack},{...core,hp:2,shield:1,equipment:every},describe,teamName)!
];
export const blank:SeatView={...scenes[0],status:{hp:general.hp,maxHp:general.hp,shield:0}};
export const layers:SeatView={...scenes[2],status:{...scenes[1].status,team:"虎"}};
