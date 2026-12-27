import Lean.Data.Json

/- These obligations cover the documented stage/version pairs and Ma Mian's
   direct damage requests. They do not certify an entire campaign, chain
   propagation, rescue, or the effects of other characters' skills. -/
namespace PveStage
open Lean

structure Entry where
  versionKey : String
  revision : Nat
  stage : Nat
  deriving DecidableEq, ToJson

def guardians : List Entry := [
  ⟨"msgs-16315-classic", 36386, 2⟩,
  ⟨"msgs-16322-classic", 36394, 2⟩,
  ⟨"msgs-16328-classic", 36403, 3⟩,
  ⟨"msgs-16342-classic", 41596, 3⟩,
  ⟨"msgs-16351-classic", 36439, 3⟩]

def allowed (key : String) (rev stage : Nat) : Bool :=
  guardians.any fun e => e.versionKey == key && e.revision == rev && e.stage == stage

theorem allowed_iff (key : String) (rev stage : Nat) :
    allowed key rev stage ↔
    ∃ e ∈ guardians, (e.versionKey = key ∧ e.revision = rev) ∧ e.stage = stage := by
  simp [allowed]

theorem unique_binding (key : String) (r s r' s' : Nat)
    (a : allowed key r s) (b : allowed key r' s') : r = r' ∧ s = s' := by
  rw [allowed_iff] at a b
  obtain ⟨e, he, ⟨hk, hr⟩, hs⟩ := a
  obtain ⟨f, hf, ⟨hk', hr'⟩, hs'⟩ := b
  have keys : ∀ x ∈ guardians, ∀ y ∈ guardians, x.versionKey = y.versionKey → x = y := by
    decide
  have : e = f := keys e he f hf (hk.trans hk'.symm)
  subst f
  exact ⟨hr.symm.trans hr', hs.symm.trans hs'⟩

theorem preview_rejected (r s : Nat) : allowed "msgs-16746-classic" r s = false := by
  simp [allowed, guardians]

theorem first_unavailable (key : String) (rev : Nat) : allowed key rev 1 = false := by
  simp [allowed, guardians]

-- For an open end-phase menu, only the current owner may submit one of
-- two choices. A stale or invalid command differs from a legal decline.
def answer (owner revision actor atRevision index : Nat) : Option Bool :=
  if actor = owner ∧ atRevision = revision ∧ index < 2 then some (index == 0) else none

theorem rejection (owner revision actor atRevision index : Nat) :
    answer owner revision actor atRevision index = none ↔
    actor ≠ owner ∨ atRevision ≠ revision ∨ 2 ≤ index := by
  simp [answer]
  omega

theorem decline (owner revision : Nat) : answer owner revision owner revision 1 = some false := by
  simp [answer]

-- Living seats are supplied in turn order. An ally is still a target.
def inferno (actor : Nat) (living : List Nat) (accept : Bool) : List Nat :=
  if accept then living.filter (· != actor) else []

theorem exact_targets (actor seat : Nat) (living : List Nat) (accept : Bool) :
    seat ∈ inferno actor living accept ↔ accept ∧ seat ∈ living ∧ seat ≠ actor := by
  cases accept <;> simp [inferno]

theorem no_duplicate (actor : Nat) (living : List Nat) (accept : Bool) (h : living.Nodup) :
    (inferno actor living accept).Nodup := by
  cases accept
  · simp [inferno]
  · exact h.filter _

def vectors : Json :=
  let keys := guardians.map (·.versionKey) ++ ["msgs-16746-classic", "马面", "msgs-16322"]
  let revisions := guardians.map (·.revision) ++ [37711, 36395]
  let bindings := keys.flatMap fun k => revisions.flatMap fun r =>
    (List.range 5).map fun s => Json.mkObj [
      ("entry", toJson (Entry.mk k r s)), ("allowed", toJson (allowed k r s))]
  let branches := (List.range 3).flatMap fun actor => (List.range 3).flatMap fun atRevision =>
    (List.range 3).map fun index =>
    let accept := answer 0 1 actor atRevision index
    let targets := inferno 0 [0,1,2] (accept.getD false)
    let hits := targets.map fun seat => Json.mkObj [
      ("actor", toJson seat), ("source", toJson 0), ("amount", toJson 1),
      ("nature", toJson "fire"), ("type", toJson "damage")]
    Json.mkObj [("actor", toJson actor), ("at", toJson atRevision), ("index", toJson index),
                ("accept", toJson accept), ("hits", toJson hits)]
  let orders := [[0,1,2], [0,1], [0,2]].map fun living =>
    Json.mkObj [("living", toJson living), ("targets", toJson (inferno 0 living true))]
  Json.mkObj [("bindings", toJson bindings), ("branches", toJson branches), ("orders", toJson orders)]

end PveStage

def main : IO Unit := IO.println PveStage.vectors.compress
