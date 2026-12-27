namespace OpenSha.Msgs14304

def legal (seat : Nat) (targets : List Nat) : Prop :=
  targets.length ∈ [1,2] ∧ targets.Nodup ∧ seat ∉ targets

theorem no_self {s ts} (ok : legal s ts) : s ∉ ts := ok.2.2
theorem distinct {s ts} (ok : legal s ts) : ts.Nodup := ok.2.1

def eligible (names : List String) (name : String) (used : Bool) : Prop :=
  used = false ∧ 2 ≤ names.count name
theorem limited (names name) : ¬eligible names name true := by simp [eligible]
theorem duplicate_required {names name} (ok : eligible names name false) :
    1 < names.count name := ok.2

end OpenSha.Msgs14304
