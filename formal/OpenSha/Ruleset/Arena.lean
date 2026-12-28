import OpenSha.Ruleset.Prefix
import OpenSha.Ruleset.Modifiers

/-!
A concrete local host for authored interactions. It deliberately stops at
the resource boundary: death adjudication, private decisions and the turn
loop belong to the surrounding game. A non-positive hp with positive cap
is a rescue candidate. A zero cap is inactive.

A physical card id is an immutable array offset. Its SINGLE cell tells us
its location. Moving a card cannot copy, append, or drop that identity.
-/
namespace OpenSha.Ruleset.Arena
open Lean

structure Pawn where
  general : String
  hp : Int
  cap : Nat
  equipment : List String := []
  linked : Bool := false
  faceDown : Bool := false
  skills : List String := []
  silenced : Bool := false
  deriving DecidableEq, Repr, ToJson

instance : FromJson Pawn where
  fromJson? j := do
    return ⟨← j.getObjValAs? String "general", ← j.getObjValAs? Int "hp", ← j.getObjValAs? Nat "cap",
      ← j.getObjValAs? (List String) "equipment", ← j.getObjValAs? Bool "linked",
      ← j.getObjValAs? Bool "faceDown", ← optionalField j "skills" [], ← optionalField j "silenced" false⟩

inductive Place where
  | pile | hand (seat : Nat) | judgement | discard
  deriving DecidableEq, Repr, FromJson, ToJson

structure Board where
  people : List Pawn
  slots : List Place
  anchor : Nat
  turn : Nat := 1
  extra : Bool := false
  marks : List Key := []
  extras : List Nat := []
  stopped : Bool := false
  deriving DecidableEq, Repr, FromJson, ToJson

def Place.valid (seats : Nat) : Place → Prop
  | .hand p => p < seats
  | _ => True

instance (n : Nat) (p : Place) : Decidable (p.valid n) := by
  cases p <;> simp only [Place.valid] <;> infer_instance

def Safe (seats cards : Nat) (s : Board) :=
  s.people.length = seats ∧ s.slots.length = cards ∧ s.anchor < seats ∧
  (∀ p ∈ s.people, p.hp ≤ p.cap) ∧ (∀ cell ∈ s.slots, cell.valid seats) ∧
  (∀ key ∈ s.marks, key.owner < seats) ∧ (∀ i ∈ s.extras, i < seats)

instance (n m : Nat) (s : Board) : Decidable (Safe n m s) := by
  unfold Safe; infer_instance

def Board.view (s : Board) : View :=
  let ps := s.people.zipIdx.map fun (p,i) =>
    PublicSeat.mk (0 < p.cap) p.hp p.cap (s.slots.count (.hand i))
      p.general p.equipment p.linked p.faceDown "" p.skills p.silenced
  ⟨ps,s.anchor,s.turn,s.extra,s.marks,s.stopped,s.slots.count .pile,
    s.slots.zipIdx.filterMap (fun (p,i) => if p = .judgement then some i else none),s.extras,none⟩

theorem view_seats (s : Board) : s.view.people.length = s.people.length := by
  simp [Board.view]

/-- Draw the first n pile cells. Existing hands, judgements and the
discard area are never visited as sources of a draw. -/
def take (i : Nat) : Nat → List Place → List Place
  | _, [] => []
  | 0, xs => xs
  | n+1, .pile :: xs => .hand i :: take i n xs
  | n+1, p :: xs => p :: take i (n+1) xs

theorem take_size (i n : Nat) (xs : List Place) : (take i n xs).length = xs.length := by
  induction xs generalizing n with
  | nil => simp [take]
  | cons a xs ih => cases n <;> cases a <;> simp [take,ih]

theorem take_origin (i n : Nat) (xs : List Place) (j : Nat) :
    (take i n xs)[j]? = xs[j]? ∨ (xs[j]? = some .pile ∧ (take i n xs)[j]? = some (.hand i)) := by
  induction xs generalizing n j with
  | nil => simp [take]
  | cons a xs ih =>
    cases n with
    | zero => left; rfl
    | succ k =>
      cases j with
      | zero => cases a <;> simp [take]
      | succ j => cases a <;> simp only [take,List.getElem?_cons_succ] <;> apply ih

theorem exact_draw (i n : Nat) (xs : List Place) :
    (take i n xs).count (.hand i) = xs.count (.hand i) + min n (xs.count .pile) := by
  induction xs generalizing n with
  | nil => simp [take]
  | cons a xs ih =>
    cases n with
    | zero => simp [take]
    | succ k => cases a <;> simp [take,ih,List.count_cons] <;> omega

theorem transfer_safe {α : Type} {xs : List α} {P : α → Prop}
    (old : ∀ a ∈ xs, P a) {a : α} (new : P a) (i : Nat) :
    ∀ b ∈ xs.set i a, P b := by
  intro b mem
  obtain ⟨j,at_j⟩ := List.mem_iff_getElem?.mp mem
  rw [List.getElem?_set] at at_j
  split at at_j
  · split at at_j
    · cases at_j; exact new
    · contradiction
  · exact old b (List.mem_of_getElem? at_j)

def change (p : Pawn) (kind amount : Nat) : Pawn :=
  let cap := if kind = 3 then p.cap - amount else p.cap
  let hp := if kind = 2 then p.hp + amount else if kind = 3 then p.hp else p.hp - amount
  { p with cap, hp := min hp cap }

theorem change_safe (p : Pawn) (kind amount : Nat) :
    (change p kind amount).hp ≤ (change p kind amount).cap := by
  simp only [change]; omega

def giveJudgement (s : Board) (e : Signal) (i : Nat) :=
  match e.card with
  | none => s
  | some id =>
    if e.point = "判定牌生效后" ∧ s.slots[id]? = some Place.judgement then
      { s with slots := s.slots.set id (.hand i) }
    else s

def assign (s : Board) (e : Signal) (i : Nat) (p : Pawn) : Operation → Board
  | .draw _ n => { s with slots := take i n s.slots }
  | .heal _ n => { s with people := s.people.set i (change p 2 n) }
  | .loseHp _ n => { s with people := s.people.set i (change p 1 n) }
  | .loseMaxHp _ n => { s with people := s.people.set i (change p 3 n) }
  | .damage _ n _ => if 0 < p.hp then
      { s with people := s.people.set i (change p 0 n) } else s
  | .mark n =>
    let m := Key.mk i n
    if s.marks.contains m then s else {s with marks := m :: s.marks}
  | .extraTurn _ => if s.extra then s else {s with extras := i :: s.extras}
  | .takeJudgement _ => giveJudgement s e i
  | _ => s

theorem assign_safe {s : Board} {seats cards i : Nat} (good : Safe seats cards s)
    (address : i < seats) (p : Pawn) (e : Signal) (op : Operation) :
    Safe seats cards (assign s e i p op) := by
  obtain ⟨len,size,anchor,hp,zones,marks,extras⟩ := good
  have unchanged : Safe seats cards s := ⟨len,size,anchor,hp,zones,marks,extras⟩
  have write (kind n : Nat) : Safe seats cards {s with people := s.people.set i (change p kind n)} :=
    ⟨by simpa, size,anchor,transfer_safe hp (change_safe _ _ _) _,zones,marks,extras⟩
  cases op with
  | damage => rw [assign]; split; exact write _ _; exact unchanged
  | heal | loseHp | loseMaxHp => exact write _ _
  | draw w n =>
    refine ⟨len,(take_size _ _ _).trans size,anchor,hp,?_,marks,extras⟩
    intro cell mem
    obtain ⟨j,h⟩ := List.mem_iff_getElem?.mp mem
    change (take i n s.slots)[j]? = some cell at h
    rcases take_origin i n s.slots j with old | ⟨_,new⟩
    · exact zones cell (List.mem_of_getElem? (old.symm.trans h))
    · cases new.symm.trans h; exact address
  | takeJudgement =>
    simp only [assign,giveJudgement]
    split
    · exact unchanged
    · split
      · refine ⟨len,by simpa,anchor,hp,transfer_safe zones ?_ _,marks,extras⟩
        exact address
      · exact unchanged
  | extraTurn =>
    rw [assign]; split
    · exact unchanged
    · exact ⟨len,size,anchor,hp,zones,marks,by simpa using And.intro address extras⟩
  | mark n =>
    simp only [assign]
    split
    · exact unchanged
    · exact ⟨len,size,anchor,hp,zones,by simpa using And.intro address marks,extras⟩
  | _ => exact unchanged

def recipient : Operation → Who
  | .draw w _ | .damage w .. | .heal w _ | .loseHp w _ | .loseMaxHp w _
  | .extraTurn w | .takeJudgement w => w
  | _ => .owner

/-- Damage changes are a separate, non-interactive query. -/
def adjusted (b : Library) (s : Board) (k : Key) (i : Nat) : Operation → Operation
  | .damage w n element =>
    let e := Signal.mk "@damage" k.owner (some i) "" "" n none
    let amount := Modifiers.query b (pool b s.people.length) s.view e ⟨0,255⟩ n
    .damage w amount.toNat element
  | op => op

def reactions (k : Key) (i : Nat) (old : Pawn) : Operation → List Signal
  | .damage _ n _ =>
    if 0 < old.hp ∧ 0 < n then
      let hit := Signal.mk "扣减体力后" i (some k.owner) "" "" n none
      let dying := Signal.mk "濒死" i none "" "" 0 none
      [hit] ++ (if old.hp ≤ n then [dying] else []) ++ [{hit with point := "伤害后"}]
    else []
  | .loseHp _ n => if 0 < old.hp ∧ old.hp ≤ n then
      [⟨"濒死",i,none,"","",0,none⟩] else []
  | _ => []

def execute (b : Library) (s : Board) (e : Signal) (k : Key) (op : Operation) :
    Board × List Signal :=
  match (recipient op).resolve s.view e k with
  | none => (s,[])
  | some i =>
    match s.people[i]? with
    | none => (s,[])
    | some p =>
      if s.stopped || p.cap == 0 then (s,[]) else
      let op' := adjusted b s k i op
      (assign s e i p op',reactions k i p op')

def host (b : Library) : Host Board := ⟨Board.view,execute b⟩

theorem primitives_safe (b : Library) (n m : Nat) : (host b).Preserves (Safe n m) := by
  intro s good e k op
  simp only [host,execute]
  split
  · exact good
  · split
    · exact good
    · rename_i i _ p elem
      split
      · exact good
      · have addr := (List.getElem?_eq_some_iff.mp elem).choose
        exact assign_safe good (good.1 ▸ addr) p e _

/-- No obligation on user programs or the choice stream. In particular
this does not take a check of the final board as a hypothesis. -/
theorem sandbox_safe {n m : Nat} {s : Board} (initial : Safe n m s)
    (b : Library) (event : Signal) (inputs : List Input) :
    let p := start (host b) b event s
    let out := Cursor.feed ⟨0,p⟩ inputs
    Safe n m out.2.work.state ∧ out.2.work.Throughout (Safe n m) ∧
      out.1.length + out.2.work.height ≤ p.height := by
  let c : Cursor Board := ⟨0,start (host b) b event s⟩
  have bound := Cursor.arbitrary_inputs c inputs _ (extension_safe (primitives_safe b n m) b event s initial)
  rw [← Cursor.feed_commit] at bound
  have count : (c.feed inputs).2.serial = (c.feed inputs).1.length := by
    simpa [c] using c.counted inputs
  exact ⟨bound.1,bound.2.1,by simpa [count,c] using bound.2.2.2⟩

/-- Exactly one location for every original card, throughout any extension. -/
theorem one_location {n m : Nat} {s : Board} (initial : Safe n m s)
    (b : Library) (event : Signal) (inputs : List Input) (card : Nat) (present : card < m) :
    let out := Cursor.feed ⟨0,start (host b) b event s⟩ inputs
    ∃ place, out.2.work.state.slots[card]? = some place ∧ place.valid n ∧
      ∀ other, out.2.work.state.slots[card]? = some other → other = place := by
  let last := (Cursor.feed ⟨0,start (host b) b event s⟩ inputs).2.work.state
  have good : Safe n m last := (sandbox_safe initial b event inputs).1
  have existsCard : card < last.slots.length := by rw [good.2.1]; exact present
  have eq := List.getElem?_eq_getElem existsCard
  exact ⟨_,eq,good.2.2.2.2.1 _ (List.mem_of_getElem? eq),
    fun _ h => Option.some.inj (h.symm.trans eq)⟩

end OpenSha.Ruleset.Arena
