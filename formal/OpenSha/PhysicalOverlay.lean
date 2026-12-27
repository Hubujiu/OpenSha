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

end OpenSha.PhysicalOverlay
