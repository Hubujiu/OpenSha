// Load after the observed port is installed. Only the decision made by the
// actor changes across fixtures. The host, deck and legal menus are original.
import {installedIdentity} from "../../standard/unified-identity.ts";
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

// Each override indexes the acting seat's legal menu at that revision.
// Advance the mixed policy on every move, including the overridden ones.
function scheduled(choices,decide=chooseBotAction){
  return view=>{
    const normal=decide(view),index=choices[view.actions[0].at];
    return index===undefined?normal:view.actions[index];
  };
}

const identitySchedules=[
  // Redirect and decline, phase exchange, suit reward and delayed trick reuse.
  [[4647,2731,3170,14396,1532],{20:6,25:4,26:2,28:8,29:0,30:0}],
  // Strike reward, paid extra target, refusal of delayed comparison and exchange.
  [[263,3120,12409,3521,3670],{24:1,40:6,44:1,73:4,99:3,101:2,114:2,125:4,149:1,159:8}],
  // Lethal gift, refill, retention at turn end and retaliation price.
  [[3998,3776,3101,2731,3170],{28:4,29:1}],
  // Awaken, obtain an attached card and pay an attacker's price.
  [[263,3670,3776,3170,1532],{22:2,35:7,36:0,37:0,60:2,62:9,93:1}],
];

// The second field selects the captain. Each formation exercises a
// different captain ability as well as the associated nested choices.
const formations=[
  // 立军, 增援, 直谏, and equipment played from 箜声.
  [5,2,["周妃","张昭张纮","孙亮","鲁肃","王平"],
    {0:2,1:0,3:0,11:0,17:0,18:0,28:0,29:0,30:0,38:2,41:0,45:22,46:0}],
  // 制霸, closed comparisons, transfer of damage and board movement.
  [2,0,["孙策","小乔","张郃","荀彧","魏延"],
    {7:1,13:6,14:2,24:0,26:9,29:0,32:1,37:7,38:0,57:0,60:0,61:0,63:5,65:2,66:1,
      80:3,82:1,91:0,94:2,97:3,115:0,118:2,120:1,128:3,130:1,131:0,143:4,145:1,146:3}],
  // 踞襄, withdrawn declaration, healing after 不屈 and mass damage.
  [5,0,["张绣","庞德","于吉","贾诩","吕布·神","周泰","周瑜·神"],
    {0:28,5:4,26:5,27:0,34:4,35:5,44:26,47:1,53:1,54:0,65:0,67:3,
      68:7,72:7,74:5,75:4,76:0,77:3,78:1,80:3,84:0,93:0,111:10,116:0}],
  // 颂威, 极略, 夺锐, 收荣 and 整论.
  [5,0,["曹丕","甄姬","李典","司马懿·神","张辽·神","毌丘俭","陆绩"],
    {14:0,27:0,28:0,39:9,62:0,87:0,88:0,96:0,97:0,111:7,112:0,113:0,114:0,
      116:0,117:0,118:0,155:0,159:0}],
];

export function* otherFixtures(){
  // Legal branches for help, delay reuse, judgement replacement and ice.
  // Use a menu index, never display text or a private effect payload.
  const keys=[458,1166,2731,1931,679].map(n=>"msgs-"+n+"-classic");
  const first=new Set([24,62,65,99,143,156,165,169,185]);
  yield {scenario:installedIdentity(keys),seed:0,keys,
    choose:v=>first.has(v.actions[0].at)?v.actions[0]:chooseBotAction(v)};
  for(const [seed,captain,names,pairs] of benches)
    yield {scenario:laboratory(names,{captain}),seed,choose:seatPolicy(seed,"mixed",pairs?preferPair:undefined)};
  for(const [mode,seed] of [["allies",22],["stratagem",7],["surge",3],["pact",4],["chessLeader",2]])
    yield {scenario:contest(mode),seed,choose:chooseBotAction};
  for(const [row,choices] of identitySchedules){
    const keys=row.map(n=>"msgs-"+n+"-classic");
    yield {scenario:installedIdentity(keys),keys,seed:0,choose:scheduled(choices)};
  }
  for(const [seed,captain,names,choices] of formations)
    yield {scenario:laboratory(names,{captain}),seed,choose:scheduled(choices,seatPolicy(seed))};
}
