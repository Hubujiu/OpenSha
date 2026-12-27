import OpenSha.Run

namespace OpenSha.Kernel

theorem baiyi_checked {s : Frame} {e : Entry} (ok : accepts s e) :
    Baiyi.lifecycle s e.next e.action = true :=
  ((accepts_iff _ _).mp ok).converts.2.2.2.2.2

theorem baiyi_swap_consumes {s : Frame} {e : Entry} (ok : accepts s e)
    (changed : s.seatRing ≠ e.next.seatRing) :
    Baiyi.spent s = false ∧ Baiyi.spent e.next = true :=
  Baiyi.consumed (baiyi_checked ok) changed

/-- After the single committed change, later *accepted* actions can neither
    refund the limited skill nor mutate the seat ring a second time. -/
theorem baiyi_spent_ring_stable {s t : Frame} {es : List Entry}
    (used : Baiyi.spent s = true) (path : replay s es = some t) :
    Baiyi.spent t = true ∧ t.seatRing = s.seatRing := by
  induction es generalizing s with
  | nil => simp [replay] at path; subst t; exact ⟨used,rfl⟩
  | cons e es ih =>
    rw [replay] at path
    split at path
    · rename_i yes
      have step := Baiyi.persistent (baiyi_checked yes) used
      have rest := ih step.1 path
      exact ⟨rest.1,rest.2.trans step.2⟩
    · contradiction

end OpenSha.Kernel
