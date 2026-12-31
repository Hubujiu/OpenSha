import {actionProgram} from "./atomic/actions.ts";
import type { Action } from "./model.ts";
import type { Perspective } from "./view.ts";
import { isBlack } from "./cards.ts";
import { def } from "./zones.ts";
import {activationScore,risksDefeat,threat} from "./bot-policy.ts";

// Deterministic priorities over visible information only. The engine never
// changes its list of legal targets to enforce the bot's preferences.
function chooseEquipment(v:Perspective,slot:keyof Perspective["players"][number]["equipment"],id:number) {
  const self=v.players[v.viewer],old=self.equipment[slot];
  if(old==null)return 60;
  // In a protracted duel, prefer an actual way through the opponent's
  // visible defense. A strict upgrade avoids swapping back and forth.
  if(slot!=="weapon" || v.turn.round<10)return -1;
  const foes=v.players.filter(t=>t.life==="alive" && threat(v,t.seat)>0);
  if(foes.length>2 || !foes.length)return -1;
  const armor=foes.some(t=>t.equipment.armor!=null);
  function rank(card:number) {
    const c=v.scenario.cards[card];
    const basic=c.effect.kind==="equipment"?c.effect.value:0;
    if(!foes.some(t=>t.distance<=basic))return 0;
    if(c.name==="青釭剑" && armor)return 11;
    if(c.name==="诸葛连弩")return 9;
    if(c.name==="贯石斧")return 8;
    if(c.name==="朱雀羽扇" && armor)return 7;
    if(c.name==="古锭刀")return 6;
    return basic;
  }
  return rank(id)>rank(old)?60:-1;
}
function score(v: Perspective, a: Action): number {
  if (a.type === "pass" || a.type === "end") return 0;
  const self = v.players[v.viewer];
  if (a.type === "choose") return v.prompt?.kind==="pick" ? v.prompt.options[a.index].priority??0 : 0;
  if (a.type === "activate") {
    if(v.declined?.includes(a.name))return -Infinity;
    const special=activationScore(v,a.name);
    if(special!==undefined)return special;
    const action=actionProgram(a.name);
    if(!action)return 18;
    const {ai,targets}=action;
    if(ai.need==="surplusHp" && (self.hp<=2 || v.hand.length>1))return -1;
    if(ai.need==="hostile" && !v.players.some(p=>p.life==="alive"&&threat(v,p.seat)>0))return -1;
    if(ai.need==="ally" && !v.players.some(p=>p.life==="alive"&&p.hp<p.maxHp&&
      (!targets.other||p.seat!==self.seat) && (targets.gender==="any"||p.general?.gender===targets.gender)&&
      threat(v,p.seat)<0))return -1;
    if(ai.need==="storage" && (v.storage.length>=4 || v.hand.length<=self.hp && v.storage.length>=2))return -1;
    return ai.score;
  }
  if(a.type==="recast")return recycled(v,a.card)?-1:35;
  const card=def(v,a),e=card.effect;
  if (a.type === "discard") {
    const copies = v.hand.filter(i => v.scenario.cards[i].effect.kind === e.kind).length;
    return copies - (e.kind === "recover" ? 5 : e.kind === "evade" ? 3 : e.kind==="wine" && v.turn.round>=10?2:0);
  }
  if(risksDefeat(v,card.family))return -1;
  if (a.type === "respond") {
    const q = v.prompt;
    if (q?.kind === "assist" && threat(v, q.request.actor) >= 0) return -1;
    if (q?.kind === "rescue" && threat(v, q.target) >= 0) return -1;
    if (q?.kind === "counter") {
      const effect = def(v, q.use).effect;
      const helpful = ["draw", "harvest", "massHeal"].includes(effect.kind) ||
        effect.kind === "program" && effect.aim === "self";
      const hostile = (threat(v, q.use.target ?? q.use.actor) < 0) !== helpful;
      return hostile !== q.cancelled ? 1 : -1;
    }
    return 1;
  }
  const t = v.players[a.target ?? self.seat];
  const enemy = threat(v, t.seat);
  if (a.target !== null && enemy < 0) return -1;
  switch (e.kind) {
    case "recover": return 80;
    case "program":
    case "draw": return recycled(v,a.card)?-1:70;
    case "equipment": return chooseEquipment(v,e.slot,a.card);
    case "attack": {
      if (e.aim === "allOthers") return 38;
      if (a.extra?.some(s => threat(v,s) < 0)) return -1;
      const weapon = self.equipment.weapon == null ? "" : v.scenario.cards[self.equipment.weapon].name;
      const armor = t.equipment.armor == null || weapon === "青釭剑" || self.breaches?.includes(t.seat)
        ? "" : v.scenario.cards[t.equipment.armor].name;
      if (armor === "藤甲" && e.nature === "normal") return -1;
      if (armor === "仁王盾" && (a.materials ?? [a.card]).every(id => isBlack(v.scenario.cards[id]))) return -1;
      const bonus = armor === "藤甲" && e.nature === "fire" ? 6 : 0;
      return 50 - t.hp + enemy * 3 + (a.extra?.length ?? 0) + bonus;
    }
    case "wine": return v.actions.some(x => x.type === "play" && def(v, x).effect.kind === "attack" && x.card !== a.card) ? 90 : -1;
    case "challenge": return 30 - t.handSize + enemy;
    case "remove": return 52 + enemy;
    case "borrow": return 28 + enemy + threat(v, a.extra![0]);
    case "fireAttack": return 40 + enemy;
    case "invasion": return 39;
    case "harvest": return recycled(v,a.card)?-1:24;
    case "massHeal": return self.hp < self.maxHp ? 55 : -1;
    case "status": return t[e.flag] ? -1 : 10;
    case "delay": return 20;
    default: return -1;
  }
}

/** With a very small draw pile, a recast or draw can return the same
 * card it just replaced. Never feed this cycle twice in one turn.
 * This heuristic uses public events only and does not ban a human play. */
function recycled(v:Perspective,card:number){
  for(let i=v.events.length-1;i>=0;--i){
    const e=v.events[i];
    if(e.turn!==v.turn.number)break;
    if((e.type==="play" || e.type==="recast") && e.actor===v.viewer && e.card===card)return true;
  }
  return false;
}

export function chooseBotAction(v: Perspective): Action {
  if (!v.actions.length) throw new Error("Not this player's decision");
  let best = v.actions[0];
  let value = -Infinity;
  for(let i=0;i<v.actions.length;i++) {
    const a=v.actions[i], n=score(v,a)+(v.advice?.[i]??0);
    if (n > value) { best = a; value = n; }
  }
  return best;
}
