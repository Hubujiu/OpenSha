import OpenSha.Conversions

namespace OpenSha.Progress

structure Plan where
  id : Nat
  version : String
  key : String
  point : String
  source : String
  grant : String
  amount : Nat
  alternate : Nat
  threshold : Nat
  wire : Nat
  deriving Repr, DecidableEq

def actual (phase owner recipient turn amount : Nat) :=
  phase == 3 && owner == recipient && turn > 0 && amount > 0
theorem recovery_scope {p i r t n} (h : actual p i r t n) :
    p = 3 ∧ i = r ∧ t > 0 ∧ n > 0 := by simpa [actual,and_assoc] using h

def remember (xs : List Nat) (patient : Nat) (selected drew : Bool) :=
  if selected && drew && !xs.contains patient then xs ++ [patient] else xs
theorem beneficiary_iff (xs i b d) :
    remember xs i b d ≠ xs ↔ b ∧ d ∧ i ∉ xs := by
  unfold remember
  split
  next h =>
    simp at h
    simp_all
  next h => simp_all [and_assoc]
theorem remember_once (xs i b d) :
    remember (remember xs i b d) i b d = remember xs i b d := by
  cases b <;> cases d <;> simp [remember]
  by_cases h : i ∈ xs <;> simp [h]

def eligible (life : Nat) (hp : Int) (cap : Nat) := life == 0 && hp < cap
theorem wounded_iff (life hp cap) :
    eligible life hp cap ↔ life = 0 ∧ hp < (cap : Int) := by simp [eligible]

def grow (cap : Nat) (spent : Bool) := if spent then (cap,true) else (cap+1,true)
theorem growth_once (cap : Nat) (spent : Bool) :
    grow (grow cap spent).1 (grow cap spent).2 = grow cap spent := by cases spent <;> rfl

def evolve (keys : List String) (remove grant : String) := keys.filter (· != remove) ++ [grant]
theorem revoked (keys remove grant) (h : grant ≠ remove) :
    remove ∉ evolve keys remove grant := by simp [evolve,Ne.symm h]
theorem granted (keys remove grant) : grant ∈ evolve keys remove grant := by simp [evolve]
def exit (src dst slot : Nat) := src == slot && src != dst
theorem exit_iff (src dst slot) : exit src dst slot ↔ src = slot ∧ src ≠ dst := by simp [exit]

def material (price : Nat) (owned costs : List Nat) (basic : Nat → Bool) :=
  costs.length == price && decide costs.Nodup && costs.all owned.contains && costs.any basic
theorem material_scope {price owned costs basic} (h : material price owned costs basic) :
    costs.length = price ∧ costs.Nodup ∧ (∀ n ∈ costs, n ∈ owned) ∧ ∃ n ∈ costs, basic n := by
  simpa [material,and_assoc] using h

def classify (actor owner choice tag kind : Nat) :=
  actor == owner && choice == tag && (kind == 2 || kind == 6)
theorem tag_only {actor owner choice tag kind} (h : classify actor owner choice tag kind) :
    actor = owner ∧ choice = tag ∧ (kind = 2 ∨ kind = 6) := by simpa [classify,and_assoc] using h
def issuePair (name : String) (a b : Nat) : List Conversions.Receipt :=
  [⟨a,Conversions.code name⟩,⟨b,6⟩]
theorem mask_secondary {a b : Nat} (name : String) (h : a ≠ b) :
    Conversions.recognizes (issuePair name a b) b "酒" = false := by
  have wine : Conversions.code "酒" = 4 := rfl
  simp [issuePair,Conversions.recognizes,wine,Ne.symm h,h]

def charge (count : Nat) (committed : Bool) := count + committed.toNat
theorem committed_once (count : Nat) : charge count true = count+1 ∧ charge count false = count := ⟨rfl,rfl⟩
def earned (count minimum : Nat) (prepare : Bool) := count >= minimum && prepare
theorem progress_iff (count minimum prepare) :
    earned count minimum prepare ↔ minimum ≤ count ∧ prepare := by simp [earned]
def price (a : Plan) (awake : Bool) := if awake then a.alternate else a.amount
theorem price_before (a) : price a false = a.amount := rfl
theorem price_after (a) : price a true = a.alternate := rfl

end OpenSha.Progress
