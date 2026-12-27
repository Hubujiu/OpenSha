import OpenSha.Logic
import OpenSha.Health

namespace OpenSha.Fury
open Expr

/-- 0 unchanged, 1 normal, 2 fire, 3 thunder. The mode is supplied by
    the current loadout and by the play phase only. -/
def form := Expr.ite (eq (arg 0) 1) (eq (arg 1) 1)
  (Expr.ite (eq (arg 0) 2) (Expr.ite (eq (arg 2) 1) 2 0)
    (Expr.ite (eq (arg 0) 3) (Expr.ite (eq (arg 3) 1) 3 0) 0))

theorem names (mode heart red tactic : Int) :
    form.eval [mode,heart,red,tactic] =
      if mode = 1 ∧ heart = 1 then 1 else if mode = 2 ∧ red = 1 then 2
      else if mode = 3 ∧ tactic = 1 then 3 else 0 := by
  by_cases a : mode = 1
  · simp [a,form,Expr.eq,Expr.eval,Bin.run]
  by_cases b : mode = 2
  · simp [b,form,Expr.eq,Expr.eval,Bin.run]
  by_cases c : mode = 3
  · simp [c,form,Expr.eq,Expr.eval,Bin.run]
  simp [a,b,c,form,Expr.eq,Expr.eval,Bin.run]

theorem ordinary (heart red tactic : Int) :
    form.eval [0,heart,red,tactic] = 0 := by simp [names]

def transition (old now moved : Bool) (ds : List Health.Delta) :=
  now == (old != moved) &&
    (!moved || ds.any (fun d => d.amount == 1 && d.kind == (if old then 3 else 1)))

theorem alternating {old now : Bool} {ds : List Health.Delta}
    (ok : transition old now true ds) :
    now = !old ∧ ∃ d ∈ ds, d.amount = 1 ∧ d.kind = if old then 3 else 1 := by
  simpa [transition,List.any_eq_true] using ok

theorem idle {old now : Bool} {ds : List Health.Delta}
    (ok : transition old now false ds) : now = old := by simpa [transition] using ok

end OpenSha.Fury
