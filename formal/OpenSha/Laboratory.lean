import OpenSha.Contest
import OpenSha.Health
import OpenSha.Routing

/-! This projection deliberately does not import a skill database. It
checks the effects of an arbitrary loadout. The same ledger, vitals and
one-use rights must remain consistent across suspended decisions. -/
namespace OpenSha.Laboratory
open Lean

structure Body where
  team : Nat
  name : String
  hp : Int
  cap : Nat
  life : Nat
  spent : List String
  changes : List Health.Delta
  deriving FromJson

def Body.vitals (p : Body) : Health.Vitals := ⟨p.hp,p.cap,p.life⟩

def Body.ok (p : Body) :=
  p.life ≤ 2 && p.hp ≤ (p.cap : Int) && (p.life == 0) == decide (0 < p.hp) &&
    !p.name.isEmpty && decide p.spent.Nodup && p.spent.all (· != "")

def follows (a b : Body) :=
  a.name == b.name && a.team == b.team && a.spent.isPrefixOf b.spent &&
    decide (Health.run a.vitals b.changes = some b.vitals)

theorem follows_sound {a b : Body} (h : follows a b) :
    a.name = b.name ∧ a.team = b.team ∧ a.spent <+: b.spent ∧
    Health.run a.vitals b.changes = some b.vitals := by
  simpa [follows,and_assoc] using h

theorem no_reset {a b : Body} (h : follows a b) :
    ∀ k ∈ a.spent, k ∈ b.spent := fun _ already => (follows_sound h).2.2.1.subset already

theorem count_unique {k : String} {xs : List String} (seen : k ∈ xs) (uniq : xs.Nodup) :
    xs.count k = 1 := by
  induction xs with
  | nil => contradiction
  | cons x xs ih =>
    rw [List.nodup_cons] at uniq
    rcases List.mem_cons.mp seen with eq|inside
    · subst x
      simp [List.count_cons,List.count_eq_zero_of_not_mem uniq.1]
    · have neq : x ≠ k := fun e => uniq.1 (e.symm ▸ inside)
      simp [List.count_cons,neq,ih inside uniq.2]

theorem limited_once {a b : Body} (h : follows a b) (ok : b.ok) {k : String} (used : k ∈ a.spent) :
    b.spent.count k = 1 := by
  have uniq : b.spent.Nodup := by
    simp only [Body.ok,Bool.and_eq_true,decide_eq_true_eq] at ok
    exact ok.1.2
  exact count_unique (no_reset h k used) uniq

theorem no_unlogged_change {a b : Body} (h : follows a b) (none : b.changes = []) :
    a.vitals = b.vitals := by
  simpa [none,Health.run] using (follows_sound h).2.2.2

theorem no_revival {a b : Body} (h : follows a b) (dead : a.life = 2) :
    b.vitals = a.vitals := by
  exact (Health.death_stable (by simp [Body.vitals,dead]) (follows_sound h).2.2.2).2

structure Snapshot where
  revision : Nat
  actor : Nat
  result : Nat
  winners : List Nat
  locations : Array Nat
  seats : List Body
  deriving FromJson

structure Step where
  actor : Nat
  stamp : Nat
  moves : List Routing.Move
  next : Snapshot
  deriving FromJson

structure Record where
  initial : Snapshot
  initialMoves : List Routing.Move
  initialCaps : List Nat
  steps : List Step
  deriving FromJson

def present (s : Snapshot) := ((s.seats.filter (·.life != 2)).map Body.team).eraseDups
def winners (s : Snapshot) := s.seats.zipIdx.filterMap fun (p,i) =>
  if p.team + 2 == s.result then some i else none

def manifest (s : Snapshot) :=
  let n := s.seats.length
  2 ≤ n && n ≤ 10 && s.seats.all Body.ok && decide (s.seats.map Body.name).Nodup &&
    s.locations.size == 162 && s.locations.all (fun z =>
      z < 3 + 4*n && (z < 3 || (s.seats[(z-3)/4]?.map Body.life) != some 2)) &&
    if s.result == 0 then s.winners.isEmpty && s.actor < n && (s.seats[s.actor]?.map Body.life) != some 2
    else s.actor == n && !s.locations.contains 2 &&
      s.result == Contest.decideWinner (present s) && s.winners == winners s

/-- Retrieving a discarded card is a composite transfer, recorded without
an intervening decision. This extension does not change the path table for
identity matches or tournament replays. -/
def expand (m : Routing.Move) : List Routing.Move :=
  if m.src == 1 && Routing.kind m.dst == 3 then [{m with dst := 0},{m with src := 0}]
  else [m]

def ledger (n : Nat) (xs : Array Nat) (steps : List Routing.Move) :=
  Routing.run n xs (steps.flatMap expand)

theorem keeps_unmoved {n id : Nat} {xs ys : Array Nat} {ms : List Routing.Move}
    (h : ledger n xs ms = some ys) (untouched : id ∉ ms.map Routing.Move.id) :
    ys[id]? = xs[id]? := by
  apply Routing.untouched (Routing.run_iff.mp h)
  intro hyp
  obtain ⟨m,part,rfl⟩ := List.mem_map.mp hyp
  obtain ⟨e,member,sub⟩ := List.mem_flatMap.mp part
  apply untouched
  apply List.mem_map.mpr
  refine ⟨e,member,?_⟩
  unfold expand at sub
  split at sub <;> simp at sub
  · rcases sub with rfl|rfl <;> rfl
  · subst m; rfl

def opening (r : Record) :=
  let s := r.initial
  s.revision == 0 && s.result == 0 && manifest s &&
    r.initialCaps.length == s.seats.length &&
    (r.initialCaps.zip s.seats).all (fun (cap,p) =>
      cap > 0 && p.spent.isEmpty && decide (Health.run ⟨cap,cap,0⟩ p.changes = some p.vitals)) &&
    ledger s.seats.length (Array.replicate 162 0) r.initialMoves == some s.locations

def accepts (s : Snapshot) (e : Step) :=
  decide (Contest.admits.code.eval [s.result,s.revision,e.next.revision,s.actor,e.actor,e.stamp] = 1) &&
    s.seats.length == e.next.seats.length && (s.seats.zip e.next.seats).all (fun (p,q) => follows p q) &&
    ledger s.seats.length s.locations e.moves == some e.next.locations && manifest e.next

def run : Snapshot → List Step → Option Snapshot
  | s,[] => some s
  | s,e::es => if accepts s e then run e.next es else none

theorem step_sound {s : Snapshot} {e : Step} (h : accepts s e) :
    s.result = 0 ∧ s.revision + 1 = e.next.revision ∧ s.actor = e.actor ∧ e.stamp = s.revision ∧
    (∀ pair ∈ s.seats.zip e.next.seats, follows pair.1 pair.2) ∧
    ledger s.seats.length s.locations e.moves = some e.next.locations ∧ manifest e.next := by
  simp only [accepts,Bool.and_eq_true,decide_eq_true_eq,beq_iff_eq,List.all_eq_true] at h
  obtain ⟨⟨⟨⟨clock,_⟩,players⟩,cards⟩,ok⟩ := h
  rw [Contest.admits_iff] at clock
  exact ⟨by omega,by omega,by omega,by omega,players,cards,ok⟩

theorem completed {s t : Snapshot} {events : List Step}
    (h : run s events = some t) (ok : manifest s) :
    t.revision = s.revision + events.length ∧ manifest t := by
  induction events generalizing s with
  | nil => simp [run] at h; subst t; exact ⟨rfl,ok⟩
  | cons e es ih =>
    rw [run] at h
    split at h
    · rename_i allowed
      obtain ⟨_,tick,_,_,_,_,live⟩ := step_sound allowed
      obtain ⟨count,valid⟩ := ih h live
      exact ⟨by simp [List.length_cons]; omega,valid⟩
    · contradiction

theorem winner_sound {s : Snapshot} {team : Nat} (valid : manifest s) (h : s.result = team+2) :
    present s = [team] ∧ s.winners = winners s := by
  simp only [manifest,Bool.and_eq_true] at valid
  have last := valid.2
  simp [h] at last
  exact ⟨(Contest.exclusive_winner _ _).mp last.1.2.symm,last.2⟩

def verify (r : Record) :=
  opening r && (run r.initial r.steps).any (·.result != 0)

end OpenSha.Laboratory
