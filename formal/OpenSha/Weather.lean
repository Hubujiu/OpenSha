import OpenSha.Attachments

/-! Seven private cards are conserved across exchanges. One discard per
    weather target is the only permitted depletion before death. -/
namespace OpenSha.Weather

structure Sky where
  owner : Nat
  wind : Option Nat
  fog : List Nat
  deriving Lean.FromJson, DecidableEq, BEq

def wellFormed (n seat : Nat) (b : Sky) :=
  b.owner == seat && b.wind.all (· < n) && b.fog.all (· < n) &&
    decide b.fog.Nodup && (b.wind.isSome || !b.fog.isEmpty)

def price (b : Option Sky) := match b with
  | none => 0
  | some x => x.fog.length + (if x.wind.isSome then 1 else 0)

def extendsSky (a b : Option Sky) :=
  match a,b with
  | none,_ => true
  | some _,none => false
  | some x,some y => (x.wind.isNone || x.wind == y.wind) &&
    (x.fog.isEmpty || x.fog == y.fog) && x.owner == y.owner

def update (n seat actor active paid : Nat) (reset : Bool) (a b : Option Sky) :=
  b.all (wellFormed n seat) &&
    (if reset then b.isNone else
      extendsSky a b && price b == price a + paid &&
        (paid == 0 || actor == seat && active == seat))

theorem unique_targets {n seat : Nat} {b : Sky} (ok : wellFormed n seat b) :
    b.owner = seat ∧ b.fog.Nodup ∧ ∀ x ∈ b.fog, x < n := by
  simp only [wellFormed,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq,List.all_eq_true] at ok
  exact ⟨ok.1.1.1.1,ok.1.2,ok.1.1.2⟩

theorem expires {n seat actor active paid : Nat} {a b : Option Sky}
    (h : update n seat actor active paid true a b) : b = none := by
  simpa [update] using ((Bool.and_eq_true _ _).mp h).2

theorem not_free {n seat actor active paid : Nat} {a b : Option Sky}
    (h : update n seat actor active paid false a b) :
    price b = price a + paid ∧ (price b > price a → actor = seat ∧ active = seat) := by
  simp [update] at h
  obtain ⟨_,⟨_,count⟩,cost⟩ := h
  exact ⟨count, fun more => cost.resolve_left (by omega)⟩

theorem fixed {a b : Sky} (ok : extendsSky (some a) (some b))
    (marked : a.wind ≠ none) : a.wind = b.wind := by
  simp [extendsSky,marked] at ok
  exact ok.1.1

def paid (ms : List Routing.Move) (i : Nat) :=
  ms.countP fun m => m.src == Attachments.slot i && m.dst == 1

def balanced (xs ys : Array Nat) (ms : List Routing.Move) (i : Nat) :=
  xs.count (Attachments.slot i) == ys.count (Attachments.slot i) + paid ms i

theorem no_refill {xs ys : Array Nat} {ms : List Routing.Move} {i : Nat}
    (ok : balanced xs ys ms i) :
    ys.count (Attachments.slot i) ≤ xs.count (Attachments.slot i) ∧
      (paid ms i = 0 ↔ ys.count (Attachments.slot i) = xs.count (Attachments.slot i)) := by
  simp [balanced] at ok
  omega

end OpenSha.Weather
