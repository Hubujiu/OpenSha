import OpenSha.FieldReplay
import OpenSha.GiftReplay

namespace OpenSha.Progress

private def validReward (s : Frame) : Bool := Id.run do
  let some w := s.pilot.reward? | return s.people.all (!·.aiding)
  let some p := s.people[w.owner]? | return false
  let some a := atPoint p.general "healed" | return false
  let some b := growth p.general | return false
  if p.aiding != (w.stage == "aid") || s.people.zipIdx.any (fun (q,j) => q.aiding && j != w.owner) then return false
  if w.stage == "" then return w.menu.isEmpty
  if s.prompt != 2 || s.actor != w.owner || w.menu.length != s.count || p.life != 0 then return false
  if w.stage == "aid" then
    return !p.returned && s.phase == 3 && w.menu == [1,2,0] && Intent.has s w.owner p a.key
  return w.stage == "loss" && p.returned && w.pending > 0 && w.menu == [3,0] && Intent.has s w.owner p b.grant

/-- A pending credit may coexist with an exact payment, but the two
    programs cannot interpret the same menu or the same submitted choice. -/
def valid (s : Frame) :=
  (!s.pilot.giftChoice?.any (·.stage == "exact") ||
    s.pilot.reward?.all (fun w => w.stage == "" && w.menu.isEmpty)) && validReward s

def cue (t : Frame) := (t.pilot.reward?.map (·.cue)).getD ""
def selected (s t : Frame) (c : Command) : Bool := Id.run do
  let some w := s.pilot.reward? | return cue t == ""
  if w.stage == "" then return cue t == ""
  if c.kind != 0 || c.actor != w.owner then return false
  let some choice := w.menu[c.choice]? | return false
  if choice == 0 then return cue t == ""
  let some p := s.people[w.owner]? | return false
  if choice == 3 then
    let some a := growth p.general | return false
    return cue t == a.grant ++ "/derived" && Field.drawn s t w.owner a.amount 0
  let some a := atPoint p.general "healed" | return false
  return cue t == a.key ++ "/printed" && (if choice == 1 then Field.drawn s t s.owner a.amount 0
    else Field.drawn s t w.owner a.alternate 0)

def pending (s : Frame) := (s.pilot.reward?.map (·.pending)).getD 0
def exits (s : Frame) := (s.pilot.reward?.map (·.exits)).getD []
def consume (s : Frame) := (s.pilot.reward?.any fun w => w.stage == "loss").toNat

def transferred (s t : Frame) : Bool := Id.run do
  let some (q,i) := t.people.zipIdx.find? (fun (p,_) => (growth p.general).isSome) |
    return s.pilot.reward?.isNone && t.pilot.reward?.isNone
  if !s.pilot.reward?.all (·.owner == i) || !t.pilot.reward?.all (·.owner == i) then return false
  let some p := s.people[i]? | return false
  let start := t.pilot.reward?.bind (·.start?)
  if (!p.returned && q.returned) != start.isSome || start.getD 0 > t.transfers.length then return false
  let losses := t.transfers.zipIdx.filterMap fun (m,j) =>
    if q.returned && j >= start.getD 0 && exit m.src m.dst (4+4*i) then some j else none
  if q.life == 0 && !s.pilot.silenced.contains i && !t.pilot.silenced.contains i then
    return exits t == losses
  return decide ((exits t).Sublist losses)

def step (s t : Frame) (c : Command) :=
  valid s && valid t && selected s t c && transferred s t &&
  pending t + consume s == pending s + (exits t).length

theorem ledger_exact {s t c} (ok : step s t c) :
    pending t + consume s = pending s + (exits t).length :=
  beq_iff_eq.mp ((Bool.and_eq_true _ _).mp ok).2

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => step s e.next e.action && check e.next es

theorem accepted_first {s e es} (h : check s (e :: es)) :
    step s e.next e.action ∧ check e.next es := by simpa [check] using h

def Quiet (s : Frame) : Prop :=
  ∀ r, s.pilot.reward? = some r → r.stage = "" ∧ r.menu = []

theorem exact_quiet {s w} (ok : valid s = true) (active : Gift.Exact s w) :
    Quiet s := by
  intro r hr
  have h := ((Bool.and_eq_true _ _).mp ok).1
  simpa [active.1,active.2,hr] using h

private theorem no_exits {s t} (ok : transferred s t = true) (empty : t.transfers = []) :
    exits t = [] := by
  simp [transferred,Id.run,empty] at ok
  split at ok
  · repeat' first | split at ok | contradiction
    all_goals simpa using ok
  · simp at ok
    simp [exits,ok.2]

theorem same_beneficiary {s t r u} (ok : transferred s t = true)
    (hs : s.pilot.reward? = some r) (ht : t.pilot.reward? = some u) : r.owner = u.owner := by
  simp [transferred,Id.run,hs,ht] at ok
  split at ok
  · split at ok
    · contradiction
    · rename_i owners
      simp at owners
      exact owners.1.trans owners.2.symm
  · contradiction

private theorem facts {s t c} (ok : step s t c = true) :
    valid s = true ∧ valid t = true ∧ selected s t c = true ∧ transferred s t = true := by
  simp only [step,Bool.and_eq_true] at ok
  exact ⟨ok.1.1.1.1,ok.1.1.1.2,ok.1.1.2,ok.1.2⟩

/-- Even on the final card, submitting an exact payment cannot spend
    equipment credit. Its delivery may cause additional equipment exits. -/
theorem exact_balance {s t c w} (ok : step s t c = true) (active : Gift.Exact s w) :
    Quiet s ∧ consume s = 0 ∧ cue t = "" ∧ pending t = pending s + (exits t).length := by
  have quiet := exact_quiet (facts ok).1 active
  have silent := (facts ok).2.2.1
  have unspent : consume s = 0 := by
    cases h : s.pilot.reward? with
    | none => simp [consume,h]
    | some r => simp [consume,h,(quiet r h).1]
  have noCue : cue t = "" := by
    cases h : s.pilot.reward? with
    | none => simpa [selected,Id.run,h] using silent
    | some r => simpa [selected,Id.run,h,(quiet r h).1] using silent
  exact ⟨quiet,unspent,noCue,by simpa [unspent] using ledger_exact ok⟩

def Held (s t : Frame) : Prop :=
  Quiet s ∧ Quiet t ∧ consume s = 0 ∧ cue t = "" ∧ exits t = [] ∧ pending t = pending s ∧
    ∀ r, s.pilot.reward? = some r → 0 < r.pending →
      ∃ u, t.pilot.reward? = some u ∧ u.owner = r.owner ∧ u.pending = r.pending

theorem prefix_holds_credit {s t c w a p n} (ok : step s t c = true) (active : Gift.Exact s w)
    (more : Gift.Continues s t w a p n) : Held s t := by
  obtain ⟨_,_,_,_,empty,_,v,_,ticket,_⟩ := more
  obtain ⟨quiet,unspent,noCue,balance⟩ := exact_balance ok active
  have none := no_exits (facts ok).2.2.2 empty
  have same : pending t = pending s := by simpa [none] using balance
  refine ⟨quiet,exact_quiet (facts ok).2.1 ticket,unspent,noCue,none,same,?_⟩
  intro r hr owed
  cases ht : t.pilot.reward? with
  | none =>
    simp [pending,hr,ht] at same
    omega
  | some u =>
    exact ⟨u,rfl,(same_beneficiary (facts ok).2.2.2 hr ht).symm,by simpa [pending,hr,ht] using same⟩

/-- The same two checks used by replay establish a joint property.
    An unfinished payment strictly shortens its menu without moving cards,
    changing creditors or consuming a reward. -/
theorem checked_exact {s e es w} (gifts : Gift.check s (e :: es) = true)
    (rewards : check s (e :: es) = true) (active : Gift.Exact s w) :
    ∃ a p n, Gift.Selected s e.action w a p n ∧
      ((w.paid.length + 1 < Gift.due s w a p ∧ Gift.Continues s e.next w a p n ∧ Held s e.next) ∨
       (w.paid.length + 1 = Gift.due s w a p ∧ Gift.Delivered s e.next w a n ∧
        pending e.next = pending s + (exits e.next).length)) := by
  have ok := (accepted_first rewards).1
  obtain ⟨a,p,n,choice,more|done⟩ := Gift.exact_step (Gift.accepted_first gifts).1 active
  · exact ⟨a,p,n,choice,.inl ⟨more.1,more.2,prefix_holds_credit ok active more.2⟩⟩
  · exact ⟨a,p,n,choice,.inr ⟨done.1,done.2,(exact_balance ok active).2.2.2⟩⟩

/-- A loss prompt immediately following an exact payment implies that
    delivery actually finished. Its answer consumes exactly one credit. -/
theorem delivery_before_reward {s t u c d w r} (active : Gift.Exact s w)
    (gifts : Gift.step s t c = true) (payment : step s t c = true) (answer : step t u d = true)
    (offer : t.pilot.reward? = some r) (loss : r.stage = "loss") :
    (∃ a p n, Gift.Selected s c w a p n ∧ w.paid.length + 1 = Gift.due s w a p ∧
      Gift.Delivered s t w a n) ∧
    pending u + 1 = pending s + (exits t).length + (exits u).length := by
  constructor
  · obtain ⟨a,p,n,choice,more|done⟩ := Gift.exact_step gifts active
    · have quiet := (prefix_holds_credit payment active more.2).2.1
      have impossible := (quiet r offer).1
      simp [loss] at impossible
    · exact ⟨a,p,n,choice,done⟩
  · have spent : consume t = 1 := by simp [consume,offer,loss]
    rw [← (exact_balance payment active).2.2.2,← spent]
    exact ledger_exact answer

end OpenSha.Progress
