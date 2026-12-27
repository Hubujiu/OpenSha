namespace OpenSha.WenPin2768

def admitted (user target guard count hp guardHp : Nat) (face payment current : Bool) : Prop :=
  user ≠ guard ∧ target ≠ guard ∧ target ≠ user ∧ count = 1 ∧ hp < guardHp ∧
  face = true ∧ payment = true ∧ current = true

theorem weaker_only {a t g n h k f p c} (ok : admitted a t g n h k f p c) :
    n = 1 ∧ h < k := ⟨ok.2.2.2.1, ok.2.2.2.2.1⟩

theorem paid_current {a t g n h k f p c} (ok : admitted a t g n h k f p c) :
    p = true ∧ c = true := ok.2.2.2.2.2.2

inductive Choice where | pass | redirect | hold

-- After an authorized choice: remaining targets, draw count, escrow.
def resolve (t g : Nat) (cards : List Nat) : Choice → List Nat × Nat × List Nat
  | .pass => ([t], 0, [])
  | .redirect => ([g], 1, [])
  | .hold => ([], 0, cards)

theorem redirect_once (t g cards) : resolve t g cards .redirect = ([g], 1, []) := rfl
theorem no_target_when_held (t g cards) : (resolve t g cards .hold).1 = [] := rfl

-- Escrow, hand, discard at turn close.
def release (alive : Bool) (pending hand trash : List Nat) : List Nat × List Nat × List Nat :=
  if alive then ([], hand ++ pending, trash) else ([], hand, trash ++ pending)

theorem conservation (alive cards hand trash) :
    let r := release alive cards hand trash
    r.1.length + r.2.1.length + r.2.2.length = cards.length + hand.length + trash.length := by
  cases alive <;> simp [release] <;> omega

theorem once (alive cards hand trash) :
    let r := release alive cards hand trash
    release alive r.1 r.2.1 r.2.2 = r := by
  cases alive <;> simp [release]

end OpenSha.WenPin2768
