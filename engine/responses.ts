import {recordHuomoEffect,closeHuomoSlash} from "./abilities/h4c-zhong-huomo-active.ts";
import {replyA} from "./abilities/h4a.ts";
import {used14393} from "./abilities/msgs-14393.ts";
import {offerZhouClassic} from "./abilities/zhou-classic.ts";
import {recordBenxiCounter} from "./abilities/h110-cohort.ts";
import {zhenRespond} from "./abilities/h4b-zhen.ts";
import {recordDefense} from "./abilities/loyalty-window.ts";
import {recordShizhi} from "./abilities/rong.ts";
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
import { processCard } from "./movement.ts";
import { useTimings } from "./model.ts";
import type { Assist, Defense, Effect, Game, Reply, Request, Response, Use } from "./model.ts";
import { canDeclare,assistants, seatOrder, has, item, responses } from "./rules.ts";
import { isBlack } from "./cards.ts";
import {recordAtlas} from "./abilities/msgs-4367.ts";
import { commit } from "./use.ts";
import { def, detach, emit, pick, settle } from "./zones.ts";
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
  if (actor !== undefined) g.stack.push({ kind: "assist", actor, request, rest });
  else if (request.kind === "evade" && request.attack.helpOffered) g.stack.push(request.attack);
  else if (request.kind !== "lordAttack") ask(g, { ...request, called: true });
}

export function assist(g: Game, q: Assist) {
  const { actor, request } = q;
  if (request.kind === "evade" && !q.checked && item(g, g.players[actor], "armor") === "八卦阵") {
    const checked = { ...q, checked: true };
    pick(g, actor, "护驾 · 八卦阵", [
      { label: "判定出闪", priority: 1, steps: [{ kind: "judgeStart", judge: { actor, reason: "八卦阵", assist: checked } }] },
      { label: "放弃判定", steps: [checked] },
    ]);
  } else ask(g, q);
}

function defended(g: Game, q: Defense, reply?:Reply) {
  if (q.kind === "evade") {
    if ((q.attack.needed ?? 1) > 1) g.stack.push({ ...q.attack, needed: q.attack.needed!-1, helpOffered: false });
    else {
      const e=reply&&!reply.as&&!reply.materials&&g.scenario.cards[reply.card]?.name==="闪"
        ?g.events.findLast(e=>e.type==="respond"&&e.actor===q.actor&&e.card===reply.card&&!e.as&&e.turn===g.turn.number):undefined;
      g.stack.push({ kind: "miss", attack: q.attack,...(e&&reply?{defense:{actor:q.actor,card:reply.card,seq:e.seq}}:{}) });
    }
  } else if (q.kind === "duel") {
    if ((q.needed ?? 1) > 1) {
      g.stack.push({ kind: "duel", source: q.source, target: q.actor, needed: 1, card: q.card });
    } else if (!q.invasion) {
      g.stack.push({ kind: "duel", source: q.actor, target: q.source, needed: has(g.players[q.actor], "无双") ? 2 : 1, card: q.card });
    }
  }
}

export function beginHuomoEvade(g:Game,q:Extract<Response,{kind:"evade"}>,use:Use){
  if(!use.virtual||use.virtual.name!=="闪"||use.huomoToken===undefined||use.materials?.length!==0)throw Error("Invalid virtual evade");
  emit(g,{type:"virtualRespond",actor:q.actor,name:"闪",target:q.actor,sourceId:use.virtual.source});
  g.stack.push({kind:"huomoEvade",prompt:q,use});
  dispatch(g,{point:"使用时",actor:q.actor,target:q.actor,as:"闪"});
}
export function resolveHuomoEvade(g:Game,q:Extract<Response,{kind:"evade"}>,use:Use){
  if(use.huomoToken===undefined)throw Error("Missing virtual evade token");
  recordHuomoEffect(g,use,q.actor,"evade",1,q.attack.needed??1);
  closeHuomoSlash(g,use.huomoToken);
  defended(g,q);
  dispatch(g,{point:"使用结算结束后",actor:q.actor,target:q.actor,as:"闪"});
}

export function helped(g: Game, q: Request) {
  if (q.kind === "evade" || q.kind === "duel") defended(g, q);
}

export function answer(g: Game, q: Response, reply: Reply | null,prepaid=false) {
  const { actor } = q;
  const p = g.players[actor];
  if (!reply) return resolveReply(g,q,null);
  zhenRespond(g,p,reply);
  if(q.kind==="evade" || q.kind==="counter")used14393(g,reply);
  if (q.kind === "rescue") {
    // A rescue is a card use, with the same trigger windows as a proactive
    // use. An outstanding rescue continues only if the patient is still dying.
    g.stack.push({kind:"rescue",source:q.source,target:q.target,seats:[actor,...q.rest]});
    commit(g,{actor,card:reply.card,as:reply.as,materials:reply.materials,target:q.target,rescuing:true},false,actor,false,prepaid);
    return;
  }
  if (q.kind === "borrow") {
    commit(g, { actor, card: reply.card, as: reply.as, materials: reply.materials, target: q.target }, false,actor,false,prepaid);
    return;
  }
  recordShizhi(g,p,reply.card,reply.as,reply.materials);
  if (q.kind === "assist" && (q.request.kind === "lordAttack" || q.request.kind === "borrow")) {
    // The ally pays the actual card. Its color, nature and materials remain
    // intact, but the lord is the user and the source of any damage.
    const r = q.request;
    emit(g, { type: "respond", actor, card: reply.card, as: reply.as }); replyA(g);
    dispatch(g,{point:"打出后",actor,card:reply.card,as:reply.as});
    commit(g, { actor:r.actor, target:r.target, card:reply.card, as:reply.as, materials:reply.materials,...(r.kind==="lordAttack"?{lordAttack:true as const}:{}) }, false, actor, r.kind === "lordAttack",prepaid);
    dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
    return;
  }
  const costs = reply.materials ?? [reply.card];
  if(g.loyalty && q.kind==="evade")recordDefense(g,q.attack,{actor,card:reply.card,target:null,as:reply.as,materials:reply.materials});
  if(g.scenario.training)dragon(g,p,reply);
  if(g.scenario.training)afterPledge(g,p,costs);
  if(g.scenario.training && def(g,reply).effect.kind==="attack")seekAid(g,p);
  const silver = actor !== g.turn.seat && item(g,p,"weapon") === "银月枪" && costs.length > 0 &&
    costs.every(id => (prepaid || p.hand.includes(id)) && isBlack(printed(g,p,id)));
  dispatch(g,{point:"打出后",actor,card:reply.card,as:reply.as});
  g.stack.push({kind:"resolveReply",prompt:q,reply});
  if (silver) g.stack.push({ kind:"silver",actor });
  if(g.contest)adapt(g,p,costs);
  if(!prepaid)for (const card of costs) {
    processCard(g,card,detach(g,p,card,card===costs[0]));
  }
  emit(g, { type: "respond", actor, card: reply.card, as: reply.as }); replyA(g);
  recordBenxiCounter(g,q,reply);
  dispatch(g,{point:"打出时",actor,card:reply.card,as:reply.as});
  if(q.kind==="counter")recordAtlas(g,p,costs);
  if(g.scenario.training && def(g,reply).effect.kind==="evade")lightning(g,p);
  if (g.turn.seat === actor && g.turn.phase === "play" && def(g, reply).effect.kind === "attack") {
    g.turn.flags.push("usedAttack");
  }
}

export function resolveReply(g: Game, q: Response, reply: Reply | null) {
  const {actor} = q;
  const p = g.players[actor];
  const costs = reply ? reply.materials ?? [reply.card] : [];
  switch (q.kind) {
    case "assist":
      if (reply) g.stack.push({ kind: "helped", request: q.request });
      else g.stack.push({ kind: "request", request: q.request, seats: q.rest });
      break;
    case "evade":
      if (!reply) g.stack.push({ kind: "hit", attack: q.attack });
      else defended(g,q,reply);
      break;
    case "borrow": {
      const card = p.equipment.weapon;
      if (card != null) g.stack.push({ kind: "take", actor: q.source, target: actor, card, obtain: true });
      break;
    }
    case "duel":
      if (!reply) {
        const bonus = !q.invasion && q.source === g.turn.seat && g.turn.flags.includes("裸衣") ? 1 : 0;
        const source=q.invasion && g.scenario.training ? dealer(g,q.source,q.card) : q.source;
        if(g.scenario.training && !q.invasion)wonClash(g,q.source,actor);
        g.stack.push({ kind: "damage", source, target: actor, invasion:q.invasion, damage: 1 + bonus,
          nature: "normal", spread: false, card: q.card });
      } else defended(g,q);
      break;
    case "counter": {
      if (!reply) {
        g.stack.push({ kind: "counter", use: q.use, cancelled: q.cancelled, seats: q.rest, chain: q.chain });
        return;
      }
      const chain = q.chain ?? [];
      const use: Use = { actor, card: reply.card, target: chain.at(-1)?.actor ?? q.use.actor, as: reply.as, materials: costs };
      if(g.scenario.training && recordFamily(g,p,use))use.study=true;
      const seats = counterable(g,actor,use.target,def(g,use)) ? seatOrder(g, g.turn.seat).filter(s => s !== actor) : [];
      g.stack.push({ kind: "counter", use: q.use, cancelled: rule("toggle", Number(q.cancelled)) === 1, seats, chain: [...chain, use] });
      if(g.scenario.training)wisdom(g,p,use);
      for (const point of useTimings.slice(2, 8).reverse()) g.stack.push({ kind: "time", point, use });
      for (const point of useTimings.slice(0, 2).reverse()) g.stack.push({ kind: "time", point, use });
      return;
    }
    case "rescue": {
      g.stack.push({ kind: "rescue", source: q.source, target: q.target, seats: q.rest });
      break;
    }
  }
  if(g.scenario.training && reply?.as==="闪" && costs.length===2 && has(p,"龙魂"))
    g.stack.push({kind:"blackPair",actor});
  if(offerZhouClassic(g,q,reply))return;
  for (const card of costs) settle(g, card);
}

export function followCounter(g: Game, e: Extract<Effect, { kind: "counter" }>) {
  const [actor, ...rest] = e.seats;
  if (actor != null) {
    ask(g, { kind: "counter", actor, rest, use: e.use, cancelled: e.cancelled, chain: e.chain });
    return;
  }
  // Resolve the last counter first. Until that point every earlier counter
  // stays in the processing zone and cannot be drawn by a nested skill.
  g.stack.push(e.cancelled ? { kind: "cancel", use: e.use } : { kind: "perform", use: e.use });
  const chain = e.chain ?? [];
  for (let i = 0; i < chain.length; i++) {
    const use = chain[i];
    for (const card of use.materials ?? [use.card]) g.stack.push({ kind: "settle", card });
    if(g.scenario.training && use.as==="无懈可击" && use.materials?.length===2 && has(g.players[use.actor],"龙魂"))
      g.stack.push({kind:"blackPair",actor:use.actor});
    if(g.scenario.training)afterUse(g,use);
    for (const point of useTimings.slice(10).reverse()) g.stack.push({ kind: "time", point, use });
    if ((chain.length - i) % 2 === 0) g.stack.push({ kind: "cancel", use });
    else for (const point of useTimings.slice(8,10).reverse()) g.stack.push({ kind: "time", point, use });
  }
}
