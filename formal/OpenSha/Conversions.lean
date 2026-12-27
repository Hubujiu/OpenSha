import OpenSha.Physical
import OpenSha.Routing

/-! A transformed face outlives its action only while the same physical
    card is in processing or a judgement zone. Clearing it on the first
    other destination also handles recycling and drawing in one command.
    0..2 are the three delay kinds, 3 denotes a counter, 4 wine, 5 chain.
    Other conversions (6) block the special authority of their raw face. -/
namespace OpenSha.Conversions

structure Receipt where
  id : Nat
  kind : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

def code (name : String) : Nat :=
  match name with
  | "乐不思蜀" => 0
  | "兵粮寸断" => 1
  | "闪电" => 2
  | "无懈可击" => 3
  | "酒" => 4
  | "铁索连环" => 5
  | _ => 6

def issue (action : Nat) (name : String) (costs : List Nat) : List Receipt :=
  match costs with
  | [id] => if (action = 2 ∨ action = 6) ∧ name ≠ "" then [⟨id,code name⟩] else []
  | _ => []

def recognizes (rs : List Receipt) (id : Nat) (name : String) : Bool :=
  if rs.any (·.id == id) then code name < 6 && rs.contains ⟨id,code name⟩
  else Deck.face id == name

theorem recognized {rs : List Receipt} {id : Nat} {name : String}
    (h : recognizes rs id name) : Deck.face id = name ∨ (code name < 6 ∧ ⟨id,code name⟩ ∈ rs) := by
  unfold recognizes at h
  split at h
  · exact .inr (by simpa [List.contains_iff] using h)
  · exact .inl (beq_iff_eq.mp h)

def stays (r : Receipt) (m : Routing.Move) : Bool :=
  m.id != r.id || m.dst == 2 || (r.kind < 3 && Routing.kind m.dst == 5)

def advance (before : List Receipt) (action : Nat) (name : String)
    (costs : List Nat) (moves : List Routing.Move) :=
  (before ++ issue action name costs).filter (fun r => moves.all (stays r))

def delay (rs : List Receipt) (id kind : Nat) : Bool :=
  if rs.any (·.id == id) then kind < 3 && rs.contains ⟨id,kind⟩
  else Deck.properDelay id kind

def counter (rs : List Receipt) (id : Nat) : Bool :=
  if rs.any (·.id == id) then rs.contains ⟨id,3⟩ else Deck.face id == "无懈可击"

theorem single_cost {action : Nat} {name : String} {costs : List Nat} {r : Receipt}
    (h : r ∈ issue action name costs) :
    costs = [r.id] ∧ (action = 2 ∨ action = 6) ∧ name ≠ "" ∧ r.kind = code name := by
  cases costs with
  | nil => simp [issue] at h
  | cons id rest =>
    cases rest with
    | cons => simp [issue] at h
    | nil =>
      simp only [issue] at h
      repeat' split at h
      all_goals simp_all

theorem origin {rs : List Receipt} {action : Nat} {name : String}
    {costs : List Nat} {moves : List Routing.Move} {r : Receipt}
    (now : r ∈ advance rs action name costs moves) :
    r ∈ rs ∨ (r ∈ issue action name costs ∧ costs = [r.id]) := by
  have h := List.mem_append.mp (List.mem_filter.mp now).1
  exact h.imp_right (fun issued => ⟨issued,(single_cost issued).1⟩)

theorem expires {rs : List Receipt} {action : Nat} {name : String}
    {costs : List Nat} {moves : List Routing.Move} {r : Receipt} {m : Routing.Move}
    (logged : m ∈ moves) (card : m.id = r.id) (out : m.dst ≠ 2)
    (outside : Routing.kind m.dst ≠ 5 ∨ 3 ≤ r.kind) :
    r ∉ advance rs action name costs moves := by
  intro retained
  have ok := List.all_eq_true.mp (List.mem_filter.mp retained).2 m logged
  simp [stays,card,out] at ok
  rcases outside with h|h
  · exact h ok.2
  · omega

theorem delay_source (rs : List Receipt) (id k : Nat) (h : delay rs id k) :
    k < 3 ∧ (Deck.properDelay id k = true ∨ ⟨id,k⟩ ∈ rs) := by
  unfold delay at h
  split at h
  · simp only [Bool.and_eq_true,decide_eq_true_eq,List.contains_iff] at h
    exact ⟨h.1,.inr h.2⟩
  · exact ⟨Deck.valid_delay h,.inl h⟩

theorem counter_source (rs : List Receipt) (id : Nat) (h : counter rs id) :
    Deck.face id = "无懈可击" ∨ ⟨id,3⟩ ∈ rs := by
  unfold counter at h
  split at h
  · exact .inr (List.contains_iff.mp h)
  · exact .inl (beq_iff_eq.mp h)

end OpenSha.Conversions
