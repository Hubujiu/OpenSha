import OpenSha.Distribution
import OpenSha.GiftPhase

namespace OpenSha.Gift

-- A single command can cross multiple turns, and an extra turn for a
-- deceased player is skipped. Replay the same public schedule as the kernel.
def expired (s t : Frame) (g : GiftMark) : Bool := Id.run do
  let mut turn := s.turn
  let mut owner := s.owner
  let mut dead := s.people.zipIdx.filterMap (fun (p,i) => if p.life == 2 then some i else none)
  for tick in t.ticks do
    if tick.kind == 4 then dead := tick.value :: dead
    if tick.kind == 0 || tick.kind == 1 && !dead.contains tick.value then
      if owner == g.target && turn > g.turn then return true
      owner := tick.value
      turn := turn + 1
  return false

def registered (s t : Frame) (c : Command) : List GiftMark := Id.run do
  let some p := s.people[s.owner]? | return []
  let some a := byTrigger p.general "activate" | return []
  let some w := s.pilot.giftChoice? | return []
  if a.reward != "trackUse" || w.stage != "target" || a.id != w.id ||
      s.turn != t.turn || s.phase != 3 || s.prompt != 2 || c.kind != 0 || c.actor != s.owner then return []
  let some [i] := w.menu[c.choice]? | return []
  let flag := paymentFlag a i
  if s.owner == i || s.flags.contains flag || !t.flags.contains flag then return []
  let moves := w.paid.flatMap (payment p s.owner i)
  if moves.isEmpty || t.transfers.take moves.length != moves then return []
  return w.paid.map fun id => ⟨a.id,s.owner,i,id,s.turn⟩

def physUse (c : Command) (g : GiftMark) (borrow : Bool) :=
  c.actor == g.target && c.name == "" && c.costs == [g.id] &&
    (c.kind == 2 || c.kind == 6 && borrow)

theorem physUse_only {c g b} (h : physUse c g b) :
    c.actor = g.target ∧ c.name = "" ∧ c.costs = [g.id] := by
  simp only [physUse,Bool.and_eq_true,beq_iff_eq] at h
  exact ⟨h.1.1.1,h.1.1.2,h.1.2⟩

def launched (s t : Frame) (c : Command) (g : GiftMark) :=
  c.kind == 0 && c.actor == g.target && c.name == "" && c.costs.isEmpty &&
  t.modes.contains 3 && Kernel.committedCosts s t c == some [g.id]

theorem launched_material {s t c g} (h : launched s t c g) :
    c.actor = g.target ∧ 3 ∈ t.modes ∧ Kernel.committedCosts s t c = some [g.id] := by
  simp only [launched,Bool.and_eq_true,beq_iff_eq,List.contains_iff_mem] at h
  exact ⟨h.1.1.1.1.2,h.1.2,h.2⟩

def ledger (s t : Frame) (c : Command) : Bool := Id.run do
  let mut pending : List GiftMark := []
  let mut rewards := t.pilot.giftRewards?.getD []
  for g in s.pilot.gifts?.getD [] do
    let some p := s.people[g.owner]? | return false
    let some q := s.people[g.target]? | return false
    let some a := byTrigger p.general "activate" | return false
    if a.id != g.program || a.reward != "trackUse" || g.owner == g.target ||
        g.turn > s.turn || !q.hand.contains g.id then return false
    let first := t.transfers.zipIdx.find? fun (m,_) => m.id == g.id && m.src == 3+4*g.target
    match first with
    | none =>
      if !expired s t g then pending := g :: pending
    | some (m,pos) =>
      if m.dst == 2 && (physUse c g s.borrowUse || launched s t c g) &&
          p.life == 0 && !s.pilot.silenced.contains g.owner then
        let r :: rs := rewards | return false
        if r.start <= pos || !Distribution.movesOK t 0 (s.draw.length+s.discard.length)
            ⟨g.id,g.owner,a.amount⟩ ⟨r.id,r.owner,r.start,r.stop⟩ then return false
        rewards := rs
  let actual := t.pilot.gifts?.getD []
  return rewards.isEmpty && pending.reverse ++ registered s t c == actual && decide (actual.map GiftMark.id).Nodup

private def ordinary (t : Frame) : Bool := Id.run do
  if t.phase == 3 && (t.prompt == 2 || t.prompt == 3) && t.actor == t.owner &&
      t.ticks.any (fun x => x.kind == 2 && x.value == 3) then
    if let some a := plan t then
      if (choices {t with prompt := 2} ⟨a.id,a.first,0,[],[],[]⟩).isSome then return false
  return true

def offered (t : Frame) : Bool :=
  match phaseChoice t with
  | none => ordinary t
  | some v => valid t v && (v.stage == "exact" || t.ticks.any fun x => x.kind == 2 && x.value == t.phase)

def closed (t : Frame) := !t.pilot.giftChoice?.any (·.stage == "exact")

def payer (s : Frame) (w : GiftChoice) (a : Plan) := if a.fromOwner then s.owner else w.other
def recipient (s : Frame) (w : GiftChoice) (a : Plan) := if a.fromOwner then w.other else s.owner

def due (s : Frame) (w : GiftChoice) (a : Plan) (p : Person) :=
  count a.count p.hp.toNat (materials s (payer s w a)).length

def remaining (w : GiftChoice) (card : Nat) :=
  w.menu.filter fun row => row.head? != some card

/-- The selected card is reserved, not moved. The other options keep
    their relative order and a health-based charge cannot be repriced. -/
def resume (s t : Frame) (w : GiftChoice) (a : Plan) (p : Person) (n : Nat) :=
  t.transfers.isEmpty && start s t w w.other (w.paid ++ [n]) && t.actor == s.actor &&
  (t.pilot.giftChoice?.any fun v => v.shown == w.shown && v.menu == remaining w n) &&
  (t.people[t.owner]?.any fun q => count a.count q.hp.toNat (materials t (payer s w a)).length == due s w a p)

def routes (s : Frame) (w : GiftChoice) (a : Plan) (actor : Person) (n : Nat) :=
  (w.paid ++ [n]).flatMap (payment actor (payer s w a) (recipient s w a))

def funded (actor : Person) (w : GiftChoice) (n : Nat) :=
  decide (w.paid ++ [n]).Nodup &&
    (w.paid ++ [n]).all fun id => actor.hand.contains id || actor.equipment.contains id

def settle (s t : Frame) (w : GiftChoice) (a : Plan) (p : Person) (n : Nat) :=
  if w.paid.length + 1 < due s w a p then resume s t w a p n
  else w.paid.length + 1 == due s w a p && closed t &&
    s.people[payer s w a]?.any fun actor =>
      let moves := routes s w a actor n
      funded actor w n && t.transfers.take moves.length == moves

private def beginRequest (s t : Frame) (w : GiftChoice) (a : Plan) (p : Person)
    (choice : List Nat) : Bool := Id.run do
  let n :: rest := choice | return closed t
  if w.stage == "reveal" then return t.transfers.isEmpty && start s t w n []
  let some q := s.people[n]? | return false
  let some m := t.transfers.head? | return false
  let some code := rest.head? | return false
  if code == 0 && !q.hand.contains m.id then return false
  let moves := payment q n s.owner (if code == 0 then m.id else code-1)
  if moves.isEmpty || t.transfers.take moves.length != moves then return false
  if count a.count p.hp.toNat (materials t s.owner).length == 0 then return closed t
  return t.transfers == moves && start s t w n []

def requested (s t : Frame) (c : Command) : Bool :=
  phaseEvidence s && phaseEvidence t && offered t &&
  match phaseChoice s with
  | none => closed t
  | some w =>
    match plan s, s.people[s.owner]?, w.menu[c.choice]? with
    | some a, some p, some row =>
      valid s w && c.kind == 0 && c.actor == s.actor &&
        if w.stage == "exact" then
          match row with
          | [n] => settle s t w a p n
          | _ => false
        else beginRequest s t w a p row
    | _, _, _ => false

def step (s t : Frame) (c : Command) := requested s t c && ledger s t c

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

def Exact (s : Frame) (w : GiftChoice) := s.pilot.giftChoice? = some w ∧ w.stage = "exact"

def Selected (s : Frame) (c : Command) (w : GiftChoice) (a : Plan) (p : Person) (n : Nat) :=
  valid s w = true ∧ plan s = some a ∧ s.people[s.owner]? = some p ∧
  c.kind = 0 ∧ c.actor = s.actor ∧ w.menu[c.choice]? = some [n]

def Continues (s t : Frame) (w : GiftChoice) (a : Plan) (p : Person) (n : Nat) :=
  t.turn = s.turn ∧ t.owner = s.owner ∧ t.phase = s.phase ∧ t.actor = s.actor ∧
  t.transfers = [] ∧ t.count < s.count ∧
  ∃ v q, Exact t v ∧ valid t v = true ∧ t.people[t.owner]? = some q ∧
    v.id = w.id ∧ v.other = w.other ∧ v.paid = w.paid ++ [n] ∧
    v.shown = w.shown ∧ v.menu = remaining w n ∧ due t v a q = due s w a p

def Delivered (s t : Frame) (w : GiftChoice) (a : Plan) (n : Nat) :=
  closed t = true ∧ ∃ actor, s.people[payer s w a]? = some actor ∧
    let moves := routes s w a actor n
    funded actor w n = true ∧ t.transfers.take moves.length = moves

private theorem phase_exact {s w} (h : Exact s w) : phaseChoice s = some w := by
  simp [phaseChoice,h.1,isPhase,h.2]

theorem menu_decreases {w : GiftChoice} {i n : Nat} (chosen : w.menu[i]? = some [n]) :
    (remaining w n).length < w.menu.length := by
  have sub : (remaining w n).Sublist w.menu := List.filter_sublist
  apply Nat.lt_of_not_ge
  intro le
  have m := List.mem_of_getElem? chosen
  rw [← sub.eq_of_length_le le] at m
  simp [remaining] at m

private theorem resume_facts {s t w a p n c}
    (ok : resume s t w a p n = true) (offer : offered t = true)
    (selected : Selected s c w a p n) : Continues s t w a p n := by
  cases ht : t.pilot.giftChoice? with
  | none => simp [resume,ht] at ok
  | some v =>
    cases hq : t.people[t.owner]? with
    | none => simp [resume,hq] at ok
    | some q =>
      simp [resume,start,ht,hq,and_assoc] at ok
      obtain ⟨empty,turn,owner,phase,id,stage,other,paid,actor,shown,menu,amount⟩ := ok
      have exactT : Exact t v := ⟨ht,stage⟩
      have tv : valid t v = true := by
        rw [offered,phase_exact exactT] at offer
        exact ((Bool.and_eq_true _ _).mp offer).1
      have smaller : t.count < s.count := by
        rw [← (exact_menu tv).1,menu,← (exact_menu selected.1).1]
        exact menu_decreases selected.2.2.2.2.2
      refine ⟨turn,owner,phase,actor,empty,smaller,v,q,exactT,tv,hq,id,other,paid,shown,menu,?_⟩
      simpa [due,payer,owner,other] using amount

private theorem selection {s t c w} (ok : step s t c = true) (active : Exact s w) :
    ∃ a p n, Selected s c w a p n ∧ settle s t w a p n = true := by
  have h := ((Bool.and_eq_true _ _).mp ok).1
  rw [requested,phase_exact active] at h
  cases ha : plan s with
  | none => simp [ha] at h
  | some a =>
    cases hp : s.people[s.owner]? with
    | none => simp [ha,hp] at h
    | some p =>
      cases hc : w.menu[c.choice]? with
      | none => simp [ha,hp,hc] at h
      | some row =>
        cases row with
        | nil => simp [ha,hp,hc,active.2] at h
        | cons n rest =>
          cases rest with
          | cons => simp [ha,hp,hc,active.2] at h
          | nil =>
            simp [ha,hp,hc,active.2,and_assoc] at h
            obtain ⟨_,_,_,validS,kind,actor,paid⟩ := h
            exact ⟨a,p,n,⟨validS,ha,hp,kind,actor,hc⟩,paid⟩

/-- Every accepted exact choice extends the same ticket or commits all
    reserved cards in order. No successful transition abandons the debt. -/
theorem exact_step {s t c w} (ok : step s t c = true) (active : Exact s w) :
    ∃ a p n, Selected s c w a p n ∧
      ((w.paid.length + 1 < due s w a p ∧ Continues s t w a p n) ∨
       (w.paid.length + 1 = due s w a p ∧ Delivered s t w a n)) := by
  obtain ⟨a,p,n,selected,done⟩ := selection ok active
  refine ⟨a,p,n,selected,?_⟩
  unfold settle at done
  split at done
  next lt =>
    have h := ((Bool.and_eq_true _ _).mp ok).1
    simp only [requested,Bool.and_eq_true] at h
    exact .inl ⟨lt,resume_facts done h.1.2 selected⟩
  next =>
    cases hg : s.people[payer s w a]? with
    | none => simp [hg] at done
    | some g =>
      simp [hg,and_assoc] at done
      exact .inr ⟨done.1,done.2.1,g,hg,done.2.2⟩

theorem every_card_routed {s t w a n} (done : Delivered s t w a n) {id : Nat}
    (charged : id ∈ w.paid ++ [n]) :
    ∃ actor, s.people[payer s w a]? = some actor ∧
      (⟨id,(if actor.hand.contains id then 3 else 4)+4*payer s w a,3+4*recipient s w a,false⟩ :
        Routing.Move) ∈ t.transfers := by
  obtain ⟨_,actor,ha,funds,moved⟩ := done
  refine ⟨actor,ha,List.mem_of_mem_take (i := (routes s w a actor n).length) ?_⟩
  rw [moved]
  refine List.mem_flatMap.mpr ⟨id,charged,?_⟩
  have held := List.all_eq_true.mp ((Bool.and_eq_true _ _).mp funds).2 id charged
  simp only [Bool.or_eq_true,List.contains_iff_mem] at held
  rcases held with hand | gear
  · simp [payment,PhysicalCost.deliver,PhysicalCost.detach,hand]
  · simp [payment,PhysicalCost.deliver,PhysicalCost.detach,gear]

end OpenSha.Gift
