import {judgmentWindow,suspend,verifyRetrial} from "./atomic/continuations.ts";
import {announceSkill,applyFlag,replaceProcessing} from "./atomic/apply.ts";
import {atom} from "./atomic/commands.ts";
import {retrial} from "./atomic/queries.ts";
import {eventRules,judgementBranch,judgementName,startEvent} from "./atomic/events.ts";
import {replaceJudgment} from "./atomic/judgment-ledger.ts";
import {virtualEvade} from "./atomic/fields.ts";
import {finishImpact} from "./atomic/intercepts.ts";
import {recordDefense} from "./atomic/transfers.ts";
import { offerRetrial } from "./abilities/endurance.ts";
import { resolveFate } from "./abilities/sentence.ts";
import {reservePile} from "./atomic/pile.ts";
import {put} from "./atomic/attachments.ts";
import { isBlack, matches, pip } from "./cards.ts";
import type { CardId, Seat } from "./cards.ts";
import type { Effect, Game, Judge, Option, Use } from "./model.ts";
import { seatOrder, has } from "./rules.ts";
import { salute } from "./abilities/economy.ts";
import {openDelay,placeDelay} from "./atomic/board.ts";
import { def, emit, pick, trace } from "./zones.ts";
import { rule } from "./vm.ts";
import { eligible,printed,retrialCards } from "./abilities/filters.ts";
import { healOne } from "./abilities/jobs.ts";
import { lightning } from "./abilities/reactions.ts";

/** A delayed trick stays in the judging zone until its owner's judgement
 * phase. The trick and the revealed judgement card are different objects. */
export function delayed(g: Game, card: CardId) {
  const p = g.players[g.turn.seat];
  const entry=openDelay(g,p.seat,card);
  if(!entry)return;
  const use = { actor: entry.source, card, target: p.seat, judging: true, as: entry.as };
  g.stack.push(suspend.settle(card), { kind: "target", use });
}

export function transfer(g: Game, use: Use) {
  const e = def(g, use).effect;
  if (e.kind !== "delay" || !e.lightning) return;
  const next = seatOrder(g, use.target! + 1).find(i => i !== use.target &&
    (!g.scenario.training || eligible(g,use,def(g,use),i)) &&
    !g.players[i].delays.some(d => def(g, d).name === def(g, use).name));
  if (next === undefined) return;
  placeDelay(g,next,{source:use.actor,card:use.card,as:use.as});
}

export function startJudge(g: Game, judge: Judge) {
  judgmentWindow(g,judge);
  if(judge.use&&def(g,judge.use).effect.kind!=="delay")throw Error("Invalid delay");
  const revealed = reservePile(g,"judge",judge)[0]??null;
  if (revealed === null) {
    const replacement=finishImpact(g,judge,null);if(replacement)g.stack.push(replacement);
    if (judge.reason==="武魂")resolveFate(g,judge.actor,null);
    if (judge.use) {
      emit(g, { type: "judgement", actor: judge.actor, card: judge.use.card, revealed: null, hit: false });
      transfer(g, judge.use);
    }
    if (judge.attack) g.stack.push(judge.cursor ? judge.attack : { kind: "evade", attack: judge.attack });
    if (judge.assist) g.stack.push(judge.assist);
    return;
  }
  if(judge.reason==="武魂" && g.fate)g.fate={...g.fate,card:revealed};
  g.stack.push(suspend.replaceJudge(judge,revealed,seatOrder(g,g.turn.seat)));
  trace(g, { point: "判定牌生效前", actor: judge.actor, card: revealed });
}

export function replaceJudge(g: Game, judge: Judge, revealed: CardId, seats: Seat[]) {
  judgmentWindow(g,judge,revealed,seats);
  const [actor, ...rest] = seats;
  if (actor === undefined) {
    g.stack.push(suspend.judgeResult(judge,revealed));
    return;
  }
  const p = g.players[actor];
  if(g.scenario.training && offerRetrial(g,p,judge,revealed,rest))return;
  const pool=[...p.hand,...Object.values(p.equipment)];
  const clauses=pool.map(id=>retrial(p,p.hand.includes(id)?"hand":"equipment",isBlack(printed(g,p,id))));
  const first=clauses.find(r=>r!==undefined);
  const name=first?.announce??first?.key??(has(p,"鬼道")?"鬼道":"");
  const candidates=first?pool.filter((_,i)=>clauses[i]?.id===first.id):
    name?pool.filter(id=>isBlack(printed(g,p,id))):[];
  const obtain=first?first.value==="obtain":!!name;
  const ids=retrialCards(g,p,candidates);
  const next=suspend.replaceJudge(judge,revealed,rest);
  if (!ids.length) { g.stack.push(next); return; }
  const choices: Option[] = ids.map(card => ({
    card, label: g.scenario.cards[card].name,
    steps: [suspend.swapJudge(actor,card,revealed,name,obtain,first?.announce?first.id:undefined),
      suspend.replaceJudge(judge,card,rest)],
  }));
  choices.push({ label: "不改判", priority: 1, steps: [next] });
  pick(g, actor, name + " · " + pip(g.scenario.cards[revealed]), choices);
}

export function swapJudge(g: Game, e: Extract<Effect, { kind: "swapJudge" }>) {
  let origin;
  if(e.queryId!==undefined){
    const p=g.players[e.actor],zone=p.hand.includes(e.card)?"hand":"equipment";
    const query=retrial(p,zone,isBlack(printed(g,p,e.card)));
    if(!query||query.id!==e.queryId||query.announce!==e.name||(query.value==="obtain")!==e.obtain||
        zone==="equipment"&&!Object.values(p.equipment).includes(e.card)||
        !retrialCards(g,p,[e.card]).includes(e.card))throw Error("Expired retrial source");
    origin={versionKey:query.versionKey,skillId:query.key.slice(query.versionKey.length+1),
      sourceId:"printed" as const,branchId:"retrial"};
  }
  verifyRetrial(g,e);
  replaceProcessing(g,e.actor,e.old,e.card,e.obtain??false);
  replaceJudgment(g,e.old,e.card,e.actor);
  if(g.fate?.stage==="chosen" && g.fate.card===e.old)g.fate={...g.fate,card:e.card};
  announceSkill(g,atom.announce(e.actor,e.name,origin));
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
    else after.push(atom.damage(e.lightning?null:use.actor,actor,e.then.amount,e.then.nature,true,["card",use.card]));
  } else {
    emit(g, { type: "judge", actor, card: revealed, name: judgementName(judge) });
    if(reason==="八卦阵" && red)virtualEvade(g,actor);
    const replacement=finishImpact(g,judge,revealed);if(replacement)after.push(replacement);
    if (reason === "八卦阵" && attack) {
      if(red && g.useRecord)recordDefense(g,attack);
      if (!red) after.push({ kind: "evade", attack });
      else if ((attack.needed ?? 1) > 1) after.push({ ...attack, needed: attack.needed!-1, helpOffered: false });
      else after.push({ kind: "miss", attack });
    }
    if (judge.assist) after.push(red ? { kind: "helped", request: judge.assist.request } : judge.assist);
    if(branch)after.push(...branch.after);
    if(reason==="武魂")after.push(...resolveFate(g,actor,revealed));
    if(reason==="双雄")applyFlag(g,atom.flag(red?"双雄红":"双雄黑"));
    if(reason==="悲歌"){
      if(card.suit==="♥")after.push(healOne(actor));
      if(card.suit==="♦")after.push(atom.draw(actor,2));
      if(judge.source!=null && g.players[judge.source].life!=="dead"){
        if(card.suit==="♣")after.push({kind:"ability",actor:judge.source,name:"强制弃牌",left:2});
        if(card.suit==="♠")after.push({kind:"ability",actor:judge.source,name:"翻面"});
      }
    }
    if(reason==="暴虐" && judge.source!=null && card.suit==="♠")after.push(healOne(judge.source));
    if(reason==="雷击" && judge.source!=null && !red){
      if(card.suit==="♣")after.push(healOne(judge.source));
      after.push(atom.damage(judge.source,actor,card.suit==="♠"?2:1,"thunder",true));
    }
  }
  g.stack.push(...after.reverse(), suspend.settle(revealed));
  if(g.scenario.training && reason==="八卦阵" && red)lightning(g,g.players[actor]);
  if(g.scenario.training && !red)salute(g,actor);
  if(reason==="屯田" && card.suit!=="♥" && g.resolving.includes(revealed)){
    put(g,actor,"judgment",revealed);
  }
  if (reason==="双雄" || branch?.before) g.stack.push(atom.claim(actor,revealed));
  trace(g, { point: "判定牌生效后", actor, card: revealed });
  if(g.prompt){g.stack.push(suspend.judgeReward(actor,revealed));return}
  judgeReward(g,actor,revealed);
}
export function judgeReward(g:Game,actor:number,revealed:CardId){
  if(!g.resolving.includes(revealed)||g.players[actor].life!=="alive")return;
  const rule=eventRules(g.players[actor],"judged")[0];
  if(rule)startEvent(g,{id:rule.id,actor,revealed});
}
