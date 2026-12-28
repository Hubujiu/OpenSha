/** Wire types shared with formal/OpenSha/Ruleset. No Game, Effect,
 * arbitrary JS function, source string, card id or stack access in a rule. */
import type { Nature } from "../cards.ts";
import type { ruleQueries, ruleTimings } from "../generated.ts";

export type Key = { owner: number; id: number };
export type Who = "owner" | "actor" | "target" | "current" | { seat: { index: number } };
export type Binding = Exclude<Who,"owner"> | "every" |
  { general: { name:string } } | { skill: Named } | { equipment: { name:string } } | { card: { name:string } };
type Subject = { who: Who };
type Named = { name:string };
type Amount = { n:number };
type Quantity = Subject & Amount;
export type Guard =
  | { takesPart:Subject } | { isActor:Subject } | { isTarget:Subject } | { isTurn:Subject }
  | { living:Subject } | { injured:Subject } | { linked:Subject } | { faceDown:Subject }
  | { sourceDamageOccurred:Subject & { occurred:boolean } }
  | { hpAtMost:Quantity } | { handAtLeast:Quantity } | { equipped:Subject & Named } | { hasSkill:Subject & Named }
  | { isCard:Named } | { family:Named } | { turnIs:Amount } | { amountAtLeast:Amount }
  | { unmarked:Amount } | { marked:Amount } | "plainTurn";

export type Operation =
  | { draw:Quantity } | { heal:Quantity } | { damage:Quantity & { element:Nature } }
  | { loseHp:Quantity } | { loseMaxHp:Quantity } | { extraTurn:Subject }
  | { takeJudgement:Subject } | { mark:Amount } | "announce" | { signal:Named };

export type Program = "skip" | { act:{effect:Operation} }
  | { seq:{first:Program; rest:Program} }
  | { branch:{test:Guard; yes:Program; no:Program} }
  | { ask:{yes:Program; no:Program} };

export type Edit = { set:Amount } | { add:Amount } | { floor:Amount } | { ceiling:Amount } | { fix:Amount };
export type Query = typeof ruleQueries[number];
export type Window = typeof ruleTimings[number] | `signal/${string}`;
export type Rule = {
  id:number;
  point: Window | Query;
  bindTo:Binding;
  order:{ layer:number; priority:number; later:boolean };
  requireAll:readonly Guard[];
  replace:Edit | null;
  body:Program;
};
export type Library = readonly Rule[];
export type Caption = { id:number; title:string; description:string };
export type Pack = { version:1; rules:Library; labels:readonly Caption[] };

export type PublicSeat = {
  alive:boolean; hp:number; cap:number; hand:number; general:string;
  equipment:string[]; linked:boolean; faceDown:boolean; partner?:string;
  skills?:readonly string[]; silenced?:boolean;
};
export type View = {
  people:PublicSeat[]; anchor:number; turn:number; extra:boolean; marks:readonly Key[]; stopped:boolean;
  stock:number; processing:number[]; extras:number[];
  /** Missing/null is unknown, not an empty source history. */
  damageSources?: readonly number[] | null;
};
export type Signal = {
  point:Rule["point"]; actor:number; target:number|null;
  name:string; family:string; amount:number; card:number|null;
};
export type Note =
  | { opened:{event:Signal; anchor:number; keys:Key[]} }
  | { entered:{key:Key} } | { omitted:{key:Key} }
  | { execute:{key:Key; effect:Operation} }
  | { returned:{key:Key} } | { closed:{event:Signal} };
export type Label = { automatic:{note:Note} } | { answer:{key:Key; yes:boolean} };

/** A primitive may suspend its parent to start other native windows.
 * Outputs are public views only; cards in private hands never cross the port. */
export type Observation =
  | { begin:{initial:View; event:Signal} }
  | { step:{label:Label} }
  | { output:{view:View} }
  | "finish"
  | { query:{view:View; event:Signal; lo:number; hi:number; result:number} };
