import type { Effect, Game, Use } from "../model.ts";
import { def } from "../zones.ts";
import { rule } from "../vm.ts";
import { flag, show } from "./jobs.ts";
import { has } from "./loadout.ts";

// BWIKI 440@37320. The host supplies the authenticated E1 seat and E2 key.
// Replace the standard 观星 opening for this print, do not run both windows.
export const versionKey="msgs-440-classic";
export const zhuge={
  guanxing:versionKey+"/sk-3472", // 23355
  kongcheng:versionKey+"/sk-3473", // 19851
} as const;
type Trigger={key:string;owner:number;at:number};

function active(g:Game,e:Trigger,key:string){
  return g.result===null && e.key===key && e.at===g.revision && g.players[e.owner]?.life==="alive";
}

// Steps in execution order. Only the engine's private stars prompt carries
// the actual card IDs. The turn markers survive serialization and clear at
// turn change. Do not attribute a different skill's bottom marker to this one.
export function guanxing(g:Game,e:Trigger,accept:boolean):Effect[]|undefined{
  const {flags,phase,seat,skipped}=g.turn;
  if(!active(g,e,zhuge.guanxing) || seat!==e.owner || skipped.includes(phase) ||
    !has(g.players[seat],"观星") || (phase!=="prepare" && phase!=="end"))return;
  const opened=e.key+"/opened",asked=e.key+"/"+phase;
  if(flags.includes(asked) || phase==="end" &&
    (!flags.includes(opened) || !flags.includes("尽置底")))return;
  const steps=[flag(asked)];
  if(!accept)return steps;
  const count=g.players.filter(p=>p.life!=="dead").length;
  if(phase==="prepare" && !flags.includes("尽置底"))steps.push(flag(opened));
  steps.push(show(seat,"观星"),{kind:"stars",actor:seat,look:rule("survey",count),
    remaining:[],top:[],bottom:[],repeat:phase==="prepare"});
  return steps;
}

// Call separately for each proposed primary, additional or redirected seat,
// before locking the target list. Do not nullify an already resolving slash
// merely because its target spent the last hand card after being chosen.
export function kongcheng(g:Game,e:Trigger,use:Use){
  if(!active(g,e,zhuge.kongcheng) || use.target!==e.owner ||
    g.players[e.owner].hand.length || !has(g.players[e.owner],"空城"))return false;
  const effect=def(g,use).effect;
  return effect.kind==="challenge" || effect.kind==="attack" && effect.aim==="other";
}
