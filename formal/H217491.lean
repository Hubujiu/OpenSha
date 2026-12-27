namespace H217491

def canKeep (score drawn : Nat) : Prop := drawn ≤ score
def penalized (score drawn : Nat) : Prop := score ≤ drawn

theorem overlap (score drawn : Nat) :
    canKeep score drawn ∧ penalized score drawn ↔ score = drawn := by
  unfold canKeep penalized
  omega

theorem previewConservation (stock kept viewed : Nat)
    (h1 : kept ≤ viewed) (h2 : viewed ≤ stock) :
    stock - viewed + (viewed - kept) + kept = stock := by
  omega

def used (already : Bool) (source owner : Nat) := already || decide (source ≥ owner)

theorem failedComparison (source owner : Nat) (h : source < owner) :
    used false source owner = false := by
  simp [used,h]

theorem wardOnce (source owner : Nat) : used true source owner = true := by
  simp [used]
end H217491
