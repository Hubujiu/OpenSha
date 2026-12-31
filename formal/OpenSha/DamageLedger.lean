import OpenSha.CounterBook
import OpenSha.DelayBook
import OpenSha.Kernel
import OpenSha.ClaimBook
import OpenSha.PhaseCostBook

namespace OpenSha.DamageLedger

def watched (s : Frame) :=
  s.people.any fun p => (Counter.forOwner p.general).isSome || (Delay.forOwner p.general "clear").isSome || Claim.registered p.general || (PhaseCost.settle p.general).isSome

def debits (s : Frame) := s.pilot.applied?.getD []
def earlier (a b : TurnHit) : Prop :=
  a.turn ≤ b.turn ∧ (a.target = b.target → a.index < b.index)

instance (a b : TurnHit) : Decidable (earlier a b) := by unfold earlier; infer_instance

def matchesDebit (s t : Frame) (r : TurnHit) :=
  r.source.all (· < t.people.length) && s.turn ≤ r.turn && r.turn ≤ t.turn && r.amount > 0 &&
    (t.people[r.target]?.any (fun p => p.changes[r.index]? == some ⟨0,r.amount⟩))

def covered (t : Frame) (hits : List TurnHit) :=
  t.people.zipIdx.all (fun (p,i) => p.changes.zipIdx.all (fun (d,j) => d.kind != 0 ||
    hits.any (fun r => r.target == i && r.index == j)))

def valid (s t : Frame) :=
  let hits := debits t
  if watched t then t.pilot.applied?.isSome && decide (hits.Pairwise earlier) &&
    hits.all (matchesDebit s t) && covered t hits
  else t.pilot.applied?.isNone

theorem ordered {s t : Frame} (p : watched t) (h : valid s t) : (debits t).Pairwise earlier := by
  simp only [valid,p,if_true,Bool.and_eq_true,decide_eq_true_eq] at h
  exact h.1.1.2

theorem unique_index {s t : Frame} (p : watched t) (h : valid s t) :
    ((debits t).map fun r => (r.target,r.index)).Nodup := by
  apply List.pairwise_map.mpr
  apply (ordered p h).imp
  intro a b ab
  simp only [earlier] at ab
  simp
  intro eq
  exact Nat.ne_of_lt (ab.2 eq)

theorem complete {s t : Frame} (p : watched t) (h : valid s t) : covered t (debits t) := by
  simp only [valid,p,if_true,Bool.and_eq_true] at h
  exact h.2

def walk (s : Frame) : List Entry → Bool
  | [] => true
  | e::es => valid s e.next && walk e.next es

def check (s : Frame) (es : List Entry) := s.pilot.applied?.isNone && walk s es
end OpenSha.DamageLedger
