import {rankedFifth} from "../engine/abilities/h3-fifth.ts";
import {rankedFourth,fourthId} from "../engine/abilities/h3-fourth.ts";
import {s12Id,chengId} from "../engine/contest/s12.ts";
import { contests } from "../engine/generated.ts";
import type { Scenario } from "../engine/cards.ts";
import { planFor } from "../engine/contest/types.ts";
import type { Contest } from "../engine/contest/types.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import { pack } from "./pack.ts";

/** The UI consumes these descriptions. All executable options come from
 * the checked Plan and the reducers, never from this copy. */
export const forms:Record<Contest,readonly [string,string]> = {
  duel:["单挑","一对一。先手首回合少摸一张，击败对手取胜。"],
  relay:["车轮战","各有三名暗将，交替争选六名明将。选出三人依次接战。"],
  tandem:["双将决","交替争选后各挑主副将，合用技能。体力取均值向下取整。"],
  surge:["烽火","双方十点体力。累计伤害达三、八点时择技补牌。二十一轮起耗血。"],
  pairs:["双人排位","首尾为一队。先手少摸一张，末座多一张，队友阵亡可补牌。"],
  reserves:["双人替补","每人一将候补，队内共用。替补耗尽后再失一人即负。"],
  squads:["三人接力","三对三，队内共用后备。替补耗尽后再失一人即负。"],
  command:["三军","主帅与两翼轮番行动，主帅多一点体力。击败敌帅即胜。"],
  banner:["四人夺帅","四对四。末座多一张，后两座可换牌。击败敌帅即胜。"],
  crossing:["官渡","四对四。击败敌方前锋收其手牌，误伤友军须弃牌。斩帅取胜。"],
  fort:["剑阁","两军交错行动。机关位带甲，先清空对方阵营取胜。"],
  race:["四方竞渡","两人一队。伤敌夺宝，轮初持四宝或消灭对手即胜。"],
  streak:["擂台","一对一，各有九位后备。连续十二轮无人接阵，随后逐轮耗血。"],
  landlord:["一敌二","地主体力加一，有飞扬、跋扈。农民阵亡时同伴可摸牌或回复。"],
  allies:["合纵","农民每回合可支援同伴一张牌。地主可与每人交换至多两张。"],
  siege:["兵临城下","前三次友伤无效，误杀同伴判负。第三轮起首杀增伤，第十五轮起耗血。"],
  warlord:["讨伐","一人对三人。守方体力加四，每轮行动两次，三名挑战者各一次。"],
  factions:["暗将合战","同势力双将，自身回合亮将。相同势力为一队，清除异军。"],
  court:["明忠","忠臣一人亮明、加一点体力并先手。其阵亡后亮主公。"],
  stratagem:["谋攻","六人暗身份，受伤和回合开始蓄怒。可探查或强化杀。"],
  triad:["两军暗战","两军各有潜伏者与野心家。除敌帅与野心家，或由野心家独存。"],
  chess:["战棋","三对三，按格计距。每回合可走两步，击败敌人补一张。"],
  melee:["群雄逐鹿","六人各自为战，击败对手补牌，最后存活者获胜。"],
  pact:["智斗","双将。地主可免伤一次，同伴可跟杀助攻。第十一轮起桃改作杀或闪。"],
  auction:["叫阵","依次叫阵，出价最高者以一敌二。出价越高，地主的起手牌越少。"],
  openFactions:["明将","双将同势力，开局即亮明。击败敌人补牌，误杀队友弃光手牌和装备。"],
  mixedFactions:["自由配将","主将决定势力。打乱余将跨阵营选副将，回合开始时亮将。"],
  adaptive:["应变","暗将合战。每回合第一次打出最后一张手牌后补一张。"],
  chessLeader:["战棋夺帅","三人一队，沿格行军。主帅多一点体力，击败对方主帅即胜。"],
  chessWing:["战棋接力","每人一名后备，两翼连动。接阵从己方阵地最近的空格入场。"],
};

const tandemDeck=pack.filter(c=>c.name!=="木牛流马" && c.name!=="闪电" &&
  !(c.suit==="♣" && c.name==="藤甲") && !(c.name==="无懈可击" && c.suit==="♦" && c.rank===12));

export function contest(key:Contest,rulePack?:string,opener=0):Scenario {
  const plan=planFor(key);
  if(!Number.isInteger(opener) || opener<0 || opener>3 || (opener && key!=="auction"))throw Error("Invalid opener");
  return sealScenario({
    id:"contest-1-"+key+(opener?"-"+opener:""),contest:key, seats:plan.teams.map(team=>({team,maxHp:4})),
    ...(opener?{opener}:{}),
    cards:key==="tandem" ? tandemDeck : pack, initialHand:4,drawCount:2,attackLimit:1,baseRange:1,
    ...(rulePack===undefined ? {} : {rulePack}),
  });
}
export const modes:readonly Contest[]=contests.map(p=>p.key);

export function rankedFourthPilot(key:string){
  if(![...rankedFourth,...rankedFifth].some(h=>h.versionKey===key))throw Error("Unlisted S12 version");
  return sealScenario({...contest("pairs"),id:fourthId(key)});
}

export function rankedPilot(forCheng=false){
  return sealScenario({...contest("pairs"),id:forCheng?chengId:s12Id});
}

export function contestById(id:unknown,pack?:string) {
  const extra=[...rankedFourth,...rankedFifth].find(h=>fourthId(h.versionKey)===id);
  if(extra && pack===undefined)return rankedFourthPilot(extra.versionKey);
  if(id===chengId && pack===undefined)return rankedPilot(true);
  if(id===s12Id && pack===undefined)return rankedPilot();
  if(typeof id!=="string")return undefined;
  const price=/^contest-1-auction-([123])$/.exec(id);
  if(price)return contest("auction",pack,Number(price[1]));
  const mode=modes.find(k=>id==="contest-1-"+k);
  return mode?contest(mode,pack):undefined;
}
