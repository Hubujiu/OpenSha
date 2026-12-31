namespace OpenSha.LocalDraft

/-- Local five-seat identity. Codes are lord, loyalist, rebel and renegade.
    Only the active seat sees a prefix of the remaining ranked versions. -/
def limits := [3,4,3,5]
def width (role remaining : Nat) := min remaining (limits[role]?.getD 0)
def order (lord : Nat) := lord :: (List.range 5).erase lord

theorem order_perm (lord : Nat) (h : lord < 5) :
    (order lord).Perm (List.range 5) :=
  (List.perm_cons_erase (List.mem_range.mpr h)).symm

end OpenSha.LocalDraft
