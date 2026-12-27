namespace H109C

-- Local predicates on the verified, private host input.
def gift (current other unique held : Bool) := current && other && unique && held
theorem no_self (c u h : Bool) : gift c false u h = false := by simp [gift]
theorem no_duplicate (c t h : Bool) : gift c t false h = false := by simp [gift]
theorem missing_cost (c t u : Bool) : gift c t u false = false := by simp [gift]

def virtualUser (owner other left right : Nat) := if left > right then owner else other
theorem tie (o t n : Nat) : virtualUser o t n n = t := by simp [virtualUser]
theorem win (o t a b : Nat) (h : a > b) : virtualUser o t a b = o := by simp [virtualUser,h]
theorem loss (o t a b : Nat) (h : a < b) : virtualUser o t a b = t := by
  simp [virtualUser, Nat.not_lt.mpr (Nat.le_of_lt h)]

def draw (outside discarded basic accepted : Bool) := outside && discarded && basic && accepted
theorem own_turn (d b a : Bool) : draw false d b a = false := by simp [draw]
theorem decline (o d b : Bool) : draw o d b false = false := by simp [draw]

def dance (rank judge : Nat) := (decide (rank < judge), decide (rank > judge))
theorem equal (n : Nat) : dance n n = (false,false) := by simp [dance]
theorem lower (a b : Nat) (h : a < b) : dance a b = (true,false) := by
  simp [dance,h,Nat.not_lt.mpr (Nat.le_of_lt h)]
theorem higher (a b : Nat) (h : a > b) : dance a b = (false,true) := by
  simp [dance,h,Nat.not_lt.mpr (Nat.le_of_lt h)]

def reward (holder actor marked used : Nat) (live : Bool) :=
  if live ∧ holder = actor ∧ marked = used then 1 else 0
theorem expired (h a m u : Nat) : reward h a m u false = 0 := by simp [reward]
theorem wrong_card (h a m u : Nat) (p : m ≠ u) : reward h a m u true = 0 := by simp [reward,p]
theorem exact (h m : Nat) : reward h h m m true = 1 := by simp [reward]
end H109C
