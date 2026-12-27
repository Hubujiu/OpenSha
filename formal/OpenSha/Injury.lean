import OpenSha.Health

/-! Paid damage and completion are separate events. A rescue may postpone a
completion across several decisions. Never credit the same hit twice. -/
namespace OpenSha.Injury

structure Hit where
  source : Option Nat
  target : Nat
  amount : Nat
  deriving Lean.FromJson, DecidableEq

def payments (changes : List (List Health.Delta)) (hits : List Hit) :=
  hits.all (fun h => h.target < changes.length && h.source.all (· < changes.length)) &&
  changes.zipIdx.all fun (ds,i) =>
    (ds.filter (·.kind == 0)).map Health.Delta.amount == (hits.filter (·.target == i)).map Hit.amount

theorem paid {changes : List (List Health.Delta)} {hits : List Hit}
    (ok : payments changes hits) {i : Nat} {ds : List Health.Delta} (seat : (ds,i) ∈ changes.zipIdx) :
    (ds.filter (·.kind == 0)).map Health.Delta.amount = (hits.filter (·.target == i)).map Hit.amount := by
  have atSeat := List.all_eq_true.mp ((Bool.and_eq_true _ _).mp ok).2 _ seat
  simpa using atSeat

def balance (available waiting settled : List Hit) (done : Bool) :=
  decide (waiting.Sublist available) &&
    if done then waiting.isEmpty && settled.all (fun h => settled.count h ≤ available.count h)
    else decide ((waiting ++ settled).Perm available)

theorem conserved {available waiting settled : List Hit}
    (ok : balance available waiting settled false) :
    waiting.Sublist available ∧ (waiting ++ settled).Perm available := by
  simpa [balance] using ok

end OpenSha.Injury
