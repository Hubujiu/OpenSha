import {exchangeFor,settlementFor} from "./skill-dsl/phase-book.ts";
import {offersFor} from "./skill-dsl/offer-book.ts";
import {closingWindow} from "./skill-dsl/closing.ts";
import {shieldCredit} from "./atomic/record-check.ts";
import {judgmentFlip} from "./atomic/judgment-check.ts";
import {suitFlip} from "./atomic/suit-check.ts";
import { recognized } from "./conversions.ts";
import type { Receipt } from "./conversions.ts";
import type { Game, Player } from "./model.ts";
import type { Frame,Command } from "./kernel.ts";
import { catalog } from "./generated.ts";

export type Edit = {kind:number; value:number};
const code = {chain:0, release:1, faceUp:2, absorb:3, eventTurnOver:4, overlapFlip:5, restoreStatus:6, offerFlip:7, judgmentFlip:8, suitFlip:9, eventShield:10} as const;

export function statusChange(g: Game, p: Player, op: keyof typeof code, value: number) {
  switch (op) {
    case "chain": p.linked = !p.linked; break;
    case "release": p.linked = false; break;
    case "faceUp": p.faceDown = false; break;
    case "overlapFlip":case "offerFlip":case "judgmentFlip":case "suitFlip":p.faceDown=!p.faceDown;break;
    case "restoreStatus":p.faceDown=false;p.linked=false;break;
    case "absorb": p.shield -= value; break;
    case "eventShield": if(value!==1)throw Error("Invalid shield credit");p.shield += value;break;
    case "eventTurnOver": p.faceDown = !p.faceDown; break;
  }
  g.edits[p.seat].push({kind:code[op],value});
}

export function statusMatches(s: Frame, t: Frame, inUse:readonly Receipt[],c:Command) {
  const active = new Set(s.resolving);
  for (const m of t.transfers) if (m.dst === 2) active.add(m.id);
  return s.people.every((p,i) => {
    const q = t.people[i];
    const allowed=i===s.actor&&c.kind===0&&c.choice===0&&closingWindow(s)?.flip===true;
    if(q.edits.filter(e=>e.kind===4).length!==Number(allowed))return false;
    const plan=offersFor(s.people[s.owner]?.general).find(a=>a.cases.some(([guard,...ops])=>
      guard==="noReply"&&ops.some(op=>op[0]==="turnOver")));
    const flip=!!plan&&s.pilot.tag==="manJunReply" && s.prompt===2 && s.phase===3 && s.count>0 &&
      s.owner!==s.actor && i===s.actor && p.life===0 &&
      s.people[s.owner]?.life===0 && s.flags.includes(plan.key) && c.kind===0 && c.choice+1===s.count;
    if(q.edits.filter(e=>e.kind===7).length!==Number(flip))return false;
    const trial=judgmentFlip(s,t,i);
    if(q.edits.filter(e=>e.kind===8).length!==Number(trial!==undefined))return false;
    const paidFlip=suitFlip(s,c,i);
    if(q.edits.filter(e=>e.kind===9).length!==Number(paidFlip!==undefined))return false;
    const grant=shieldCredit(s,t,c,i);
    if(q.edits.filter(e=>e.kind===10).length!==Number(grant>0))return false;
    let {linked,faceDown,shield} = p.status;
    for (const {kind,value:v} of q.edits) {
      if (!Number.isSafeInteger(v)) return false;
      if (kind === 0 && active.has(v) && recognized(inUse,v,catalog[v]?.[0],"铁索连环")) linked = !linked;
      else if (kind === 1 && linked && (v === 1 || v === 2)) linked = false;
      else if (kind === 2 && faceDown && v === 0) faceDown = false;
      else if(kind===5&&v===0&&exchangeFor(p.general))faceDown=!faceDown;
      else if(kind===6&&v===0&&settlementFor(p.general)){faceDown=false;linked=false;}
      else if (kind === 3 && v > 0 && v <= shield) shield -= v;
      else if (kind === 4 && allowed && v === 0) faceDown = !faceDown;
      else if (kind === 7 && flip && v === s.owner) faceDown = !faceDown;
      else if (kind === 8 && trial!==undefined && v===trial) faceDown = !faceDown;
      else if (kind === 9 && paidFlip!==undefined && v===paidFlip) faceDown = !faceDown;
      else if (kind === 10 && grant && v===grant) shield+=grant;
      else return false;
    }
    if (q.life === 2) { linked=faceDown=false; shield=0; }
    return linked === q.status.linked && faceDown === q.status.faceDown && shield === q.status.shield;
  });
}
