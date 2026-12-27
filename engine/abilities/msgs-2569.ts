import type { General, Scenario } from "../cards.ts";
import { actOn, askOwner, definePack, loadPack, readPack, sealScenario, sequence } from "../ruleset/pack.ts";

// BWIKI 2569@36226. The canonical text of 2537@19881 and 2538@19882
// matches the native training traits. Reuse their exact cost and private
// continuations. Never install a second dying listener by legacy name.
export const yiji={
  versionKey:"msgs-2569-classic",name:"界伊籍",version:"经典",
  skills:{"sk-2537":"机捷","sk-2538":"急援"},
} as const;

const {versionKey,skills}=yiji;
const dyingKey=versionKey+"/sk-2538";

// E2-compatible JSON for the dying branch ONLY. The native gift hook covers
// completed gifts (not self, once per transfer), and 机捷 privately reserves
// the bottom card before the recipient is chosen. These are not DSL effects.
export const yijiDying={
  versionKey,
  rulePack:definePack([{
    id:25692538,title:skills["sk-2538"],point:"濒死",bindTo:{skill:{name:dyingKey}},
    body:askOwner(sequence(actOn("announce"),actOn({draw:{who:"actor",n:1}}))),
  }]),
};

// Trusted, face-up laboratory adapter. Keep IDs in the scenario signature;
// a pre-existing 伊籍 actor is never silently promoted or given a new skill.
export function withYiji(base:Scenario,key:string,seat:number):Scenario {
  if(key!==versionKey||!base.training||base.identity||base.contest||!base.seats[seat]||
    base.seats.some(p=>p.general?.name===yiji.name||p.general?.portable?.includes(dyingKey)))
    throw Error("Invalid 界伊籍 laboratory binding");
  const general:General={
    name:yiji.name,faction:"蜀",gender:"男",hp:3,
    skills:[skills["sk-2537"],skills["sk-2538"]],
    portable:[versionKey+"/sk-2537",dyingKey],
  };
  const old=loadPack(false,base.rulePack),addition=readPack(yijiDying.rulePack);
  const rulePack=JSON.stringify(readPack(JSON.stringify({
    version:1,rules:[...old.rules,...addition.rules],labels:[...old.labels,...addition.labels],
  })));
  return sealScenario({...base,id:base.id+"-"+versionKey+"-"+seat,rulePack,
    seats:base.seats.map((p,i)=>i===seat?{...p,general,maxHp:general.hp}:p)});
}
