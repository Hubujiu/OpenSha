import Lean

namespace OpenSha.PhaseCost

structure Price where
  skip : List Nat
  blocked : Bool
  cue : String
  deriving Repr, DecidableEq
structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  cue : String
  prices : List Price
  turnOver : Bool
  excludePrior : Bool
  faces : List String
  multiple : Nat
  healing : Nat
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2000001 ≤ a.id && a.id ≤ 2099999 && a.key.toList.take (a.version.length+4) == a.version.toList ++ "/sk-".toList && !a.cue.isEmpty &&
    if a.kind == "exchange" then
      !a.prices.isEmpty && a.prices.length ≤ 5 && decide (a.cue :: a.prices.map Price.cue).Nodup &&
      a.prices.all (fun r => !r.skip.isEmpty && decide r.skip.Nodup &&
        r.skip.all fun k => 1 ≤ k && k ≤ 4) &&
      !a.faces.isEmpty && decide a.faces.Nodup && a.faces.all (["杀","火杀","雷杀"].contains ·) &&
      a.multiple == 0 && a.healing == 0
    else a.kind == "settle" && a.prices.isEmpty && a.faces.isEmpty &&
      1 ≤ a.multiple && a.multiple ≤ 10 && 1 ≤ a.healing && a.healing ≤ 10

def selected (a : Program) (mask : Nat) :=
  a.prices.zipIdx.filterMap fun (r,i) => if mask / (2^i) % 2 == 1 then some r else none
def allCosts (a : Program) (mask : Nat) := (selected a mask).flatMap Price.skip
def skips (a : Program) (mask : Nat) := (List.range 6).filter (allCosts a mask).contains
def overlaps (a : Program) (mask : Nat) := !decide (allCosts a mask).Nodup
def flip (a : Program) (mask : Nat) := a.turnOver && overlaps a mask

theorem skips_member (a : Program) (m k : Nat) :
    k ∈ skips a m ↔ k < 6 ∧ k ∈ allCosts a m := by simp [skips]
theorem skips_unique (a : Program) (m : Nat) : (skips a m).Nodup :=
  List.nodup_range.filter _
theorem overlap_flip (a : Program) (m : Nat) :
    flip a m = true ↔ a.turnOver = true ∧ ¬(allCosts a m).Nodup := by simp [flip,overlaps]

def masks (a : Program) (n : Nat) :=
  (List.range (2^a.prices.length)).filter fun m =>
    m != 0 && n > 0 && (a.turnOver || !overlaps a m) &&
      (!a.excludePrior || n > 1 || (selected a m).length ≤ 1)

theorem subset_bound (a : Program) (n m : Nat) (h : m ∈ masks a n) :
    0 < m ∧ m < 2^a.prices.length := by
  have b := List.mem_range.mp (List.mem_filter.mp h).1
  have ne : m ≠ 0 := by
    intro z
    simp [masks,z] at h
  exact ⟨Nat.pos_of_ne_zero ne,b⟩

theorem subset_live (a : Program) (n m : Nat) (h : m ∈ masks a n) :
    n > 0 ∧ (a.excludePrior = true → (selected a m).length > 1 → n > 1) := by
  simp [masks] at h
  constructor
  · omega
  intro e bound
  simp [e, Nat.not_le.mpr bound] at h
  omega

def opponents (a : Program) (owner : Nat) (prior : Option Nat) (seats : List Nat) :=
  seats.filter fun i => i != owner && (!a.excludePrior || prior != some i)
def choices (a : Program) (seats : List Nat) :=
  seats.flatMap fun i => (List.range a.faces.length).map (fun j => i*a.faces.length+j)

theorem previous_excluded (a : Program) (owner last : Nat) (seats : List Nat)
    (h : a.excludePrior = true) : last ∉ opponents a owner (some last) seats := by simp [opponents,h]
theorem opponent_eligible (a : Program) (owner i : Nat) (prior : Option Nat) (seats : List Nat)
    (h : i ∈ opponents a owner prior seats) : i ∈ seats ∧ i ≠ owner := by
  simp [opponents] at h
  exact ⟨h.1,h.2.1⟩

def advance (cursor limit : Nat) (stop : Bool) := if stop then limit else cursor+1
theorem advance_bound (i n : Nat) (stop : Bool) (h : i < n) :
    i < advance i n stop ∧ advance i n stop ≤ n := by
  unfold advance
  split <;> omega

def attack (a : Program) (code : Nat) := a.faces[code % a.faces.length]?
theorem attack_member (a : Program) (code : Nat) (name : String) (h : attack a code = some name) :
    name ∈ a.faces := List.mem_of_getElem? h

def total (old turn previous earned : Nat) := (if old == turn then previous else 0) + earned
theorem total_same (t p n : Nat) : total t t p n = p+n := by simp [total]
theorem total_reset (old t p n : Nat) (h : old ≠ t) : total old t p n = n := by simp [total,h]
def qualifies (a : Program) (dealt : Nat) (hp : Int) := decide (hp*a.multiple ≤ (dealt : Int))
theorem qualifies_iff (a : Program) (n : Nat) (hp : Int) :
    qualifies a n hp = true ↔ hp*a.multiple ≤ (n : Int) := by simp [qualifies]

def restore (_ : Bool × Bool) := (false,false)
theorem restore_idempotent (s : Bool × Bool) : restore (restore s) = restore s := rfl
theorem restore_clear (s : Bool × Bool) : (restore s).1 = false ∧ (restore s).2 = false := ⟨rfl,rfl⟩

end OpenSha.PhaseCost
