namespace HuaMan

def barred (owner actor target : Nat) (harm reach disabled : Bool) :=
  harm = true ∧ reach = true ∧ disabled = false ∧ actor ≠ target ∧
    (actor = owner ∨ target = owner)

theorem asymmetric (owner other : Nat) (h : owner ≠ other) :
    barred owner owner other true true false ∧
    ¬ barred owner other owner true false false := by simp [barred,h]

theorem suppression (owner actor target : Nat) (harm reach : Bool) :
    ¬ barred owner actor target harm reach true := by simp [barred]

theorem refill (alive hand : Nat) : hand + (alive - hand) = max hand alive := by omega

def raidDraws (hit : Nat) (source owner seat : Nat) :=
  if hit = 0 then 0 else (if seat = source then 1 else 0) + (if seat = owner then 1 else 0)

theorem oncePerUse (source owner seat n : Nat) :
    raidDraws (n+1) source owner seat = raidDraws 1 source owner seat := by simp [raidDraws]

end HuaMan
