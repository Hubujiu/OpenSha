import OpenSha.Physical
import OpenSha.Attachments

/-! Independently check material predicates at the payment boundary.
A paid weapon can already be gone by the next decision. -/
namespace OpenSha.Patterns

structure Cost where
  skill : String
  actor : Nat
  target : Nat
  start : Nat
  cards : List Nat
  picked : List Nat
  face : String
  bonus : Nat
  deriving Lean.FromJson

def hand (i : Nat) := 3+4*i
def suit (id : Nat) := (Deck.card id).suit

def soul (value : Nat) : String :=
  match value with
  | 0 => "无懈可击"
  | 1 => "桃"
  | 2 => "闪"
  | 3 => "火杀"
  | _ => ""

def dragon (id : Nat) := soul (suit id)

theorem suit_unique (a b : Nat) (same : soul a = soul b) (ok : soul a ≠ "") : a = b := by
  unfold soul at same ok
  split at same <;> split at same <;> simp_all

def holds (loc : Array Nat) (i id : Nat) :=
  loc[id]?.any fun z => z == hand i || z == hand i + 1 || z == hand i + 3

def paid (ms : List Routing.Move) (id dst : Nat) :=
  (ms.find? fun m => m.id == id).any fun m => m.dst == dst

def convert (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.face != "" && e.actor == e.target && e.picked.isEmpty && e.cards.length == e.bonus + 1 && e.bonus ≤ 1 &&
    e.cards.all fun id => holds loc e.actor id && paid ms id 2 && dragon id == e.face

theorem conversion {loc : Array Nat} {ms : List Routing.Move} {e : Cost} (ok : convert loc ms e) :
    (e.cards.length = 1 ∧ e.bonus = 0 ∨ e.cards.length = 2 ∧ e.bonus = 1) ∧
    ∀ id ∈ e.cards, holds loc e.actor id ∧ paid ms id 2 ∧ dragon id = e.face := by
  simp only [convert,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq,List.all_eq_true] at ok
  exact ⟨by omega,fun id mem => by simpa [and_assoc] using ok.2 id mem⟩

theorem same_suit {loc : Array Nat} {ms : List Routing.Move} {e : Cost} {x y : Nat}
    (ok : convert loc ms e) (a : x ∈ e.cards) (b : y ∈ e.cards) :
    suit x = suit y := by
  have known : e.face ≠ "" := by
    simp only [convert,Bool.and_eq_true,bne_iff_ne] at ok
    exact ok.1.1.1.1.1
  have hx := ((conversion ok).2 x a).2.2
  have hy := ((conversion ok).2 y b).2.2
  exact suit_unique _ _ (hx.trans hy.symm) (by change dragon x ≠ ""; rw [hx]; exact known)

def inspect (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.actor != e.target && e.picked.isEmpty && e.bonus == 0 && e.cards.length == 1 &&
    e.cards.all fun id =>
      loc[id]? == some (hand e.target) && suit id == 1 &&
      ((e.face == "弃置" && paid ms id 1) || (e.face == "置顶" && paid ms id 2 &&
        ms.any fun m => m.id == id && m.src == 2 && m.dst == 0 && !m.bottom))

theorem heart {loc : Array Nat} {ms : List Routing.Move} {e : Cost} {id : Nat}
    (ok : inspect loc ms e) (held : id ∈ e.cards) :
    loc[id]? = some (hand e.target) ∧ suit id = 1 := by
  have h := List.all_eq_true.mp ((Bool.and_eq_true _ _).mp ok).2 _ held
  exact (by simpa using ((Bool.and_eq_true _ _).mp h).1)

def gather (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.actor == e.target && e.face.isEmpty && e.bonus == 0 && e.cards.length ≤ 5 &&
    loc.count 2 == e.cards.length &&
    decide (e.picked.map suit).Nodup && e.picked.all (e.cards.contains ·) &&
    e.cards.all fun id => loc[id]? == some 2 && (e.picked.map suit).contains (suit id) &&
      paid ms id (if e.picked.contains id then hand e.actor else 1)

theorem one_per_suit {loc : Array Nat} {ms : List Routing.Move} {e : Cost} (ok : gather loc ms e) :
    (e.picked.map suit).Nodup ∧ (∀ id ∈ e.picked, id ∈ e.cards) ∧
      ∀ id ∈ e.cards, suit id ∈ e.picked.map suit := by
  simp only [gather,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true,List.contains_iff_mem] at ok
  exact ⟨ok.1.1.2,ok.1.2,fun id mem => (ok.2 id mem).1.2⟩

def four (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.cards.length == 4 && decide (e.cards.map suit).Nodup &&
    e.cards.all fun id => paid ms id 1 && (loc[id]? == some (hand e.actor) || loc[id]? == some (hand e.target))

theorem four_suits {loc : Array Nat} {ms : List Routing.Move} {e : Cost} (ok : four loc ms e) :
    e.cards.length = 4 ∧ (e.cards.map suit).Nodup ∧
      ∀ id ∈ e.cards, paid ms id 1 ∧ (loc[id]? = some (hand e.actor) ∨ loc[id]? = some (hand e.target)) := by
  simpa [four,List.all_eq_true,and_assoc] using ok

def splitCost (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.actor != e.target && e.face.isEmpty && four loc ms e &&
    e.picked == e.cards.filter (fun id => loc[id]? == some (hand e.actor)) && e.bonus == e.picked.length

theorem private_share {loc : Array Nat} {ms : List Routing.Move} {e : Cost} (ok : splitCost loc ms e) :
    e.bonus = (e.cards.filter (fun id => loc[id]? == some (hand e.actor))).length ∧ e.bonus ≤ 4 := by
  simp only [splitCost,Bool.and_eq_true,beq_iff_eq] at ok
  rw [ok.2,ok.1.2]
  exact ⟨rfl,Nat.le_trans (List.length_filter_le _ _) (Nat.le_of_eq (four_suits ok.1.1.2).1)⟩

def flames (n : Nat) (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.face == "火" && e.picked.head? == some e.target && e.picked.all (· < n) && e.picked.length ≤ 3 &&
    (if e.picked.Nodup then e.cards.isEmpty && e.bonus == 0
     else e.bonus == 3 && four loc ms {e with target := e.actor})

theorem spread_limit {n : Nat} {loc : Array Nat} {ms : List Routing.Move} {e : Cost} (ok : flames n loc ms e) :
    1 ≤ e.picked.length ∧ e.picked.length ≤ 3 ∧ (e.picked.Nodup ↔ e.bonus = 0) := by
  simp only [flames,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at ok
  obtain ⟨⟨⟨⟨_,head⟩,_⟩,cap⟩,paid⟩ := ok
  have nonempty : 1 ≤ e.picked.length := by
    cases eq : e.picked with
    | nil => simp [eq] at head
    | cons => simp
  refine ⟨nonempty,cap,?_⟩
  split at paid
  · exact iff_of_true ‹_› (by simpa using ((Bool.and_eq_true _ _).mp paid).2)
  · rename_i diff
    have amount : e.bonus = 3 := by simpa using ((Bool.and_eq_true _ _).mp paid).1
    simp [diff,amount]

theorem concentrated {n : Nat} {loc : Array Nat} {ms : List Routing.Move} {e : Cost}
    (ok : flames n loc ms e) (heavy : ¬ e.picked.Nodup) :
    e.bonus = 3 ∧ e.cards.length = 4 ∧ (e.cards.map suit).Nodup ∧
    ∀ id ∈ e.cards, paid ms id 1 ∧ loc[id]? = some (hand e.actor) := by
  have proof := ((Bool.and_eq_true _ _).mp ok).2
  rw [if_neg heavy] at proof
  obtain ⟨amount,material⟩ := (Bool.and_eq_true _ _).mp proof
  exact ⟨by simpa using amount,by simpa using four_suits material⟩

def valid (names : List String) (loc : Array Nat) (ms : List Routing.Move) (e : Cost) :=
  e.start ≤ ms.length && e.target < names.length && (e.skill == "业炎" || !e.cards.isEmpty) &&
    decide e.cards.Nodup && e.cards.all (· < 162) &&
    (Attachments.run names.length loc (ms.take e.start)).any fun before =>
      let rest := ms.drop e.start
      match e.skill with
      | "业炎" => names[e.actor]? == some "周瑜·神" && flames names.length before rest e
      | "魄袭" => names[e.actor]? == some "甘宁·神" && splitCost before rest e
      | "龙魂" => names[e.actor]? == some "赵云·神" && convert before rest e
      | "涉猎" => names[e.actor]? == some "吕蒙·神" && gather before rest e
      | "攻心" => names[e.actor]? == some "吕蒙·神" && inspect before rest e
      | _ => false

theorem no_duplicate {names : List String} {loc : Array Nat} {ms : List Routing.Move} {e : Cost}
    (ok : valid names loc ms e) : e.cards.Nodup ∧ ∀ id ∈ e.cards, id < 162 := by
  simp only [valid,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true] at ok
  exact ⟨ok.1.1.2,ok.1.2⟩

end OpenSha.Patterns
