import { recognized } from "./conversions.ts";
import type { Receipt } from "./conversions.ts";
import type { Game, Player } from "./model.ts";
import type { Frame } from "./kernel.ts";
import { catalog } from "./generated.ts";

export type Edit = {kind:number; value:number};
const code = {chain:0, release:1, faceUp:2, absorb:3,jushou:4,chenFlip:8,sunLiuFlip:9} as const;

export function statusChange(g: Game, p: Player, op: keyof typeof code, value: number) {
  switch (op) {
    case "chain": p.linked = !p.linked; break;
    case "release": p.linked = false; break;
    case "faceUp": p.faceDown = false; break;
    case "jushou":
      if(g.scenario.ranked?.versionKey!=="msgs-1990-classic" || p.general?.versionKey!=="msgs-1990-classic" ||
         g.turn.phase!=="end" || g.turn.seat!==p.seat || value!==0)throw Error("Illegal historical 据守");
      p.faceDown=!p.faceDown;break;
    case "chenFlip":
      if(g.scenario.ranked?.versionKey!=="msgs-3338-classic" || p.general?.versionKey!=="msgs-3338-classic" || !g.chenJournal?.some(e=>e.kind===2&&e.owner===p.seat&&e.card===value+1) || !["♥","♦"].includes(g.scenario.cards[value]?.suit))throw Error("Illegal historical Chen flip");
      p.faceDown=!p.faceDown;break;
    case "sunLiuFlip":
      if(g.scenario.ranked?.versionKey!=="msgs-1532-classic" || p.general?.versionKey!=="msgs-1532-classic" || g.scenario.cards[value]?.suit!=="♠")throw Error("Illegal historical Sun Liu flip");
      p.faceDown=!p.faceDown;break;
    case "absorb": p.shield -= value; break;
  }
  g.edits[p.seat].push({kind:code[op],value});
}

export function statusMatches(s: Frame, t: Frame, inUse:readonly Receipt[]) {
  const active = new Set(s.resolving);
  for (const m of t.transfers) if (m.dst === 2) active.add(m.id);
  return s.people.every((p,i) => {
    const q = t.people[i];
    let {linked,faceDown,shield} = p.status;
    for (const {kind,value:v} of q.edits) {
      if (!Number.isSafeInteger(v)) return false;
      if (kind === 0 && active.has(v) && recognized(inUse,v,catalog[v]?.[0],"铁索连环")) linked = !linked;
      else if (kind === 1 && linked && (v === 1 || v === 2)) linked = false;
      else if (kind === 2 && faceDown && v === 0) faceDown = false;
      else if (kind === 3 && v > 0 && v <= shield) shield -= v;
      else return false;
    }
    if (q.life === 2) { linked=faceDown=false; shield=0; }
    return linked === q.status.linked && faceDown === q.status.faceDown && shield === q.status.shield;
  });
}
