import Std

namespace OpenSha.Reserve

structure Plan where
  id : Nat
  version : String
  key : String
  point : String
  amount : Nat
  bound : Nat
  gap : Nat
  suit : Nat
  excluded : Nat
  flag : String
  greatest : Bool
  other : Bool
  cues : List String
  batch : Bool
  deriving Repr, DecidableEq

def remember (recorded : List Nat) (name : Nat) :=
  if recorded.contains name then none else some (name :: recorded)
theorem fresh_record {xs n ys} (h : remember xs n = some ys) : n ∉ xs ∧ ys = n :: xs := by
  unfold remember at h
  split at h
  · contradiction
  next e => cases h; simp_all

def keep (same target : Bool) := !(same && target)
def cancel (stack : List (Bool × Bool)) (start : Nat) :=
  stack.take start ++ (stack.drop start).filter fun (same,target) => keep same target
theorem outer_untouched (before after : List (Bool × Bool)) :
    (cancel (before ++ after) before.length).take before.length = before := by
  simp [cancel]
theorem cancel_scope (same target : Bool) :
    keep same target = false ↔ same = true ∧ target = true := by simp [keep]

def quote (cap gap held source payable : Nat) : Nat × Nat :=
  if held < min cap source then (min cap source - held,0)
  else if source + gap ≤ held ∧ source + gap ≤ payable then (0,source+gap)
  else (0,0)
theorem price_sufficient {cap gap held source payable : Nat}
    (ok : 0 < (quote cap gap held source payable).2) :
    (quote cap gap held source payable).2 = source + gap ∧ source + gap ≤ held ∧ source + gap ≤ payable := by
  unfold quote at *
  split <;> simp_all
  split <;> simp_all
theorem bounded_refill {cap gap held source payable : Nat}
    (ok : 0 < (quote cap gap held source payable).1) :
    held + (quote cap gap held source payable).1 = min cap source := by
  unfold quote at *
  split
  · simp; omega
  · split <;> simp_all

/-- Reduce either scope of the limit to a bound on the resulting hand. -/
def boundedQuote (batch : Bool) (cap gap held source payable : Nat) :=
  quote (if batch then held+cap else cap) gap held source payable

theorem gain_limit (cap gap held source payable : Nat) :
    (boundedQuote true cap gap held source payable).1 = min cap (source - held) := by
  unfold boundedQuote quote
  simp only [if_true]
  split
  · simp only
    omega
  · split <;> simp only <;> omega

theorem gain_no_overdraw (cap gap held source payable : Nat) :
    (boundedQuote true cap gap held source payable).1 ≤ cap ∧
    (boundedQuote true cap gap held source payable).1 ≤ source - held := by
  rw [gain_limit]
  omega

theorem price_independent (cap gap held source payable : Nat) :
    (boundedQuote true cap gap held source payable).2 =
      (boundedQuote false cap gap held source payable).2 := by
  simp only [boundedQuote,quote,if_true,Bool.false_eq_true,if_false]
  (repeat' split) <;> simp_all <;> omega

def preview (owner viewer : Nat) (agreed : Bool) := agreed && owner == viewer
theorem private_iff (owner viewer agreed) :
    preview owner viewer agreed ↔ agreed ∧ owner = viewer := by simp [preview]

def exempt (flags : List String) (seat suit : Nat) (a : Plan) :=
  a.point == "beforeHit" && a.excluded == suit && flags.contains (a.flag ++ toString seat)
theorem exception_scope {flags seat suit a} (h : exempt flags seat suit a) :
    a.point = "beforeHit" ∧ a.excluded = suit ∧ a.flag ++ toString seat ∈ flags := by
  simpa [exempt,and_assoc] using h

def post (cards : List Nat) (suitOf : Nat → Nat) (suit : Nat) :=
  cards.filter (fun id => suitOf id == suit)
theorem post_partition (cards suitOf suit id) :
    id ∈ post cards suitOf suit ↔ id ∈ cards ∧ suitOf id = suit := by simp [post]

def eligible (holder target : Nat) (slash : Bool) (amount : Nat) (live : Bool) :=
  holder == target && slash && amount > 0 && live
theorem claim_scope (i j slash n alive) :
    eligible i j slash n alive ↔ i = j ∧ slash ∧ n > 0 ∧ alive := by simp [eligible,and_assoc]
theorem take_one (cards : List Nat) {id} (h : id ∈ cards) :
    (cards.erase id).length + 1 = cards.length := by
  rw [List.length_erase_of_mem h]
  have := List.length_pos_of_mem h
  omega
def returnDue (holder victim : Nat) (dead valid : Bool) :=
  holder == victim && dead && valid
theorem return_scope {h v d ok} (r : returnDue h v d ok) :
    h = v ∧ d ∧ ok := by simpa [returnDue,and_assoc] using r

def extreme (hands : List (Option Nat)) (greatest other : Bool) (actor : Nat) :=
  let active := hands.filterMap id
  (hands.zipIdx.filter fun (x,i) => (!other || i != actor) &&
    x.any fun count => active.all fun n => if greatest then decide (n ≤ count) else decide (count ≤ n)).map Prod.snd
theorem rank_scope {hands greatest actor i} (h : i ∈ extreme hands greatest true actor) : i ≠ actor := by
  simp only [extreme,List.mem_map,List.mem_filter] at h
  obtain ⟨⟨x,j⟩,⟨_,e⟩,rfl⟩ := h
  simpa using (Bool.and_eq_true _ _).mp e |>.1

def alternate (yin active spent : Bool) := if active then !yin && !spent else yin
theorem active_iff (yin spent) :
    alternate yin true spent ↔ yin = false ∧ spent = false := by simp [alternate]
theorem reactive_iff (yin spent) : alternate yin false spent = yin := by simp [alternate]
def credit (id : Nat) (hit : Option Nat) (dead : Bool) := hit == some id && dead
theorem credit_iff (id hit dead) : credit id hit dead ↔ hit = some id ∧ dead := by simp [credit]

def departed (lost ownSrc viaTable ownDst toTable : Bool) :=
  lost || ((ownSrc || viaTable) && !toTable && !ownDst)
theorem lost_sticky (src via dst t) : departed true src via dst t = true := by simp [departed]
theorem via_table (lost src via dst) : departed lost src via dst true = lost := by simp [departed]

end OpenSha.Reserve
