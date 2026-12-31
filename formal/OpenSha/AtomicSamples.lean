import OpenSha.AtomicTransfers

/- The scope precedes sampling. It contains the ordered zones and public
   permission facts, never a chosen id or a supplied candidate list. -/
namespace OpenSha.AtomicSamples

open AtomicCommands

structure Scope where
  board : Board
  owner : Nat
  actor : Nat
  rng : Nat
  held : List Nat
  gear : List Nat
  delays : List Nat
  allowHand : Bool
  barred : List Nat
  protectedCards : List Nat
  deriving Lean.FromJson, Repr

def Valid (s : Scope) : Prop :=
  s.actor < s.board.life.size ∧ s.owner < s.board.life.size ∧
  (s.held ++ s.gear ++ s.delays).Nodup ∧
  (∀ id ∈ s.held, s.board.zones[id]? = some (hand s.owner)) ∧
  (∀ id ∈ s.gear, s.board.zones[id]? = some (AtomicTransfers.gear s.owner)) ∧
  (∀ id ∈ s.delays, s.board.zones[id]? = some (AtomicTransfers.delay s.owner))

instance (s : Scope) : Decidable (Valid s) := by unfold Valid; infer_instance

inductive Sample where
  | blindHand | sampleHand | sampleOwned | obtainable | discardRandom
  deriving Lean.FromJson, Repr, DecidableEq

inductive Area where
  | handFirst | gearFirst | delayFirst
  deriving Lean.FromJson, Repr, DecidableEq

structure Receipt where
  selected : Option Nat
  deferred : Bool
  rng : Nat
  deriving Lean.ToJson, Repr, DecidableEq

def empty (rng : Nat) : Receipt := ⟨none,false,rng⟩
def pending (rng : Nat) : Receipt := ⟨none,true,rng⟩
def step (rng : Nat) := (1664525*rng+1013904223)%4294967296

def draw (pool : List Nat) (rng : Nat) : Receipt :=
  match Challenge.sample pool rng with
  | none => empty rng
  | some (id,next) => ⟨some id,false,next⟩

theorem no_candidate (rng : Nat) : draw [] rng = empty rng := by
  simp [draw,Challenge.empty_pool]

theorem draw_index (pool : List Nat) (rng : Nat) (present : pool ≠ []) :
    ∃ id, id ∈ pool ∧ draw pool rng = ⟨some id,false,step rng⟩ := by
  have pos := List.length_pos_iff.mpr present
  have bound : step rng * pool.length / 4294967296 < pool.length := by
    apply (Nat.div_lt_iff_lt_mul (by decide : 0 < 4294967296)).mpr
    rw [Nat.mul_comm pool.length]
    exact Nat.mul_lt_mul_of_pos_right (Nat.mod_lt _ (by decide : 0 < 4294967296)) pos
  refine ⟨pool[_]'bound,List.getElem_mem bound,?_⟩
  unfold step at *
  simp only [draw,Challenge.sample,List.getElem?_eq_getElem bound]
  rfl

theorem blind_singleton (id rng : Nat) : draw [id] rng = ⟨some id,false,step rng⟩ := by
  obtain ⟨i,mem,h⟩ := draw_index [id] rng (by simp)
  rw [List.mem_singleton] at mem
  rw [h,mem]

theorem draw_member {pool : List Nat} {rng id : Nat}
    (hit : (draw pool rng).selected = some id) : id ∈ pool := by
  unfold draw at hit
  split at hit
  · contradiction
  rename_i card next found
  change some card = some id at hit
  obtain rfl := Option.some.inj hit
  exact Challenge.sample_owned found

def publicGear (s : Scope) := s.gear.filter (· ∉ s.barred)
def publicDelays (s : Scope) := s.delays.filter (· ∉ s.barred)
def owned (s : Scope) := s.held ++ s.gear

def candidates (s : Scope) (q : Sample) : List Nat :=
  if s.board.life[s.owner]? = some .dead then []
  else match q with
  | .blindHand | .sampleHand => s.held
  | .sampleOwned => owned s
  | .obtainable =>
    if s.actor ≠ s.owner ∧ s.board.life[s.owner]? = some .alive then
      (if s.allowHand then s.held else []) ++ publicGear s
    else []
  | .discardRandom => (owned s).filter (· ∉ s.protectedCards)

def sample (s : Scope) (q : Sample) := draw (candidates s q) s.rng

theorem expired (s : Scope) (q : Sample) (dead : s.board.life[s.owner]? = some .dead) :
    sample s q = empty s.rng := by simp [sample,candidates,dead,no_candidate]

theorem hand_only (s : Scope) (q : Sample) (id : Nat) (choice : q = .sampleHand ∨ q = .blindHand)
    (hit : (sample s q).selected = some id) : id ∈ s.held := by
  have mem : id ∈ candidates s q := draw_member hit
  rcases choice with rfl|rfl <;> unfold candidates at mem <;> split at mem <;> simp_all

theorem discard_payable (s : Scope) (id : Nat) (hit : (sample s .discardRandom).selected = some id) :
    id ∈ owned s ∧ id ∉ s.protectedCards := by
  have mem : id ∈ candidates s .discardRandom := draw_member hit
  unfold candidates at mem
  split at mem <;> simp_all

theorem gain_permitted (s : Scope) (id : Nat) (hit : (sample s .obtainable).selected = some id) :
    s.actor ≠ s.owner ∧ s.board.life[s.owner]? = some .alive ∧
    ((s.allowHand = true ∧ id ∈ s.held) ∨ (id ∈ s.gear ∧ id ∉ s.barred)) := by
  have mem : id ∈ candidates s .obtainable := draw_member hit
  simp only [candidates] at mem
  split at mem
  · contradiction
  split at mem
  · rename_i h
    refine ⟨h.1,h.2,?_⟩
    cases allowed : s.allowHand <;> simpa [publicGear,allowed] using mem
  contradiction

theorem owned_only (s : Scope) (q : Sample) (id : Nat) (hit : (sample s q).selected = some id) :
    id ∈ owned s := by
  cases q with
  | sampleHand => exact List.mem_append_left _ (hand_only s _ id (.inl rfl) hit)
  | blindHand => exact List.mem_append_left _ (hand_only s _ id (.inr rfl) hit)
  | discardRandom => exact (discard_payable s id hit).1
  | obtainable =>
    rcases (gain_permitted s id hit).2.2 with h|h
    · exact List.mem_append_left _ h.2
    exact List.mem_append_right _ h.1
  | sampleOwned =>
    have mem : id ∈ candidates s .sampleOwned := draw_member hit
    unfold candidates at mem
    split at mem <;> simp_all

theorem owned_source (s : Scope) (q : Sample) (id : Nat) (ok : Valid s)
    (hit : (sample s q).selected = some id) :
    s.board.zones[id]? = some (hand s.owner) ∨
    s.board.zones[id]? = some (AtomicTransfers.gear s.owner) := by
  rcases List.mem_append.mp (owned_only s q id hit) with h|h
  · exact .inl (ok.2.2.2.1 id h)
  exact .inr (ok.2.2.2.2.1 id h)

/- A hidden hand is one opaque choice until take executes. Only public
   tie breaking happens here. Ordinary precedence is hand, gear, delay. -/
def visible (pool : List Nat) (rng : Nat) : Receipt :=
  if pool.length = 1 then ⟨pool.head?,false,rng⟩ else draw pool rng

def priority (s : Scope) (first : Area) : Receipt :=
  if s.actor = s.owner ∨ s.board.life[s.actor]? ≠ some .alive ∨ s.board.life[s.owner]? ≠ some .alive then
    empty s.rng
  else if first = .gearFirst ∧ publicGear s ≠ [] then visible (publicGear s) s.rng
  else if first = .delayFirst ∧ publicDelays s ≠ [] then visible (publicDelays s) s.rng
  else if s.allowHand ∧ s.held.length > 0 then pending s.rng
  else if publicGear s ≠ [] then visible (publicGear s) s.rng
  else visible (publicDelays s) s.rng

theorem public_singleton (id rng : Nat) : visible [id] rng = ⟨some id,false,rng⟩ := by
  simp [visible]

theorem visible_member {pool : List Nat} {rng id : Nat}
    (hit : (visible pool rng).selected = some id) : id ∈ pool := by
  unfold visible at hit
  split at hit
  · cases pool with
    | nil => contradiction
    | cons x xs => simp_all
  exact draw_member hit

theorem priority_private (s : Scope) (first : Area) (xs : List Nat)
    (same : xs.length = s.held.length) : priority {s with held := xs} first = priority s first := by
  simp [priority,publicGear,publicDelays,same]

theorem priority_member (s : Scope) (first : Area) (id : Nat)
    (hit : (priority s first).selected = some id) :
    (id ∈ s.gear ∨ id ∈ s.delays) ∧ id ∉ s.barred := by
  have eq : id ∈ publicGear s ∨ id ∈ publicDelays s := by
    unfold priority at hit
    split at hit
    · contradiction
    split at hit
    · exact .inl (visible_member hit)
    split at hit
    · exact .inr (visible_member hit)
    split at hit
    · contradiction
    split at hit
    · exact .inl (visible_member hit)
    exact .inr (visible_member hit)
  simp [publicGear,publicDelays] at eq
  exact or_and_right.mpr eq

theorem no_hidden_id (s : Scope) (first : Area) (id : Nat) (ok : Valid s)
    (hit : (priority s first).selected = some id) : id ∉ s.held := by
  intro held
  have h := ok.2.2.2.1 id held
  rcases (priority_member s first id hit).1 with mem|mem
  · have bad := Option.some.inj (h.symm.trans (ok.2.2.2.2.1 id mem))
    unfold hand AtomicTransfers.gear at bad
    omega
  have bad := Option.some.inj (h.symm.trans (ok.2.2.2.2.2 id mem))
  unfold hand AtomicTransfers.delay at bad
  omega

theorem visible_not_deferred (pool : List Nat) (rng : Nat) : (visible pool rng).deferred = false := by
  unfold visible draw
  split
  · rfl
  split <;> rfl

theorem deferred_exact (s : Scope) (first : Area) (late : (priority s first).deferred = true) :
    s.allowHand = true ∧ 0 < s.held.length ∧ priority s first = pending s.rng := by
  unfold priority at *
  split
  · rename_i blocked
    rw [if_pos blocked] at late
    contradiction
  rename_i active
  rw [if_neg active] at late
  split
  · rename_i gear
    rw [if_pos gear,visible_not_deferred] at late
    contradiction
  rename_i noGear
  rw [if_neg noGear] at late
  split
  · rename_i delay
    rw [if_pos delay,visible_not_deferred] at late
    contradiction
  rename_i noDelay
  rw [if_neg noDelay] at late
  split
  · rename_i eligible
    exact ⟨eligible.1,eligible.2,rfl⟩
  rename_i denied
  rw [if_neg denied] at late
  split at late <;> rw [visible_not_deferred] at late <;> contradiction

end OpenSha.AtomicSamples
