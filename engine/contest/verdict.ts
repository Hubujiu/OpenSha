import { enqueueEffects } from "../atomic/stack.ts";
import {announceSkill,applyDraw,debitOwned} from "../atomic/apply.ts";
import {atom} from "../atomic/commands.ts";
import type { Game, Player } from "../model.ts";
import type { Seat } from "../cards.ts";
import {hostCards} from "../atomic/card-boundaries.ts";
import {emit,randomIndex} from "../zones.ts";
import { rule } from "../vm.ts";
import { finish } from "../identity.ts";
import { LegacyCourtPenalty, planFor } from "./types.ts";
import { startingHp } from "./opening.ts";
import { reenter } from "./grid.ts";

const teams=(ps:Player[])=>[...new Set(ps.map(p=>p.team))];

export function raceScores(g:Game) {
  const totals=[0,0,0,0];
  for(const p of g.players) totals[p.team]+=g.contest!.tokens[p.seat];
  return totals;
}

/** Return the sides still in contention. A queued replacement counts as
 * present, but cannot be targeted or answer an old occupant's questions. */
export function contenders(g:Game,roundStart=false):number[] {
  const c=g.contest!, plan=planFor(g.scenario.contest!);
  const living=g.players.filter(p=>p.life!=="dead" || c.entering[p.seat]!=null);
  const sides=teams(living);
  if(plan.key==="siege" && c.betrayal)return [0];
  if(plan.key==="reserves" || plan.key==="squads") {
    const failed=g.players.find(p=>p.life==="dead" && !c.entering[p.seat]);
    if(failed) return [failed.team===0 ? 1 : 0];
  }
  switch(plan.goal) {
    case "captain":return teams(living.filter(p=>c.leaders.includes(p.seat)));
    case "court":{
      if(!living.some(p=>p.role==="主公")) return [living.length===1 && living[0].role==="内奸" ? 2 : 1];
      return sides;
    }
    case "triad":{
      const commanders=living.filter(p=>c.leaders.includes(p.seat));
      if(!commanders.length) return living.length && living.every(p=>p.team===2) ? [2] : [];
      return [...teams(commanders),...(sides.includes(2) ? [2] : [])];
    }
    case "race":{
      if(roundStart) {
        const scored=raceScores(g).findIndex(n=>n>=4);
        if(scored!==-1) return [scored];
      }
      return sides;
    }
    default: return sides;
  }
}

export function resolveContest(g:Game,roundStart=false) {
  const sides=contenders(g,roundStart);
  const code=rule("contestResult",sides.length,sides[0]??0);
  if(code===1) finish(g,"draw",[]);
  if(code>=2) finishTeam(g,code-2);
}
function finishTeam(g:Game,team:number) {
  finish(g,team,g.players.filter(p=>p.team===team).map(p=>p.seat));
}

function discardAll(g:Game,p:Player) {
  emit(g,{type:"penalty",actor:p.seat});
  for(const id of [...p.hand,...Object.values(p.equipment)]) debitOwned(g,p.seat,id);
}

function moveTokens(g:Game,from:Player,to:Player,wanted:number) {
  const c=g.contest!;
  const count=rule("capture",c.tokens[from.seat],wanted);
  if(!count || from===to) return;
  c.tokens[from.seat]-=count;
  c.tokens[to.seat]+=count;
  announceSkill(g,atom.announce(to.seat,"夺宝 × "+count));
  if(from.team!==to.team) for(const p of g.players)
    if(p.team===to.team && p.life==="alive") applyDraw(g,atom.draw(p.seat,count));
}

export function raid(g:Game,from:Player,to:Player) {
  if(from.team!==to.team && to.life==="alive") moveTokens(g,from,to,1);
}

function distribute(g:Game,victim:Player,killer?:Player) {
  const tokens=g.contest!.tokens;
  if(killer && killer.team!==victim.team) return moveTokens(g,victim,killer,5);
  const options=g.players.filter(p=>p.life!=="dead" && (!killer || p.team!==victim.team));
  if(!options.length || (!tokens[victim.seat] && (!killer || !tokens[killer.seat]))) return;
  const high=Math.max(...options.map(p=>tokens[p.seat]));
  const leaders=options.filter(p=>tokens[p.seat]===high);
  const recipient=leaders.length===1 ? leaders[0] : options[randomIndex(g,options.length)];
  moveTokens(g,victim,recipient,5);
  if(killer) moveTokens(g,killer,recipient,5);
}

/** After death has been recorded and before the old zones are cleared. */
export function contestDeath(g:Game,p:Player,source:Seat|null) {
  const c=g.contest!, key=g.scenario.contest!, plan=planFor(key);
  const killer=source!==null && g.players[source].life==="alive" ? g.players[source] : undefined;
  const living=g.players.filter(q=>q.life!=="dead");
  const friends=living.filter(q=>p.team===q.team);
  const enemy=killer && killer.team!==p.team;
  c.visible[p.seat]=true;
  if(key==="siege" && killer && killer!==p && !enemy) {
    c.betrayal=[killer.seat,p.seat];
    announceSkill(g,atom.announce(killer.seat,"内讧 · 溃败"));
  }
  if(key==="race") distribute(g,p,killer);
  if(key==="court" && p.seat===g.first) c.visible[c.leaders[0]]=true;
  if(plan.bench) {
    const row=[p,...friends].map(q=>c.benches[q.seat]).find(b=>b.length);
    if(row && rule("canSubstitute",row.length,Number(g.result!==null))) {
      c.entering[p.seat]=row.shift()!;
    }
  }
  resolveContest(g);
  if(g.result!==null) return;
  const friend=friends[0];
  if(key==="stratagem" && living.length<=g.players.length-2 && !c.visible[c.leaders[0]])
    enqueueEffects(g,{kind:"unveil",actor:c.leaders[0]});
  if(friend && key==="pairs") enqueueEffects(g,{kind:"support",actor:friend.seat,amount:1,recover:false});
  if(friend && (key==="landlord" || key==="allies" || key==="auction" || (key==="siege" && g.turn.round<3)))
    enqueueEffects(g,{kind:"support",actor:friend.seat,amount:2,recover:true});
  if(!killer) return;
  const commander=c.leaders.includes(killer.seat);
  switch(key) {
    case "court":
      if(p.role==="反贼") applyDraw(g,atom.draw(killer.seat,3));
      if(p.role==="忠臣" && killer.role==="主公") {
        // Killing the open loyalist has already revealed the lord above.
        // An earlier public penalty would identify a still-hidden lord.
        if(c.visible[killer.seat]) discardAll(g,killer);
        else if(c.checkingLegacyCourt)
          throw new LegacyCourtPenalty("This save applied a loyalist penalty to a hidden lord");
      }
      break;
    case "crossing":
      if(enemy) {
        hostCards(g,"deathReward",p.seat,killer.seat);
      } else discardAll(g,killer);
      break;
    case "banner":
      if(enemy) applyDraw(g,atom.draw(killer.seat,rule("rally",friends.length,living.length-friends.length)));
      else if(commander) discardAll(g,killer);
      break;
    case "command":applyDraw(g,atom.draw(killer.seat,2));break;
    case "reserves":case "squads":
      if(enemy) applyDraw(g,atom.draw(killer.seat,3));
      else discardAll(g,killer);
      break;
    case "factions":case "openFactions":case "mixedFactions":case "adaptive":
      if(enemy) applyDraw(g,atom.draw(killer.seat,1+friends.length));
      else discardAll(g,killer);
      break;
    case "melee":case "chess":case "chessLeader":case "chessWing":if(enemy) applyDraw(g,atom.draw(killer.seat,1));break;
  }
}

/** A replacement waits until the ordinary turn boundary. The outgoing
 * body stays dead while duel, chain, judgment and suspended jobs unwind. */
export function advanceContest(g:Game) {
  const c=g.contest!;
  for(const p of g.players) {
    const h=c.entering[p.seat];
    if(!h) continue;
    c.entering[p.seat]=null;
    c.lastDeployment=g.turn.round;
    if(planFor(g.scenario.contest!).grid)reenter(g,p.seat);
    p.general=h;
    p.life="alive";
    p.hp=p.maxHp=startingHp(g,p);
    announceSkill(g,atom.announce(p.seat,"接阵 · "+h.name));
    applyDraw(g,atom.draw(p.seat,g.scenario.initialHand));
  }
  for(let step=0;step<c.order.length;step++) {
    c.cursor=(c.cursor+1)%c.order.length;
    if(c.cursor===0) {
      g.turn.round++;
      resolveContest(g,true);
      if(g.result!==null) return;
    }
    const seat=c.order[c.cursor];
    if(g.players[seat].life!=="dead") {
      enqueueEffects(g,{kind:"start",seat});
      return;
    }
  }
  throw new Error("No surviving seat in contest order");
}
