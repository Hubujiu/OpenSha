import {automatic, startChosenProductTable} from "../standard/product-table.ts";
import {SAVE_VERSION} from "../engine/match.ts";

export const classicSlot="opensha.test.classic.v"+SAVE_VERSION;

// All seats, roles and cards come from the real draft. Only the human's
// chosen version, the seed and the length of the automatic prefix are fixed.
export const lessons=[
  {key:"slash",hero:"msgs-228-classic",seed:602,at:60,skill:"武圣",hint:"将闪当杀，选相邻目标"},
  {key:"dodge",hero:"msgs-355-classic",seed:486,at:50,skill:"龙胆",hint:"将杀当闪，再打出闪"},
  {key:"remove",hero:"msgs-1016-classic",seed:100,at:32,skill:"奇袭",hint:"将藤甲当过河拆桥"},
  {key:"heal",hero:"msgs-2136-classic",seed:100,at:32,skill:"青囊",hint:"弃一张牌，治疗伤者"},
  {key:"double",hero:"msgs-2078-classic",seed:8,at:18,skill:"无双",hint:"对甘宁出杀，要求两闪"},
] as const;

export const openings=[
  {key:"invasion",hero:"msgs-228-classic",seed:1477,at:15,title:"武圣应南蛮"},
  {key:"rescue",hero:"msgs-2136-classic",seed:312,at:37,title:"急救自救"},
  {key:"full",hero:"msgs-228-classic",seed:602,at:5,title:"从头开局"},
] as const;

export function classicPosition(item:typeof lessons[number] | typeof openings[number]){
  let m=startChosenProductTable(item.hero,item.seed);
  for(let i=m.moves.length;i<item.at;i++)m=automatic(m);
  return m;
}
