import Std
namespace OpenSha.PhysicalOverlay

-- Standalone typed registry model. The host proves the physical base face,
-- selected skill authority and board from its real transition; those are
-- not supplied by the display name. No live Ma Jun rule is asserted here.
structure Profile where
  id : Nat
  base : Nat
  source : Nat
  rule : Nat
  label : String
  value : Nat
  deriving DecidableEq, Repr
structure Entry where
  p : Profile
  issuer : Nat
  stamp : Nat
  deriving DecidableEq, Repr
structure Issued where
  card : Nat
  profileId : Nat
  source : Nat
  issuer : Nat
  stamp : Nat
  deriving DecidableEq, Repr
structure Authority where
  revision : Nat
  owner : Nat
  skill : Nat
  gear : Nat → Bool

def lookup (s : List Entry) (id : Nat) : Option Entry :=
  s.find? (fun e => e.p.base == id)
def authorized (a : Authority) (e : Issued) (p : Profile) : Bool :=
  e.card == p.base && e.profileId == p.id && e.source == p.source && e.source == a.skill &&
  e.issuer == a.owner && e.stamp == a.revision && a.gear e.card

def grant (s : List Entry) (a : Authority) (e : Issued) (p : Profile) : Option (List Entry) :=
  if authorized a e p && (lookup s e.card).isNone then some (⟨p,e.issuer,e.stamp⟩ :: s) else none

def effectiveRule (s : List Entry) (id printed : Nat) : Sum Nat Nat :=
  match lookup s id with
  | none => .inl printed
  | some e => .inr e.p.rule

def effectiveValue (s : List Entry) (id printed : Nat) : Nat :=
  (lookup s id).map (·.p.value) |>.getD printed

-- The physical deck and physical movements are separate, not rewritten by
-- the overlay. A paid or uninstalled equipment record has no range effect.
def reach (s : List Entry) (id printed base : Nat) (installed paid : Bool) : Nat :=
  if installed && !paid then effectiveValue s id printed else base

theorem grant_source {s t : List Entry} {a : Authority} {e : Issued} {p : Profile}
    (ok : grant s a e p = some t) :
    e.card = p.base ∧ e.profileId = p.id ∧ e.source = p.source ∧ e.source = a.skill ∧
      e.issuer = a.owner ∧ e.stamp = a.revision ∧ a.gear e.card = true := by
  unfold grant at ok
  split at ok
  · rename_i h
    simp only [Bool.and_eq_true] at h
    have auth := h.1
    simpa [authorized,Bool.and_eq_true,and_assoc] using auth
  · contradiction

theorem grant_exact {s t : List Entry} {a : Authority} {e : Issued} {p : Profile}
    (ok : grant s a e p = some t) : lookup s e.card = none ∧ lookup t e.card = some ⟨p,e.issuer,e.stamp⟩ := by
  have eq := (grant_source ok).1
  unfold grant at ok
  split at ok
  · rename_i h
    simp only [Bool.and_eq_true] at h
    have fresh := h.2
    have old : lookup s e.card = none := by cases v : lookup s e.card <;> simp_all
    injection ok with same
    subst t
    exact ⟨old,by simp [lookup,List.find?,eq]⟩
  · contradiction

theorem grant_other {s t : List Entry} {a : Authority} {e : Issued} {p : Profile} {id : Nat}
    (ok : grant s a e p = some t) (other : id ≠ e.card) : lookup t id = lookup s id := by
  have eq := (grant_source ok).1
  unfold grant at ok
  split at ok
  · injection ok with same
    subst t
    have ne : p.base ≠ id := by omega
    have no : (p.base == id) = false := by simp [ne]
    simp [lookup,List.find?,no]
  · contradiction

theorem duplicate_blocked {s t : List Entry} {a : Authority} {e : Issued} {p : Profile}
    (ok : grant s a e p = some t) : grant t a e p = none := by
  have h := (grant_exact ok).2
  simp [grant,h]

theorem stale_blocked (s : List Entry) (a : Authority) (e : Issued) (p : Profile)
    (stale : e.stamp ≠ a.revision) : grant s a e p = none := by
  simp [grant,authorized,stale]

theorem wrong_copy_blocked (s : List Entry) (a : Authority) (e : Issued) (p : Profile)
    (wrong : e.card ≠ p.base) : grant s a e p = none := by
  simp [grant,authorized,wrong]

theorem old_exact (id printed base : Nat) (installed paid : Bool) :
    effectiveRule [] id printed = .inl printed ∧
    effectiveValue [] id printed = printed ∧ reach [] id printed base installed paid = (if installed && !paid then printed else base) := by
  simp [effectiveRule,effectiveValue,reach,lookup]

theorem exact_effect {s t : List Entry} {a : Authority} {e : Issued} {p : Profile} (printed : Nat)
    (ok : grant s a e p = some t) : effectiveRule t e.card printed = .inr p.rule ∧ effectiveValue t e.card printed = p.value := by
  have h := (grant_exact ok).2
  simp [effectiveRule,effectiveValue,h]

theorem paid_no_range (s : List Entry) (id printed base : Nat) (installed : Bool) :
    reach s id printed base installed true = base := by simp [reach]

-- Moving a card can change the installed/paid facts, but is deliberately
-- absent from profile identity: the very same physical id keeps its rule.
theorem transfer_reach (s : List Entry) (id printed base : Nat) :
    reach s id printed base true false = effectiveValue s id printed ∧
    reach s id printed base false false = base := by simp [reach]

-- Presentation has an explicit separate host authority. The original grant
-- still only checks gear. This model carries no gameplay menu side effect.
def grantPresented (s : List Entry) (a : Authority) (hand : Nat → Bool) (e : Issued) (p : Profile) :=
  grant s {a with gear := fun id => a.gear id || hand id} e p

theorem presented_location {s t : List Entry} {a : Authority} {hand : Nat → Bool} {e : Issued} {p : Profile}
    (ok : grantPresented s a hand e p = some t) :
    e.card = p.base ∧ e.source = a.skill ∧ e.issuer = a.owner ∧ e.stamp = a.revision ∧
      (a.gear e.card = true ∨ hand e.card = true) := by
  have h := grant_source ok
  exact ⟨h.1,h.2.2.2.1,h.2.2.2.2.1,h.2.2.2.2.2.1,by simpa using h.2.2.2.2.2.2⟩

theorem presented_exact {s t : List Entry} {a : Authority} {hand : Nat → Bool} {e : Issued} {p : Profile}
    (ok : grantPresented s a hand e p = some t) : lookup s e.card = none ∧ lookup t e.card = some ⟨p,e.issuer,e.stamp⟩ :=
  grant_exact ok

theorem presented_other {s t : List Entry} {a : Authority} {hand : Nat → Bool} {e : Issued} {p : Profile} {id : Nat}
    (ok : grantPresented s a hand e p = some t) (other : id ≠ e.card) : lookup t id = lookup s id := grant_other ok other

-- Exact finite physical mapping of the verified standard deck. No display
-- name enters the selector. Rules are opaque, version-bound tags here.
namespace Jingxie
inductive Kind where
  | crossbow | bagua | shield | vine | lion
  deriving DecidableEq, Repr

def supportedIds : List Nat := [135,136,148,149,150,151,152,153]
def forId (id : Nat) : Option Kind :=
  if id = 135 ∨ id = 136 then some .crossbow
  else if id = 148 ∨ id = 149 then some .bagua
  else if id = 150 then some .shield
  else if id = 151 ∨ id = 152 then some .vine
  else if id = 153 then some .lion else none

theorem mapping_exact (id : Nat) : (forId id).isSome = true ↔ id ∈ supportedIds := by
  unfold forId supportedIds
  repeat' first | split | simp_all | omega

def key : Kind → Nat
  | .crossbow => 1 | .bagua => 2 | .shield => 3 | .vine => 4 | .lion => 5

def value (k : Kind) : Nat := if k = .crossbow then 3 else 1

def profile (id : Nat) (k : Kind) : Profile := ⟨id,id,2458,key k,"",value k⟩
structure Host where
  version : Nat
  source : Nat
  actor : Nat
  owner : Nat
  turn : Nat
  revision : Nat
  play : Bool
  alive : Bool
  visible : Bool
  standard : Bool
  hand : Nat → Bool
  gear : Nat → Bool

def ready (h : Host) : Bool := h.version == 2457 && h.source == 2458 && h.actor == h.owner &&
  decide (0 < h.turn) && h.play && h.alive && h.visible && h.standard

def choices (h : Host) (s : List Entry) : List Nat :=
  if ready h then supportedIds.filter fun id => (h.hand id || h.gear id) && (lookup s id).isNone else []

theorem choices_exact {h : Host} {s : List Entry} {id : Nat} (m : id ∈ choices h s) :
    (forId id).isSome = true ∧ (h.hand id = true ∨ h.gear id = true) ∧ lookup s id = none ∧ ready h = true := by
  unfold choices at m
  split at m
  · rename_i yes
    have facts := List.mem_filter.mp m
    have ok := facts.2
    simp only [Bool.and_eq_true] at ok
    have unused : lookup s id = none := by cases h : lookup s id <;> simp_all
    exact ⟨(mapping_exact id).mpr facts.1,by simpa using ok.1,unused,yes⟩
  · simp at m

structure Ticket where
  owner : Nat
  turn : Nat
  revision : Nat
  ids : List Nat
  deriving DecidableEq, Repr

def opens (h : Host) (s : List Entry) : Ticket := ⟨h.actor,h.turn,h.revision,choices h s⟩
def confirm (h : Host) (s : List Entry) (t : Ticket) (i : Nat) : Option (List Entry) :=
  if ready h && t.owner == h.actor && t.turn == h.turn && h.revision == t.revision+1 && t.ids == choices h s then
    match t.ids[i]? with
    | none => none
    | some id => match forId id with
      | none => none
      | some k => grantPresented s ⟨h.revision+1,h.actor,2458,h.gear⟩ h.hand
          ⟨id,id,2458,h.actor,h.revision+1⟩ (profile id k)
  else none

theorem stale_confirmation (h : Host) (s : List Entry) (t : Ticket) (i : Nat)
    (bad : h.revision ≠ t.revision+1) : confirm h s t i = none := by simp [confirm,bad]

theorem confirm_exact {h : Host} {s u : List Entry} {t : Ticket} {i : Nat}
    (ok : confirm h s t i = some u) :
    ∃ id k, t.ids[i]? = some id ∧ forId id = some k ∧ lookup s id = none ∧
      lookup u id = some ⟨profile id k,h.actor,h.revision+1⟩ ∧
      (h.hand id = true ∨ h.gear id = true) := by
  unfold confirm at ok
  split at ok
  · rename_i valid
    cases selected : t.ids[i]? with
    | none => simp [selected] at ok
    | some id =>
      cases mapped : forId id with
      | none => simp [selected,mapped] at ok
      | some k =>
        simp only [selected,mapped] at ok
        have issued := presented_exact ok
        have loc := (presented_location ok).2.2.2.2
        exact ⟨id,k,rfl,mapped,issued.1,issued.2,loc.symm⟩
  · contradiction

theorem confirmation_contract {h : Host} {s u : List Entry} {t : Ticket} {i : Nat}
    (ok : confirm h s t i = some u) : ready h = true ∧ t.owner = h.actor ∧ t.turn = h.turn ∧
      h.revision = t.revision+1 ∧ t.ids = choices h s := by
  unfold confirm at ok
  split at ok
  · rename_i h
    simpa [Bool.and_eq_true,and_assoc] using h
  · contradiction

theorem ready_owner {h : Host} (yes : ready h = true) : h.version = 2457 ∧ h.source = 2458 ∧ h.actor = h.owner ∧
    0 < h.turn ∧ h.play = true ∧ h.alive = true ∧ h.visible = true ∧ h.standard = true := by
  simpa [ready,Bool.and_eq_true,and_assoc] using yes

-- Publisher-sourced shield immunity over the *effective* material suits.
-- The existing black-color path is unchanged. A heart suit is asserted
-- only for a single material; not inferred from a multi-card red use.
def shieldBlocks (active slash upgraded : Bool) (suits : List Nat) : Bool :=
  active && slash && !suits.isEmpty && (suits.all (fun i => i == 0 || i == 2) || upgraded && suits == [1])

theorem shield_old (active slash : Bool) (suits : List Nat) :
    shieldBlocks active slash false suits = (active && slash && !suits.isEmpty && suits.all (fun i => i == 0 || i == 2)) := by
  simp [shieldBlocks]

theorem shield_heart : shieldBlocks true true true [1] = true := by decide
theorem shield_diamond : shieldBlocks true true true [3] = false := by decide
theorem shield_mixed_heart : shieldBlocks true true true [1,1] = false := by decide

theorem shield_ignored (slash upgraded : Bool) (suits : List Nat) : shieldBlocks false slash upgraded suits = false := by simp [shieldBlocks]

theorem shield_not_slash (active upgraded : Bool) (suits : List Nat) : shieldBlocks active false upgraded suits = false := by simp [shieldBlocks]

-- Exact effective judgment suit predicate; the caller's sealed physical
-- armor receipt is a separate authority. Ordinary red stays unchanged.
def baguaJudgment (upgraded : Bool) (suit : Nat) : Bool :=
  if upgraded then suit != 0 else suit == 1 || suit == 3

theorem bagua_old (suit : Nat) : baguaJudgment false suit = (suit == 1 || suit == 3) := by simp [baguaJudgment]
theorem bagua_club : baguaJudgment true 2 = true ∧ baguaJudgment false 2 = false := by decide
theorem bagua_spade : baguaJudgment true 0 = false ∧ baguaJudgment false 0 = false := by decide
theorem bagua_red : baguaJudgment true 1 = true ∧ baguaJudgment true 3 = true := by decide

end Jingxie
end OpenSha.PhysicalOverlay
