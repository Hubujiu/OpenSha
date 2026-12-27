// H1 #45, 13406@41760 / 13408@36700. Limit range to Slash faces:
// a plain attack-range query (e.g. Collateral) must not be extended.
import type {Definition} from "../ruleset/pack.ts";
import type {Game,Use} from "../model.ts";
import {pilotMode} from "../contest/pilot.ts";
export const wuBan="msgs-13406-classic";
export const jinKey=wuBan+"/sk-13408";
const owner={skill:{name:jinKey}},actor={isActor:{who:"owner"}} as const;
export const jinRules:Definition[]=[
  ...["杀","火杀","雷杀"].map((name,i):Definition=>({
    id:134081+i,title:"进讨·"+name,bindTo:owner,point:"@targetInRange",
    requireAll:[actor,{isCard:{name}}],replace:{fix:{n:1}},
  })),
  {id:134084,title:"进讨·次数",bindTo:owner,point:"@cardUsable",
    requireAll:[actor],replace:{add:{n:1}}},
];
// Called for a committed Slash only. Set the shared use before target
// scheduling, once per use, including forced uses in this play phase.
export function jinTao(g:Game,u:Use){
  const p=g.players[u.actor];
  if(!pilotMode(g,wuBan) || p.general?.versionKey!==wuBan || !p.general.skills.includes(jinKey) ||
      g.turn.seat!==u.actor || g.turn.phase!=="play" || p.life!=="alive" || p.concealed)return false;
  const count=g.turn.flags.filter(x=>x===jinKey).length;
  if(count>=2)return false;
  g.turn.flags.push(jinKey);
  if(!count)u.unanswerable=true;
  else u.bonus=(u.bonus??0)+1;
  return true;
}
