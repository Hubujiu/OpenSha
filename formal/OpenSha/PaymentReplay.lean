import OpenSha.Kernel
import OpenSha.PhysicalCost

namespace OpenSha.Progress.Payment

/-- A receipt belongs to one seat and one conversion plan. Unused plans
    take no space, including during drafting. -/
def prior (s : Frame) (seat : Nat) (a : Plan) : PaymentTrack :=
  (s.pilot.paymentTracks.find? fun w => w.owner == seat && w.program == a.id).getD ⟨seat,a.id,0,0⟩

def bound (s : Frame) (w : PaymentTrack) :=
  w.uses > 0 && s.people[w.owner]?.any fun p =>
    (atPoint p.general "conversion").any fun a => a.id == w.program &&
      (w.discount == 0 || (discountFor a).any fun b => b.id == w.discount && w.uses >= b.threshold)

def shape (s : Frame) :=
  let xs := s.pilot.paymentTracks
  decide ((xs.map PaymentTrack.owner).Pairwise (· < ·)) && xs.all (bound s)

/-- Processing reserves the announced materials in their declared order.
    The owner's installed treasure releases its cargo to discard first. -/
def route (p : Person) (seat : Nat) (ids : List Nat) :=
  ids.flatMap fun id => (PhysicalCost.route p seat id).map fun m =>
    if m.id == id then {m with dst := 2} else m

theorem hand_route {p : Person} {seat id : Nat} (h : id ∈ p.hand) :
    route p seat [id] = [⟨id,3+4*seat,2,false⟩] := by
  simp [route,PhysicalCost.from_hand h]

def stamped (c : Command) := (c.kind == 2 || c.kind == 6) && c.choice != 0

def authority (s t : Frame) (c : Command) :=
  !stamped c || (c.actor == s.actor && s.people[c.actor]?.any fun p =>
    Intent.material s p c && (route p c.actor c.costs).isPrefixOf t.transfers)

theorem charged_materials {s t : Frame} {c : Command} (ok : authority s t c) (h : stamped c) :
    c.actor = s.actor ∧ ∃ p, s.people[c.actor]? = some p ∧ Intent.material s p c ∧
      (route p c.actor c.costs).isPrefixOf t.transfers := by
  cases eq : s.people[c.actor]? <;> simp [authority,h,eq] at ok ⊢
  exact ok

def promote (a : Plan) (count priorId : Nat) (prepared : Bool) :=
  if priorId != 0 then priorId else
    match discountFor a with
    | none => 0
    | some b => if earned count b.threshold prepared then b.id else 0

theorem discount_stable {a count old prepared} (already : old ≠ 0) :
    promote a count old prepared = old := by simp [promote,already]

theorem activation {a count prepared} (h : promote a count 0 prepared ≠ 0) :
    prepared ∧ ∃ b, discountFor a = some b ∧ b.threshold ≤ count := by
  cases eq : discountFor a with
  | none => simp [promote,eq] at h
  | some b =>
    by_cases yes : earned count b.threshold prepared
    · obtain ⟨enough,entered⟩ := (progress_iff _ _ _).mp yes
      exact ⟨entered,b,rfl,enough⟩
    · simp [promote,eq,yes] at h

def advance (a : Plan) (w : PaymentTrack) (c : Command) (prepared : Bool) : PaymentTrack :=
  let n := charge w.uses (classify c.actor w.owner c.choice a.wire c.kind)
  {w with uses := n, discount := promote a n w.discount prepared}

theorem charge_iff (a : Plan) (w : PaymentTrack) (c : Command) (prepared : Bool) :
    (advance a w c prepared).uses = w.uses + 1 ↔ c.actor = w.owner ∧
      c.choice = a.wire ∧ (c.kind = 2 ∨ c.kind = 6) := by
  simp [advance,charge,classify,and_assoc]

theorem isolation {a : Plan} {w : PaymentTrack} {c : Command} (prepared : Bool)
    (other : c.actor ≠ w.owner ∨ c.choice ≠ a.wire) :
    (advance a w c prepared).uses = w.uses := by
  rcases other with h|h <;> simp [advance,charge,classify,h]

def expected (s t : Frame) (c : Command) :=
  t.people.zipIdx.filterMap fun (p,i) => do
    let a ← atPoint p.general "conversion"
    let w := advance a (prior s i a) c (Kernel.enteredPrepare s t i)
    guard (w.uses != 0)
    return w

def accepts (s t : Frame) (c : Command) :=
  shape s && shape t && authority s t c && t.pilot.paymentTracks == expected s t c

theorem exact_tracks {s t c} (h : accepts s t c) :
    shape s ∧ shape t ∧ authority s t c ∧ t.pilot.paymentTracks = expected s t c := by
  simpa [accepts,and_assoc] using h

end OpenSha.Progress.Payment
