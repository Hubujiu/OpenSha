import {importChallenges} from "./compiled/identity-imports.ts";
import type {ChallengeSource} from "../engine/skill-dsl/challenges.ts";

const hand={channel:1,settle:"processing",title:"选择拼点手牌",rankPriority:false} as const;
const free=[["free"]] as const;
const base={timing:"play",frequency:"play",filters:["comparable"],prices:free,
  prompt:"选择拼点角色",priority:1} as const;

export const skillChallenges=[
  {id:500001,versionKey:"msgs-1065-classic",key:"msgs-1065-classic/sk-4656",title:"强袭",
    timing:"play",frequency:"target",filters:["afterCostRange"],
    prices:[["hp",1,"hp",-1],["discardSlot","weapon","weapon",2]],prompt:"",priority:null,
    compare:null,announce:"price",body:[["paid",[["damage","owner","target",1]]]]},
  {id:500002,versionKey:"msgs-2153-classic",key:"msgs-2153-classic/sk-4658",title:"驱虎",
    ...base,filters:["comparable","higherHp"],prompt:"",priority:null,
    compare:{channel:0,settle:"payment",title:"拼点",rankPriority:true},announce:["win","not-win"],
    body:[["win",[["chooseInRange","target","指定受伤者",[["damage","target","chosen",1]]]]],
      ["notWin",[["damage","target","owner",1]]]]},
  {id:500003,versionKey:"msgs-3664-classic",key:"msgs-3664-classic/sk-3668",title:"扞难",
    ...base,compare:hand,announce:"challenge",
    body:[["different",[["damage","winner","loser",1]]]]},
  {id:500004,versionKey:"msgs-12848-classic",key:"msgs-12848-classic/sk-12853",title:"势吓",
    ...base,compare:{...hand,channel:2},announce:"compare",
    body:[["win",[["preventFrom","target","throughNextTurn","prevent"]]],
      ["notWin",[["discardRandom","owner","owned"]]]]},
  ...importChallenges,
] as const satisfies readonly ChallengeSource[];
