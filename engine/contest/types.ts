import { contests } from "../generated.ts";
import type { General, Seat } from "../cards.ts";

export type Plan = typeof contests[number];
export type Contest = Plan["key"];
export class LegacyCourtPenalty extends Error {}
const plans = new Map<Contest, Plan>(contests.map(p=>[p.key,p]));
export function planFor(key:Contest):Plan {
  const plan=plans.get(key);
  if(!plan) throw new Error("Unknown contest");
  return plan;
}

/** This is private engine state. Rotation, commander indices and reserves
 * are never forwarded wholesale to a spectator or a bot. */
export type ContestState = {
  /** Only set after the old 明忠 rule dictionary matches, during replay. */
  checkingLegacyCourt?:true;
  order:Seat[];
  cursor:number;
  leaders:Seat[];
  visible:boolean[];
  home:number[];
  benches:General[][];
  entering:(General|null)[];
  tokens:number[];
  rage:number[];
  intel:string[][];
  cells:number[];
  damage:number;
  stage:number;
  disguise:Seat;
  spared:boolean;
  bonus:number;
  /** Shared protection charges. Also records which two seats broke an alliance. */
  bonds:number;
  betrayal:readonly [Seat,Seat]|null;
  exchanges:Seat[];
  offers:readonly number[];
  lastDeployment:number;
};
export function branchContest(c:ContestState):ContestState {
  return {...c,exchanges:c.exchanges.slice(),visible:[...c.visible],benches:c.benches.map(row=>[...row]),entering:[...c.entering],
    tokens:[...c.tokens],rage:[...c.rage],intel:c.intel.map(row=>[...row]),cells:[...c.cells]};
}

export type ContestEffect =
  | { kind:"redraw"; actor:Seat; agreed?:boolean }
  | { kind:"support"; actor:Seat; amount:number; recover:boolean }
  | { kind:"clearDelay"; actor:Seat; cards:number[] }
  | { kind:"mission"; actor:Seat; choices?:string[]; refreshed?:boolean }
  | { kind:"talent"; actor:Seat; name:string }
  | { kind:"recon"; actor:Seat; target:Seat; agreed?:boolean }
  | { kind:"march"; actor:Seat; cell?:number }
  | { kind:"unveil"; actor:Seat }
  | { kind:"supply"; actor:Seat; target:Seat; card?:number }
  | { kind:"trade"; actor:Seat; target?:Seat; count?:number; taken?:number; returns?:number[] }
  | { kind:"ward"; actor:Seat }
  | { kind:"charge"; actor:Seat };
