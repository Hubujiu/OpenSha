import OpenSha.State

namespace OpenSha.Claim

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  meter : String
  cap : Nat
  delta : Nat
  price : Nat
  damage : Nat
  faction : String
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2100001 ≤ a.id && a.id ≤ 2199999 && !a.version.isEmpty && !a.key.isEmpty &&
    decide a.cues.Nodup && !a.cues.contains "" &&
    if a.kind == "redirect" then a.meter.isEmpty && a.cap == 0 && a.delta == 0 &&
      a.price == 0 && a.damage == 0 && ["魏","蜀","吴","群","晋"].contains a.faction && a.cues.length == 1
    else !a.meter.isEmpty && 1 ≤ a.delta && a.delta ≤ a.cap && a.cap ≤ 4 &&
      a.cues.length == 3 && a.faction.isEmpty &&
      if a.kind == "reclaim" then a.price == 0 && a.damage == 0
      else a.kind == "contrast" && a.cap < a.price && a.price ≤ 4 && 1 ≤ a.damage && a.damage ≤ 9

def linked (rows : List Program) := rows.all fun a =>
  a.kind != "contrast" || rows.any (fun b => b.kind == "reclaim" && b.version == a.version &&
    b.meter == a.meter && b.cap == a.cap)

def opening (a : Program) := List.range (a.cap+1)
theorem opening_bound {a : Program} {n : Nat} (h : n ∈ opening a) : n ≤ a.cap :=
  Nat.le_of_lt_succ (List.mem_range.mp h)
theorem opening_complete {a : Program} {n : Nat} (h : n ≤ a.cap) : n ∈ opening a :=
  List.mem_range.mpr (Nat.lt_succ_of_le h)

def ticketId (revision index : Nat) := revision * 1024 + index
def issued (revision : Nat) (active : List Nat) (d : TurnHit) (t : DamageTicket) :=
  t.owner == d.target && t.index == d.index && t.index < 1024 && t.amount == d.amount &&
    t.source == d.source && t.id == ticketId revision t.index &&
    decide t.cards.Nodup && t.cards.all active.contains

theorem issue_scope {rev : Nat} {pool : List Nat} {d : TurnHit} {t : DamageTicket}
    (h : issued rev pool d t) :
    t.owner = d.target ∧ t.amount = d.amount ∧ t.source = d.source ∧ t.cards.Nodup ∧ t.cards ⊆ pool := by
  simp [issued] at h
  exact ⟨h.1.1.1.1.1.1.1,h.1.1.1.1.2,h.1.1.1.2,h.1.2,fun _ hx => h.2 _ hx⟩

theorem issue_unique (r u i j : Nat) (hi : i < 1024) (hj : j < 1024)
    (h : ticketId r i = ticketId u j) : r = u ∧ i = j := by
  unfold ticketId at h
  omega

def atKey (owner id : Nat) (t : DamageTicket) := t.owner == owner && t.id == id
def spend (pending : List DamageTicket) (owner id : Nat) :=
  pending.filter fun t => !atKey owner id t

theorem spent_once (pending : List DamageTicket) (owner id : Nat) :
    ¬∃ t ∈ spend pending owner id, atKey owner id t = true := by
  intro ⟨t,h,k⟩
  have p := (List.mem_filter.mp h).2
  simp [k] at p

theorem keep_peer {pending : List DamageTicket} {owner id : Nat} {t : DamageTicket}
    (h : t ∈ pending) (k : t.owner ≠ owner ∨ t.id ≠ id) : t ∈ spend pending owner id := by
  rcases k with h₁|h₂
  · simp [spend,atKey,h,h₁]
  · simp [spend,atKey,h,h₂]

def recover (cards active : List Nat) := cards.filter active.contains
theorem recover_member (cards active : List Nat) (id : Nat) :
    id ∈ recover cards active ↔ id ∈ cards ∧ id ∈ active := by simp [recover]
theorem recover_order (cards active : List Nat) : (recover cards active).Sublist cards :=
  List.filter_sublist

def draws (n count : Nat) :=
  if n == 0 then (if count == 0 then [] else [0]) else List.range' 1 n

theorem interval_bound (n count x : Nat) (h : x ∈ draws n count) :
    x ≤ n ∧ (x = 0 → n = 0 ∧ count > 0) := by
  by_cases z : n = 0
  · by_cases c : count = 0
    · simp [draws,z,c] at h
    · simp [draws,z,c] at h
      omega
  · simp [draws,z,List.mem_range'] at h
    omega
theorem interval_nonempty (n count : Nat) :
    (draws n count).isEmpty = true ↔ n = 0 ∧ count = 0 := by
  cases n <;> cases count <;> simp [draws,List.range']

def debit (a : Program) (n : Nat) : Option Nat :=
  if a.delta ≤ n then some (n-a.delta) else none
def credit (a : Program) (n : Nat) : Option Nat :=
  if n+a.delta ≤ a.cap then some (n+a.delta) else none
theorem debit_safe (a : Program) (n x : Nat) (h : debit a n = some x) : x+a.delta = n := by
  unfold debit at h
  split at h <;> simp_all <;> omega
theorem credit_bound (a : Program) (n x : Nat) (h : credit a n = some x) : x ≤ a.cap ∧ x = n+a.delta := by
  unfold credit at h
  split at h <;> simp_all

def bits (m : Nat) := [0,1,2,3].filter fun i => m / (2^i) % 2 == 1
def present (suits : List Nat) := [0,1,2,3].filter suits.contains
def masks (a : Program) (n : Nat) (suits : List Nat) :=
  (List.range' 1 15).filter fun m =>
    (bits m).length == a.price-n && (bits m).all suits.contains

theorem payment_size {a : Program} {n m : Nat} {suits : List Nat} (h : m ∈ masks a n suits) :
    (bits m).length = a.price-n := by
  have f := (List.mem_filter.mp h).2
  exact eq_of_beq (Bool.and_eq_true _ _ |>.mp f).1

theorem payment_member {a : Program} {n m : Nat} {suits : List Nat} (h : m ∈ masks a n suits) :
    bits m ⊆ suits := by
  have f := (List.mem_filter.mp h).2
  simpa [List.subset_def] using (Bool.and_eq_true _ _ |>.mp f).2

def group (hand : List Nat) (suit : Nat → Nat) (selected : List Nat) :=
  hand.filter fun id => selected.contains (suit id)
theorem inspect_member (hand : List Nat) (suit : Nat → Nat) (selected : List Nat) :
    group hand suit selected ⊆ hand := by
  intro id h
  exact (List.mem_filter.mp h).1
theorem inspect_all (hand : List Nat) (suit : Nat → Nat) (selected : List Nat) (id : Nat) :
    id ∈ group hand suit selected ↔ id ∈ hand ∧ suit id ∈ selected := by simp [group]

def comparison (a : Program) (paid taken : Nat) := if taken < paid then a.damage else 0
theorem comparison_iff (a : Program) (paid taken : Nat) (h : 0 < a.damage) :
    0 < comparison a paid taken ↔ taken < paid := by unfold comparison; split <;> omega

def delegates (a : Program) (owner : Nat) (live : List Nat) (factions : List String) :=
  live.filter fun i => i != owner && factions[i]? == some a.faction
theorem delegate_live {a : Program} {h i : Nat} {live : List Nat} {f : List String}
    (p : i ∈ delegates a h live f) : i ∈ live ∧ f[i]? = some a.faction := by
  simp [delegates] at p
  exact ⟨p.1,p.2.2⟩
theorem delegate_others (a : Program) (h : Nat) (live : List Nat) (f : List String) :
    h ∉ delegates a h live f := by simp [delegates]

def redirect (h : PendingHit) (code : Nat) := if code == 0 then h else {h with target := code-1}
theorem redirect_preserves (h : PendingHit) (code : Nat) :
    (redirect h code).source = h.source ∧ (redirect h code).amount = h.amount := by
  unfold redirect
  split <;> simp

def available (last round : Nat) := decide (last < round)
def lock (last round code : Nat) := if code == 0 then last else round
theorem once_round (last round code : Nat) (p : code ≠ 0) :
    available (lock last round code) round = false := by simp [available,lock,p]
theorem decline_round (last round : Nat) : lock last round 0 = last := rfl

end OpenSha.Claim
