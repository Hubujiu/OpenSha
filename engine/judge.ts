import {retrial} from "./atomic/queries.ts";
import {eventRules,judgementBranch,judgementName,startEvent} from "./atomic/events.ts";
import {chenJudgeStart,chenJudgeSwap} from "./abilities/chen-judge-ledger.ts";
import {dodgeA} from "./abilities/h4a.ts";
import {h4Judge} from "./abilities/h4-pilot.ts";
import {finishAmbush} from "./abilities/h110-cohort.ts";
import {xyEnvy} from "./abilities/xi-yang.ts";
import {recordDefense} from "./abilities/loyalty-window.ts";
import { offerRetrial } from "./abilities/endurance.ts";
import { resolveFate } from "./abilities/sentence.ts";
import { attached, table, deck, move, delay, processCard, discard, receive } from "./movement.ts";
import { isBlack, matches, pip } from "./cards.ts";
import type { CardId, Seat } from "./cards.ts";
import type { Effect, Game, Judge, Option, Use } from "./model.ts";
import { seatOrder, has } from "./rules.ts";
import { salute } from "./abilities/economy.ts";
import { dispatch } from "./triggers.ts";
import { def, detach, emit, pick, remove, takeTop, trace } from "./zones.ts";
import { rule } from "./vm.ts";
import { eligible,printed,retrialCards } from "./abilities/filters.ts";
import { healOne } from "./abilities/jobs.ts";
import { lightning } from "./abilities/reactions.ts";

/** A delayed trick stays in the judging zone until its owner's judgement
 * phase. The trick and the revealed judgement card are different objects. */
export function delayed(g: Game, card: CardId) {
  const p = g.players[g.turn.seat];
  const i = p.delays.findIndex(d => d.card === card);
  if (p.life !== "alive" || i < 0) return;
  const [entry] = p.delays.splice(i, 1);
  processCard(g,card,delay(p.seat));
  const use = { actor: entry.source, card, target: p.seat, judging: true, as: entry.as };
  g.stack.push({ kind: "settle", card }, { kind: "target", use });
}

export function transfer(g: Game, use: Use) {
  const e = def(g, use).effect;
  if (e.kind !== "delay" || !e.lightning) return;
  const next = seatOrder(g, use.target! + 1).find(i => i !== use.target &&
    (!g.scenario.training || eligible(g,use,def(g,use),i)) &&
    !g.players[i].delays.some(d => def(g, d).name === def(g, use).name));
  if (next === undefined) return;
  remove(g.resolving, use.card);
  move(g,use.card,table,delay(next));
  g.players[next].delays.push({ source: use.actor, card: use.card, as: use.as });
  dispatch(g,{point:"置入判定区后",actor:next,target:use.actor,card:use.card,as:use.as});
}

export function startJudge(g: Game, judge: Judge) {
  const revealed = takeTop(g);
  chenJudgeStart(g,judge,revealed);
  if (revealed === null) {
    const ambush=finishAmbush(g,judge,null);if(ambush)g.stack.push(ambush);
    if (judge.reason==="武魂")resolveFate(g,judge.actor,null);
    if (judge.use) {
      emit(g, { type: "judgement", actor: judge.actor, card: judge.use.card, revealed: null, hit: false });
      transfer(g, judge.use);
    }
    if (judge.attack) g.stack.push(judge.cursor ? judge.attack : { kind: "evade", attack: judge.attack });
    if (judge.assist) g.stack.push(judge.assist);
    return;
  }
  processCard(g,revealed,deck);
  if(judge.reason==="武魂" && g.fate)g.fate={...g.fate,card:revealed};
  g.stack.push({ kind: "replaceJudge", judge, revealed, seats: seatOrder(g, g.turn.seat) });
  trace(g, { point: "判定牌生效前", actor: judge.actor, card: revealed });
}

export function replaceJudge(g: Game, judge: Judge, revealed: CardId, seats: Seat[]) {
  const [actor, ...rest] = seats;
  if (actor === undefined) {
    g.stack.push({ kind: "judgeResult", judge, revealed });
    return;
  }
  const p = g.players[actor];
  if(g.scenario.training && offerRetrial(g,p,judge,revealed,rest))return;
  const pool=[...p.hand,...Object.values(p.equipment)];
  const clauses=pool.map(id=>retrial(p,p.hand.includes(id)?"hand":"equipment",isBlack(printed(g,p,id))));
  const first=clauses.find(r=>r!==undefined);
  const name=first?.key??(has(p,"鬼道")?"鬼道":"");
  const candidates=first?pool.filter((_,i)=>clauses[i]?.id===first.id):
    name?pool.filter(id=>isBlack(printed(g,p,id))):[];
  const obtain=first?first.value==="obtain":!!name;
  const ids=retrialCards(g,p,candidates);
  const next: Effect = { kind: "replaceJudge", judge, revealed, seats: rest };
  if (!ids.length) { g.stack.push(next); return; }
  const choices: Option[] = ids.map(card => ({
    card, label: g.scenario.cards[card].name,
    steps: [{ kind: "swapJudge", actor, card, old: revealed, name, obtain }, { ...next, revealed: card }],
  }));
  choices.push({ label: "不改判", priority: 1, steps: [next] });
  pick(g, actor, name + " · " + pip(g.scenario.cards[revealed]), choices);
}

export function swapJudge(g: Game, e: Extract<Effect, { kind: "swapJudge" }>) {
  const p = g.players[e.actor];
  const source = detach(g,p,e.card);
  remove(g.resolving, e.old);
  if (e.obtain) receive(g,p,e.old,table);
  else discard(g,e.old,table);
  processCard(g,e.card,source);
  chenJudgeSwap(g,e.old,e.card,e.actor);
  if(g.fate?.stage==="chosen" && g.fate.card===e.old)g.fate={...g.fate,card:e.card};
  emit(g, { type: "skill", actor: e.actor, name: e.name });
}

export function judgeResult(g: Game, judge: Judge, revealed: CardId) {
  const { actor, reason, use, attack } = judge;
  const card = printed(g,g.players[actor],revealed);
  const red = !isBlack(card);
  const after: Effect[] = [];
  const branch=judge.cursor?judgementBranch(g,judge,revealed,card.suit):null;
  if (use) {
    const e = def(g, use).effect;
    if (e.kind !== "delay") throw new Error("Invalid delay");
    const mode = ["乐不思蜀","兵粮寸断","闪电"].indexOf(def(g,use).name);
    const hit = mode < 0 ? matches(card, e.when)
      : rule("delayHit", mode, ["♠","♥","♣","♦"].indexOf(card.suit),card.rank) === 1;
    emit(g, { type: "judgement", actor, card: use.card, revealed, hit });
    if (!hit) transfer(g, use);
    else if (e.then.kind === "skip") g.turn.skipped.push(e.then.phase);
    else after.push({ kind: "damage", source: e.lightning ? null : use.actor,
      target: actor, damage: e.then.amount, nature: e.then.nature, spread: true, card: use.card });
  } else {
    emit(g, { type: "judge", actor, card: revealed, name: judgementName(judge) });
    if(reason==="八卦阵" && red)dodgeA(g,actor);
    const ambush=finishAmbush(g,judge,revealed);if(ambush)after.push(ambush);
    if (reason === "八卦阵" && attack) {
      if(red && g.loyalty)recordDefense(g,attack);
      if (!red) after.push({ kind: "evade", attack });
      else if ((attack.needed ?? 1) > 1) after.push({ ...attack, needed: attack.needed!-1, helpOffered: false });
      else after.push({ kind: "miss", attack });
    }
    if (judge.assist) after.push(red ? { kind: "helped", request: judge.assist.request } : judge.assist);
    if(branch)after.push(...branch.after);
    if(reason==="武魂")after.push(...resolveFate(g,actor,revealed));
    if(reason==="双雄")g.turn.flags.push(red?"双雄红":"双雄黑");
    if(reason==="悲歌"){
      if(card.suit==="♥")after.push(healOne(actor));
      if(card.suit==="♦")after.push({kind:"draw",actor,count:2});
      if(judge.source!=null && g.players[judge.source].life!=="dead"){
        if(card.suit==="♣")after.push({kind:"ability",actor:judge.source,name:"强制弃牌",left:2});
        if(card.suit==="♠")after.push({kind:"ability",actor:judge.source,name:"翻面"});
      }
    }
    if(reason==="暴虐" && judge.source!=null && card.suit==="♠")after.push(healOne(judge.source));
    if(reason==="雷击" && judge.source!=null && !red){
      if(card.suit==="♣")after.push(healOne(judge.source));
      after.push({kind:"damage",source:judge.source,target:actor,damage:card.suit==="♠"?2:1,nature:"thunder",spread:true});
    }
  }
  g.stack.push(...after.reverse(), { kind: "settle", card: revealed });
  if(g.scenario.training && reason==="八卦阵" && red)lightning(g,g.players[actor]);
  if(g.scenario.training && !red)salute(g,actor);
  if(reason==="屯田" && card.suit!=="♥" && g.resolving.includes(revealed)){
    const p=g.players[actor];
    remove(g.resolving,revealed);
    move(g,revealed,table,attached(actor));
    p.fields=[...p.fields??[],revealed];
  }
  if (reason==="双雄" || branch?.before) g.stack.push({ kind: "gain", actor, card: revealed });
  trace(g, { point: "判定牌生效后", actor, card: revealed });
  if(g.prompt){g.stack.push({kind:"judgeReward",actor,card:revealed});return}
  judgeReward(g,actor,revealed);
}
export function judgeReward(g:Game,actor:number,revealed:CardId){
  if(!g.resolving.includes(revealed)||g.players[actor].life!=="alive")return;
  if(xyEnvy(g,actor,revealed))return;
  if(h4Judge(g,actor,revealed))return;
  const rule=eventRules(g.players[actor],"judged")[0];
  if(rule)startEvent(g,{id:rule.id,actor,revealed});
}
