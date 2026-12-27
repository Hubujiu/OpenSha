import OpenSha.Attachments
import OpenSha.Physical
import OpenSha.Health

/-! Direct elimination has no damage amount. The marker can only
terminate a valid ledger, never turn a dead seat back into a live one.
A separate verdict checks both the final physical card and creditor. -/
namespace OpenSha.Sentence
open Health

def terminal (f : List Delta → Option Vitals) (ds : List Delta) : Option Vitals :=
  match ds.reverse with
  | ⟨8,0⟩::tail => (f tail.reverse).bind fun v =>
    if v.life = 2 then none else some {v with life := 2, hp := min 0 v.hp}
  | _ => f ds

theorem stable {f : List Delta → Option Vitals} {ds : List Delta} {v w : Vitals}
    (dead : v.life = 2) (base : ∀ xs u, f xs = some u → u = v)
    (h : terminal f ds = some w) : w = v := by
  unfold terminal at h
  split at h
  · rename_i xs _
    cases e : f xs.reverse with
    | none => simp [e] at h
    | some u => simp [e,base _ _ e,dead] at h
  · exact base _ _ h

theorem immediate {f : List Delta → Option Vitals} {xs : List Delta} {v : Vitals}
    (h : terminal f (xs ++ [⟨8,0⟩]) = some v) :
    v.life = 2 ∧ v.hp ≤ 0 ∧ ∃ u, f xs = some u ∧ u.life ≠ 2 ∧ u.cap = v.cap := by
  simp only [terminal,List.reverse_append,List.reverse_cons,List.reverse_nil,
    List.nil_append,List.reverse_reverse] at h
  cases e : f xs with
  | none => simp [e] at h
  | some u =>
    by_cases dead : u.life = 2
    · simp [e,dead] at h
    · simp [e,dead] at h
      subst v
      exact ⟨rfl,Int.min_le_left _ _,u,rfl,dead,rfl⟩

structure Fate where
  owner : Nat
  target : Nat
  stage : String
  card : Option Nat
  deriving Lean.FromJson, DecidableEq

structure Creditor where
  seat : Nat
  marks : Nat
  alive : Bool

def highest (xs : List Creditor) (a : Fate) :=
  a.target != a.owner && xs.any fun p =>
    p.seat == a.target && p.alive && 0 < p.marks &&
      xs.all (fun q => !q.alive || q.seat == a.owner || q.marks ≤ p.marks)

theorem creditor {xs : List Creditor} {a : Fate} (h : highest xs a) :
    a.target ≠ a.owner ∧ ∃ p ∈ xs, p.seat = a.target ∧ p.alive ∧ 0 < p.marks ∧
      ∀ q ∈ xs, q.alive → q.seat ≠ a.owner → q.marks ≤ p.marks := by
  simp [highest,List.any_eq_true,List.all_eq_true,and_assoc] at h
  obtain ⟨other,p,mem,name,live,pos,bound⟩ := h
  exact ⟨other,p,mem,name,live,pos,fun q inside alive ne => by simpa [alive,ne] using bound q inside⟩

def spares (id : Nat) := Deck.face id == "桃" || Deck.face id == "桃园结义"

def last (old : Option Nat) (ms : List Routing.Move) :=
  ms.foldl (fun prev m => if m.dst == 2 then some m.id else prev) old

def seen (old : Option Nat) (ms : List Routing.Move) (loc : Array Nat) (b : Fate) :=
  last old ms == b.card &&
    match b.card with
    | none => b.stage == "chosen" ||
      (b.stage == "spared" && !loc.contains 0 && !loc.contains 1)
    | some id =>
      loc[id]? == some 2 &&
        (b.stage == "chosen" || if spares id then b.stage == "spared"
          else b.stage == "doomed" || b.stage == "dead")

theorem exact_card {old : Option Nat} {ms : List Routing.Move} {loc : Array Nat}
    {b : Fate} {id : Nat} (checked : seen old ms loc b) (reveal : b.card = some id) :
    last old ms = some id ∧ loc[id]? = some 2 := by
  simp [seen,reveal] at checked
  exact ⟨checked.1,checked.2.1⟩

theorem spared {old : Option Nat} {ms : List Routing.Move} {loc : Array Nat}
    {b : Fate} {id : Nat} (checked : seen old ms loc b) (reveal : b.card = some id)
    (finished : b.stage ≠ "chosen") :
    b.stage = "spared" ↔ Deck.face id = "桃" ∨ Deck.face id = "桃园结义" := by
  by_cases save : spares id
  · simp [seen,reveal,finished,save] at checked
    simpa [spares,checked.2.2] using save
  · simp [seen,reveal,finished,save] at checked
    simp [spares] at save
    rcases checked.2.2 with h|h <;> simp [h,save]

def verdict (n : Nat) (loc : Array Nat) (ms : List Routing.Move)
    (prior : Option Nat) (b : Fate) (k : Option Nat) :=
  match k with
  | none => b.stage == "chosen" && (Attachments.run n loc ms).any fun xs => seen prior ms xs b
  | some i => i ≤ ms.length && b.stage != "chosen" &&
    (Attachments.run n loc (ms.take i)).any fun xs => seen prior (ms.take i) xs b

def authorized (a b : Option Fate) (k : Option Nat) (start : Fate → Bool)
    (check : Option Nat → Fate → Bool) :=
  match a,b with
  | none,none => k.isNone
  | some _,none => false
  | none,some y => start y && check none y
  | some x,some y =>
    x.owner == y.owner && x.target == y.target &&
    (if x.stage == "chosen" then check x.card y
     else k.isNone && x.card == y.card &&
       (x.stage == y.stage || x.stage == "doomed" && y.stage == "dead"))

theorem no_redirection {a b : Fate} {k : Option Nat} {start : Fate → Bool} {check : Option Nat → Fate → Bool}
    (ok : authorized (some a) (some b) k start check) :
    a.owner = b.owner ∧ a.target = b.target ∧
      (a.stage = "spared" → a = b) := by
  simp [authorized] at ok
  obtain ⟨⟨owner,target⟩,state⟩ := ok
  refine ⟨owner,target,fun spare => ?_⟩
  simp [spare] at state
  cases a; cases b
  simp_all

def condemned (a b : Option Fate) : Option Nat :=
  if a.any (·.stage == "dead") then none else b.bind fun y =>
    if y.stage == "dead" then some y.target else none

end OpenSha.Sentence
