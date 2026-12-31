import {activationPolicies,cardPayments} from "../content/bot-policies.ts";
import type {ActivationPolicy,Requirement} from "../content/bot-policies.ts";
import {has,publicSkills} from "./abilities/loadout.ts";
import {recruitment} from "./atomic/queries.ts";
import {freezeData} from "./skill-dsl/data.ts";
import type {Card} from "./cards.ts";
import type {Perspective} from "./view.ts";
import {def} from "./zones.ts";

// Estimate allegiance only from the viewer's role, public deaths and
// previously observed attacks against the lord.
export function threat(v: Perspective, seat: number): number {
  const me = v.players[v.viewer], t = v.players[seat];
  if (seat === v.viewer) return -10;
  if(v.contest) {
    if(t.team>=0) return me.team===t.team ? -5 : v.contest.leaders.includes(seat) ? 5 : 2;
    const info=v.contest.intel[seat];
    // A scout can be deceived. A hostile act or a prolonged standoff is
    // stronger evidence than the original guess. Only public events count.
    const hostile=v.events.some(e=>e.type==="damage" && e.source===seat &&
      (e.actor===v.viewer || v.players[e.actor].team===me.team));
    if(hostile) return 4;
    if(v.turn.round>12 && !v.players.some(p=>p.life==="alive" && p.team>=0 && p.team!==me.team)) return 1;
    if(info==="同伴") return -4;
    if(info==="敌方" || info==="反贼") return 4;
    if(v.contest.key==="triad") return v.contest.home[seat]===me.team ? -1 : 1;
    return 1;
  }
  if (!me.role) return me.team === t.team ? -5 : 1;
  if (seat === v.first) {
    if (me.role === "反贼") return 5;
    if (me.role === "内奸" && v.players.filter(p => p.life === "alive").length === 2) return 5;
    return -5;
  }
  const attacked = v.events.some(e => e.type === "damage" && e.source === seat && e.actor === v.first);
  if (me.role === "反贼") return attacked ? -2 : 1;
  if (me.role === "内奸") return 2;
  return attacked ? 4 : 1;
}

function satisfied(v:Perspective,test:Requirement){
  const self=v.players[v.viewer];
  if("play" in test)return v.actions.some(a=>{
    if(a.type!=="play"||test.hostile&&(a.target==null||threat(v,a.target)<=0))return false;
    const e=def(v,a).effect;
    return e.kind===test.play&&(!test.aim||e.kind==="attack"&&e.aim===test.aim);
  });
  let value:number;
  switch(test.fact){
    case "hp":value=self.hp;break;
    case "rage":value=self.rage??0;break;
    case "breaches":value=self.breaches?.length??0;break;
    case "handSurplus":value=v.hand.length-self.hp;break;
    case "hostileBalance":
      value=v.players.reduce((n,p)=>n+
        (p.life!=="alive"||p===self?0:Math.sign(threat(v,p.seat))),0);
      break;
  }
  return (test.min==null||value>=test.min)&&(test.max==null||value<=test.max);
}

const policies:readonly ActivationPolicy[]=freezeData(activationPolicies);
const payments=freezeData(cardPayments);
export function activationScore(v:Perspective,name:string){
  const self=v.players[v.viewer];
  if(self.general?.portable)return;
  if(v.prompt?.kind==="play"){
    // Keep delegated attacks for a request. The actual active command
    // is the query's key, including when it came from a later grant.
    const lord=v.scenario.training?v.scenario.training.captain===v.viewer:
      self.role==="主公"&&(!v.contest||v.contest.publicSeats[v.viewer]);
    if(recruitment(publicSkills(self),lord,"playSlash")?.key===name)return -1;
  }
  const scope=v.scenario.training?"training":v.contest?"contest":undefined;
  if(!scope)return;
  const policy=policies.find(p=>p.scope===scope&&p.actions.includes(name));
  if(policy&&(policy.scope==="contest"||publicSkills(self).includes(name)))return policy.when.some(group=>group.every(test=>satisfied(v,test)))?policy.score:-1;
}

export function risksDefeat(v:Perspective,family:Card["family"]){
  const p=v.players[v.viewer];
  return payments.some(c=>{
    const reserve=p[c.resource];
    return v.scenario[c.scope]&&family===c.family&&has(p,c.skill)&&
      reserve!=null&&reserve<c.count&&p.hp<=c.health;
  });
}
