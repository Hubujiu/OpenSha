import type { General, Card } from "../engine/cards.ts";
import type { GameEvent } from "../engine/model.ts";
import type { Perspective } from "../engine/view.ts";
import type { clips } from "../art/clips.ts";
import type { foley } from "../art/score.ts";
export type Clip = keyof typeof clips | keyof typeof foley;

// Pure presentation decisions. The renderer sees exactly the public event
// stream and the viewing seat's own cards. Never consult a future game step.
export type Accent = "steel" | "fire" | "thunder" | "leaf" | "petal" | "wind" | "gold" | "jade";
export type Cue = { sound: Clip; accent: Accent; speed: number; seat?: number; hit?: number; call?: string; seq?:number; links?:number[]; changes?:{seat:number;amount:number}[] };
const cue = (sound: Clip, accent: Accent, speed = 1): Cue => ({sound,accent,speed});
export function cardCue(c: Card): Cue {
  return {...effectCue(c),call:c.name};
}
function effectCue(c: Card): Cue {
  switch (c.name) {
    case "杀": return cue("blade","steel");
    case "火杀": return cue("flame","fire",1.1);
    case "火攻": return cue("cinder","fire");
    case "雷杀": case "闪电": return cue("storm","thunder",c.name==="雷杀"?1.06:.88);
    case "闪": return cue("breeze","wind",1.08);
    case "桃": case "桃园结义": return cue("jade","petal",c.name==="桃"?1.1:.86);
    case "酒": return cue("cup","gold",.9);
    case "过河拆桥": return cue("snap","fire");
    case "兵粮寸断": return cue("rations","fire",.85);
    case "顺手牵羊": return cue("snatch","wind");
    case "借刀杀人": return cue("guard","steel",.78);
    case "无中生有": return cue("paper","gold",.85);
    case "五谷丰登": return cue("harvest","gold");
    case "乐不思蜀": return cue("lute","petal");
    case "决斗": return cue("parry","steel");
    case "无懈可击": return cue("guard","jade",1.13);
    case "铁索连环": return cue("links","steel");
    case "万箭齐发": return cue("volley","wind");
    case "南蛮入侵": return cue("drum","fire");
    case "寒冰剑": return cue("glass","thunder",1.27);
    case "麒麟弓": return cue("volley","steel",1.2);
    case "诸葛连弩": return cue("snap","steel",1.29);
    case "贯石斧": return cue("forge","steel",.79);
    case "青釭剑": return cue("guard","steel",1.28);
    case "青龙偃月刀": return cue("blade","steel",.78);
    case "丈八蛇矛": return cue("forge","steel",1.2);
    case "银月枪": return cue("glass","steel",.97);
    case "方天画戟": return cue("parry","steel",.82);
    case "古锭刀": return cue("blade","steel",1.26);
    case "绝影": return cue("horse","wind",.78);
    case "爪黄飞电": return cue("horse","gold",1.04);
    case "骅骝": return cue("horse","gold",.86);
    case "的卢": return cue("horse","jade",.95);
    case "大宛": return cue("horse","gold",1.14);
    case "赤兔": return cue("horse","fire",1.36);
    case "紫骍": return cue("horse","leaf",1.24);
    case "雌雄双股剑": return cue("parry","steel",1.36);
    case "仁王盾": return cue("seal","steel",.77);
    case "朱雀羽扇": return cue("flame","fire",.94);
    case "八卦阵": return cue("jade","jade",.72);
    case "藤甲": return cue("block","leaf");
  }
  if(c.effect.kind==="equipment"){
    switch(c.effect.slot) {
      case "armor": return cue("block","jade",1.1);
      case "defensive": case "offensive": return cue("horse","gold",c.effect.slot==="offensive"?1.09:.96);
      case "weapon": return cue("blade","steel",1.18-c.effect.value*.07);
      case "treasure": return cue("chain","gold",.72);
    }
  }
  return cue("place","gold");
}

export function heroCue(h: General): Cue {
  switch (h.name) {
    case "曹操": return cue("drum","gold",.89);
    case "司马懿": return cue("storm","thunder",.84);
    case "夏侯惇": return cue("guard","steel",.78);
    case "张辽": return cue("horse","steel",.99);
    case "许褚": return cue("block","gold",.71);
    case "郭嘉": return cue("chain","leaf",1.12);
    case "甄姬": return cue("jade","jade",1.14);
    case "刘备": return cue("glass","petal",1.05);
    case "关羽": return cue("blade","leaf",.81);
    case "张飞": return cue("drum","steel",1.11);
    case "诸葛亮": return cue("breeze","leaf",.71);
    case "赵云": return cue("blade","steel",1.21);
    case "马超": return cue("horse","gold",1.13);
    case "黄月英": return cue("chain","leaf",1.08);
    case "孙权": return cue("drum","fire",1.02);
    case "甘宁": return cue("chain","steel",.91);
    case "吕蒙": return cue("breeze","gold",1.17);
    case "黄盖": return cue("flame","fire",.76);
    case "周瑜": return cue("flame","fire",1.02);
    case "大乔": return cue("jade","petal",.95);
    case "陆逊": return cue("flame","fire",1.19);
    case "孙尚香": return cue("volley","gold",1.11);
    case "华佗": return cue("jade","leaf",.83);
    case "吕布": return cue("guard","fire",.72);
    case "貂蝉": return cue("glass","petal",.91);
    default: return cue("drum","gold");
  }
}

export function shownPlay(v: Perspective, e: GameEvent) {
  if(e.type!=="play" && e.type!=="recast" && e.type!=="respond" && e.type!=="reveal" && e.type!=="judge") return null;
  const physical = v.scenario.cards[e.card];
  const virtual = "as" in e && e.as ? v.scenario.cards.find(c=>c.name===e.as) : null;
  return {
    actor:e.actor, target:e.type==="play"?e.target:null, physical,
    printed:virtual ? { ...virtual, suit:physical.suit, rank:physical.rank } : physical
  };
}

export function moveCue(v: Perspective, after: number): Cue | undefined {
  // Prioritize the played effect over incidental movement and damage.
  const events = v.events.filter(e=>e.seq>after);
  const links=events.flatMap(e=>e.type==="link" && e.active ? [e.actor] : []);
  const changes=events.flatMap(e=>e.type==="damage" || e.type==="loseHp" || e.type==="heal"
    ? [{seat:e.actor,amount:e.type==="heal"?e.amount:-e.amount}] : []);
  const main=eventCue(v,events);
  return main && {...main,links,changes};
}

function eventCue(v:Perspective,events:GameEvent[]): Cue | undefined {
  const actors=events.filter(e=>"actor" in e);
  const hit=actors.findLast(e=>e.type==="damage"||e.type==="loseHp");
  const play=events.findLast(e=>e.type==="play"||e.type==="respond"||e.type==="recast");
  const shown=play && shownPlay(v,play);
  if(shown){
    const chosen=play?.type==="recast"?{...cue("forge","steel"),call:"重铸"}:cardCue(shown.printed);
    return {...chosen,seat:shown.actor,hit:hit?.actor,seq:play!.seq};
  }
  if(events.some(e=>e.type==="link"))return cue("links","steel");
  if(hit) return {...cue("block","fire"),hit:hit.actor};
  const skill=events.findLast(e=>e.type==="skill");
  if(skill && v.players[skill.actor]?.general) return {...heroCue(v.players[skill.actor].general!),seat:skill.actor};
  const heal=actors.findLast(e=>e.type==="heal");
  if(heal) return {...cue("jade","leaf"),seat:heal.actor};
  if(events.some(e=>e.type==="discard")) return cue("place","wind",.92);
  const turn=actors.findLast(e=>e.type==="turn");
  if(turn) return {...cue("flick","gold",.84),seat:turn.actor};
  if(events.some(e=>e.type==="draw")) return cue("flick","wind");
}
