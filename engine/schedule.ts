import {seatAt,seatRank,swapRing,sameSeatRing} from "./seat-ring.ts";
import type { Frame } from "./kernel.ts";
import { rule } from "./vm.ts";
import type { Game } from "./model.ts";

export type Tick = { kind: number; value: number };
const code = { normal:0, extra:1, phase:2, enqueue:3, death:4, seatSwap:5 } as const;
export function tick(g: Game, kind: keyof typeof code, value: number) {
  g.ticks.push({kind:code[kind],value});
}

// Independently replay the order in which phases, turns and deaths occurred.
// The simulator consumes a stack; this checker advances a cursor and queue.
export function scheduled(s: Frame, t: Frame) {
  let {turn,owner,round,anchor,extra} = s;
  let cursor = turn === 0 ? 0 : s.phase+1;
  const queue = [...s.extras];
  const alive = s.people.map(p=>p.life !== 2);
  const n = alive.length;
  let ring:readonly number[]|undefined=s.seatRing;
  const index = (seat: number) => seatRank(n,s.first,seat,ring);
  let decided = false;
  for (const {kind,value:i} of t.ticks) {
    if (decided) return false;
    if (!Number.isSafeInteger(i) || i < 0) return false;
    switch (kind) {
      case code.normal: {
        if ((turn && cursor !== 6) || queue.length || !alive[i]) return false;
        let next = turn ? seatAt(n,anchor,1,ring) : s.first;
        if (turn) while (!alive[next]) next = seatAt(n,next,1,ring);
        if (i !== next) return false;
        round = turn ? round + Number(index(i) <= index(anchor)) : 1;
        owner = anchor = i;
        extra = false;
        cursor = 0;
        turn++;
        break;
      }
      case code.extra:
        if (cursor !== 6 || queue.shift() !== i || i >= n) return false;
        if (alive[i]) { owner=i; extra=true; cursor=0; turn++; }
        break;
      case code.phase:
        if (!turn || i !== cursor || i >= 6) return false;
        cursor++;
        break;
      case code.enqueue:
        if (!turn || i >= n) return false;
        queue.unshift(i);
        break;
      case code.death: {
        if (!alive[i]) return false;
        alive[i] = false;
        const roles = s.people.filter((_,j)=>alive[j]).map(p=>p.role);
        decided = rule("outcome",+alive[s.first],roles.length,
          roles.filter(x=>x===2).length,roles.filter(x=>x===3).length) !== 0;
        break;
      }
      case code.seatSwap: {
        const a=Math.floor(i/16),b=i%16;
        if(!ring||!s.pilot.baiyi||cursor!==4||a===b||a===owner||b===owner||a===s.first||b===s.first||!alive[a]||!alive[b])return false;
        ring=swapRing(ring,a,b);break;
      }
      default: return false;
    }
  }
  if (t.result) queue.length = 0;
  return (ring===undefined?t.seatRing===undefined:t.seatRing!==undefined&&sameSeatRing(ring,t.seatRing))&&turn === t.turn && owner === t.owner && round === t.round && anchor === t.anchor && extra === t.extra &&
    cursor === (t.turn === 0 ? 0 : t.phase+1) && alive.every((a,i)=>a === (t.people[i].life !== 2)) &&
    queue.length === t.extras.length && queue.every((seat,i)=>seat === t.extras[i]);
}
