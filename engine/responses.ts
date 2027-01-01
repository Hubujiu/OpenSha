import { enqueueEffects } from "./atomic/stack.ts";
import {suspend} from "./atomic/continuations.ts";
import {enterProcessing,finishProcessing} from "./atomic/materials.ts";
import {announceSkill,applyFlag} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {recordSuit} from "./atomic/reactions.ts";
import {turnBonus} from "./atomic/events.ts";
import {observeCard} from "./atomic/fields.ts";
import {trackMaterials} from "./atomic/stocks.ts";
import {observeUse} from "./atomic/history.ts";
import {viewAs,responseCount} from "./atomic/queries.ts";
import {lastPhysicalReply,recordDefense} from "./atomic/transfers.ts";
import {recordFace} from "./atomic/decisions.ts";
import { wonClash } from "./abilities/seizure.ts";
import { dragon } from "./abilities/soul.ts";
import { wisdom } from "./abilities/slots.ts";
import { afterPledge } from "./abilities/writ.ts";
import { afterUse,recordFamily } from "./abilities/study.ts";
import { counterable } from "./ruleset/permissions.ts";
import { printed } from "./abilities/filters.ts";
import { seekAid } from "./abilities/awakening.ts";
import { dealer } from "./abilities/invasion.ts";
import { dispatch } from "./triggers.ts";
import { useTimings } from "./model.ts";
import type { Assist, Defense, Effect, Game, Reply, Request, Response, Use } from "./model.ts";
import { canDeclare,assistants,recruitRule, seatOrder, has, item, responses } from "./rules.ts";
import { isBlack } from "./cards.ts";
import {recordRank} from "./atomic/sets.ts";
import { commit } from "./use.ts";
import { def, emit, pick } from "./zones.ts";
import { rule } from "./vm.ts";
import { adapt } from "./contest/events.ts";
import { lightning } from "./abilities/reactions.ts";

export function ask(g: Game, q: Response) {
  const canCall = (q.kind === "evade" || q.kind === "duel" || q.kind === "borrow") && assistants(g,q).length > 0;
  if (g.players[q.actor].life !== "dead" && (canCall || responses(g, q).length || canDeclare(g,q))) g.prompt = q;
  else answer(g, q, null);
}

export function requestHelp(g: Game, request: Request, seats: number[]) {
  if (g.players[request.actor].life === "dead") return;
  const [actor, ...rest] = seats;
  if (actor !== undefined) enqueueEffects(g,{ kind: "assist", actor, request, rest });
  else if (request.kind === "evade" && request.attack.helpOffered) enqueueEffects(g,request.attack);
  else if (request.kind !== "lordAttack") ask(g, { ...request, called: true });
}

export function assist(g: Game, q: Assist) {
  const { actor, request } = q;
  if (request.kind === "evade" && !q.checked && item(g, g.players[actor], "armor") === "八卦阵") {
    const checked = { ...q, checked: true };
    pick(g, actor, (recruitRule(g,request)?.key??"协助")+" · 八卦阵", [
      { label: "判定出闪", priority: 1, steps: [{ kind: "judgeStart", judge: { actor, reason: "八卦阵", assist: checked } }] },
      { label: "放弃判定", steps: [checked] },
    ]);
  } else ask(g, q);
}

function defended(g: Game, q: Defense) {
  if (q.kind === "evade") {
    if ((q.attack.needed ?? 1) > 1) enqueueEffects(g,{ ...q.attack, needed: q.attack.needed!-1, helpOffered: false });
    else enqueueEffects(g,{ kind: "miss", attack: q.attack });
  } else if (q.kind === "duel") {
    const owed=q.needed??1;
    if(owed>1)enqueueEffects(g,atom.duel(q.source,q.actor,owed-1,["reply",q.card]));
    else if(!q.invasion)
      enqueueEffects(g,atom.duel(q.actor,q.source,responseCount(g.players[q.actor],"duel"),["reply",q.card]));
  }
}

export function helped(g: Game, q: Request) {
  // The ally supplied its own card, the requester used a virtual dodge.
  if(q.kind==="evade"&&g.useRecord)recordDefense(g,q.attack);
  if (q.kind === "evade" || q.kind === "duel") defended(g, q);
}

export function answer(g: Game, q: Response, reply: Reply | null,prepaid=false,convertedBy?:readonly string[]) {
  const { actor } = q;
  const p = g.players[actor];
  if (!reply) return resolveReply(g,q,null);
  const origin=convertedBy?{convertedBy}:{};
  if(!convertedBy && reply.as && (!reply.materials || reply.materials.length===1 && reply.materials[0]===reply.card)){
    const row=viewAs(p,reply.card,printed(g,p,reply.card),g.scenario.cards[reply.card],
      g.turn.seat===p.seat,q.kind==="rescue").find(r=>r.value===reply.as && r.announce);
    if(row?.announce)announceSkill(g,atom.announce(p.seat,row.announce,{versionKey:row.versionKey,skillId:row.key.split("/")[1],sourceId:"printed",branchId:"base"}));
  }
  if(q.kind==="evade" || q.kind==="counter")trackMaterials(g,reply);
  if (q.kind === "rescue") {
    // A rescue is a card use, with the same trigger windows as a proactive
    // use. An outstanding rescue continues only if the patient is still dying.
    enqueueEffects(g,suspend.rescue(q.source,q.target,q.rest,actor));
    commit(g,{actor,card:reply.card,as:reply.as,materials:reply.materials,target:q.target,rescuing:true,...origin},false,actor,false,prepaid);
    return;
  }
  if (q.kind === "borrow") {
    commit(g, { actor, card: reply.card, as: reply.as, materials: reply.materials, target: q.target,...origin }, false,actor,false,prepaid);
    return;
  }
  recordFace(g,p,reply.card,reply.as,reply.materials);
  if (q.kind === "assist" && (q.request.kind === "lordAttack" || q.request.kind === "borrow")) {
    // The ally pays the actual card. Its color, nature and materials remain
    // intact, but the lord is the user and the source of any damage.
    const r = q.request;
    // The helper is the responding seat even if the requester is the
    // eventual user. The use itself records the requester's attack.
    if(g.turn.seat===actor&&g.turn.phase==="play"&&
       actor!==r.actor&&def(g,reply).effect.kind==="attack")applyFlag(g,atom.flag("usedAttack"));
    emit(g, { type: "respond", actor, card: reply.card, as: reply.as,...origin }); observeCard(g);
    dispatch(g,{point:"打出后",actor,card:reply.card,as:reply.as});
    commit(g, { actor:r.actor, target:r.target, card:reply.card, as:reply.as, materials:reply.materials }, false, actor, r.kind === "lordAttack",prepaid);
    dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
    return;
  }
  const costs = reply.materials ?? [reply.card];
  if(g.useRecord && q.kind==="evade")recordDefense(g,q.attack,{actor,card:reply.card,target:null,as:reply.as,materials:reply.materials});
  if(g.scenario.training)dragon(g,p,reply);
  if(g.scenario.training)afterPledge(g,p,costs);
  if(g.scenario.training && def(g,reply).effect.kind==="attack")seekAid(g,p);
  const silver = actor !== g.turn.seat && item(g,p,"weapon") === "银月枪" && costs.length > 0 &&
    costs.every(id => (prepaid || p.hand.includes(id)) && isBlack(printed(g,p,id)));
  dispatch(g,{point:"打出后",actor,card:reply.card,as:reply.as});
  enqueueEffects(g,{kind:"resolveReply",prompt:q,reply});
  if (silver) enqueueEffects(g,{ kind:"silver",actor });
  if(g.contest)adapt(g,p,costs);
  if(!prepaid)enterProcessing(g,actor,"response",costs);
  emit(g, { type: "respond", actor, card: reply.card, as: reply.as,...origin }); observeCard(g);
  observeUse(g,actor,q,reply);
  dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
  if(q.kind==="counter")recordRank(g,p,costs);
  if(g.scenario.training && def(g,reply).effect.kind==="evade")lightning(g,p);
  if (g.turn.seat === actor && g.turn.phase === "play" && def(g, reply).effect.kind === "attack") {
    applyFlag(g,atom.flag("usedAttack"));
  }
}

export function resolveReply(g: Game, q: Response, reply: Reply | null) {
  const {actor} = q;
  const p = g.players[actor];
  const costs = reply ? reply.materials ?? [reply.card] : [];
  switch (q.kind) {
    case "assist":
      if (reply) enqueueEffects(g,{ kind: "helped", request: q.request });
      else enqueueEffects(g,{ kind: "request", request: q.request, seats: q.rest });
      break;
    case "evade":
      if (!reply) enqueueEffects(g,{ kind: "hit", attack: q.attack });
      else defended(g,q);
      break;
    case "borrow": {
      const card = p.equipment.weapon;
      if (card != null) enqueueEffects(g,atom.take(q.source,actor,card,true));
      break;
    }
    case "duel":
      if (!reply) {
        const bonus = !q.invasion && q.source===g.turn.seat?turnBonus(g.turn.flags,"duel"):0;
        const source=q.invasion && g.scenario.training ? dealer(g,q.source,q.card) : q.source;
        if(g.scenario.training && !q.invasion)wonClash(g,q.source,actor);
        enqueueEffects(g,atom.damage(source,actor,1+bonus,"normal",false,["duel",q.card,q.invasion]));
      } else defended(g,q);
      break;
    case "counter": {
      if (!reply) {
        enqueueEffects(g,{ kind: "counter", use: q.use, cancelled: q.cancelled, seats: q.rest, chain: q.chain });
        return;
      }
      const chain = q.chain ?? [];
      const use: Use = { actor, card: reply.card, target: chain.at(-1)?.actor ?? q.use.actor, as: reply.as, materials: costs };
      const release=recordSuit(g,use);
      if(release)use.afterUse=release;
      if(g.scenario.training && recordFamily(g,p,use))use.study=true;
      const seats = counterable(g,actor,use.target,def(g,use)) ? seatOrder(g, g.turn.seat).filter(s => s !== actor) : [];
      enqueueEffects(g,{ kind: "counter", use: q.use, cancelled: rule("toggle", Number(q.cancelled)) === 1, seats, chain: [...chain, use] });
      if(g.scenario.training)wisdom(g,p,use);
      for (const point of useTimings.slice(2, 8).reverse()) enqueueEffects(g,{ kind: "time", point, use });
      for (const point of useTimings.slice(0, 2).reverse()) enqueueEffects(g,{ kind: "time", point, use });
      return;
    }
    case "rescue": {
      enqueueEffects(g,suspend.rescue(q.source,q.target,q.rest));
      break;
    }
  }
  if(g.scenario.training && reply?.as==="闪" && costs.length===2 && has(p,"龙魂"))
    enqueueEffects(g,{kind:"blackPair",actor});
  if(lastPhysicalReply(g,q,reply))return;
  finishProcessing(g,"release",costs);
}

export function followCounter(g: Game, e: Extract<Effect, { kind: "counter" }>) {
  const [actor, ...rest] = e.seats;
  if (actor != null) {
    ask(g, { kind: "counter", actor, rest, use: e.use, cancelled: e.cancelled, chain: e.chain });
    return;
  }
  // Resolve the last counter first. Until that point every earlier counter
  // stays in the processing zone and cannot be drawn by a nested skill.
  enqueueEffects(g,e.cancelled ? { kind: "cancel", use: e.use } : { kind: "perform", use: e.use });
  const chain = e.chain ?? [];
  for (let i = 0; i < chain.length; i++) {
    const use = chain[i];
    if(use.afterUse)enqueueEffects(g,use.afterUse);
    for (const card of use.materials ?? [use.card]) enqueueEffects(g,suspend.settle(card));
    if(g.scenario.training && use.as==="无懈可击" && use.materials?.length===2 && has(g.players[use.actor],"龙魂"))
      enqueueEffects(g,{kind:"blackPair",actor:use.actor});
    if(g.scenario.training)afterUse(g,use);
    for (const point of useTimings.slice(10).reverse()) enqueueEffects(g,{ kind: "time", point, use });
    if ((chain.length - i) % 2 === 0) enqueueEffects(g,{ kind: "cancel", use });
    else for (const point of useTimings.slice(8,10).reverse()) enqueueEffects(g,{ kind: "time", point, use });
  }
}
