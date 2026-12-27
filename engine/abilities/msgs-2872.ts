import type { Game, GameEvent, Use } from "../model.ts";
import { has } from "./loadout.ts";
import { insist } from "./vows.ts";

// BWIKI 2872@35025, 2877@30036. E1 authenticates the printed owner.
// Use these hooks IN PLACE OF the old directed<2 and self-only exceptions.
export const versionKey="msgs-2872-classic";
export const wanglie=versionKey+"/sk-2877";
export const address={kind:"skill",versionKey,skillId:"sk-2877",sourceId:"printed",branchId:"insist"} as const;
type Binding={key:string;owner:number;at:number};
function current(g:Game,b:Binding){
  return b.key===wanglie && b.at===g.revision && g.result===null && !!g.players[b.owner];
}

// Gate proposed actions and recheck before commitment. Classify by rule,
// not by prompt: a counter/rescue is a use, a Duel slash is a play.
// A committed ban survives loss of the skill. Ordinary legality still applies.
export function permits(g:Game,b:Binding,actor:number,mode:"use"|"playOut"|"recast"){
  return current(g,b) && (mode!=="use" || actor!==b.owner ||
    g.turn.seat!==actor || !g.turn.flags.includes("往烈"));
}

function eligible(g:Game,b:Binding,actor:number){
  return permits(g,b,actor,"use") && actor===b.owner && actor===g.turn.seat &&
    g.turn.phase==="play" && !g.turn.skipped.includes("play") &&
    g.players[actor].life==="alive" && has(g.players[actor],"往烈");
}

// rememberUse counts all committed uses (including self/equipment) once.
// For an additional play phase supply the counter saved at its opening.
export function firstRange(g:Game,b:Binding,actor:number,playedAtOpening=0){
  return eligible(g,b,actor) && (g.turn.played??0)===playedAtOpening;
}

// Called on a validated, unpaid declaration, after consuming the command
// prompt. Never accept an insist bit from a client. Native insist steps carry
// payer/counting through save and replay; commit -> rememberUse records the
// turn flag and one public event only on acceptance.
export function offerWanglie(g:Game,b:Binding,use:Use,active=true,payer=use.actor,counted=active){
  if(!current(g,b) || !permits(g,b,use.actor,"use") || use.insist!=null)return "reject";
  if(!eligible(g,b,use.actor))return "normal";
  if(!g.scenario.training || g.prompt || !insist(g,use,active,payer,counted))return "reject";
  const prompt=(g as Game).prompt;
  if(prompt?.kind!=="pick")throw Error("Missing Wanglie decision");
  prompt.options[0].label="此牌不可响应，本回合不能再使用牌";
  return "offer";
}

// E3 host supplies a committed public event and a verified source binding.
export function voice(matchId:string,b:Binding,e:GameEvent){
  if(b.key===wanglie && e.type==="skill" && e.actor===b.owner && e.name==="往烈")
    return {matchId,seq:e.seq,committed:true,visibility:"public",address} as const;
}
