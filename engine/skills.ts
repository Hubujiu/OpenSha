import {eventProgram,eventRules,startEvent} from "./atomic/events.ts";
import {selectAction} from "./atomic/actions.ts";
import {qingceMenu} from "./abilities/guan.ts";
import {activateShixia} from "./abilities/h2-qian.ts";
import {offerYangBorrow} from "./abilities/h2-yang-borrow.ts";
import {activateHannan} from "./abilities/h2-yang-compare.ts";
import {activateChen} from "./abilities/h4b-chen.ts";
import {activateSunLiu} from "./abilities/h4c-sun-liu.ts";
import {startJun} from "./abilities/h4a.ts";
import {xiaDamage} from "./abilities/xia-closing-pilot.ts";
import {h4b2Menu,h4b2Damage} from "./abilities/kuai.ts";
import {aidMenu,aidKey} from "./abilities/mi-gift.ts";
import {giftMenu,fumanKey} from "./abilities/ma-gift.ts";
import {h4Damage,h4Menu} from "./abilities/h4-pilot.ts";
import {guoMenu} from "./abilities/guo-pilot.ts";
import {bique} from "./abilities/guo-binding.ts";
import {musterSkill} from "./abilities/pilot-contract.ts";
import {mouCaoAfter} from "./abilities/h4b-mou-cao.ts";
import {startChun} from "./abilities/h4b-chun.ts";
import {chunSkill} from "./abilities/h4b-chun-binding.ts";
import {musterMenu} from "./abilities/pilot-windows.ts";
import {dzActivate} from "./abilities/du-zhong.ts";
import {expel} from "./abilities/h3-third.ts";
import {feintMenu} from "./abilities/cao-pilot.ts";
import {feint} from "./abilities/cao-binding.ts";
import {pangMenu} from "./abilities/pang-pilot.ts";
import {deathKey,pang} from "./abilities/msgs-2200.ts";
import {qu} from "./abilities/msgs-3602.ts";
import {offerQu} from "./abilities/sima-pilot.ts";
import {rongKey} from "./abilities/rong-binding.ts";
import {rongMenu} from "./abilities/rong.ts";
import {grantKey} from "./abilities/atlas-binding.ts";
import {grantMenu} from "./abilities/msgs-4367.ts";
import { fleetMenu } from "./abilities/msgs-4743.ts";
import { afterInjury } from "./abilities/seizure.ts";
import { earnStrategy } from "./abilities/strategy.ts";
import { creditWound } from "./abilities/endurance.ts";
import { markDream } from "./abilities/sentence.ts";
import { gainRage } from "./abilities/rage.ts";
import { rule } from "./vm.ts";
import { deck, table, move, processCard } from "./movement.ts";
import { pip } from "./cards.ts";
import type { Seat } from "./cards.ts";
import type { Effect, Game, Option } from "./model.ts";
import { assistants, recruitRule, seatOrder, lordTargets, publicName } from "./rules.ts";
import { pick, remove, takeTop, trace } from "./zones.ts";

const decline: Option = { label: "放弃", steps: [] };
const log = (actor: Seat, name: string): Effect => ({ kind: "logSkill", actor, name });
const face = (g: Game, id: number) => pip(g.scenario.cards[id]) + " " + g.scenario.cards[id].name;
const who = (g: Game, seat: Seat) => publicName(g.players[seat]);

export function skill(g: Game, actor: Seat, name: string) {
  const a=eventProgram(name);
  if(!a || !(a.point==="prepare" || a.point==="replaceDraw"))throw Error("Unknown phase program");
  startEvent(g,{id:a.id,actor});
}

export function stars(g: Game, e: Extract<Effect, { kind: "stars" }>) {
  const { actor, top, bottom } = e;
  const remaining = [...e.remaining];
  if (!remaining.length && !top.length && !bottom.length) {
    const n = e.look ?? Math.min(seatOrder(g, actor).length, 5);
    for (let i = 0; i < n; i++) {
      const card = takeTop(g);
      if (card === null) break;
      remaining.push(card);
      processCard(g,card,deck);
    }
  }
  if (!remaining.length) {
    if(e.repeat && !top.length && bottom.length)g.turn.flags.push("尽置底");
    for (const card of [...top].reverse()) {
      remove(g.resolving,card);
      move(g,card,table,deck);
      g.drawPile.push(card);
    }
    for (const card of bottom) {
      remove(g.resolving,card);
      move(g,card,table,deck,true);
      g.drawPile.unshift(card);
    }
    return;
  }
  const options: Option[] = [];
  const total=remaining.length+top.length+bottom.length;
  const fixed=e.keep==null?null:Math.min(total,e.keep);
  for (const id of remaining) {
    const rest = remaining.filter(x => x !== id);
    if(fixed===null || rule("room",top.length,fixed))options.push({ label: "顶 · " + face(g, id), priority: g.scenario.cards[id].name === "桃" ? 2 : 1,
      steps: [{ ...e, remaining: rest, top: [...top, id] }] });
    if(fixed===null || rule("room",bottom.length,total-fixed))options.push({ label: "底 · " + face(g, id), steps: [{ ...e, remaining: rest, bottom: [...bottom, id] }] });
  }
  pick(g, actor, (e.title??"牌堆")+" · 依次放置", options);
}

export function afterDamage(g: Game, e: Extract<Effect, { kind: "afterDamage" }>) {
  const { actor, source, card, amount } = e;
  const p = g.players[actor];
  if(!e.reaction) {
    if(g.scenario.training){
      const hit={source,target:actor,amount};
      (g.settledHits??=[]).push(hit);
      afterInjury(g,hit);
      markDream(g,p,source,amount);
      earnStrategy(g,actor,amount);
      if(source!=null)earnStrategy(g,source,amount);
      gainRage(g,p,amount);
      if(source!=null)gainRage(g,g.players[source],amount);
      creditWound(g,p,amount);
    }
    trace(g, { point: "伤害后", actor, target: source, amount, card });
    h4b2Damage(g,p,source,amount);
    xiaDamage(g,p,source,amount);
    h4Damage(g,actor,amount);
    mouCaoAfter(g,p,e.mouTicket);
    // Each prompt suspends the resolver. Re-evaluate the next reaction
    // only after the previous choice (and all its consequences) settles.
    for(const a of eventRules(p,"injured"))g.stack.push({...e,reaction:a.id});
    offerYangBorrow(g,e);
    return;
  }
  const costs=e.materials??(card==null?[]:[card]);
  startEvent(g,{id:e.reaction,actor,source:source??undefined,amount,costs});
}

export function selectSkill(g: Game, e: Extract<Effect, { kind: "selectSkill" }>) {
  if(selectAction(g,e))return;
  const {actor,name}=e;
  if(activateSunLiu(g,g.players[actor],name))return;
  if(name==="msgs-3338-classic/sk-3339"){activateChen(g,g.players[actor]);return;}
  if(name==="msgs-3664-classic/sk-3668"){activateHannan(g,g.players[actor]);return;}
  if(name==="msgs-12848-classic/sk-12853"){activateShixia(g,g.players[actor]);return;}
  if(name==="msgs-3300-classic/sk-3301"){startJun(g,actor);return;}
  if(qingceMenu(g,actor,name))return;
  if(h4b2Menu(g,actor,name))return;
  if(h4Menu(g,actor,name))return;
  const p = g.players[actor];
  if(name===aidKey)return aidMenu(g,e);
  if(name===fumanKey)return giftMenu(g,e);
  if(name===chunSkill.key)return startChun(g,actor);
  if(name===musterSkill.key)return musterMenu(g,actor);
  if(name===expel){dzActivate(g,p);return;}
  if(name===deathKey && p.general?.versionKey===pang)return pangMenu(g,actor);
  if(name===bique)return guoMenu(g,actor);
  if(name===qu.key)return offerQu(g,actor);
  if(name===feint.key)return feintMenu(g,actor);
  if(name===rongKey)return rongMenu(g,actor);
  if(name===grantKey)return grantMenu(g,e);
  if(p.general?.versionKey && fleetMenu(g,e))return;
  if(recruitRule(g,{kind:"lordAttack",actor,target:actor})?.key===name){
    const choices: Option[] = lordTargets(g,p).map(target => {
      const request = { kind: "lordAttack" as const, actor, target };
      return { target, label: who(g, target), steps: [log(actor, name), { kind: "request", request, seats: assistants(g, request) }] };
    });
    pick(g, actor, name+" · 选择杀的目标", [...choices,decline]);
    return;
  }
  throw Error("Unregistered active skill "+name);
}
