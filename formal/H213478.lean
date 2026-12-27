namespace H213478

theorem exemption (hand free base : Nat) (h : free ≤ hand) :
    hand - free ≤ base ↔ hand ≤ base + free := by omega

theorem threeTricks (seen : Nat) :
    min seen 3 + (3 - seen) = 3 := by omega

theorem neverOvercollect (due gained : Nat) :
    min due gained ≤ gained ∧ min due gained ≤ due := by omega

end H213478
