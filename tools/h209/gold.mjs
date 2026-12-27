// Only the disposable identity kernel gets this direct-death instruction.
// The six monotonically increasing grant receipts are private projections.
export function installGold(patch){
  patch("formal/OpenSha/Extension.lean",[[".extensions.",".extensions.2."]]);
  patch("formal/OpenSha/Safety.lean",[["no_revival (step.ledger","trial_no_revival (step.ledger"]]);
  // A decisive turn-start death has no prepare-phase tick. There must be
  // no fabricated stage after the verdict.
  patch("formal/OpenSha/State.lean",[["if s.turn = 0 then 0 else s.phase+1",
    `if s.turn = 0 ∨ (s.result ≠ 0 ∧ s.phase = 0 ∧
       (s.people[s.owner]?.map Person.changes) = some [⟨9,0⟩]) then 0 else s.phase+1`]]);
  patch("engine/schedule.ts",[["t.turn === 0 ? 0 : t.phase+1",
    "t.turn === 0 || (t.result && t.phase===0 && t.people[t.owner]?.changes[0]?.kind===9) ? 0 : t.phase+1"]]);
  patch("formal/OpenSha/Kernel.lean",[
    ["def advances",`def giftCount (s : Frame) := (s.flags.filter (· == "h209#gift")).length

def goldOK (s t : Frame) : Bool :=
  let i := t.people.findIdx (fun p => p.general == "msgs-5366-classic")
  let n := giftCount s
  let m := giftCount t
  let path := t.ticks.foldl (fun (a : Nat × Bool × Bool) k =>
    if k.kind < 2 then (k.value,a.2.1,a.2.2 || k.value == i)
    else (a.1,a.2.1 || (a.1 == i && k.kind == 2 && k.value == 3),a.2.2))
    (s.owner,false,false)
  let direct := t.people.any fun p => p.changes.any fun d => d.kind == 9
  let due := n == 6 && path.2.2
  (s.turn != 0 || n == 0) && decide (m ≤ 6) &&
  (m == n || (m == n+1 && path.2.1 && (t.people[i]?.map Person.life) == some 0)) &&
  direct == due && (!direct ||
    ((s.people[i]?.map Person.general) == some "msgs-5366-classic" &&
     (t.people[i]?.map Person.changes) == some [⟨9,0⟩] &&
     ((t.ticks.zip (t.ticks.drop 1)).any fun r =>
       decide (r.1.kind < 2) && r.1.value == i && r.2.kind == 4 && r.2.value == i) &&
     (t.deaths.any fun r => r.victim == i && r.credit == none && r.start == r.stop)))

def trialLedger (deal : Bool) (size : Nat) (p q : Person) : Bool :=
  if q.changes == [⟨9,0⟩] then
    !deal && p.general == "msgs-5366-classic" && q.general == p.general &&
      p.life == 0 && decide (0 < p.hp) && q.life == 2 && q.hp == 0 && q.cap == p.cap
  else balanced deal size p q

theorem trial_no_revival {deal : Bool} {size : Nat} {p q : Person}
    (ok : trialLedger deal size p q) (dead : p.life = 2) : q.life = 2 := by
  unfold trialLedger at ok
  split at ok
  · simp [dead] at ok
  · exact no_revival ok dead

def advances`],
    ["balanced (dealing s ","trialLedger (dealing s "],
    ["e.next.book = s.book ∧","goldOK s e.next = true ∧ e.next.book = s.book ∧"]]);
  patch("engine/kernel.ts",[
    ["flags:g.turn.flags,",`flags:g.scenario.id==="h209-msgs-5366-classic-37596-ruin" && g.h209 ?
      [...g.turn.flags,...Array(6-g.h209.s.reserve.length).fill("h209#gift")]:g.turn.flags,`],
    ["for (const d of q.changes) current = nextVitals(current,d);",`if(q.changes.some(d=>d.kind===9)){
      requireRule(!dealing && p.general==="msgs-5366-classic" && p.general===q.general &&
        p.life===0 && p.hp>0 && q.changes.length===1 && q.changes[0].amount===0,"direct death");
      current={hp:0,life:2,cap:p.cap};
    }else for (const d of q.changes) current = nextVitals(current,d);`],
    ['requireRule(scheduled(before,next)',`const gifts=f=>f.flags.filter(x=>x==="h209#gift").length;
  const n=gifts(before),m=gifts(next),seat=next.people.findIndex(p=>p.general==="msgs-5366-classic");
  let owner=before.owner,play=false,started=false;
  for(const k of next.ticks){
    if(k.kind<2){owner=k.value;started ||= owner===seat;}
    if(k.kind===2 && k.value===3 && owner===seat)play=true;
  }
  requireRule((before.turn!==0 || !n) && m<=6 &&
    (m===n || (m===n+1 && play && next.people[seat]?.life===0)),"gift ledger");
  const direct=next.people.some(p=>p.changes.some(d=>d.kind===9));
  requireRule(direct===(n===6 && started) && (!direct ||
    (next.people[seat]?.changes[0]?.kind===9 && next.ticks.some((k,j)=>k.kind<2 &&
     k.value===seat && next.ticks[j+1]?.kind===4 && next.ticks[j+1].value===seat) &&
     next.deaths.some(d=>d.victim===seat && d.credit===null && d.start===d.stop))),"gift death");
  requireRule(scheduled(before,next)`]]);
  patch("engine/identity.ts",[
    ['source: Seat | null) {\n  g.stack = g.stack.filter','source: Seat | null, ruin=false) {\n  g.stack = g.stack.filter'],
    ['if(g.fate?.stage==="doomed"',`if(ruin){
    if(source!==null || p.life!=="alive" || !g.h209?.s.doomed || g.h209.i!==p.seat)
      throw Error("Uncertified direct death");
    p.hp=0;p.life="dead";
    g.changes[p.seat].push({kind:9,amount:0});
  }else if(g.fate?.stage==="doomed"`]]);
}
