import {distribute,eventChoice,startEvent,eventTurnOver,eventGifts,eventCondition} from "./atomic/events.ts";
import {runProgram} from "./atomic/actions.ts";
import {prohibits} from "./atomic/queries.ts";
import {resolveYue} from "./abilities/h3-yue.ts";
import {guanStep} from "./abilities/guan.ts";
import {qianStep,qianShield} from "./abilities/h2-qian.ts";
import {jieDaiStep} from "./abilities/h2-jie-dai.ts";
import {yangBorrow} from "./abilities/h2-yang-borrow.ts";
import {compareStep} from "./abilities/h2-yang-compare.ts";
import {finishChenReward} from "./abilities/chen-judge-ledger.ts";
import {chenStep} from "./abilities/h4b-chen.ts";
import {resultB} from "./abilities/msgs-3338.ts";
import {sunLiuStep} from "./abilities/h4c-sun-liu.ts";
import {hanStep} from "./abilities/h4b-han.ts";
import {beforeCaoXiu,caoXiuStep} from "./abilities/h4b-cao-xiu.ts";
import {stepA} from "./abilities/h4a.ts";
import {stepLou} from "./abilities/lou-runtime.ts";
import {resolveZhouClassic} from "./abilities/zhou-classic.ts";
import {caoAngStep,offerKangKai} from "./abilities/caoang.ts";
import {xiaStep} from "./abilities/xia-closing-pilot.ts";
import {h4b2Step} from "./abilities/kuai.ts";
import {offerAmbush,resolveAmbush} from "./abilities/h110-cohort.ts";
import {mouCaoStep,mouCaoBefore} from "./abilities/h4b-mou-cao.ts";
import {zhenStep} from "./abilities/h4b-zhen.ts";
import {chunStep} from "./abilities/h4b-chun.ts";
import {haoStep} from "./abilities/h4b-hao.ts";
import {xiaStep as mouXiaStep} from "./abilities/h4b-xia.ts";
import {offerMao} from "./abilities/msgs-2828.ts";
import {h4Step} from "./abilities/h4-pilot.ts";
import {sunAnswer} from "./abilities/h108a.ts";
import {dengStep} from "./abilities/deng.ts";
import {onTiming,resolveH207} from "./abilities/h207.ts";
import {raidStep} from "./abilities/raid-window.ts";
import {scheduleRaid} from "./use.ts";
import {resolveGuo} from "./abilities/guo-pilot.ts";
import {xyStep,xyResult,xyTrick} from "./abilities/xi-yang.ts";
import {lcStep} from "./abilities/li-cheng.ts";
import {dzStep,dzBefore} from "./abilities/du-zhong.ts";
import {caoStep} from "./abilities/cao-pilot.ts";
import {caiStep} from "./abilities/cai-pilot.ts";
import {resolvePang} from "./abilities/pang-pilot.ts";
import {simaStep} from "./abilities/sima-pilot.ts";
import {resolveLoyalty} from "./abilities/loyalty-window.ts";
import {pilotStep} from "./abilities/pilot-windows.ts";
import {resolveRong} from "./abilities/rong.ts";
import {commitGrant} from "./abilities/msgs-4367.ts";
import { commitFleet } from "./abilities/msgs-4743.ts";
import { seizure } from "./abilities/seizure.ts";
import { endurance } from "./abilities/endurance.ts";
import { chain } from "./abilities/chain.ts";
import { rage,trickFee } from "./abilities/rage.ts";
import { camp } from "./abilities/camp.ts";
import { tribute } from "./abilities/tribute.ts";
import { strategy } from "./abilities/strategy.ts";
import { four } from "./abilities/four.ts";
import { forecast } from "./abilities/weather.ts";
import { matching } from "./abilities/deposits.ts";
import { inspection } from "./abilities/inspection.ts";
import { blackPair } from "./abilities/soul.ts";
import { mask } from "./abilities/masks.ts";
import { bluff } from "./abilities/bluff.ts";
import { defiance } from "./abilities/defiance.ts";
import { strings } from "./abilities/strings.ts";
import { handleSlot,insight } from "./abilities/slots.ts";
import { counsel } from "./abilities/counsel.ts";
import { writ } from "./abilities/writ.ts";
import { honor } from "./abilities/honor.ts";
import { study } from "./abilities/study.ts";
import { authority,preventedByRange } from "./abilities/authority.ts";
import { changeStance } from "./abilities/vows.ts";
import { inquiry } from "./abilities/inquiry.ts";
import { finishOrders,provision } from "./abilities/provisions.ts";
import { maneuver } from "./abilities/maneuvers.ts";
import { legacy } from "./abilities/awakening.ts";
import { control } from "./abilities/control.ts";
import { spend } from "./usage.ts";
import { blockHit,contestEffect } from "./contest/events.ts";
import { runTalent } from "./abilities/actions.ts";
import { transferWound } from "./abilities/reactions.ts";
import { closeRaid } from "./abilities/invasion.ts";
import { payment } from "./abilities/payment.ts";
import { economy } from "./abilities/economy.ts";
import { printed } from "./abilities/filters.ts";
import { beforeDamageTraits,giftTraits,resolveTrait } from "./traits.ts";
import { table, stored, gear, receive, move, discard } from "./movement.ts";
import { damage, heal, lose, distress } from "./damage.ts";
import { fall } from "./identity.ts";
import { delayed, judgeReward, judgeResult, replaceJudge, startJudge, swapJudge, transfer } from "./judge.ts";
import type { Effect, Game, Option } from "./model.ts";
import { useTimings } from "./model.ts";
import { ask, assist, followCounter, helped, requestHelp, resolveReply } from "./responses.ts";
import { distance, has, attackRange } from "./rules.ts";
import { afterDamage, selectSkill, skill, stars } from "./skills.ts";
import { applyCard, beginTarget, commit, perform, validateTarget } from "./use.ts";
import { runFrame, recordTarget } from "./triggers.ts";
import { defend, hit, ice, miss, silver, twin } from "./weapons.ts";
import { detach, draw, emit, pick, randomIndex, remove, settle, trace } from "./zones.ts";

type CardEffect = Exclude<Effect, { kind: "start" | "phase" | "skip" | "phaseBody" | "phaseHooks" | "resume" | "next" | "extraTurn" }>;
export function resolveEffect(g: Game, e: CardEffect) {
  switch (e.kind) {
    case "seizure":seizure(g,e);break;
    case "endurance":endurance(g,e);break;
    case "chain": chain(g,e);break;
    case "rage": rage(g,e);break;
    case "camp": camp(g,e);break;
    case "tribute": tribute(g,e);break;
    case "strategy": strategy(g,e);break;
    case "four": four(g,e);break;
    case "forecast": forecast(g,e);break;
    case "matching": matching(g,e);break;
    case "sentence":
      g.fate={owner:e.actor,target:e.target,stage:"chosen",card:null};
      g.stack.push({kind:"judgeStart",judge:{actor:e.target,reason:"武魂"}});
      fall(g,g.players[e.actor],e.source);
      break;
    case "execution":
      if(g.fate?.stage!=="doomed" || g.fate.target!==e.actor)throw Error("Missing judgement");
      fall(g,g.players[e.actor],null);
      break;
    case "blackPair": blackPair(g,e.actor);break;
    case "inspection": inspection(g,e);break;
    case "mask": mask(g,e);break;
    case "bluff": bluff(g,e);break;
    case "defiance": defiance(g,e);break;
    case "distress": distress(g,g.players[e.target],e.source);break;
    case "strings": strings(g,e);break;
    case "slots": handleSlot(g,e);break;
    case "insight": insight(g,e.actor);break;
    case "counsel": counsel(g,e);break;
    case "writ": writ(g,e);break;
    case "honor": honor(g,e);break;
    case "study": study(g,e);break;
    case "authority": authority(g,e);break;
    case "stance": changeStance(g,e);break;
    case "insist": commit(g,e.use,e.active,e.payer,e.counted);break;
    case "inquiry": inquiry(g,e);break;
    case "provision": provision(g,e);break;
    case "closeOrders": finishOrders(g,e.actor);break;
    case "maneuver": maneuver(g,e);break;
    case "legacy":legacy(g,e);break;
    case "control": control(g,e);break;
    case "invasionEnd": closeRaid(g,e);break;
    case "economy": economy(g,e);break;
    case "mouCao":mouCaoStep(g,e);break;
    case "zhen":zhenStep(g,e);break;
    case "chun":chunStep(g,e);break;
    case "hao":haoStep(g,e);break;
    case "xia":mouXiaStep(g,e);break;
    case "lou":stepLou(g,e);break;
    case "payment": payment(g,e);break;
    case "ability": runTalent(g,e);break;
    case "trait":resolveTrait(g,e);break;
    case "support":case "redraw":case "clearDelay":case "talent":case "mission":
    case "recon":case "unveil":case "charge":case "march":case "supply":case "trade":case "ward":
      contestEffect(g,e);break;
    case "resolveReply": resolveReply(g,e.prompt,e.reply); break;
    case "assist": assist(g, e); break;
    case "helped": helped(g, e.request); break;
    case "request": requestHelp(g, e.request, e.seats); break;
    case "silver": silver(g, e.actor); break;
    case "twin": twin(g, e.source, e.target); break;
    case "bus": runFrame(g,e.frame); break;
    case "closeDrink": if (g.turn.pending) spend(g,"fizzle"); break;
    case "targetCheck": recordTarget(g,e.use); break;
    case "h207":resolveH207(g,e);break;
    case "xy": xyStep(g,e); break;
    case "sun":sunAnswer(g,e.choice);break;
    case "lc": lcStep(g,e); break;
    case "bingqing": offerMao(g,e); break;
    case "deng": dengStep(g,e); break;
    case "dz": dzStep(g,e); break;
    case "time":
      if(e.point===useTimings[5])xyTrick(g,e.use);
      if(g.h207)onTiming(g,e.use,e.point);
      if (e.point === useTimings[3] && g.stack.some(x=>x.kind === "target" && x.use === e.use))
        g.stack.push({kind:"targetCheck",use:e.use});
      trace(g, { point: e.point, actor: e.use.actor, target: e.use.target, card: e.use.card, as: e.use.as });
      if(g.scenario.training && e.point===useTimings[1])trickFee(g,e.use);
      if(e.point===useTimings[5])offerKangKai(g,e.use);
      break;
    case "cancel":
      emit(g, { type: "cancel", actor: e.use.actor, card: e.use.card, as: e.use.as });
      if (e.use.judging) g.stack.push({ kind: "transfer", use: e.use });
      break;
    case "judge": delayed(g, e.card); break;
    case "judgeStart": startJudge(g, e.judge); break;
    case "replaceJudge": replaceJudge(g, e.judge, e.revealed, e.seats); break;
    case "swapJudge": swapJudge(g, e); break;
    case "judgeReward": judgeReward(g,e.actor,e.card);break;
    case "judgeResult":
      if(e.judge.reason==="定品")resultB(g,e.judge.actor,e.revealed);
      if(e.judge.reason==="筹策")xyResult(g,e.judge.actor,e.revealed);
      judgeResult(g, e.judge, e.revealed); break;
    case "transfer": transfer(g, e.use); break;
    case "target": beginTarget(g, e.use); break;
    case "validate": validateTarget(g, e.use); break;
    case "launch": commit(g, e.use, false); break;
    case "commitPlay": commit(g, e.use); break;
    case "perform": perform(g, e.use); break;
    case "apply": applyCard(g, e.use); break;
    case "settle":
      settle(g, e.card);
      if (g.market.includes(e.card)) remove(g.market, e.card);
      break;
    case "damage":
      if(g.scenario.training && preventedByRange(g,e))break;
      g.stack.push({ kind: "applyDamage", hit: e });
      trace(g, { point: "伤害前", actor: e.target, target: e.source, card: e.card, amount: e.damage, nature: e.nature });
      if(g.scenario.training)beforeDamageTraits(g,e);
      break;
    case "applyDamage":
      if(!e.accepted && ((g.contest && blockHit(g,e.hit)) ||
        (g.scenario.training && transferWound(g,e.hit))))break;
      // Each decision resumes at the next interceptor, including after a
      // redirection. Other owners retain their own right to respond.
      if(!e.accepted && !e.ambushChecked){
        if(!e.after && mouCaoBefore(g,e.hit))break;
        if((!e.after||e.after==="redirect") && beforeCaoXiu(g,e.hit))break;
        if(e.after!=="prevent" && dzBefore(g,e.hit))break;
      }
      if(!e.ambushChecked && offerAmbush(g,e.hit))break;
      damage(g,e.hit);
      break;
    case "cohortAmbush": resolveAmbush(g,e.hit);break;
    case "loseHp":
    case "loseMaxHp": lose(g, e); break;
    case "skill": skill(g, e.actor, e.name); break;
    case "afterDamage": afterDamage(g, e); break;
    case "zhouClassic":resolveZhouClassic(g,e);break;
    case "caoAng":caoAngStep(g,e);break;
    case "xiaClosing": xiaStep(g,e);break;
    case "guan": guanStep(g,e);break;
    case "h4b2": h4b2Step(g,e);break;
    case "h4a": stepA(g,e); break;
    case "caoXiu": caoXiuStep(g,e); break;
    case "han": hanStep(g,e); break;
    case "sunLiu": sunLiuStep(g,e); break;
    case "jieDai": jieDaiStep(g,e); break;
    case "yue": resolveYue(g,e); break;
    case "chen": chenStep(g,e); break;
    case "qianCompare": qianStep(g,e); break;
    case "qianShield": qianShield(g,e); break;
    case "yangBorrow": yangBorrow(g,e); break;
    case "privateCompare": compareStep(g,e); break;
    case "h4": h4Step(g,e); break;
    case "raidPay": case "raidAim": case "raidFinish":raidStep(g,e,scheduleRaid);break;
    case "loyalty": case "collectSlash":resolveLoyalty(g,e);break;
    case "pilot": pilotStep(g,e); break;
    case "deathChoice": resolvePang(g,e); break;
    case "guo": resolveGuo(g,e); break;
    case "sima": simaStep(g,e); break;
    case "cai": caiStep(g,e); break;
    case "cao": caoStep(g,e); break;
    case "rong": resolveRong(g,e); break;
    case "grantCommit": commitGrant(g,e.actor,e.cards); break;
    case "fleetCommit": commitFleet(g,e); break;
    case "selectSkill": selectSkill(g, e); break;
    case "stars": stars(g, e); break;
    case "eventCondition":eventCondition(g,e);break;
    case "eventTurnOver":eventTurnOver(g,e);break;
    case "eventGifts":eventGifts(g,e);break;
    case "eventChoice":eventChoice(g,e);break;
    case "eventStart":startEvent(g,e);break;
    case "distribute":distribute(g,e);break;
    case "logSkill": emit(g, { type: "skill", actor: e.actor, name: e.name, ...(e.origin?{origin:e.origin}:{}) }); break;
    case "flag": g.turn.flags.push(e.name); break;
    case "programStep": runProgram(g,e); break;
    case "gift":
      for (const card of e.cards) {
        receive(g,g.players[e.target],card,detach(g,g.players[e.actor],card,card===e.cards[0]));
      }
      if(g.scenario.training)giftTraits(g,e.actor,e.target);
      break;
    case "store": {
      const p = g.players[e.actor], t = g.players[e.target];
      move(g,e.card,detach(g,p,e.card),stored(p.seat));
      p.storage.push(e.card);
      if (p !== t) {
        move(g,p.equipment.treasure!,gear(p.seat),gear(t.seat));
        for (const id of p.storage) move(g,id,stored(p.seat),stored(t.seat));
        t.equipment.treasure = p.equipment.treasure;
        delete p.equipment.treasure;
        t.storage = p.storage;
        p.storage = [];
      }
      break;
    }
    case "attack": defend(g, e, true); break;
    case "evade": defend(g, e.attack, false); break;
    case "hit": hit(g, e.attack); break;
    case "miss": miss(g, e.attack); break;
    case "ice": ice(g, e); break;
    case "counter": followCounter(g, e); break;
    case "duel":
      if (g.players[e.target].life !== "dead") ask(g, { kind: "duel", actor: e.target, source: e.source,
        card: e.card, invasion: e.invasion, needed: e.needed });
      break;
    case "borrow": {
      const p = g.players[e.actor], t = g.players[e.target];
      if (p.life !== "dead" && t.life !== "dead" && distance(g, p.seat, t.seat) <= attackRange(g,p)
        && !prohibits(t,"杀","attack",t.hand.length)) ask(g, e);
      break;
    }
    case "rescue": {
      const [actor, ...rest] = e.seats;
      if (g.players[e.target].life !== "dying") break;
      if (actor === undefined) fall(g, g.players[e.target], e.source);
      else ask(g, { kind: "rescue", actor, target: e.target, source: e.source, rest });
      break;
    }
    case "discard":
      discard(g,e.card,detach(g,g.players[e.actor],e.card));
      emit(g, { type: "discard", actor: e.actor, card: e.card });
      break;
    case "market":
    case "gain":
      if (g.resolving.includes(e.card) && g.players[e.actor].life !== "dead") {
        remove(g.resolving, e.card);
        receive(g,g.players[e.actor],e.card,table);
        if (e.kind === "market") {
          remove(g.market, e.card);
          emit(g, { type: "reveal", actor: e.actor, card: e.card });
        }
      }
      break;
    case "draw": {
      const start=g.transfers.length;
      if(g.players[e.actor].life!=="dead")draw(g,g.players[e.actor],e.count);
      if(e.chenReward)finishChenReward(g,e.actor,e.count,start);
      break;
    }
    case "heal": heal(g, g.players[e.actor], e.amount); break;
    case "take": {
      const t = g.players[e.target];
      if (t.life === "dead" || (e.card === null ? !t.hand.length :
        !Object.values(t.equipment).includes(e.card) && !t.delays.some(d => d.card === e.card))) break;
      const id = e.card ?? t.hand[randomIndex(g, t.hand.length)];
      const src = detach(g,t,id);
      if (e.obtain && g.players[e.actor].life !== "dead") receive(g,g.players[e.actor],id,src);
      else discard(g,id,src);
      emit(g, { type: "take", actor: e.actor, target: e.target, card: e.obtain ? e.card : id, obtain: e.obtain });
      break;
    }
    case "show": {
      emit(g, { type: "reveal", actor: e.actor, card: e.card });
      const suit = printed(g,g.players[e.actor],e.card).suit;
      const options: Option[] = g.players[e.source].hand.filter(id => printed(g,g.players[e.source],id).suit === suit)
        .map(card => ({ label: g.scenario.cards[card].name, card, priority: 1,
          steps: [{ kind: "discard", actor: e.source, card },
            { kind: "damage", source: e.source, target: e.actor, damage: 1, nature: "fire", spread: true, card: e.cause }] }));
      if (options.length) pick(g, e.source, "火攻 · 弃置 " + suit, [...options, { label: "放弃", steps: [] }]);
      break;
    }
    default: e satisfies never;
  }
}
