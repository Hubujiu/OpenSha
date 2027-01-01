import {replayWire} from "./generated.ts";
import type {Frame} from "./kernel.ts";
import {ruleAnswerKey} from "./ruleset/answers.ts";

// Lean exports the keys of Frame and Pilot. Sparse fields are omitted when
// absent. Defaults for in-memory construction do not relax the wire format.
export const EVIDENCE_VERSION=replayWire.version;
export const requiredEvidence=Object.freeze([...replayWire.pilot.required]);
const prompts=new Set<string>(replayWire.prompts);

function shape(schema:{required:readonly string[];optional:readonly string[]}){
  const required=new Set(schema.required),optional=new Set(schema.optional);
  return (row:Record<string,unknown>)=>{
    if(!row||typeof row!=="object"||Array.isArray(row))return false;
    let count=0;
    for(const key of Object.keys(row)){
      if(row[key]==null)return false;
      if(required.has(key))count++;
      else if(!optional.has(key))return false;
    }
    return count===required.size;
  };
}
const frame=shape(replayWire.frame);
const pilot=shape(replayWire.pilot);
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const naturals=(xs:unknown)=>Array.isArray(xs)&&xs.every(natural);
const menu=(rows:unknown)=>Array.isArray(rows)&&rows.every(naturals);

export function completeEvidence(s:Frame){
  if(!frame(s)||s.evidenceVersion!==EVIDENCE_VERSION||!pilot(s.pilot)||!prompts.has(s.pilot.tag))return false;
  if(!Array.isArray(s.people)||!naturals(s.pointOffer))return false;
  if(Object.hasOwn(s,"reviewed")&&(s.reviewed!==true||s.people.length!==5))return false;
  if(Object.hasOwn(s,"ruleAnswer")&&(!s.ruleAnswer||!ruleAnswerKey(s.ruleAnswer,s.people.length)))return false;
  const {phaseWindow:phase,pilot:p}=s;
  const {recovery,giftChoice}=p;
  return Object.keys(phase).length===2&&naturals(phase.request)&&naturals(phase.answer)&&
    Array.isArray(p.paymentTracks)&&p.paymentTracks.every(w=>!!w&&Object.keys(w).length===4&&
      [w.owner,w.program,w.uses,w.discount].every(natural))&&
    naturals(p.returns)&&(recovery===undefined||Object.keys(recovery).length===4&&
      naturals(recovery.possible)&&naturals(recovery.required)&&naturals(recovery.played)&&menu(recovery.menu))&&
    (p.giftRefill===undefined||typeof p.giftRefill==="boolean")&&
    (giftChoice===undefined||Object.keys(giftChoice).length===6&&natural(giftChoice.id)&&
      natural(giftChoice.other)&&typeof giftChoice.stage==="string"&&
      naturals(giftChoice.paid)&&naturals(giftChoice.shown)&&menu(giftChoice.menu));
}
