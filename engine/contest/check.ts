import { rule } from "../vm.ts";
import type { Game, Action } from "../model.ts";
import { lifeCode } from "../codes.ts";
import { nextVitals, trialVitals } from "../health.ts";
import { startingHp } from "./opening.ts";
import { auction } from "./auction.ts";
import { formation,reachable } from "./grid.ts";
import { roster } from "../generated.ts";
import { planFor } from "./types.ts";
import { contenders } from "./verdict.ts";
import { checkTransfers,locations } from "../ledger.ts";
export { locations } from "../ledger.ts";

function insist(ok:unknown,reason:string):asserts ok {
  if(!ok) throw new Error("Contest rejected "+reason);
}
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const validNames=new Set<string>(roster.map(h=>h.name));
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length && a.every((x,i)=>b[i]===x);
const resultCode=(g:Game)=>g.result===null?0:g.result==="draw"?1:typeof g.result==="number"?g.result+2:-1;

export function checkContest(g:Game) {
  const key=g.scenario.contest!, plan=planFor(key), c=g.contest, n=g.players.length;
  insist(c && plan.teams.length===n && c.order[0]===g.first && natural(c.cursor) && c.cursor<c.order.length,"layout");
  insist(c.order.every(i=>natural(i)&&i<n) && new Set(c.order).size===n,"order");
  const order=plan.rotation.length?plan.rotation:Array.from({length:n},(_,i)=>i);
  insist(c.order.length===order.length && c.order.every((s,i)=>s===(g.first+order[i])%n),"rotation");
  if(g.result===null && g.turn.number>0)insist(g.turn.anchor===c.order[c.cursor],"active seat");
  if(!(plan.hidden || plan.goal==="court" || plan.goal==="triad")) {
    insist(g.players.every(p=>p.team===plan.teams[(p.seat-g.first+n)%n]) &&
      same(c.leaders,plan.leaders.map(i=>(i+g.first)%n)),"formation order");
  }
  insist([c.tokens,c.entering,c.benches,c.visible,c.rage,c.cells,c.intel,c.home].every(xs=>xs.length===n),"seat data");
  insist(c.intel.every(row=>row.length===n) && c.leaders.every(s=>natural(s) && s<n) &&
    c.leaders.length===(key==="stratagem"?1:plan.leaders.length) && new Set(c.leaders).size===c.leaders.length,"commanders");
  insist(natural(c.damage) && c.stage===(key==="surge"?Number(c.damage>=3)+Number(c.damage>=8):0) &&
    (key==="surge"?natural(c.bonus) && c.bonus>=1 && c.bonus<=4:c.bonus===0),"mission");
  const maximum=key==="stratagem" && g.rules.rules.some(r=>r.point==="@maxCharge")?255:3;
  insist(c.rage.every(i=>natural(i) && i<=maximum) && c.tokens.every(natural) &&
    c.tokens.reduce((x,y)=>x+y,0)===(key==="race"?5:0),"counters");
  insist(natural(c.bonds) && c.bonds<=(key==="siege"?3:key==="pact"?1:0),"charges");
  insist(natural(c.lastDeployment) && c.lastDeployment<=g.turn.round,"deployment clock");
  if(key==="auction") {
    const bid=auction(c.offers);
    insist(bid.done && c.offers[0]===(g.scenario.opener??0) && bid.host===g.first && c.leaders[0]===g.first,"bidding");
  } else insist(!c.offers.length,"unexpected bids");
  insist(c.exchanges.length<=(key==="allies"?2:0) && new Set(c.exchanges).size===c.exchanges.length &&
    c.exchanges.every(s=>g.players[s]?.team===1),"trade");
  if(c.betrayal) {
    const [a,b]=c.betrayal;
    insist(key==="siege" && c.bonds===0 && a!==b && g.players[a]?.team===1 && g.players[b]?.team===1 &&
      g.players[a].life==="alive" && g.players[b].life==="dead","betrayal");
  }
  if(plan.grid) insist(c.cells.every(i=>natural(i) && i<25) &&
    new Set(g.players.filter(p=>p.life!=="dead").map(p=>c.cells[p.seat])).size===g.players.filter(p=>p.life!=="dead").length &&
    (!g.draft || c.cells.every((cell,i)=>cell===formation[(i-g.first+n)%n])),"board");
  if(g.draft) insist(!g.turn.number && g.prompt?.kind==="draft" && g.prompt.actor===g.draft.order[0] &&
    g.draft.pool[g.prompt.actor].length>0,"draft priority");
  const names=new Set<string>();
  for(const [s,p] of g.players.entries()) {
    insist(p.seat===s && natural(p.maxHp) && Number.isSafeInteger(p.hp) && p.hp<=p.maxHp &&
      (p.hp>0)===(p.life==="alive") && natural(p.shield),"vitals");
    insist(!p.storage.length || p.equipment.treasure!=null,"storage");
    if(p.life==="dead") insist(!p.hand.length && !p.delays.length && !Object.keys(p.equipment).length &&
      !p.linked && !p.faceDown && !p.shield,"dead seat");
    if(p.life==="dying" && g.result===null) insist((g.prompt?.kind==="rescue" && g.prompt.target===s) ||
      g.stack.some(e=>e.kind==="rescue" && e.target===s),"rescue window");
    insist(c.benches[s].length<=plan.bench && (!c.entering[s] || p.life==="dead"),"reserves");
    if(!g.draft) insist(p.general && !!p.partner===plan.partner,"formation");
    for(const h of [p.general,p.partner,c.entering[s],...c.benches[s]]) if(h) {
      insist((h.versionKey===undefined?validNames.has(h.name):g.scenario.ranked===h) && !names.has(h.name),"unknown or duplicate general");
      names.add(h.name);
    }
  }
  const sides=contenders(g,g.result!==null), code=resultCode(g);
  // Ranked pairs resolve after each death, while the opposing team is
  // still present. A fabricated all-dead frame cannot justify a draw.
  if(g.scenario.ranked)insist(sides.length>0 && code!==1,"ranked draw");
  insist(code===rule("contestResult",sides.length,sides[0]??0),"result");
  insist(same(g.winners,g.players.filter(p=>p.team===g.result).map(p=>p.seat)),"winners");
  insist(code ? !g.prompt && !g.stack.length && !g.resolving.length && !g.extraTurns.length :
    g.prompt && g.players[g.prompt.actor]?.life!=="dead" && (g.draft || g.stack.length),"boundary");
}

// Between two prompts the old fighter may die and its replacement may
// already have taken a turn. Replay the old and new health logs separately.
function checkFighters(before:Game,next:Game){
  const b=before.contest!, c=next.contest!;
  let used=0;
  for(const [s,q] of next.players.entries()){
    const p=before.players[s], ds=next.changes[s];
    let v={hp:p.hp,cap:p.maxHp,life:lifeCode[p.life]}, start=0;
    const replaced=!before.draft && q.general!.name!==p.general!.name;
    if(!before.draft){
      const old=b.benches[s], rest=c.benches[s];
      insist(q.partner===p.partner && rest.length<=old.length &&
        rest.every((h,i)=>h===old[i+old.length-rest.length]),"reserve order");
      const paid=(name:string)=>b.benches.some((row,i)=>before.players[i].team===p.team &&
        row.some(h=>h.name===name)) && !c.benches.some(row=>row.some(h=>h.name===name));
      if(replaced){
        insist(b.entering[s]?q.general===b.entering[s]:paid(q.general!.name),"replacement without reserve");
        used++;
        while(v.life!==2 && start<ds.length)v=nextVitals(v,ds[start++]);
        insist(v.life===2,"replacing live seat");
      }
      if(c.entering[s] && c.entering[s]!==b.entering[s])insist(paid(c.entering[s]!.name),"forged entrant");
      if(b.entering[s] && !replaced)insist(b.entering[s]===c.entering[s],"lost entrant");
    }
    if(replaced || (before.draft && !next.draft)){
      const cap=startingHp(next,q);
      v={hp:cap,cap,life:0};
    }
    // A single accepted command may advance through preparation and
    // judgement into another seat. Bind growth to the preparation event,
    // not to the seat which happens to own the next prompt.
    const growth=ds.findIndex(d=>d.kind===5);
    const grant=growth>=0 && before.scenario.ranked?.versionKey==="msgs-3004-classic" &&
      p.general===before.scenario.ranked && p.life==="alive" && p.maxHp===3 && q.maxHp===4 &&
      before.h108a?.owner===s && !before.h108a.awake && next.h108a?.awake &&
      before.h108a.patients.some(i=>before.players[i].life==="alive" && before.players[i].hp<before.players[i].maxHp) &&
      next.events.some(e=>e.seq>before.sequence && e.type==="phase" && e.phase==="prepare" && e.actor===s) &&
      next.events.some(e=>e.seq>before.sequence && e.type==="skill" && e.actor===s && e.origin?.skillId==="sk-3642") &&
      ds[growth+1]?.kind===2 && ds[growth+1].amount===1;
    for(let i=start;i<ds.length;i++)v=trialVitals(v,ds[i],!!grant && i===growth);
    insist(q.hp===v.hp && q.maxHp===v.cap && lifeCode[q.life]===v.life,"unexplained health change");
  }
  const reserves=(g:Game)=>g.contest!.benches.reduce((sum,row,i)=>sum+row.length+Number(!!g.contest!.entering[i]),0);
  if(!before.draft)insist(reserves(before)===reserves(next)+used,"reserve balance");
  else if(!next.draft)insist(reserves(next)===planFor(next.scenario.contest!).bench*next.players.length,"initial reserves");
}

export function certifyContest(before:Game,next:Game,a:Action) {
  const b=before.contest!, c=next.contest!;
  insist(before.scenario===next.scenario && before.rules===next.rules &&
    rule("contestStep",resultCode(before),before.revision,next.revision,before.prompt!.actor,a.actor,a.at),"command");
  insist(same(b.order,c.order) && same(b.leaders,c.leaders) && before.first===next.first && b.bonus===c.bonus &&
    same(b.offers,c.offers) && c.bonds<=b.bonds && b.exchanges.every((s,i)=>c.exchanges[i]===s) &&
    before.players.every((p,i)=>p.team===next.players[i].team && p.role===next.players[i].role &&
      (!b.visible[i] || c.visible[i])),"changed seating");
  checkContest(next);
  if(planFor(next.scenario.contest!).grid)for(const [s,dst] of c.cells.entries()){
    if(b.cells[s]===dst || (!before.draft && next.players[s].general!==before.players[s].general))continue;
    insist(before.prompt?.kind==="pick" && a.actor===s && a.type==="choose" &&
      before.prompt.options[a.index].cell===dst && reachable(before,s).includes(dst),"invalid grid move");
  }
  checkFighters(before,next);
  if(c.lastDeployment!==b.lastDeployment)insist(c.lastDeployment>=before.turn.round && !before.draft &&
    next.players.some((p,i)=>p.general!.name!==before.players[i].general!.name),"spurious deployment");
  checkTransfers(before,next,a);
  if(next.scenario.contest==="race" && next.result!==null && contenders(next).length>1)
    insist(next.turn.round>before.turn.round,"early trophy score");
}

/** Plain, private data for the independent Lean contest checker. */
export function contestFrame(g:Game) {
  const c=g.contest!;
  return {
    revision:g.revision,first:g.first,actor:g.prompt?.actor??g.players.length,result:resultCode(g),winners:g.winners,
    round:g.turn.round,leaders:c.leaders.slice(),locations:Array.from(locations(g)),draft:!!g.draft,
    order:c.order,cursor:c.cursor,anchor:g.turn.anchor,offers:c.offers,bonds:c.bonds,betrayal:c.betrayal??[],
    cells:planFor(g.scenario.contest!).grid ? c.cells.slice() : [],
    ...(g.scenario.ranked?.versionKey==="msgs-3776-classic" && g.duReward?{
      duOwner:g.duReward.owner,duHolder:g.duReward.holder,duCards:g.duReward.cards.slice()}:{}),
    seats:g.players.map(p=>({team:p.team,life:lifeCode[p.life],hp:p.hp,cap:p.maxHp,
      general:p.general?.versionKey??p.general?.name??"",partner:p.partner?.name??"",lord:p.role==="主公",
      reserve:c.benches[p.seat].map(h=>h.name),entering:c.entering[p.seat]?.name??"",
      visible:c.visible[p.seat],tokens:c.tokens[p.seat],changes:g.changes[p.seat]})),
  };
}
