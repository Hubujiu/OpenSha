import {jianshuIdentity,zhenlueIdentity} from "./abilities/yongdi-binding.ts";
import {yongdiIdentity,yongdiHero,yongdiVersion} from "./abilities/yongdi-binding.ts";
import {hanHero} from "./abilities/h4b-han-binding.ts";
import {caoXiuHero} from "./abilities/h4b-cao-xiu-binding.ts";
import {guoH4a} from "./abilities/h4a-guo-binding.ts";
import {caoH4a} from "./abilities/h4a-cao-binding.ts";
import {manH4a} from "./abilities/h4a-man-binding.ts";
import {louHero} from "./abilities/lou-binding.ts";
import {h4Heroes} from "./abilities/h4-c26.ts";
import {cohort,maDai,cohortRiding} from "./abilities/h110-cohort-binding.ts";
import {mouCao} from "./abilities/h4b-mou-cao-binding.ts";
import {renHero} from "./abilities/h4b-ren.ts";
import {zhenHero} from "./abilities/h4b-zhen-binding.ts";
import {chunHero} from "./abilities/h4b-chun-binding.ts";
import {haoHero} from "./abilities/h4b-hao-binding.ts";
import {xiaHero} from "./abilities/h4b-xia-binding.ts";
import {wuBan,jinRules} from "./abilities/h109-binding.ts";
import {ma,maRule,huang} from "./abilities/h207-binding.ts";
import {pang,riding} from "./abilities/msgs-2200.ts";
import { pilotRoster, trialRoster, roster } from "./generated.ts";
import {staticSeatRingId,staticSeatRing,sameSeatRing,validSeatRing,baiyiSeatRingId,seating} from "./seat-ring.ts";
import {third} from "./abilities/h3-third.ts";
import { definePack,loadPack } from "./ruleset/pack.ts";
import { planFor } from "./contest/types.ts";
import type { Contest } from "./contest/types.ts";

/** Only primitives live here. Names, card counts, seats and numbers belong
 * to the supplied scenario; a CardId is an index into its physical cards. */
export type Seat = number;
export type CardId = number;
export type Team = number;
export type Nature = "normal" | "fire" | "thunder";
export type Slot = "weapon" | "armor" | "offensive" | "defensive" | "treasure";
export type Role = "主公" | "忠臣" | "反贼" | "内奸";
export type General = {
  readonly versionKey?: string;
  readonly name: string;
  readonly hp: number;
  readonly gender: "男" | "女";
  readonly faction: "魏" | "蜀" | "吴" | "群";
  readonly skills: readonly string[];
  /** Public subscriptions declared by a portable table. Not native abilities. */
  readonly portable?: readonly string[];
};
export type Suit = "♠" | "♥" | "♣" | "♦";
export type Condition = {
  suit?: Suit;
  color?: "red" | "black";
  min?: number;
  max?: number;
  not?: boolean;
};

export type Hit = { kind: "damage"; amount: number; nature: Nature };
export type Behaviour =
  | { kind: "attack"; nature: Nature; amount: number; aim: "other" | "allOthers"; ranged: boolean; limited: boolean }
  | { kind: "evade" | "counter" | "wine" | "borrow" | "fireAttack" | "harvest" | "invasion" | "massHeal" }
  | { kind: "remove"; obtain: boolean; distance?: number }
  | { kind: "recover"; amount: number; selfOnly?: boolean }
  | { kind: "draw"; amount: number }
  | { kind:"program"; aim:"self" | "any" | "other" | "allOthers" }
  | { kind: "challenge" }
  | { kind: "status"; flag: "linked" | "faceDown"; aim: "any" | "other"; recast?: boolean }
  | { kind: "equipment"; slot: Slot; value: number; consumable?: boolean }
  | { kind: "delay"; when: Condition; then: Hit | { kind: "skip"; phase: "draw" | "play" };
      distance?: number; lightning?: boolean };

export interface Card {
  readonly name: string;
  readonly suit: Suit;
  readonly rank: number;
  readonly effect: Behaviour;
  readonly counterable?: boolean;
  readonly family?: "基本" | "锦囊" | "延时" | "装备";
}

export interface Scenario {
  /** A stable identifier including the revision of this rule set. */
  readonly id: string;
  readonly seatRing?:readonly Seat[];
  readonly seats: readonly { team: Team; maxHp: number; general?:General }[];
  readonly cards: readonly Card[];
  readonly initialHand: number;
  readonly drawCount: number;
  readonly attackLimit: number;
  readonly baseRange: number;
  readonly identity?: { roles: readonly Role[]; generals: readonly General[] };
  readonly contest?: Contest;
  readonly opener?: number;
  /** Explicit, face-up loadouts used for reproducible skill trials. */
  readonly training?: { captain:Seat|null };
  /** Portable, local JSON. Callbacks are never accepted. */
  readonly rulePack?: string;
}

export const isBlack = (c: Card) => c.suit === "♠" || c.suit === "♣";
export const pip = (c: Card) => c.suit + (["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][c.rank]);

export function matches(card: Card, rule: Condition): boolean {
  const match = (!rule.color || (isBlack(card) ? "black" : "red") === rule.color)
    && (!rule.suit || card.suit === rule.suit)
    && card.rank >= (rule.min ?? 1) && card.rank <= (rule.max ?? 13);
  return rule.not ? !match : match;
}

export const h3Identity=(key:string|undefined)=>third.some(h=>h.versionKey===key) || key==="msgs-3602-classic" ||
  key==="msgs-3807-classic" || key==="msgs-3833-classic";
export const standardPilot=(key:string|undefined)=>key==="msgs-3670-classic" ||
  key==="msgs-2973-classic" || key==="msgs-12409-classic";
export const wuPack=()=>definePack(jinRules);
export const maPack=()=>definePack([maRule]);
export const cohortMaPack=()=>definePack([cohortRiding]);
export const pangPack=()=>definePack([{...riding,requireAll:[...riding.requireAll]}]);
export function checkScenario(s: Scenario) {
  const count = (n: number, min = 0) => Number.isSafeInteger(n) && n >= min;
  if ("triggers" in s) throw new Error("Executable triggers are unsupported. Supply a local JSON rulePack.");
  if(s.id===baiyiSeatRingId){
    if(!s.identity||s.seats.length!==5||s.training||s.contest||s.rulePack!==undefined||!s.seatRing||!Array.isArray(s.seatRing)||!sameSeatRing(s.seatRing,seating(5))||s.identity.generals.at(-1)?.versionKey!=="msgs-2211-classic")throw Error("Invalid isolated Baiyi opening");
  }else if(s.seatRing!==undefined || s.id===staticSeatRingId){
    if(s.id!==staticSeatRingId||s.seats.length!==5||!s.identity||s.training||s.contest||s.rulePack!==undefined||
       !s.seatRing||!Array.isArray(s.seatRing)||!validSeatRing(5,s.seatRing)||!sameSeatRing(s.seatRing,staticSeatRing)||
       JSON.stringify(s.identity.generals)!==JSON.stringify(roster))throw Error("Invalid independent static seat-ring trial");
  }
  if([yongdiIdentity,jianshuIdentity,zhenlueIdentity].includes(s.id)&&(!s.identity||s.seats.length!==5||s.training||s.contest||s.rulePack!==undefined||s.seatRing!==undefined||
     JSON.stringify(s.identity.generals)!==JSON.stringify([...roster,yongdiHero])))throw Error("Invalid isolated Yongdi opening");
  const book = loadPack(!!s.identity || !!s.contest,s.rulePack);
  if(s.opener!==undefined && (s.contest!=="auction" || !count(s.opener) || s.opener>3))
    throw new Error("Invalid opening bid");
  if(s.training && (s.identity || s.contest || (s.training.captain!==null &&
    (!count(s.training.captain) || !s.seats[s.training.captain]))))throw new Error("Invalid training table");
  if(s.contest!==undefined) {
    const plan=planFor(s.contest);
    if(s.identity || plan.teams.length!==s.seats.length ||
        s.seats.some((p,i)=>p.team!==plan.teams[i] || p.general) || s.initialHand!==4 ||
        s.cards.length < 4*s.seats.length+plan.firstCards+plan.lastCards-8)
      throw new Error("Invalid contest setup");
  }
  for(const h of s.identity?.generals??[]){
    if(h.versionKey==="msgs-13676-classic" && (s.seats.length!==5 || s.rulePack!==undefined || h.name!=="谋夏侯惇" || !("revision" in h) || h.revision!==39231 || s.id!=="identity-pilot-1-5-"+h.versionKey || s.identity?.generals.some(t=>t.versionKey && t.versionKey!==h.versionKey)))throw Error("Invalid Qingjian-only identity pilot");
    if((h.name==="司马师"||h.name==="msgs-2211-classic")&&h.versionKey!=="msgs-2211-classic")throw Error("Unversioned Jinglue trial");
    if(h.versionKey==="msgs-2211-classic" && (s.seats.length!==5 || s.rulePack!==undefined || h.name!=="司马师" || !("revision" in h) || h.revision!==41555 || !["identity-pilot-1-5-msgs-2211-classic","identity-pilot-1-5-msgs-2211-classic-self-v2",baiyiSeatRingId].includes(s.id) || s.identity?.generals.length!==roster.length+1||s.identity.generals.at(-1)!==h||JSON.stringify(s.identity.generals.slice(0,-1))!==JSON.stringify(roster)))throw Error("Invalid Jinglue-only identity trial");
    if((h.name===yongdiHero.name||h.versionKey===yongdiVersion)&&![yongdiIdentity,jianshuIdentity,zhenlueIdentity].includes(s.id))throw Error("SP Jia Xu trial cannot enter registered identity");
    const pilot=([yongdiVersion,"msgs-2211-classic"].some(v=>v===h.versionKey)?trialRoster:pilotRoster).find(row=>row.name===(h.versionKey??h.name));
    if(h.versionKey==="msgs-3101-classic" && (s.seats.length!==5 || s.rulePack!==undefined || h.name!=="蒯越蒯良" || !("revision" in h) || h.revision!==35827 || s.id!=="identity-pilot-1-5-"+h.versionKey))throw Error("Invalid Kuai identity");
    const h4=[...h4Heroes,mouCao,renHero,zhenHero,chunHero,haoHero,xiaHero,guoH4a,caoH4a,manH4a,caoXiuHero,louHero,hanHero].find(row=>row.versionKey===h.versionKey);
    if(h4 && (s.seats.length!==5 || s.rulePack!==undefined || h.name!==h4.name || !("revision" in h) || h.revision!==h4.revision || s.id!=="identity-pilot-1-5-"+h4.versionKey))throw Error("Invalid H4 identity pilot");
    if(!pilot && h.versionKey===undefined)continue;
    const member=cohort.find(x=>x.versionKey===h.versionKey);
    if(member && (s.seats.length!==5 || s.id!=="identity-pilot-1-5-"+member.versionKey ||
      h.name!==member.name || !("revision" in h) || h.revision!==member.revision ||
      s.rulePack!==(member.versionKey===maDai?cohortMaPack():undefined)))
      throw Error("Invalid H110 cohort identity table");
    if(h.versionKey==="msgs-3986-classic" && (s.seats.length!==5 || s.rulePack!==undefined ||
        s.id!=="identity-pilot-1-5-"+h.versionKey || !("revision" in h) || h.revision!==8133 || h.name!=="马忠"))
      throw Error("Invalid 3986 identity table");
    if(h.versionKey==="msgs-2762-classic" && (s.seats.length!==5 || s.rulePack!==undefined ||
        s.id!=="identity-pilot-1-5-"+h.versionKey || !("revision" in h) || h.revision!==26947 || h.name!=="糜竺"))
      throw Error("Invalid 2762 identity table");
    if(h.versionKey==="msgs-2828-classic" && (s.seats.length!==5 || s.rulePack!==undefined ||
        s.id!=="identity-pilot-1-5-"+h.versionKey || !("revision" in h) || h.revision!==38309 || h.name!=="毛玠"))
      throw Error("Invalid 2828 identity table");
    if(h.versionKey==="msgs-2797-classic" && (s.seats.length!==5 || s.rulePack!==undefined ||
      s.id!=="identity-pilot-1-5-"+h.versionKey || !("revision" in h) || h.revision!==37907))
      throw Error("Invalid Deng Zhi pilot");
    if(h.versionKey===wuBan && (s.seats.length!==5 || s.id!=="identity-pilot-1-5-"+wuBan || s.rulePack!==wuPack()))
      throw Error("Invalid Wu Ban identity table");
    if(h.versionKey==="msgs-3004-classic" && (s.seats.length!==5 || s.rulePack!==undefined ||
        s.id!=="identity-pilot-1-5-"+h.versionKey || !("revision" in h) || h.revision!==41422 || h.name!=="SP孙尚香"))
      throw Error("Invalid SP Sun identity table");
    if((h3Identity(h.versionKey) || h.versionKey==="msgs-2468-classic") && (s.seats.length!==5 || s.rulePack!==undefined || s.id!=="identity-pilot-1-5-"+h.versionKey))
      throw Error("Invalid H3 identity rules");
    if(standardPilot(h.versionKey) && s.rulePack!==undefined)
      throw new Error("Command pilot requires standard rules");
    if((h.versionKey===ma || h.versionKey===huang) &&
        (s.seats.length!==5 || s.rulePack!==(h.versionKey===ma?maPack():undefined)))
      throw new Error("Unsupported H2 identity table");
    if(h.versionKey==="msgs-17464-classic" && (s.seats.length!==5 || s.rulePack!==undefined))
      throw new Error("Guo requires standard five-seat identity");
    if(h.versionKey===pang && (s.seats.length!==5 || s.rulePack!==pangPack()))
      throw new Error("SP Pang De requires the exact riding rule");
    if(h.versionKey==="msgs-13237-classic" && book.rules.some(r=>
      ["@cardName","@canGain","@canGift","@canPay"].includes(r.point)))
      throw new Error("Unsupported Wurong overrides");
    if(h.versionKey==="msgs-4367-classic" && book.rules.some(r=>r.point==="@rank"))
      throw new Error("Atlas does not support modified ranks");
    if(!pilot || pilot.name!==h.versionKey || h.portable!==undefined ||
       h.hp!==pilot.hp || h.faction!==pilot.faction || h.gender!==pilot.gender ||
       h.skills.length!==pilot.skills.length || pilot.skills.some((key,i)=>key!==h.skills[i]))
      throw new Error("Unknown or mismatched identity pilot");
  }
  if (s.identity && (s.identity.roles.length !== s.seats.length ||
      s.identity.roles.filter(r => r === "主公").length !== 1 ||
      s.identity.generals.length < s.seats.length ||
      new Set(s.identity.generals.map(h => h.versionKey??h.name)).size !== s.identity.generals.length ||
      s.identity.generals.some(h => !count(h.hp, 1)))) throw new Error("Invalid identity setup");
  if (!s.id || new Set(s.seats.map(p => p.team)).size < 2 ||
      s.seats.some(p => !count(p.team) || !count(p.maxHp, 1)) ||
      !count(s.initialHand) || !count(s.drawCount) || !count(s.attackLimit) || !count(s.baseRange, 1) ||
      !s.cards.length || s.initialHand * s.seats.length > s.cards.length) {
    throw new Error("Invalid scenario");
  }
  for (const c of s.cards) {
    const e = c.effect;
    if (e.kind === "program" && (!["self","other","any","allOthers"].includes(e.aim) ||
        !book.rules.some(r=>r.point === "卡牌效果" && typeof r.bindTo === "object" &&
          "card" in r.bindTo && r.bindTo.card.name === c.name && r.body !== "skip"))) {
      throw new Error("Missing card program: " + c.name);
    }
    if (!c.name || !count(c.rank, 1) || c.rank > 13 || !["♠", "♥", "♣", "♦"].includes(c.suit)
        || ("amount" in e && !count(e.amount, 1)) || (e.kind === "equipment" && !count(e.value, 1))
        || (e.kind === "delay" && e.then.kind === "damage" && !count(e.then.amount, 1))) {
      throw new Error("Invalid physical card: " + c.name);
    }
  }
  return book;
}
