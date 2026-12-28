// H1 #45, 13406@41760 / 13408@36700. Limit range to Slash faces:
// a plain attack-range query (e.g. Collateral) must not be extended.
import type {Definition} from "../ruleset/pack.ts";
import type {Game,Use} from "../model.ts";
import {wuSkillLibrary} from "../../content/wu-skill-library.ts";
export const wuBan="msgs-13406-classic";
export const jinKey=wuBan+"/sk-13408";
export const jinRules:Definition[]=wuSkillLibrary.heroes[0].skills[0].rules.map((rule,index)=>({
  id:rule.id,title:"进讨·"+["杀","火杀","雷杀","次数"][index],bindTo:rule.bindTo,
  point:rule.point,requireAll:[...rule.requireAll],replace:rule.replace,
}));
// Called for a committed Slash only. Set the shared use before target
// scheduling, once per use, including forced uses in this play phase.
export function jinTao(g:Game,u:Use){
  const p=g.players[u.actor];
  if(!g.scenario.identity || p.general?.versionKey!==wuBan || !p.general.skills.includes(jinKey) ||
      g.turn.seat!==u.actor || g.turn.phase!=="play" || p.life!=="alive" || p.concealed)return false;
  const count=g.turn.flags.filter(x=>x===jinKey).length;
  if(count>=2)return false;
  g.turn.flags.push(jinKey);
  if(!count)u.unanswerable=true;
  else u.bonus=(u.bonus??0)+1;
  return true;
}
