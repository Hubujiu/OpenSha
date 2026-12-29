import OpenSha.Training
import OpenSha.Physical
import OpenSha.Routing
import OpenSha.Attachments

/-! The card-location ledger is the only source of worn equipment. An
empty equipment array in a player description is not sufficient evidence.
The arsenal requires donated equipment. Seizure has a separate ledger. -/
namespace OpenSha.Areas
open List

structure State where
  closed : List String
  noJudge : Bool
  benefit : Option String
  deriving Lean.FromJson

def slots := ["weapon","armor","offensive","defensive","treasure"]
def cluster (k : String) :=
  if k = "offensive" then ["offensive","defensive"] else [k]

def equipment (loc : Array Nat) (i : Nat) :=
  loc.toList.zipIdx.filterMap fun (z,id) =>
    if z == 4 + 4*i then some (Deck.gear id) else none

def legal (loc : Array Nat) (i : Nat) (s : State) :=
  let worn := equipment loc i
  decide worn.Nodup && decide s.closed.Nodup && s.closed.all (slots.contains ·) &&
    worn.all (fun k => slots.contains k && !s.closed.contains k) &&
    (!s.noJudge || !loc.contains (5 + 4*i)) &&
    (!loc.contains (6 + 4*i) || worn.contains "treasure")

theorem vacancy {loc : Array Nat} {i : Nat} {s : State} (ok : legal loc i s) :
    (equipment loc i).Nodup ∧ ∀ k ∈ equipment loc i, k ∈ slots ∧ k ∉ s.closed := by
  simp only [legal,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true,List.contains_iff_mem,
    Bool.not_eq_true'] at ok
  exact ⟨ok.1.1.1.1.1,fun k h => by simpa using ok.1.1.2 k h⟩

theorem no_delays {loc : Array Nat} {i : Nat} {s : State} (ok : legal loc i s)
    (gone : s.noJudge) : 5 + 4*i ∉ loc := by
  have h := ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ok).1).2
  simpa [gone] using h

theorem cargo {loc : Array Nat} {i : Nat} {s : State} (ok : legal loc i s)
    (held : 6 + 4*i ∈ loc) : "treasure" ∈ equipment loc i := by
  have h := ((Bool.and_eq_true _ _).mp ok).2
  simpa [held] using h

def initial (s : State) := s.closed.isEmpty && !s.noJudge && s.benefit.isNone

def gifted (ms : List Routing.Move) (i : Nat) (k : String) :=
  ms.any fun m => Attachments.zone m.src == 4 && m.dst == 3 + 4*i &&
    Attachments.owner m.src != i && Deck.gear m.id == k

def arsenal (a b : State) (spent : List String) (ms : List Routing.Move) (i : Nat) :=
  b.noJudge == spent.contains "雄乱" && (!a.noJudge || b.noJudge) && b.benefit.isNone &&
  if !a.noJudge then b.closed == (if b.noJudge then slots else [])
  else decide (b.closed <+ a.closed) && a.closed.all fun k => b.closed.contains k || gifted ms i k

theorem no_reopen {a b : State} {spent : List String} {ms : List Routing.Move} {i : Nat}
    (ok : arsenal a b spent ms i) (gone : a.noJudge) : b.noJudge := by
  simp [arsenal,gone] at ok
  exact ok.1.1.2

theorem recovered {a b : State} {spent : List String} {ms : List Routing.Move} {i : Nat} {k : String}
    (ok : arsenal a b spent ms i) (gone : a.noJudge) (old : k ∈ a.closed) (opened : k ∉ b.closed) :
    ∃ m ∈ ms, Attachments.zone m.src = 4 ∧ m.dst = 3 + 4*i ∧
      Attachments.owner m.src ≠ i ∧ Deck.gear m.id = k := by
  simp [arsenal,gone,List.all_eq_true] at ok
  simpa [opened,gifted,List.any_eq_true,and_assoc] using ok.2.2 k old

def breach (a b : State) :=
  !b.noJudge && match a.benefit with
  | none => b.benefit.elim b.closed.isEmpty fun k =>
      slots.contains k && k != "defensive" && b.closed == cluster k
  | some k => b.benefit == some k && (b.closed == a.closed ||
      slots.any (fun j => j != "defensive" && b.closed == a.closed ++ cluster j))

theorem first_benefit {a b : State} {k : String} (ok : breach a b) (taken : a.benefit = some k) :
    b.benefit = some k ∧ a.closed <+: b.closed := by
  simp [breach,taken,List.any_eq_true] at ok
  refine ⟨ok.2.1,?_⟩
  rcases ok.2.2 with same|⟨_,_,more⟩
  · simp [same]
  · simp [more]

def transition (name : String) (a b : State) (spent : List String) (ms : List Routing.Move) (i : Nat) :=
  if Training.printed name "雄乱" then arsenal a b spent ms i
  else if Training.printed name "决堰" then breach a b
  else if Training.printed name "夺锐" then !b.noJudge && b.benefit.isNone else initial b

end OpenSha.Areas
