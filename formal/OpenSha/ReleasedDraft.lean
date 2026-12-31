import OpenSha.IdentityPool
import OpenSha.LocalDraft
import OpenSha.Release
import OpenSha.Physical

/-! Independent sampler for the local identity table. Only the ordered
    request, seed and five indices cross the boundary. No supplied candidate
    list, role, card, RNG state or character assignment is trusted. -/
namespace OpenSha.ReleasedDraft
open IdentityPool

/-- The lord consumes the shared first entry if the local player is not
    the lord. An explicit choice exchanges the local player's first entry. -/
def localSlot (seed : Nat) := if first seed = 0 then 0 else 1

def ordered (q : Request) :=
  match q.wanted with
  | none => q.keys
  | some key =>
    let lead := (sampled q.seed q.keys)[localSlot q.seed]?.getD ""
    q.keys.map (exchange lead key)

theorem ordered_perm (q : Request) (base : Admitted q.allowed q.keys) (target : Target q) :
    (ordered q).Perm q.keys := by
  unfold Target at target
  unfold ordered
  cases eq : q.wanted with
  | none => exact .refl _
  | some key =>
    rw [eq] at target
    have h : localSlot q.seed < (sampled q.seed q.keys).length := by
      have := base.enough
      rw [sampled,(shuffle_perm _ _).length_eq]
      unfold localSlot
      split <;> omega
    rw [List.getElem?_eq_getElem h,Option.getD_some]
    exact exchange_perm base.clear ((shuffle_perm _ _).subset (List.getElem_mem _)) target.1

def Authorized (q : Request) :=
  q.edition = 2 ∧ q.seed < 4294967296 ∧ q.keys = Roster.reviewedVersions ∧
  q.allowed = Roster.reviewedVersions ∧ Admitted q.allowed q.keys ∧ Target q ∧
  Wire q.id q.edition (ordered q) ∧ q.picks.map Pick.actor = LocalDraft.order (first q.seed)

instance (q : Request) : Decidable (Authorized q) := by
  unfold Authorized
  infer_instance

structure Rankings where
  rng : Nat
  rows : List (List String)

def sample (seed : Nat) (keys : List String) : Rankings :=
  let shared := sampled seed keys
  (List.range 5).foldl (fun acc seat =>
    if seat = 0 ∨ seat = first seed then {acc with rows := acc.rows ++ [shared]}
    else ⟨advance (keys.length - 1) acc.rng, acc.rows ++ [shuffle acc.rng shared]⟩)
    ⟨residual seed keys.length,[]⟩

def offer (rs : Rankings) (roles : List Nat) (used : List String) (actor : Nat) :=
  let free := (rs.rows[actor]?.getD []).filter fun k => Roster.reviewedVersions.contains k && !used.contains k
  free.take (LocalDraft.width (roles[actor]?.getD 4) free.length)

structure Choice where
  actor : Nat
  menu : List String
  hero : String

def select (rs : Rankings) (roles : List Nat) : List String → List Pick → Option (List Choice)
  | _, [] => some []
  | used, p :: ps => do
    let menu := offer rs roles used p.actor
    let k ← menu[p.index]?
    let more ← select rs roles (k :: used) ps
    return ⟨p.actor,menu,k⟩ :: more

theorem select_valid {rs : Rankings} {roles : List Nat} {used : List String} {ps : List Pick}
    {cs : List Choice} (ok : select rs roles used ps = some cs) :
    cs.length = ps.length ∧ (cs.map Choice.hero).Nodup ∧
    ∀ k ∈ cs.map Choice.hero, k ∈ Roster.reviewedVersions ∧ k ∉ used := by
  induction ps generalizing used cs with
  | nil =>
    simp [select] at ok
    simp [ok]
  | cons p ps ih =>
    cases hit : (offer rs roles used p.actor)[p.index]? with
    | none => simp [select,hit] at ok
    | some key =>
      cases next : select rs roles (key :: used) ps with
      | none => simp [select,hit,next] at ok
      | some more =>
        simp [select,hit,next] at ok
        subst cs
        obtain ⟨length,distinct,members⟩ := ih next
        have found := List.mem_of_getElem? hit
        unfold offer at found
        have free := (List.mem_filter.mp (List.mem_of_mem_take found)).2
        simp [List.contains_iff] at free
        refine ⟨by simp [length],List.nodup_cons.mpr ⟨?_,distinct⟩,?_⟩
        · intro h
          exact (members key h).2 (by simp)
        · intro k hk
          rcases List.mem_cons.mp hk with rfl | h
          · exact free
          · exact ⟨(members k h).1,fun h' => (members k h).2 (List.mem_cons_of_mem _ h')⟩

def observe (q : Request) (rs : Rankings) (choices : List Choice) : Report :=
  let keys := ordered q
  let menus := choices.foldl (fun rows c => rows.set c.actor c.menu) (List.replicate 5 [])
  let chosen := choices.map Choice.hero
  ⟨encodeId q.edition keys,q.edition,keys,precedence keys,roles q.seed,first q.seed,
    LocalDraft.order (first q.seed),(menus[first q.seed]?.getD []).length,
    menus,menus.map (List.map ruleIdentity),rs.rng,shuffle rs.rng Deck.standardExtra,
    chosen,chosen.map ruleIdentity⟩

def requested (q : Request) (cs : List Choice) : Bool :=
  match q.wanted with
  | none => true
  | some key => (cs.find? fun c => c.actor == 0).map Choice.hero == some key

def run (q : Request) : Option Report :=
  if Authorized q then
    let rs := sample q.seed (ordered q)
    match select rs (roles q.seed) [] q.picks with
    | none => none
    | some cs => if requested q cs then some (observe q rs cs) else none
  else none

set_option maxRecDepth 4000 in
theorem released_selection {q : Request} {r : Report} (ok : run q = some r) :
    Authorized q ∧ r.id = q.id ∧ r.versions.Perm Roster.reviewedVersions ∧
    r.chosen.length = 5 ∧ r.chosen.Nodup ∧ r.chosen ⊆ Roster.reviewedVersions ∧
    r.initialOrder.Perm Deck.standardExtra := by
  unfold run at ok
  by_cases good : Authorized q
  · rw [if_pos good] at ok
    have validRequest := good
    obtain ⟨_,_,source,_,base,target,wire,actors⟩ := good
    have size := (LocalDraft.order_perm _ (role_layout q.seed).2.1).length_eq
    rw [← actors,List.length_map,List.length_range] at size
    dsimp only at ok
    split at ok
    · contradiction
    · rename_i cs valid
      split at ok
      · have eq := Option.some.inj ok
        subst r
        obtain ⟨length,clear,known⟩ := select_valid valid
        refine ⟨validRequest,wire.2,?_,?_,clear,fun _ h => (known _ h).1,?_⟩
        · exact (ordered_perm q base target).trans (List.Perm.of_eq source)
        · simpa [observe] using length.trans size
        · simpa only [observe] using shuffle_perm (sample q.seed (ordered q)).rng Deck.standardExtra
      · contradiction
  · simp [good] at ok

end OpenSha.ReleasedDraft
