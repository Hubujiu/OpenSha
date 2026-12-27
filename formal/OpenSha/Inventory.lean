import OpenSha.Huomo

namespace OpenSha.Inventory
open Routing

def mark (zone : Nat) (ids : List Nat) := ids.map (fun id => (id,zone))
def privateZones (row : Person × Nat) :=
  let (p,i) := row
  mark (3+4*i) p.hand ++ mark (4+4*i) p.equipment ++
  mark (6+4*i) p.storage ++ mark (5+4*i) p.delays ++ mark (43+i) p.fields
def zones (s : Frame) :=
  mark 0 s.draw ++ mark 1 s.discard ++ mark 2 s.resolving ++
    s.people.zipIdx.flatMap privateZones

theorem marked (z : Nat) (ids : List Nat) : (mark z ids).map Prod.fst = ids := by
  simp [mark,Function.comp_def]

theorem marked_person (r : Person × Nat) :
    (privateZones r).map Prod.fst = r.1.owned := by
  simp only [privateZones,List.map_append,marked,Person.owned,Person.privateCards]

theorem projected (s : Frame) : (zones s).map Prod.fst = s.cards := by
  have eq : (s.people.zipIdx.map Prod.fst).flatMap Person.owned = s.people.flatMap Person.owned :=
    by rw [List.zipIdx_map_fst]
  rw [List.flatMap_map] at eq
  simp only [zones,Frame.cards,List.map_append,List.map_flatMap,marked,marked_person,eq]

def place (b : Array Nat) (p : Nat × Nat) := b.setIfInBounds p.1 p.2
def board (s : Frame) := (zones s).foldl place (Array.replicate 162 35)

theorem untouched_key (i : Nat) (ps : List (Nat × Nat)) (b : Array Nat)
    (h : i ∉ ps.map Prod.fst) : (ps.foldl place b)[i]? = b[i]? := by
  induction ps generalizing b with
  | nil => rfl
  | cons p ps ih =>
    simp only [List.map_cons,List.mem_cons,not_or] at h
    rw [List.foldl_cons,ih _ h.2,place,Array.getElem?_setIfInBounds,if_neg (Ne.symm h.1)]

theorem placed {i z : Nat} {ps : List (Nat × Nat)} (b : Array Nat) (bound : i < b.size)
    (unique : (ps.map Prod.fst).Nodup) (mem : (i,z) ∈ ps) :
    (ps.foldl place b)[i]? = some z := by
  induction ps generalizing b with
  | nil => contradiction
  | cons p ps ih =>
    simp only [List.map_cons,List.nodup_cons] at unique
    rw [List.foldl_cons]
    rcases List.mem_cons.mp mem with rfl|inTail
    · rw [untouched_key _ _ _ unique.1]
      simp [place,Array.getElem?_setIfInBounds,bound]
    · exact ih _ (by simpa [place] using bound) unique.2 inTail

theorem correct {s : Frame} (safe : s.Safe) {i z : Nat} (h : (i,z) ∈ zones s) :
    (board s)[i]? = some z := by
  have mem : i ∈ (zones s).map Prod.fst := List.mem_map.mpr ⟨_,h,rfl⟩
  rw [projected] at mem
  have below := List.mem_range.mp (safe.deck.mem_iff.mp mem)
  exact placed _ (by simpa using below) (by rw [projected]; exact safe.deck.nodup_iff.mpr List.nodup_range) h

def payment (c : Command) (ms : List Move) (id : Nat) :=
  ((ms.find? (fun m => m.id == id)).map Move.dst) ==
    some (if c.choice = 2658 then 0 else if c.kind = 2 ∨ c.kind = 6 then 2 else 1)

def dealOrder (s : Frame) :=
  (List.range s.people.length).flatMap fun i =>
    List.replicate 4 (0,3 + 4*((s.first + i) % s.people.length))

def permitsPile (s : Frame) (seat id : Nat) : Bool :=
  match s.people[seat]? with
  | none => false
  | some p =>
    ["msgs-1642-classic","msgs-263-classic","msgs-3990-classic","msgs-3998-classic"].contains p.general ||
    (p.general != "msgs-3776-classic" && s.generals.contains "msgs-3776-classic" && (Deck.card id).suit == 1)

def pileScoped (s : Frame) (m : Move) : Bool :=
  (decide (m.src < 43) || permitsPile s (m.src-43) m.id) &&
  (decide (m.dst < 43) || permitsPile s (m.dst-43) m.id)

def moveScoped (s : Frame) (c : Command) (m : Move) : Bool :=
  pileScoped s m && (!decide (topPayment m) || Huomo.price s c m)

def paid (s t : Frame) (c : Command) : Bool :=
  c.costs.all (payment c t.transfers) && t.transfers.all (moveScoped s c) &&
  (run s.people.length (board s) t.transfers == some (board t)) &&
  (if s.prompt = 1 then
    if t.prompt = 1 then t.transfers.isEmpty
    else (t.transfers.take (s.people.length * 4)).map (fun m => (m.src,m.dst)) == dealOrder s
   else true)

structure Paid (s t : Frame) (c : Command) : Prop where
  bills : ∀ i ∈ c.costs, payment c t.transfers i = true
  scopes : ∀ m ∈ t.transfers, moveScoped s c m = true
  moves : Transfers s.people.length (board s) t.transfers (board t)
  deal : s.prompt = 1 →
    if t.prompt = 1 then t.transfers = []
    else (t.transfers.take (s.people.length * 4)).map (fun m => (m.src,m.dst)) = dealOrder s

theorem paid_iff (s t : Frame) (c : Command) : paid s t c = true ↔ Paid s t c := by
  have deal : (if s.prompt = 1 then
      if t.prompt = 1 then t.transfers.isEmpty
      else (t.transfers.take (s.people.length * 4)).map (fun m => (m.src,m.dst)) == dealOrder s
    else true) = true ↔ (s.prompt = 1 →
      if t.prompt = 1 then t.transfers = []
      else (t.transfers.take (s.people.length * 4)).map (fun m => (m.src,m.dst)) = dealOrder s) := by
    by_cases h : s.prompt = 1 <;> by_cases k : t.prompt = 1 <;> simp [h,k]
  simp only [paid,Bool.and_eq_true,List.all_eq_true,beq_iff_eq,run_iff,deal]
  constructor
  · rintro ⟨⟨⟨a,f⟩,b⟩,d⟩; exact ⟨a,f,b,d⟩
  · rintro ⟨a,f,b,d⟩; exact ⟨⟨⟨a,f⟩,b⟩,d⟩

theorem payment_found {s t : Frame} {c : Command} {id : Nat}
    (paid : Paid s t c) (cost : id ∈ c.costs) :
    ∃ m ∈ t.transfers, m.id = id ∧ m.dst = if c.choice = 2658 then 0 else if c.kind = 2 ∨ c.kind = 6 then 2 else 1 := by
  have ok := paid.bills _ cost
  unfold payment at ok
  cases h : t.transfers.find? (fun m => m.id == id) with
  | none => simp [h] at ok
  | some m =>
    have eq := List.find?_some h
    exact ⟨m,List.mem_of_find?_eq_some h,beq_iff_eq.mp eq,by simpa [h] using ok⟩

end OpenSha.Inventory
