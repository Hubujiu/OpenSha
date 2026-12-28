import OpenSha.Kernel
import OpenSha.PhaseCostBook

namespace OpenSha.PhaseCost

def account (s : Frame) : PhaseAccount :=
  s.pilot.phaseAccount?.getD ⟨0,0,none,[],0,[],[],0,none⟩
def plan (s : Frame) := s.pilot.tag == "phasePlan"
def use (s : Frame) := s.pilot.tag == "phaseAttack"
def finish (s : Frame) := s.pilot.tag == "phaseSettle"
def menu (s : Frame) := plan s || use s || finish s
def priceFor (s : Frame) := s.generals[s.owner]?.bind exchange
def paymentFor (s : Frame) := s.generals[s.owner]?.bind settle
def targets (s : Frame) (a : Program) (prior : Option Nat) :=
  opponents a s.owner prior (s.people.zipIdx.filterMap fun (p,i) =>
    if p.life == 0 && !Intent.blockedBySkill s i p 1 "杀" p.hand.length then some i else none)

def progress (s : Frame) (x : PhaseAccount) :=
  if x.mask == 0 then x.cursor == 0 && x.prior.isNone && x.skipped.isEmpty
  else (priceFor s).any fun a =>
    let n := (selected a x.mask).length
    x.mask < 2^a.prices.length && (a.turnOver || !overlaps a x.mask) &&
    x.cursor ≤ n && (s.phase == 0 || x.cursor == n) &&
    x.prior.all (fun i => i < s.people.length && i != s.owner && x.cursor > 0) &&
    x.skipped.all (· < 6) && (skips a x.mask).all x.skipped.contains &&
    !(s.prompt == 3 && x.skipped.contains 3) && !(s.prompt == 4 && x.skipped.contains 4)

def valid (s : Frame) :=
  let x := account s
  (x.harm == 0 || (paymentFor s).isSome) && progress s x &&
    if !menu s then x.program == 0 && x.menu.isEmpty
    else s.owner == s.actor && s.prompt == 2 && (s.people[s.owner]?).any fun p =>
      p.life == 0 &&
      if finish s then (paymentFor s).any fun a =>
        Intent.has s s.owner p a.key && x.program == a.id && s.phase == 5 && s.count == 2 &&
          qualifies a x.harm p.hp && x.menu.isEmpty
      else (priceFor s).any fun a =>
        Intent.has s s.owner p a.key && x.program == a.id && s.phase == 0 && !x.menu.isEmpty &&
          if plan s then !p.status.faceDown && x.mask == 0 &&
            x.menu == masks a (targets s a none).length && s.count == x.menu.length+1
          else x.mask > 0 && x.cursor < (selected a x.mask).length &&
            x.menu == choices a (targets s a x.prior) && s.count == x.menu.length &&
            s.followUps == List.range x.menu.length

def hitsOK (s t : Frame) (hits : List TurnHit) :=
  decide (hits.map (fun r => (r.target,r.index))).Nodup &&
    hits.all (fun r => r.source.all (· < t.people.length) &&
      s.turn ≤ r.turn && r.turn ≤ t.turn && r.amount > 0 &&
      (t.people[r.target]?.any (fun p => p.changes[r.index]? == some ⟨0,r.amount⟩))) &&
    t.people.zipIdx.all (fun (p,i) => p.changes.zipIdx.all (fun (d,j) => d.kind != 0 ||
      hits.any (fun r => r.target == i && r.index == j)))

def counted (s t : Frame) :=
  let y := account t
  if t.people.any (fun p => (settle p.general).isSome) then
    let earned := (y.hits.filter (fun r => r.source == some t.owner && r.turn == t.turn)).foldl
      (fun n r => n+r.amount) 0
    t.pilot.phaseAccount?.isSome && hitsOK s t y.hits &&
      y.harm == (if (paymentFor t).isSome then total s.turn t.turn (account s).harm earned else 0)
  else y.hits.isEmpty && y.harm == 0

def receipt (s t : Frame) (c : Command) : Option (Option PhaseReceipt) := do
  let x := account s
  if plan s then
    let a ← priceFor s
    let some m := x.menu[c.choice]? | return none
    return some ⟨a.id,s.owner,"plan",m,a.cue,none,none,false⟩
  if finish s && c.choice == 0 then
    let a ← paymentFor s
    let p ← s.people[s.owner]?
    let q ← t.people[s.owner]?
    let amount := min ((p.cap : Int)-p.hp).toNat a.healing
    guard ((q.changes.filter (fun d => d.kind == 2 && d.amount == amount)).length == (decide (amount > 0)).toNat)
    return some ⟨a.id,s.owner,"settle",0,a.cue,none,none,false⟩
  if use s then
    let a ← priceFor s
    let code ← x.menu[c.choice]?
    let r ← (selected a x.mask)[x.cursor]?
    let name ← attack a code
    let target := code/a.faces.length
    guard (t.modes.contains 3 && !(r.blocked && t.prompt == 5 && t.demand == 1 && t.actor == target))
    return some ⟨a.id,s.owner,"attack",code,r.cue,some target,some name,r.blocked⟩
  return none

def advanceOK (s t : Frame) (c : Command) (note : Option PhaseReceipt) :=
  let x := account s
  let y := account t
  let chosen := if plan s then x.menu[c.choice]?.getD 0 else 0
  if s.turn != t.turn then chosen == 0 && y.mask == 0
  else y.mask == (if chosen != 0 then chosen else x.mask) && !(plan s && plan t) && !(finish s && finish t) &&
    if chosen != 0 then y.cursor == 0 && y.prior.isNone && use t &&
      (priceFor s).any (fun a => y.skipped == skips a chosen)
    else if x.mask == 0 then true
    else (priceFor s).any fun a =>
      let prior := (note.bind PhaseReceipt.target).or x.prior
      let limit := (selected a x.mask).length
      let n := if use s then advance x.cursor limit false else x.cursor
      y.prior == prior && (y.cursor == n || y.cursor == limit &&
        (!(t.people[s.owner]?.any (·.life == 0)) || (targets t a prior).isEmpty))

def resolved (s : Frame) (e : Entry) :=
  (receipt s e.next e.action).any fun note =>
    decide ((account e.next).note = note) && advanceOK s e.next e.action note

def step (s : Frame) (e : Entry) :=
  valid s && valid e.next && counted s e.next &&
    (!menu s || (e.action.kind == 0 && e.action.actor == s.actor && e.action.choice < s.count)) &&
    resolved s e

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e::es => step s e && walk e.next es

def check (s : Frame) (es : List Entry) := s.pilot.phaseAccount?.isNone && walk s es

theorem first_step {s : Frame} {e : Entry} {es : List Entry} (h : walk s (e::es)) :
    step s e ∧ walk e.next es := by simpa [walk] using h
theorem step_receipt {s : Frame} {e : Entry} (h : step s e) :
    receipt s e.next e.action = some (account e.next).note := by
  have r := (Bool.and_eq_true _ _ |>.mp h).2
  cases hr : receipt s e.next e.action with
  | none => simp [resolved,hr] at r
  | some note =>
    simp [resolved,hr] at r
    exact congrArg some r.1.symm

theorem status_restore (rs : List Conversions.Receipt) (active : List Nat) (p : Status.Flags) :
    Status.step rs active p ⟨6,0⟩ = some ⟨(restore (p.linked,p.faceDown)).1,
      (restore (p.linked,p.faceDown)).2,p.shield⟩ := by simp [Status.step,restore]
theorem status_flip (rs : List Conversions.Receipt) (active : List Nat) (p : Status.Flags) :
    Status.step rs active p ⟨5,0⟩ = some {p with faceDown := !p.faceDown} := by simp [Status.step]

end OpenSha.PhaseCost
