import type {LouStep} from "./abilities/lou-runtime.ts";
import type { Loan,Exchange,Clash,Seizure } from "./abilities/seizure.ts";
import type { Endurance,EnduranceDecision } from "./abilities/endurance.ts";
import type { Hit } from "./abilities/injury.ts";
import type { LinkedEffect } from "./abilities/chain.ts";
import type { Rage,RageBill } from "./abilities/rage.ts";
import type { Camp,CampEvent,CampJob } from "./abilities/camp.ts";
import type { Tribute } from "./abilities/tribute.ts";
import type { Strategy,Stratagem,Fireline } from "./abilities/strategy.ts";
import type { Four } from "./abilities/four.ts";
import type { Forecast,Weather } from "./abilities/weather.ts";
import type { Matching } from "./abilities/deposits.ts";
import type { Fate,Sentence } from "./abilities/sentence.ts";
import type { Inspection } from "./abilities/inspection.ts";
import type { Pattern } from "./abilities/patterns.ts";
import type { Mask,MaskBook } from "./abilities/masks.ts";
import type { Bluff,Oath } from "./abilities/bluff.ts";
import type { Defiance } from "./abilities/defiance.ts";
import type { Strings } from "./abilities/strings.ts";
import type { SlotEffect } from "./abilities/slots.ts";
import type { Counsel } from "./abilities/counsel.ts";
import type { Writ } from "./abilities/writ.ts";
import type { Honor } from "./abilities/honor.ts";
import type { Study } from "./abilities/study.ts";
import type { Authority } from "./abilities/authority.ts";
import type { Vow } from "./abilities/vows.ts";
import type { FruitChange } from "./abilities/tokens.ts";
import type { Inquiry } from "./abilities/inquiry.ts";
import type { Provision } from "./abilities/provisions.ts";
import type { Maneuver } from "./abilities/maneuvers.ts";
import type { Receipt } from "./conversions.ts";
import type { Legacy } from "./abilities/awakening.ts";
import type { Control } from "./abilities/control.ts";
import type { Invasion } from "./abilities/invasion.ts";
import type { Payment } from "./abilities/payment.ts";
import type { Economy } from "./abilities/economy.ts";
import type { BusFrame } from "./triggers.ts";
import type { TraitJob } from "./traits.ts";
import type { ContestState, ContestEffect } from "./contest/types.ts";
import type { TalentJob } from "./abilities/jobs.ts";
import type { Key, Observation, Pack } from "./ruleset/language.ts";
import type { Edit } from "./status.ts";
import type { CardId, General, Nature, Role, Scenario, Seat, Slot, Suit, Team } from "./cards.ts";
import type { Tick } from "./schedule.ts";
import type { Transfer } from "./movement.ts";
import type { Delta } from "./health.ts";

import { phases, useTimings } from "./generated.ts";
import type { ruleTimings } from "./generated.ts";
export { phases, useTimings };
export type Phase = typeof phases[number];
export const phaseName: Record<Phase, string> = {
  prepare: "准备", judge: "判定", draw: "摸牌", play: "出牌", discard: "弃牌", end: "结束",
};
export type Result = Team | "draw" | "主忠" | "反贼" | "内奸";

import type {HaoOrder,HaoReceipt} from "./abilities/h4b-hao-binding.ts";
export interface Player {
  seat: Seat;
  team: Team;
  role?: Role;
  general?: General;
  partner?: General;
  concealed?: boolean;
  silenced?: boolean;
  resent?:boolean;
  mask?:{name:string;skill:string};
  h4honor?:number;
  h4gift?:readonly {card:number;receiver:number;turn:number;lost:boolean}[];
  yin?:boolean;
  disabled?:readonly Slot[];
  seized?:Loan;
  withheld?:string;
  benefit?:Slot;
  noJudge?:boolean;
  oranges?: number;
  strategy?:number;
  rage?:number;
  breaches?:readonly Seat[];
  nightmares?:number;
  endurance?:number;
  finalBlow?:true;
  pressure?:number;
  mountedSilence?:boolean;
  mouMarks?:number;
  mouGuardRound?:number;
  zhenExempt?:readonly number[];
  chunLost?:number;
  haoOrders?:readonly HaoOrder[];
  raided?: readonly Seat[];
  orders?: readonly {target:Seat;turn:number}[];
  spent?: readonly string[];
  fields?: readonly CardId[];
  /** Public deposits held for another player never contribute to personal piles. */
  escrow?: readonly CardId[];
  hp: number;
  maxHp: number;
  life: "alive" | "dying" | "dead";
  linked: boolean;
  faceDown: boolean;
  shield: number;
  hand: CardId[];
  equipment: Partial<Record<Slot, CardId>>;
  storage: CardId[];
  delays: { card: CardId; source: Seat; as?: string }[];
}

export interface Turn {
  xiaHarm?:number;
  anchor: Seat;
  number: number;
  round: number;
  seat: Seat;
  phase: Phase;
  skipped: Phase[];
  compulsory?: number;
  slain?:Seat;
  played?:number;
  fury?:"fire"|"thunder";
  directed?:number;
  suits?:readonly Suit[];
  reserveWine?:number;
  atlasWine?:number;
  lockedHand?:Seat;
  bans?:readonly {actor:Seat;target:Seat}[];
  harm?: number;
  threw?: boolean;
  scraps?: readonly CardId[];
  attacks: number;
  wine: boolean;
  drank: boolean;
  pending: boolean;
  extra: boolean;
  flags: string[];
}

export interface Use {
  actor: Seat;
  card: CardId;
  target: Seat | null;
  extra?: Seat[];
  bonus?: number;
  as?: string;
  judging?: boolean;
  rescuing?: boolean;
  atlasDrink?: boolean;
  materials?: CardId[];
  element?: Nature;
  h207Id?:number;
  checkedRedirect?: boolean;
  guarded?:boolean;
  checkedBow?:boolean;
  insist?:boolean;
  stance?:boolean;
  study?:boolean;
  advised?:boolean;
  disarmed?:boolean;
  taxed?:boolean;
  unanswerable?:boolean;
  chosen?:Seat[];
  checkedWeapon?: boolean;
  empowered?: boolean;
}

export type Timing = typeof ruleTimings[number];
export type Trace = { point: Timing; actor: Seat; target?: Seat | null; card?: CardId; as?: string;
  amount?: number; nature?: Nature };
export type Option = { label: string; card?: CardId; target?: Seat; cell?:number; priority?: number; steps: Effect[] };
export type Judge = { actor: Seat; reason: "定品" | "潜袭" | "筹策" | "delay" | "武魂" | "悲歌" | "双雄" | "屯田" | "八卦阵" | "洛神" | "铁骑" | "刚烈" | "暴虐" | "雷击";
  use?: Use; attack?: Attack; source?: Seat; assist?: Assist; ambushHit?:DamageEffect };
export type Attack = { kind: "attack"; source: Seat; target: Seat; card: CardId; damage: number; nature: Nature;
  h207Id?:number;
  ignoreArmor?: boolean; needed?: number; helpOffered?: boolean; as?: string; materials?: CardId[] };

// Only plain data can be suspended. The head of each response queue has
// priority; a new counter restarts priority around the table.
export type Defense =
  | { kind: "evade"; actor: Seat; source: Seat; card: CardId; damage: number; nature: Nature; attack: Attack; called?: boolean }
  | { kind: "duel"; actor: Seat; source: Seat; needed?: number; invasion?: boolean; card?: CardId; called?: boolean }
  | { kind: "borrow"; actor: Seat; source: Seat; target: Seat; called?: boolean };
export type Request = Defense | { kind: "lordAttack"; actor: Seat; target: Seat };
export type Assist = { kind: "assist"; actor: Seat; request: Request; rest: Seat[]; checked?: boolean };

export type Prompt =
  | { kind: "draft"; actor: Seat }
  | { kind: "pick"; actor: Seat; title: string; options: Option[]; keji?: true }
  | { kind: "play"; actor: Seat }
  | { kind: "discard"; actor: Seat; count: number }
  | Defense | Assist
  | { kind: "counter"; actor: Seat; use: Use; cancelled: boolean; rest: Seat[]; chain?: Use[] }
  | { kind: "rescue"; actor: Seat; target: Seat; source: Seat | null; rest: Seat[] };

export type Action = { actor: Seat; at: number } & (
  | { type: "choose"; index: number }
  | { type: "activate"; name: string }
  | { type: "play"; card: CardId; target: Seat | null; extra?: Seat[]; as?: string; materials?: CardId[]; via?: "msgs-2468-classic/sk-2469" }
  | { type: "recast"; card: CardId }
  | { type: "end" }
  | { type: "discard"; card: CardId }
  | { type: "respond"; card: CardId; as?: string; materials?: CardId[]; via?: "msgs-2468-classic/sk-2469" }
  | { type: "pass" }
);

export type Response = Exclude<Prompt, { kind: "play" | "discard" | "draft" | "pick" }>;
export type Reply = Extract<Action, { type: "respond" }>;

import type {H4Step} from "./abilities/h4-pilot.ts";

import type {XiaStep} from "./abilities/h4b-xia.ts";
import type {MouTicket,MouConsume} from "./abilities/h4b-mou-cao-binding.ts";
import type {MouCaoStep} from "./abilities/h4b-mou-cao.ts";
import type {ZhenStep} from "./abilities/h4b-zhen.ts";
import type {ChunStep} from "./abilities/h4b-chun.ts";
import type {HaoStep} from "./abilities/h4b-hao.ts";
export type Effect =
  | import("./abilities/zhou-classic.ts").ZhouClassicStep
  | import("./abilities/caoang.ts").CaoAngStep
  | import("./abilities/xia-closing-pilot.ts").XiaStep
  | XiaStep
  | LouStep
  | MouCaoStep
  | ZhenStep
  | import("./abilities/guan.ts").GuanStep
  | import("./abilities/kuai.ts").H4B2Step
  | ChunStep
  | HaoStep
  | H4Step
  | import("./abilities/h4a.ts").H4AStep
  | import("./abilities/h4b-cao-xiu.ts").CaoXiuStep
  | import("./abilities/h4b-han.ts").HanStep
  | import("./abilities/h4c-sun-liu.ts").SunLiuStep
  | import("./abilities/h4b-chen.ts").ChenStep
  | import("./abilities/h2-yang-compare.ts").CompareStep
  | import("./abilities/h2-qian.ts").QianStep
  | import("./abilities/h2-qian.ts").QianShieldStep
  | Endurance
  | Rage
  | Economy | Payment | Invasion | Seizure
  | {kind:"blackPair";actor:Seat}
  | Strategy
  | LinkedEffect | CampJob | Tribute | Four | Forecast | Matching | Sentence | Inspection | Mask | Bluff | Defiance | {kind:"distress";target:Seat;source:Seat|null}
  | Strings | SlotEffect | {kind:"insight";actor:Seat} | Counsel | Honor | Writ | Study | Authority | Vow | Legacy | Maneuver | Provision | Inquiry | {kind:"closeOrders";actor:Seat}
  | Control
  | TalentJob
  | ContestEffect
  | TraitJob
  | { kind: "resolveReply"; prompt: Response; reply: Reply }
  | { kind:"bus"; frame:BusFrame }
  | { kind:"targetCheck"; use:Use }
  | { kind:"closeDrink" }
  | { kind: "phaseBody"; phase: Phase }
  | import("./phase-hooks.ts").PhaseCursor
  | { kind: "start"; seat: Seat; extra?: boolean }
  | { kind: "phase"; phase: Phase; checked?: boolean }
  | { kind: "skip"; phase: Phase }
  | { kind: "resume" }
  | { kind: "next"; after: Seat }
  | { kind: "judge"; card: CardId }
  | { kind: "settle"; card: CardId }
  | { kind: "target"; use: Use }
  | { kind: "validate"; use: Use }
  | { kind: "apply"; use: Use }
  | { kind: "cancel"; use: Use }
  | { kind: "transfer"; use: Use }
  | { kind: "time"; point: Timing; use: Use }
  | { kind: "launch"; use: Use }
  | { kind: "commitPlay"; use: Use }
  | { kind: "request"; request: Request; seats: Seat[] }
  | { kind: "helped"; request: Request }
  | Assist
  | { kind: "twin"; source: Seat; target: Seat }
  | { kind: "silver"; actor: Seat }
  | { kind: "borrow"; actor: Seat; source: Seat; target: Seat }
  | { kind: "show"; actor: Seat; card: CardId; source: Seat; cause: CardId }
  | { kind: "take"; actor: Seat; target: Seat; card: CardId | null; obtain: boolean }
  | { kind: "discard"; actor: Seat; card: CardId }
  | { kind: "draw"; actor: Seat; count: number; chenReward?:boolean }
  | { kind: "heal"; actor: Seat; amount: number }
  | { kind: "market"; actor: Seat; card: CardId }
  | { kind: "skill"; actor: Seat; name: string }
  | { kind: "logSkill"; actor: Seat; name: string; origin?:Extract<EventData,{type:"skill"}>["origin"] }
  | { kind: "flag"; name: string }
  | { kind: "afterDamage"; actor: Seat; source: Seat | null; amount: number; card?: CardId; materials?: CardId[];
      mouTicket?:number; yangSeq?:number; reaction?: "奸雄" | "遗计" | "反馈" | "刚烈" }
  | { kind: "stars"; actor: Seat; remaining: CardId[]; top: CardId[]; bottom: CardId[];
      look?: number; keep?: number; title?: string; repeat?:boolean }
  | { kind: "bequeath"; actor: Seat; left: number; ids?: CardId[] }
  | import("./abilities/h2-yang-borrow.ts").YangBorrowStep
  | import("./abilities/h2-jie-dai.ts").JieDaiStep
  | import("./abilities/h3-yue.ts").YueStep
  | import("./abilities/raid-window.ts").RaidEffect
  | import("./abilities/loyalty-window.ts").LoyaltyEffect
  | import("./abilities/pilot-windows.ts").PilotEffect
  | import("./abilities/h207.ts").Choice
  | {kind:"sun"; choice:"self"|"patient"|"draw"|"pass"}
  | import("./abilities/li-cheng.ts").LCStep
  | import("./abilities/xi-yang.ts").XYStep
  | import("./abilities/msgs-2828.ts").BingEffect
  | import("./abilities/deng.ts").DengEffect
  | import("./abilities/du-zhong.ts").DZStep
  | import("./abilities/pang-pilot.ts").DeathChoice
  | import("./abilities/guo-pilot.ts").GuoStep
  | import("./abilities/sima-pilot.ts").SimaChoice
  | import("./abilities/cai-pilot.ts").CaiStep
  | import("./abilities/cao-pilot.ts").CaoStep
  | import("./abilities/rong.ts").RongChoice
  | { kind:"grantCommit"; actor:Seat; cards:number[] }
  | { kind: "fleetCommit"; actor:Seat; name:string; targets:Seat[] }
  | { kind: "selectSkill"; name: string; actor: Seat; cards: CardId[]; targets: Seat[] }
  | { kind: "gift"; actor: Seat; target: Seat; cards: CardId[] }
  | { kind: "guess"; actor: Seat; target: Seat; suit?: Suit }
  | { kind: "store"; actor: Seat; card: CardId; target: Seat }
  | { kind: "judgeStart"; judge: Judge }
  | { kind: "replaceJudge"; judge: Judge; revealed: CardId; seats: Seat[] }
  | { kind: "judgeResult"; judge: Judge; revealed: CardId }
  | { kind: "swapJudge"; actor: Seat; card: CardId; old: CardId; name: string }
  | { kind: "retaliate"; actor: Seat; target: Seat }
  | { kind: "gain"; actor: Seat; card: CardId }
  | { kind: "judgeReward"; actor: Seat; card: CardId }
  | { kind: "evade"; attack: Attack }
  | { kind: "hit"; attack: Attack }
  | { kind: "miss"; attack: Attack }
  | { kind: "ice"; source: Seat; target: Seat; left: number }
  | { kind: "perform"; use: Use }
  | { kind: "counter"; use: Use; cancelled: boolean; seats: Seat[]; chain?: Use[] }
  | Attack
  | { kind: "duel"; source: Seat; target: Seat; needed?: number; invasion?: boolean; card?: CardId }
  | DamageEffect
  | { kind: "applyDamage"; hit: DamageEffect; accepted?: boolean; after?:"redirect"|"enhance"|"prevent"; ambushChecked?:boolean }
  | { kind: "cohortAmbush"; hit:DamageEffect }
  | { kind: "loseHp" | "loseMaxHp"; target: Seat; amount: number }
  | { kind: "extraTurn"; target: Seat }
  | { kind: "rescue"; source: Seat | null; target: Seat; seats: Seat[] };

export type DamageEffect = {
  kind: "damage"; source: Seat | null; target: Seat; damage: number; nature: Nature;
  counsel?:boolean;
  spread: boolean; propagated?: boolean; ignoreArmor?: boolean; card?: CardId; materials?: CardId[]; slash?: boolean; invasion?: boolean;
};

export type EventData =
  | { type: "turn" | "dying" | "penalty"; actor: Seat }
  | { type: "death" | "selected"; actor: Seat; voiceOrigins?:readonly import("./voice-origin.ts").LifecycleVoiceOrigin[] }
  | { type: "skill"; actor: Seat; name: string;
      origin?:{versionKey:string;skillId:string;sourceId:"printed"|"sk-265"|"sk-3122";branchId:string} |
        {versionKey:"msgs-3004-classic";skillId:"sk-3007";sourceId:"derived";branchId:"base"} }
  | { type: "take"; actor: Seat; target: Seat; card: CardId | null; obtain: boolean }
  | { type: "judge"; actor: Seat; name: string; card: CardId }
  | { type: "phase" | "skip"; actor: Seat; phase: Phase }
  | { type: "draw" | "heal" | "shield" | "loseHp" | "gainMaxHp" | "loseMaxHp"; actor: Seat; amount: number }
  | { type: "play"; actor: Seat; card: CardId; target: Seat | null; as?: string; extra?: Seat[] }
  | { type: "discard" | "broken" | "cancel" | "respond" | "recast" | "reveal" | "immune"; actor: Seat; card: CardId; as?: string }
  | { type: "judgement"; actor: Seat; card: CardId; revealed: CardId | null; hit: boolean }
  | { type: "link" | "flip"; actor: Seat; active: boolean }
  | { type: "absorb"; actor: Seat; amount: number; card: CardId }
  | { type: "damage"; actor: Seat; source: Seat | null; amount: number; nature: Nature }
  | { type: "shuffle" }
  | { type: "result"; winner: Result; voiceOrigins?:readonly import("./voice-origin.ts").LifecycleVoiceOrigin[] };

export type GameEvent = EventData & { seq: number; turn: number };

import type {XiaState} from "./abilities/h4b-xia-binding.ts";
export interface Game {
  yuePending?:import('./abilities/h3-yue.ts').YuePending;
  yueReceipt?:import('./abilities/h3-yue.ts').YueReceipt;
  jieDai?:import('./abilities/msgs-1556.ts').DaiState;
  jieDaiPaid?:number;
  yangBorrowClosed?:number[];
  yangDamage?:import('./abilities/h2-yang-borrow.ts').YangDamage[];
  yangReceipt?:import('./abilities/h2-yang-borrow.ts').YangReceipt;
  yangEquipment?:import('./abilities/h2-yang-borrow.ts').YangEquipTicket[];
  qianAskedTurn?:number;
  qianDoneTurn?:number;
  qianShieldReceipt?:import("./abilities/h2-qian.ts").QianShieldReceipt;
  qianCompare?:import("./abilities/private-compare.ts").ComparePending;
  qianOutcome?:import("./abilities/private-compare.ts").CompareOutcome;
  qianWards?:import("./abilities/h2-qian.ts").QianWard[];
  qianPrevented?:import("./abilities/h2-qian.ts").QianPrevention[];
  qianExpired?:(import("./abilities/h2-qian.ts").QianWard&{closed:number})[];
  qianLoss?:import("./abilities/h2-qian.ts").QianLoss[];
  qianDiscard?:{owner:number;card:number;rngBefore:number;rngAfter:number};
  privateCompare?:import("./abilities/private-compare.ts").ComparePending;
  compareOutcome?:import("./abilities/private-compare.ts").CompareOutcome;
  chenDing?:import("./abilities/chen-judge-ledger.ts").ChenDingState;
  chenReward?:import("./abilities/chen-judge-ledger.ts").ChenReward;
  chenJournal?:import("./abilities/chen-judge-ledger.ts").ChenDingEntry[];
  hanSupplies?:{card:number;target:number}[];
  mouTickets?:readonly MouTicket[];
  mouCreated?:MouTicket[];
  mouConsumed?:MouConsume[];
  awakeningProof?:{patient:number;prefix:number};
  applied?:import("./impact.ts").Applied[];
  absorbed?:import("./impact.ts").Interruption[];
  qingBatch?:import("./abilities/discard-budget.ts").ClosingBatch;
  qingLedger?:import("./abilities/discard-budget.ts").RoundLedger;
  xia?:XiaState;
  lou14393?:readonly number[];
  mao?:import("./abilities/msgs-2828.ts").MaoState;
  h109c?:import("./abilities/ma-gift.ts").Mark;
  h108c?:import("./abilities/h108c.ts").State;
  h108b?:import("./abilities/h108b.ts").State;
  h207?:import("./abilities/h207.ts").Window;
  raid?:import("./abilities/raid-window.ts").RaidState;
  guo?:import("./abilities/msgs-17464.ts").GuoState;
  loyalty?:import("./abilities/loyalty-window.ts").LoyaltyState;
  commandHero?:import("./abilities/msgs-3670.ts").Command;
  duReward?:{owner:number;holder:number;cards:readonly number[]};
  h108a?:import("./abilities/h108a.ts").State;
  xi3956?:import("./abilities/msgs-3956.ts").XiState;
  lcTraps?:readonly {actor:number;card:number;name:string}[];
  cai?:import("./abilities/msgs-3807.ts").Cai3807;
  feint3833?:{actor:number;target:number;turn:number;depth:number};
  rongResult?:{target:number;branch:string};
  rongSkips?:number[];
  atlasRank?: number;
  seed: number;
  scenario: Scenario;
  contest?:ContestState;
  readonly rules: Pack;
  ruleMarks: Key[];
  patterns?:Pattern[];
  rotated?:Seat;
  stratagem?:Stratagem;
  fireline?:Fireline;
  disarms?:number[];
  camp?:Camp;
  camps?:CampEvent[];
  sky?:Weather;
  fate?:Fate;
  verdictAt?:number;
  masks?:MaskBook;
  oath?:Oath;
  veil?:{card:number;face:number};
  attempts?:{actor:Seat;current?:string;declined:readonly string[]};
  notifiedRound?:number;
  journal: Observation[];
  rng: number;
  revision: number;
  players: Player[];
  edits: Edit[][];
  changes: Delta[][];
  hits?:Hit[];
  settledHits?:Hit[];
  exchange?:Exchange;
  clashes?:Clash[];
  enduranceUse?:EnduranceDecision;
  tokens?: FruitChange[];
  ragePaid?: RageBill;
  thresholds?:Partial<Record<Seat,number>>;
  modes: number[];
  bonuses: number;
  transfers: Transfer[];
  haoReceipts?: HaoReceipt[];
  manDecision?:import("./abilities/msgs-3300.ts").ManDecision;
  initialOrder: number[];
  ticks: Tick[];
  deaths: {victim:Seat; credit:Seat | null; start:number; stop:number}[];
  first: Seat;
  draft: { pool: General[][]; order: Seat[]; shared?: General[] } | null;
  extraTurns: Seat[];
  turn: Turn;
  drawPile: CardId[];
  discardPile: CardId[];
  resolving: CardId[];
  receipts?:readonly Receipt[];
  market: CardId[];
  trace: Trace[];
  stack: Effect[];
  prompt: Prompt | null;
  result: Result | null;
  winners: Seat[];
  events: GameEvent[];
  sequence: number;
}
