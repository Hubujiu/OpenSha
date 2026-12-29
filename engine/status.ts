import {exchangeFor,settlementFor} from "./skill-dsl/phase-book.ts";
import {replyFlip} from "./atomic/offer-contract.ts";
import {closingWindow} from "./skill-dsl/closing.ts";
import {shieldCredit} from "./atomic/record-check.ts";
import {judgmentFlip} from "./atomic/judgment-check.ts";
import {suitFlip} from "./atomic/suit-check.ts";
import { recognized } from "./conversions.ts";
import type { Receipt } from "./conversions.ts";
import type { Game } from "./model.ts";
import type { Seat } from "./cards.ts";
import {prepareStatus} from "./atomic/status.ts";
import type {Orientation,Shield,StatusIntent} from "./atomic/status.ts";
import {emit} from "./zones.ts";
import type { Frame,Command } from "./kernel.ts";
import { catalog } from "./generated.ts";

export type Edit = {kind:number; value:number};

export type ShieldNotice={type:"shield";actor:Seat;amount:number};
// Record the accepted edit before any dependent windows open. Shield notices
// wait for damage receipts or scheduled orders at the original call site.
export function statusChange(g:Game,seat:Seat,...intent:Shield):ShieldNotice;
export function statusChange(g:Game,seat:Seat,...intent:Orientation):void;
export function statusChange(g:Game,seat:Seat,...intent:StatusIntent):ShieldNotice|void{
  const next=prepareStatus(g,seat,intent);
  const p=g.players[seat],{linked,faceDown,shield}=p;
  g.edits[seat].push(next.edit);
  p.linked=next.linked;
  p.faceDown=next.faceDown;
  p.shield=next.shield;
  if(p.faceDown!==faceDown)emit(g,{type:"flip",actor:seat,active:p.faceDown});
  if(p.linked!==linked)emit(g,{type:"link",actor:seat,active:p.linked});
  if(p.shield!==shield)return {type:"shield",actor:seat,amount:p.shield-shield};
}

export function statusMatches(s: Frame, t: Frame, inUse:readonly Receipt[],c:Command) {
  const active = new Set(s.resolving);
  for (const m of t.transfers) if (m.dst === 2) active.add(m.id);
  return s.people.every((p,i) => {
    const q = t.people[i];
    const allowed=i===s.actor&&c.kind===0&&c.choice===0&&closingWindow(s)?.flip===true;
    if(q.edits.filter(e=>e.kind===4).length!==Number(allowed))return false;
    const flip=replyFlip(s,c,i);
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
