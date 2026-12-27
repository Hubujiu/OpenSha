namespace H1Chi

def flip (owner actor target stamp cursor : Nat) (accepted alive down : Bool) : Bool :=
  if actor = owner ∧ target ≠ owner ∧ stamp = cursor ∧ accepted ∧ alive then !down else down

theorem accepted_flip (o t s : Nat) (d : Bool) (h : t ≠ o) :
    flip o o t s s true true d = !d := by simp [flip,h]
theorem decline (o a t s c : Nat) (l d : Bool) :
    flip o a t s c false l d = d := by simp [flip]
theorem self (o a s c : Nat) (x l d : Bool) :
    flip o a o s c x l d = d := by simp [flip]
theorem stale (o a t s c : Nat) (x l d : Bool) (h : s ≠ c) :
    flip o a t s c x l d = d := by simp [flip,h]
theorem unauthorized (o a t s c : Nat) (x l d : Bool) (h : a ≠ o) :
    flip o a t s c x l d = d := by simp [flip,h]

structure Zones where
  hand : List Nat
  gear : List Nat
  delays : List Nat

def collapse (owner seat : Nat) (died living : Bool) (p : Zones) : Zones :=
  if died ∧ living ∧ seat ≠ owner then {p with gear := []} else p

theorem no_death (o t : Nat) (l : Bool) (p : Zones) :
    collapse o t false l p = p := by simp [collapse]
theorem exclude_owner (o : Nat) (d l : Bool) (p : Zones) :
    collapse o o d l p = p := by simp [collapse]
theorem all_equipment (o t : Nat) (h : t ≠ o) (p : Zones) :
    collapse o t true true p = ⟨p.hand, [], p.delays⟩ := by simp [collapse,h]
theorem preserve_non_equipment (o t : Nat) (d l : Bool) (p : Zones) :
    (collapse o t d l p).hand = p.hand ∧ (collapse o t d l p).delays = p.delays := by
  unfold collapse
  split <;> simp

end H1Chi
