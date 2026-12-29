import OpenSha.AtomicTransfers
import OpenSha.StockSpec
import OpenSha.Piles

/- A physical search only removes its selected card, and a placement
   restores both ends in player order. The game stores the top last.
   Piles.run reads top first, including the temporary skip/restore moves. -/
namespace OpenSha.AtomicPiles

open Routing (Move)

theorem run_cat {before after : Piles.Piles} {moves : List Move}
    (ok : Piles.run before moves = some after) (tail : List Move) :
    Piles.run before (moves ++ tail) = Piles.run after tail := by
  induction moves generalizing before with
  | nil =>
    simp only [Piles.run,Option.some.injEq] at ok
    rw [ok,List.nil_append]
  | cons m ms ih =>
    rw [Piles.run] at ok
    rw [List.cons_append,Piles.run]
    cases h : Piles.step before m with
    | none => simp [h] at ok
    | some next =>
      simp [h] at ok ⊢
      exact ih ok

theorem lift_top (above rest waste : List Nat) :
    Piles.run ⟨above ++ rest,waste,false⟩ (above.map Stock.lift) =
      some ⟨rest,waste,false⟩ := by
  induction above with
  | nil => rfl
  | cons id ids ih => simpa [Stock.lift,Piles.run,Piles.step] using ih

theorem restore_top (cards stock waste : List Nat) :
    Piles.run ⟨stock,waste,false⟩ (cards.map Stock.restore) =
      some ⟨cards.reverse ++ stock,waste,false⟩ := by
  induction cards generalizing stock with
  | nil => simp [Piles.run]
  | cons id ids ih =>
    simpa [Stock.restore,Piles.run,Piles.step,List.append_assoc] using ih (id::stock)

def bottom (id : Nat) : Move := ⟨id,2,0,true⟩

theorem restore_bottom (cards stock waste : List Nat) :
    Piles.run ⟨stock,waste,false⟩ (cards.map bottom) =
      some ⟨stock ++ cards,waste,false⟩ := by
  induction cards generalizing stock with
  | nil => simp [Piles.run]
  | cons id ids ih =>
    simpa [bottom,Piles.run,Piles.step,List.append_assoc] using ih (stock ++ [id])

theorem split_first (id : Nat) (pile : List Nat) (mem : id ∈ pile) :
    pile = pile.take (pile.idxOf id) ++ id :: Stock.above pile id ∧
    pile.erase id = pile.take (pile.idxOf id) ++ Stock.above pile id := by
  induction pile with
  | nil => contradiction
  | cons a rest ih =>
    by_cases eq : a = id
    · subst a
      simp [Stock.above]
    have found : id ∈ rest := (List.mem_cons.mp mem).resolve_left (Ne.symm eq)
    have parts := ih found
    have diff : (a == id) = false := by simp [eq]
    simpa [Stock.above,List.idxOf_cons,List.erase_cons,diff] using parts

theorem extracted (id owner : Nat) (pile waste : List Nat) (mem : id ∈ pile) :
    Piles.run ⟨pile.reverse,waste,false⟩ (Stock.extract owner pile id) =
      some ⟨(pile.erase id).reverse,waste,false⟩ := by
  let rest := (pile.take (pile.idxOf id)).reverse
  let above := Stock.above pile id
  obtain ⟨before,after⟩ := split_first id pile mem
  have start : pile.reverse = above.reverse ++ id :: rest := by
    simpa [above,rest,List.append_assoc] using congrArg List.reverse before
  have stop : (pile.erase id).reverse = above.reverse ++ rest := by
    simpa [above,rest] using congrArg List.reverse after
  rw [start,stop]
  change Piles.run _ (above.reverse.map Stock.lift ++ [Stock.lift id] ++ above.map Stock.restore ++
    [⟨id,2,3+4*owner,false⟩]) = _
  rw [List.append_assoc,List.append_assoc,run_cat (lift_top above.reverse (id::rest) waste)]
  rw [List.singleton_append,Piles.run]
  have lifted : Piles.step ⟨id::rest,waste,false⟩ (Stock.lift id) =
      some ⟨rest,waste,false⟩ := by simp [Piles.step,Stock.lift]
  rw [lifted,Option.some_bind,run_cat (restore_top above rest waste)]
  simp [Piles.run,Piles.step]
  omega

structure Supply where
  board : AtomicCommands.Board
  stock : List Nat
  waste : List Nat
  processing : List Nat
  market : List Nat
  rng : Nat
  deriving Repr, Lean.FromJson

inductive Kind where
  | group | rank | slot
  deriving Repr, Lean.FromJson

structure Query where
  actor : Nat
  kind : Kind
  number : Nat
  slot : String
  deriving Repr, Lean.FromJson

def valid (q : Query) : Bool :=
  match q.kind with
  | .group => [0,1,3].contains q.number
  | .rank => q.number > 0
  | .slot => ["weapon","armor","offensive","defensive","treasure"].contains q.slot

def eligible (q : Query) (id : Nat) : Bool :=
  match q.kind with
  | .group => Stock.family id == q.number
  | .rank => (Deck.card id).rank == q.number
  | .slot => Deck.gear id == q.slot

def candidates (s : Supply) (q : Query) := s.stock.filter (eligible q)
def sample (s : Supply) (q : Query) := Challenge.sample (candidates s q) s.rng

theorem sampled {s : Supply} {q : Query} {id next : Nat} (picked : sample s q = some (id,next)) :
    id ∈ s.stock ∧ eligible q id = true := by
  exact List.mem_filter.mp (Challenge.sample_owned picked)

structure Receipt where
  completed : Bool
  committed : Bool
  selected : Option Nat
  stock : List Nat
  processing : List Nat
  moves : List Move
  rng : Nat
  deriving Repr, Lean.ToJson

def idle (s : Supply) (completed : Bool) : Receipt :=
  ⟨completed,false,none,s.stock,s.processing,[],s.rng⟩

def search (s : Supply) (q : Query) : Receipt :=
  if q.actor ≥ s.board.life.size then idle s false
  else if s.board.life[q.actor]? = some .dead then idle s true
  else if valid q then
    match sample s q with
    | none => idle s true
    | some (id,next) =>
      ⟨true,true,some id,s.stock.erase id,s.processing,Stock.extract q.actor s.stock id,next⟩
  else idle s false

theorem search_piles (s : Supply) (q : Query) :
    Piles.run ⟨s.stock.reverse,s.waste.reverse,false⟩ (search s q).moves =
      some ⟨(search s q).stock.reverse,s.waste.reverse,false⟩ := by
  unfold search
  split
  · rfl
  split
  · rfl
  split
  · split
    · rfl
    rename_i id next found
    exact extracted id q.actor s.stock s.waste.reverse (sampled found).1
  rfl

theorem search_miss (s : Supply) (q : Query) (empty : candidates s q = []) :
    (search s q).rng = s.rng ∧ (search s q).stock = s.stock ∧ (search s q).moves = [] := by
  unfold search
  simp only [sample,empty,Challenge.empty_pool]
  split
  · exact ⟨rfl,rfl,rfl⟩
  split
  · exact ⟨rfl,rfl,rfl⟩
  split <;> exact ⟨rfl,rfl,rfl⟩

theorem search_owner (s : Supply) (q : Query) (id : Nat) (hit : (search s q).selected = some id) :
    id ∈ s.stock ∧ eligible q id = true ∧ (search s q).stock = s.stock.erase id ∧
    (search s q).moves.getLast? = some ⟨id,2,3+4*q.actor,false⟩ := by
  unfold search at *
  split at hit <;> simp_all [idle]
  split at hit <;> simp_all [idle]
  split at hit <;> simp_all [idle]
  split at hit <;> simp_all [idle]
  rename_i next picked
  exact ⟨(sampled picked).1,(sampled picked).2,Stock.delivered _ _ _⟩

theorem sample_rng {s : Supply} {q : Query} {id next : Nat} (picked : sample s q = some (id,next)) :
    next = (1664525*s.rng+1013904223)%4294967296 := by
  simp [sample,Challenge.sample] at picked
  obtain ⟨_,_,_,rfl⟩ := picked
  rfl

theorem expired (s : Supply) (q : Query) (atSeat : q.actor < s.board.life.size)
    (dead : s.board.life[q.actor]? = some .dead) : search s q = idle s true := by
  simp only [search,if_neg (Nat.not_le.mpr atSeat),if_pos dead]

structure Placement where
  returnUse : Bool
  top : List Nat
  low : List Nat
  deriving Lean.FromJson, Repr

def order (p : Placement) := p.top.reverse ++ p.low
def path (p : Placement) := p.top.reverse.map Stock.restore ++ p.low.map bottom
def arranged (s : Supply) (p : Placement) := p.low.reverse ++ s.stock ++ p.top.reverse

def Shape (p : Placement) : Prop :=
  (p.returnUse = true → p.low = []) ∧ (order p).Nodup

instance (p : Placement) : Decidable (Shape p) := by unfold Shape; infer_instance

def Covered (s : Supply) (p : Placement) : Prop :=
  ∀ id ∈ order p, s.board.zones[id]? = some 2 ∧ id ∈ s.processing ∧ id ∉ s.market

instance (s : Supply) (p : Placement) : Decidable (Covered s p) := by unfold Covered; infer_instance

def place (s : Supply) (p : Placement) : Receipt :=
  if Shape p then
    if Covered s p then
      ⟨true,true,none,arranged s p,s.processing.filter (· ∉ order p),path p,s.rng⟩
    else idle s p.returnUse
  else idle s false

theorem placed_iff (s : Supply) (p : Placement) :
    (place s p).committed = true ↔ Shape p ∧ Covered s p := by
  unfold place
  split
  · split <;> simp_all [idle]
  simp_all [idle]

theorem no_market (s : Supply) (p : Placement) (id : Nat)
    (alias : id ∈ s.market) (chosen : id ∈ order p) :
    (place s p).committed = false ∧ (place s p).moves = [] := by
  have stale : ¬Covered s p := fun ok => (ok id chosen).2.2 alias
  unfold place
  split <;> simp [stale,idle]

theorem stale_use (s : Supply) (p : Placement) (shape : Shape p)
    (retry : p.returnUse = true) (stale : ¬Covered s p) : place s p = idle s true := by
  rw [place,if_pos shape,if_neg stale,retry]

theorem placed_ids (p : Placement) : (path p).map Move.id = order p := by
  simp [path,order,Function.comp_def,Stock.restore,bottom]

theorem no_repeat (s : Supply) (p : Placement) :
    ((place s p).moves.map Move.id).Nodup := by
  unfold place
  split
  · rename_i shape
    split
    · rw [placed_ids]; exact shape.2
    simp [idle]
  simp [idle]

theorem placed_piles (s : Supply) (p : Placement) :
    Piles.run ⟨s.stock.reverse,s.waste.reverse,false⟩ (place s p).moves =
      some ⟨(place s p).stock.reverse,s.waste.reverse,false⟩ := by
  unfold place
  split
  · split
    · change Piles.run _ (path p) = some ⟨(arranged s p).reverse,s.waste.reverse,false⟩
      rw [path, run_cat (restore_top p.top.reverse s.stock.reverse s.waste.reverse), restore_bottom]
      simp [arranged,List.append_assoc]
    rfl
  rfl

theorem placed_route (s : Supply) (p : Placement) :
    ∃ after, Routing.run s.board.life.size s.board.zones (place s p).moves = some after := by
  have each : ∀ m ∈ (place s p).moves, Routing.Legal s.board.life.size s.board.zones m := by
    intro m mem
    unfold place at mem
    split at mem
    · split at mem
      · rename_i ok
        change m ∈ path p at mem
        have present : m.id ∈ order p := by
          rw [← placed_ids]
          exact List.mem_map_of_mem mem
        have physical := (ok m.id present).1
        have direction : m.src = 2 ∧ m.dst = 0 := by
          rw [path,List.mem_append] at mem
          rcases mem with high|low
          · obtain ⟨_,_,rfl⟩ := List.mem_map.mp high
            exact ⟨rfl,rfl⟩
          obtain ⟨_,_,rfl⟩ := List.mem_map.mp low
          exact ⟨rfl,rfl⟩
        simp [Routing.Legal,direction.1,direction.2,physical,Routing.kind,Routing.Path]
        left
        omega
      simp [idle] at mem
    simp [idle] at mem
  obtain ⟨after,proof⟩ := AtomicTransfers.funded _ _ (no_repeat s p) each
  exact ⟨after,Routing.run_iff.mpr proof⟩

end OpenSha.AtomicPiles
