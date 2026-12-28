import OpenSha.State

namespace OpenSha.Frame

/-- A proposal can be interrupted before any health delta. In that case
the source, amount, recipient and the consuming effect must all agree. -/
def intervened (t : Frame) (source : Option Nat) (target amount : Nat) : Bool :=
  amount > 0 && t.people[target]?.any fun p =>
    t.pilot.qianPrevented.any (fun r => r.owner == target && some r.source == source && r.amount == amount) ||
    t.pilot.interruptions.any fun r =>
      r.source == source && r.target == target && r.amount == amount &&
      if r.route == "shield" then p.edits[r.index]? == some ⟨3,amount⟩
      else t.prompt == 2 && r.index == 0 &&
        if r.route == "redirect" then
          t.actor == target && t.pilot.tag == "mou-guard" && t.pilot.mouHit == some ⟨source,target,amount⟩
        else t.count == 2 &&
          if r.route == "prevent" then t.actor == target && p.general == "msgs-3776-classic"
          else source == some t.actor &&
            (r.route == "enhance" && t.generals[t.actor]? == some "msgs-3170-classic" ||
             r.route == "replace" && t.generals[t.actor]? == some "msgs-1541-classic")

theorem intervention_positive {t : Frame} {source : Option Nat} {target amount : Nat}
    (h : t.intervened source target amount = true) : 0 < amount := by
  simp only [intervened, Bool.and_eq_true, decide_eq_true_eq] at h
  exact h.1

end OpenSha.Frame
