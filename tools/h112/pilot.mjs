// Copy beside the H112 abilities in the integration tree. Registration
// remains explicit: no fallback to display names or unqualified skill IDs.
import {versions,exactSeat} from "./h112.ts";
import {skillKey} from "./skill-bundles.ts";
import {owner} from "./pilot-contract.ts";
import {has} from "./loadout.ts";
import {bindA} from "./h112a.ts";
import {bindB} from "./h112b.ts";
import {bindC} from "./h112c.ts";

const definitions={
  "msgs-2977-classic":[bindA,[["sk-2998","督粮"],["sk-2999","腹鳞"]]],
  "msgs-3403-classic":[bindB,[["sk-3404","寝情"],["sk-3405","贿生"]]],
  "msgs-3412-classic":[bindC,[["sk-3413","福绵"],["sk-3414","怠宴"]]]
};
export const profiles=versions.map(({versionKey,name,hp,revision,gender})=>{
  const [bind,items]=definitions[versionKey];
  const skills=items.map(([id,title])=>({versionKey,id,title,key:skillKey(versionKey,id)}));
  return {catalog:{versionKey,name,version:"经典"},revision,skills,bind,
    roster:{name:versionKey,hp,gender,faction:"蜀",skills:skills.map(s=>s.key)}};
});
export function bindPilot(g,seat,match){
  const key=g.players[seat]?.general?.versionKey;
  const row=profiles.find(r=>r.catalog.versionKey===key);
  return !!row && !!g.scenario.identity && !g.scenario.contest && !g.scenario.training &&
    !!row.bind(g,seat,key,match);
}
// This checks subscriptions only. A damage response additionally requires
// the exact pending applyDamage frame and source checks inside bribeB.
export function subscribed(g,seat,id){
  const p=g.players[seat],key=p?.general?.versionKey;
  const skill=profiles.find(r=>r.catalog.versionKey===key)?.skills.find(s=>s.id===id);
  if(!skill || !exactSeat(g,seat,key) || g.result || g.draft || !g.scenario.identity ||
     g.scenario.contest || g.scenario.training || p.life!=="alive" || p.concealed)return false;
  if(id==="sk-3405")return g.stack.at(-1)?.kind==="applyDamage" &&
    g.stack.at(-1).hit.target===seat && has(p,skill.key);
  return owner(g,p,skill);
}
