namespace OpenSha.SPCaoRen3833

def eligible (owner target count : Nat) (used : Bool) : Prop :=
  owner ≠ target ∧ count > 0 ∧ used = false

theorem once_per_phase (a t n) : ¬ eligible a t n true := by simp [eligible]

def inspect (owner viewer : Nat) (alive paid : Bool) (hand : List Nat) :=
  if owner = viewer ∧ alive ∧ paid then hand else []

theorem private_hand (a v : Nat) (alive paid cards) (h : a ≠ v) :
    inspect a v alive paid cards = [] := by simp [inspect,h]

theorem no_look_before_payment (a v alive cards) :
    inspect a v alive false cards = [] := by simp [inspect]

def reach (a t turn fromSeat toSeat now base : Nat) :=
  if a = fromSeat ∧ t = toSeat ∧ turn = now then 1 else base

theorem expires (a t turn i j now base) (h : turn ≠ now) :
    reach a t turn i j now base = base := by simp [reach,h]

theorem one_way (a t turn base) (h : a ≠ t) :
    reach a t turn t a turn base = base := by simp [reach,h]

def canRally (seats : List Nat) (wounded : Nat → Prop) : Prop :=
  seats.Nodup ∧ ∀ s ∈ seats, wounded s

theorem no_duplicate (x xs wounded) : ¬ canRally (x :: x :: xs) wounded := by
  simp [canRally]

theorem only_wounded (seats wounded s) (h : canRally seats wounded) (m : s ∈ seats) :
    wounded s := h.2 s m

end OpenSha.SPCaoRen3833
