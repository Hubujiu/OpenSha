import type { Perspective,VisiblePlayer } from "../engine/view.ts";
import { forms } from "../standard/contest.ts";
import { coordinate } from "../engine/contest/events.ts";
import type { Contest } from "../engine/contest/types.ts";
import { planFor } from "../engine/contest/types.ts";

export function teamName(key:Contest,n:number) {
  if(n<0) return "未明";
  if(key==="court" || key==="stratagem") return ["主忠","反贼","内奸"][n];
  if(["landlord","allies","siege","pact","auction"].includes(key)) return n===0?"地主":"农民";
  if(key==="warlord") return n===0?"守将":"联军";
  if(planFor(key).kingdoms || key==="race") return ["魏","蜀","吴","群"][n];
  if(key==="triad" && n===2) return "野心家";
  if(key==="melee") return "第"+(n+1)+"军";
  return n===0?"朱雀":"青龙";
}
export function crest(v:Perspective,p:VisiblePlayer) {
  const c=v.contest;
  if(v.scenario.training)return p.team===0?"守将":"挑战者";
  if(!c) return p.role ?? (p.seat+1)+"号";
  const side=teamName(c.key,p.team);
  if(p.role) return p.role;
  if(p.team<0) return c.intel[p.seat] || (c.key==="triad" ? (c.home[p.seat]?"青":"朱")+"？" : "？");
  if(c.key==="triad" && !c.leaders.includes(p.seat) && p.team!==2)
    return side[0]+(p.team===c.home[p.seat]?"锋":"谍");
  if(c.leaders.includes(p.seat) && (planFor(c.key).goal==="captain" || c.key==="triad")) return side[0]+"帅";
  return side;
}
export function mission(v:Perspective) {
  const c=v.contest!;
  const plan=planFor(c.key);
  const late=plan.quietRounds?"久战自第 "+(c.lastDeployment+plan.quietRounds+1)+
    " 轮起，回合结束时依次失去 1、2、3 点体力，之后每次 3 点。接阵后重计。":"";
  if(c.key==="surge")return "准备阶段多摸一张，每回合可出两张杀。"+
    ["","回合结束时双方各摸一张。","每人每回合首次用杀造成的伤害加一。",
      "回合外失去手牌或装备时摸一张，每回合限两次。","准备阶段额外获得基本牌和锦囊牌各一张。"][c.bonus]+
    "全场累计伤害达到 3 和 8 时，各选一项技能并摸两张牌。"+late;
  const host=plan.hostDraw ? "地主准备阶段多摸一张"+(plan.hostAttack?"，可额外出一张杀":"")+
    (plan.hostGuard?"，初始带一点护甲":"")+"。":"";
  return crest(v,v.players[v.viewer])+" · "+forms[c.key][1]+late+host;
}
export function counter(v:Perspective,p:VisiblePlayer) {
  const c=v.contest;
  if(!c) return "";
  if(c.cells.length)return coordinate(c.cells[p.seat]);
  if(c.key==="siege" && p.team===1)return "同袍"+c.bonds;
  if(c.key==="pact" && p.team===0 && c.bonds)return "守契";
  if(c.key==="stratagem")return "怒"+c.rage[p.seat];
  if(c.key==="race")return "宝"+c.tokens[p.seat];
  if(c.entering[p.seat])return "待接阵";
  if(c.reserveCounts[p.seat])return "备"+c.reserveCounts[p.seat];
  if(p.shield)return "甲"+p.shield;
  if(p.partner)return p.partner.name;
  return "";
}
export function outcome(v:Perspective) {
  if(v.result==="draw") return "平局";
  if(v.scenario.training)return v.result===0?"守将获胜":"挑战者获胜";
  return (v.contest && typeof v.result==="number" ? teamName(v.contest.key,v.result) : v.result)+"获胜";
}
