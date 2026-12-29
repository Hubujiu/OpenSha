// Load after the observed port is installed. Only the decision made by the
// actor changes across fixtures. The host, deck and legal menus are original.
import {unifiedIdentity} from "../../standard/unified-identity.ts";
import {laboratory} from "../../standard/lab.ts";
import {contest} from "../../standard/contest.ts";
import {seatPolicy} from "../strain.mjs";
import {chooseBotAction} from "../../engine/bot.ts";

const benches=[
  [647,1,["陈到","袁术·雷","许攸","郝昭"]],
  [650,0,["甘宁·神","诸葛亮·神","曹操·神"]],
  [652,0,["卢植","毌丘俭","蒯良蒯越","陆抗"]],
  [685,0,["张辽·神","刘备·神","陆逊·神","吕布·神","司马懿·神"]],
  [13,0,["刘禅","周妃","曹丕","王基","袁术"]],
  [16,0,["吕蒙·神","赵云·神","左慈","关羽·神"],true],
  [335,0,["周泰","蔡文姬","严颜","于吉","诸葛瞻"]],
];
const preferPair=v=>v.actions.find(a=>a.type==="respond"&&a.materials?.length===2&&
  (a.as==="闪"||a.as==="无懈可击"));

export function* otherFixtures(){
  // Legal branches for help, delay reuse, judgement replacement and ice.
  // Use a menu index, never display text or a private effect payload.
  const keys=[458,1166,2731,1931,679].map(n=>"msgs-"+n+"-classic");
  const first=new Set([24,62,65,99,143,156,165,169,185]);
  yield {scenario:unifiedIdentity(keys),seed:0,keys,
    choose:v=>first.has(v.actions[0].at)?v.actions[0]:chooseBotAction(v)};
  for(const [seed,captain,names,pairs] of benches)
    yield {scenario:laboratory(names,{captain}),seed,choose:seatPolicy(seed,"mixed",pairs?preferPair:undefined)};
  for(const [mode,seed] of [["allies",22],["stratagem",7],["surge",3],["pact",4],["chessLeader",2]])
    yield {scenario:contest(mode),seed,choose:chooseBotAction};
}
