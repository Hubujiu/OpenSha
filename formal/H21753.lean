namespace H21753
def due (lord used : Bool) (hp : Nat) (others : List Nat) :=
  lord = true ∧ used = false ∧ 0 < hp ∧ others ≠ [] ∧ ∀ n ∈ others, hp ≤ n
theorem once (lord : Bool) (hp : Nat) (xs : List Nat) : ¬ due lord true hp xs := by
  simp [due]
theorem minimum {hp n : Nat} {xs : List Nat} (h : due true false hp xs)
    (member : n ∈ xs) : hp ≤ n := h.2.2.2.2 n member
theorem tied (hp : Nat) (live : 0 < hp) : due true false hp [hp,hp+1] := by
  simp [due,live]
def grant (actor target card atRev rev : Nat) (skipped : Bool) (hand live : List Nat) :=
  skipped = true ∧ atRev = rev ∧ actor ≠ target ∧ target ∈ live ∧ card ∈ hand
theorem stale (a t c i j : Nat) (s : Bool) (h l : List Nat) (old : i ≠ j) :
    ¬ grant a t c i j s h l := by simp [grant,old]
theorem empty (a t c i j : Nat) (s : Bool) (l : List Nat) :
    ¬ grant a t c i j s [] l := by simp [grant]
end H21753
