import OpenSha.Roster

/-!
The version order of a five-seat pool is part of the replay. The roster
generator binds those versions to the exact historical rule names. Roles,
candidate rows and the opening deck consume one random stream, in that order.
The model receives a seed and decisions, never sampled positions.
-/
namespace OpenSha.IdentityPool

variable {α β : Type}

/-! The same 32-bit generator and descending Fisher–Yates loop as the host.
    For a five-seat scenario all products fit exactly in a JS number. -/

def step (state : Nat) := (1664525 * state + 1013904223) % 4294967296

def index (state size : Nat) := step state * size / 4294967296

theorem index_lt (state size : Nat) (pos : 0 < size) : index state size < size := by
  apply (Nat.div_lt_iff_lt_mul (by decide : 0 < 4294967296)).mpr
  rw [Nat.mul_comm size]
  exact Nat.mul_lt_mul_of_pos_right (Nat.mod_lt _ (by decide : 0 < 4294967296)) pos

def swap (xs : List α) (i j : Nat) :=
  if hi : i < xs.length then
    if hj : j < xs.length then (xs.set i xs[j]).set j xs[i] else xs
  else xs

theorem swap_perm (xs : List α) (i j : Nat) : (swap xs i j).Perm xs := by
  unfold swap
  split
  · split
    · exact List.set_set_perm ‹_› ‹_›
    · exact .refl _
  · exact .refl _

theorem swap_map (f : α → β) (xs : List α) (i j : Nat) :
    swap (xs.map f) i j = (swap xs i j).map f := by
  by_cases hi : i < xs.length <;> by_cases hj : j < xs.length <;>
    simp [swap,hi,hj,List.map_set]

def mix : Nat → Nat → List α → List α
  | 0, _, xs => xs
  | i+1, state, xs => mix i (step state) (swap xs (i+1) (index state (i+2)))

def advance : Nat → Nat → Nat
  | 0, state => state
  | i+1, state => advance i (step state)

theorem mix_perm (n state : Nat) (xs : List α) : (mix n state xs).Perm xs := by
  induction n generalizing state xs with
  | zero => exact .refl _
  | succ i ih => exact (ih _ _).trans (swap_perm _ _ _)

theorem mix_map (f : α → β) (n state : Nat) (xs : List α) :
    mix n state (xs.map f) = (mix n state xs).map f := by
  induction n generalizing state xs with
  | zero => rfl
  | succ i ih => simp only [mix,swap_map,ih]

def shuffle (state : Nat) (xs : List α) := mix (xs.length - 1) state xs

theorem shuffle_perm (state : Nat) (xs : List α) : (shuffle state xs).Perm xs :=
  mix_perm _ _ _

theorem shuffle_map (f : α → β) (state : Nat) (xs : List α) :
    shuffle state (xs.map f) = (shuffle state xs).map f := by
  simp only [shuffle,List.length_map,mix_map]

def roles (seed : Nat) := shuffle seed [0,1,3,2,2]
def first (seed : Nat) := (roles seed).idxOf 0
def rotate (offset : Nat) (xs : List α) := xs.drop offset ++ xs.take offset
def seatOrder (seed : Nat) := rotate (first seed) (List.range 5)

theorem rotate_perm (offset : Nat) (xs : List α) : (rotate offset xs).Perm xs := by
  unfold rotate
  exact List.perm_append_comm.trans (List.Perm.of_eq (List.take_append_drop _ _))

theorem role_layout (seed : Nat) :
    (roles seed).Perm [0,1,3,2,2] ∧ first seed < 5 ∧ (seatOrder seed).Perm (List.range 5) := by
  have p : (roles seed).Perm [0,1,3,2,2] := shuffle_perm _ _
  have bound := List.idxOf_lt_length (p.mem_iff.mpr (by simp : 0 ∈ [0,1,3,2,2]))
  rw [p.length_eq] at bound
  exact ⟨p,bound,rotate_perm _ _⟩

def width (n : Nat) := min 3 (n / 5)

theorem width_bounds {n : Nat} (lower : 5 ≤ n) :
    1 ≤ width n ∧ width n ≤ 3 ∧ 5 * width n ≤ n := by
  unfold width
  omega

def chunks : Nat → Nat → List α → List (List α)
  | 0, _, _ => []
  | n+1, w, xs => xs.take w :: chunks n w (xs.drop w)

theorem chunks_prefix (n w : Nat) (xs : List α) :
    (chunks n w xs).flatten = xs.take (n*w) := by
  induction n generalizing xs with
  | zero => simp [chunks]
  | succ n ih =>
    simp only [chunks,List.flatten_cons,ih,Nat.succ_mul]
    rw [Nat.add_comm (n*w),List.take_add]

theorem chunks_map (f : α → β) (n w : Nat) (xs : List α) :
    chunks n w (xs.map f) = (chunks n w xs).map (List.map f) := by
  induction n generalizing xs with
  | zero => rfl
  | succ n ih => simp only [chunks,List.map_cons,List.map_take,List.map_drop,← ih]

theorem chunk_sizes (n w : Nat) (xs : List α) (enough : n*w ≤ xs.length) :
    (chunks n w xs).length = n ∧ ∀ row ∈ chunks n w xs, row.length = w := by
  induction n generalizing xs with
  | zero => simp [chunks]
  | succ n ih =>
    rw [Nat.succ_mul] at enough
    have ⟨size,every⟩ := ih (xs.drop w) (by rw [List.length_drop]; omega)
    constructor
    · simp only [chunks,List.length_cons,size]
    · intro row member
      rcases List.mem_cons.mp member with rfl | h
      · exact List.length_take_of_le (by omega)
      · exact every row h

theorem chunk_at (n w : Nat) (xs : List α) (s : Nat) (seat : s < n) :
    (chunks n w xs)[s]? = some ((xs.drop (s*w)).take w) := by
  induction n generalizing s xs with
  | zero => omega
  | succ n ih =>
    cases s with
    | zero => simp [chunks]
    | succ i =>
      rw [chunks,List.getElem?_cons_succ,ih _ i (by omega),List.drop_drop,Nat.succ_mul,Nat.add_comm w]

def sampled (seed : Nat) (keys : List α) := shuffle (advance 4 seed) keys
def pool (seed : Nat) (keys : List α) := chunks 5 (width keys.length) (sampled seed keys)
def residual (seed count : Nat) := advance (count - 1) (advance 4 seed)
def deck (seed count : Nat) := shuffle (residual seed count) (List.range 162)

theorem pool_map (f : α → β) (seed : Nat) (keys : List α) :
    pool seed (keys.map f) = (pool seed keys).map (List.map f) := by
  simp only [pool,sampled,List.length_map,shuffle_map,chunks_map]

theorem pool_sizes (seed : Nat) {keys : List α} (lower : 5 ≤ keys.length) :
    (pool seed keys).length = 5 ∧
    ∀ row ∈ pool seed keys, row.length = width keys.length := by
  apply chunk_sizes
  rw [sampled,(shuffle_perm _ _).length_eq]
  exact (width_bounds lower).2.2

theorem pool_at (seed : Nat) (keys : List α) (s j : Nat) (seat : s < 5)
    (column : j < width keys.length) :
    ((pool seed keys)[s]?).bind (·[j]?) =
      (sampled seed keys)[s * width keys.length + j]? := by
  simp only [pool,chunk_at _ _ _ _ seat,Option.bind,
    List.getElem?_take_of_lt column,List.getElem?_drop]

theorem staged (seed : Nat) (keys : List α) :
    ((pool seed keys).flatten ++ (sampled seed keys).drop (5 * width keys.length)).Perm keys := by
  rw [pool,chunks_prefix,List.take_append_drop]
  exact shuffle_perm _ _

theorem pool_subset (seed : Nat) (keys : List α) : (pool seed keys).flatten ⊆ keys := by
  intro key h
  exact (staged seed keys).subset (List.mem_append_left _ h)

theorem pool_unique (seed : Nat) {keys : List α} (clear : keys.Nodup) :
    (pool seed keys).flatten.Nodup := by
  rw [pool,chunks_prefix]
  exact List.Nodup.sublist (List.take_sublist _ _) ((shuffle_perm _ _).symm.nodup clear)


/-! One choice per seat, in the order starting with the lord. Rows themselves
    were dealt by physical seat, before the rotation of the prompt. -/

def chooseRows : List (List α) → List Nat → Option (List α)
  | [], [] => some []
  | row :: rest, i :: tail => do
    let value ← row[i]?
    let more ← chooseRows rest tail
    return value :: more
  | _, _ => none

theorem choose_rows_sublist {rows : List (List α)} {indices : List Nat} {chosen : List α}
    (success : chooseRows rows indices = some chosen) :
    chosen.length = rows.length ∧ chosen.Sublist rows.flatten := by
  induction rows generalizing indices chosen with
  | nil =>
    cases indices <;> simp [chooseRows] at success
    subst chosen
    simp
  | cons row rest ih =>
    cases indices with
    | nil => contradiction
    | cons i tail =>
      cases entry : row[i]? with
      | none => simp [chooseRows,entry] at success
      | some x =>
        cases next : chooseRows rest tail with
        | none => simp [chooseRows,entry,next] at success
        | some xs =>
          simp [chooseRows,entry,next] at success
          subst chosen
          have ⟨size,sub⟩ := ih next
          exact ⟨by simp [size],(List.singleton_sublist.mpr (List.mem_of_getElem? entry)).append sub⟩

theorem choose_rows_iff (rows : List (List α)) (indices : List Nat) (w : Nat)
    (uniform : ∀ row ∈ rows, row.length = w) :
    (chooseRows rows indices).isSome = true ↔
      indices.length = rows.length ∧ ∀ i ∈ indices, i < w := by
  induction rows generalizing indices with
  | nil => cases indices <;> simp [chooseRows]
  | cons row rows ih =>
    have size := uniform row (by simp)
    have good := ih (uniform := fun r h => uniform r (List.mem_cons_of_mem _ h))
    cases indices with
    | nil => simp [chooseRows]
    | cons i tail =>
      specialize good tail
      by_cases bound : i < w
      · have h : i < row.length := by omega
        simp [chooseRows,List.getElem?_eq_getElem h,good,bound]
        rw [← good]
        cases chooseRows rows tail <;> rfl
      · have h := List.getElem?_eq_none_iff.mpr (show row.length ≤ i by omega)
        simp [chooseRows,h,bound]

theorem choose_rows_at {rows : List (List α)} {indices : List Nat} {chosen : List α}
    (success : chooseRows rows indices = some chosen) (n i : Nat)
    (position : indices[n]? = some i) :
    chosen[n]? = rows[n]?.bind (·[i]?) := by
  induction rows generalizing indices chosen n with
  | nil => cases indices <;> simp [chooseRows] at success position
  | cons row rows ih =>
    cases indices with
    | nil => contradiction
    | cons j tail =>
      cases entry : row[j]? with
      | none => simp [chooseRows,entry] at success
      | some x =>
        cases next : chooseRows rows tail with
        | none => simp [chooseRows,entry,next] at success
        | some xs =>
          simp [chooseRows,entry,next] at success
          subst chosen
          cases n with
          | zero =>
            simp at position
            subst i
            exact entry.symm
          | succ k => exact ih next k position

structure Pick where
  actor : Nat
  index : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr

def select (seed : Nat) (keys : List α) (picks : List Pick) :=
  if picks.map Pick.actor = seatOrder seed then
    chooseRows (rotate (first seed) (pool seed keys)) (picks.map Pick.index)
  else none

theorem select_iff (seed : Nat) (keys : List α) (picks : List Pick) (lower : 5 ≤ keys.length) :
    (select seed keys picks).isSome = true ↔
      picks.map Pick.actor = seatOrder seed ∧ ∀ p ∈ picks, p.index < width keys.length := by
  have ⟨size,uniform⟩ := pool_sizes seed lower
  have rotation := rotate_perm (first seed) (pool seed keys)
  unfold select
  split
  · rename_i order
    have length := congrArg List.length order
    rw [List.length_map,(role_layout seed).2.2.length_eq,List.length_range] at length
    rw [choose_rows_iff _ _ (width keys.length) (fun r h => uniform r (rotation.subset h))]
    simp [order,length,rotation.length_eq,size]
  · simp_all

theorem select_five (seed : Nat) (keys : List α) (picks : List Pick) (lower : 5 ≤ keys.length)
    {chosen : List α} (success : select seed keys picks = some chosen) :
    chosen.length = 5 ∧ ∃ ordered, chosen.Sublist ordered ∧ ordered.Perm (pool seed keys).flatten := by
  unfold select at success
  split at success
  · obtain ⟨size,sub⟩ := choose_rows_sublist success
    have rotation := rotate_perm (first seed) (pool seed keys)
    rw [rotation.length_eq,(pool_sizes seed lower).1] at size
    exact ⟨size,_,sub,rotation.flatten⟩
  · contradiction

private theorem map_distinct {xs : List α} {f : α → β} (clear : xs.Nodup)
    (injective : ∀ a ∈ xs, ∀ b ∈ xs, f a = f b → a = b) :
    (xs.map f).Nodup := by
  apply List.pairwise_map.mpr
  exact List.Pairwise.imp_of_mem (fun ha hb ne eq => ne (injective _ ha _ hb eq)) clear

private theorem map_injective {xs : List α} {f : α → β} (clear : (xs.map f).Nodup)
    {a b : α} (ha : a ∈ xs) (hb : b ∈ xs) (eq : f a = f b) : a = b := by
  induction xs with
  | nil => contradiction
  | cons x xs ih =>
    rw [List.map_cons,List.nodup_cons] at clear
    rcases List.mem_cons.mp ha with aeq | aa
    · rw [aeq] at eq ⊢
      rcases List.mem_cons.mp hb with beq | bb
      · exact beq.symm
      · exact (clear.1 (List.mem_map.mpr ⟨b,bb,eq.symm⟩)).elim
    · rcases List.mem_cons.mp hb with beq | bb
      · rw [beq] at eq
        exact (clear.1 (List.mem_map.mpr ⟨a,aa,eq⟩)).elim
      · exact ih clear.2 aa bb

private theorem count_once {xs : List String} {a : String} (clear : xs.Nodup) (member : a ∈ xs) :
    xs.count a = 1 := by
  induction xs with
  | nil => contradiction
  | cons x xs ih =>
    rw [List.nodup_cons] at clear
    by_cases eq : x = a
    · subst x
      rw [List.count_cons_self,List.count_eq_zero_of_not_mem clear.1]
    · rw [List.count_cons_of_ne eq]
      exact ih clear.2 ((List.mem_cons.mp member).resolve_left (Ne.symm eq))

def exchange (a b x : String) := if x = a then b else if x = b then a else x

theorem exchange_inverse (a b x : String) : exchange a b (exchange a b x) = x := by
  by_cases h : x = a
  · subst x
    by_cases k : a = b <;> simp [exchange,k,Ne.symm]
  · by_cases k : x = b <;> simp_all [exchange]

theorem exchange_perm {keys : List String} {a b : String} (clear : keys.Nodup)
    (source : a ∈ keys) (target : b ∈ keys) :
    (keys.map (exchange a b)).Perm keys := by
  have injective : ∀ x ∈ keys, ∀ y ∈ keys, exchange a b x = exchange a b y → x = y := by
    intro x _ y _ eq
    simpa only [exchange_inverse] using congrArg (exchange a b) eq
  have included : ∀ x ∈ keys, exchange a b x ∈ keys := by
    intro x h
    unfold exchange
    split
    · exact target
    · split
      · exact source
      · exact h
  apply List.perm_iff_count.mpr
  intro x
  by_cases h : x ∈ keys
  · rw [count_once clear h]
    apply count_once (map_distinct clear injective)
    exact List.mem_map.mpr ⟨_,included x h,exchange_inverse _ _ _⟩
  · rw [List.count_eq_zero_of_not_mem h]
    apply List.count_eq_zero_of_not_mem
    intro hx
    obtain ⟨y,hy,rfl⟩ := List.mem_map.mp hx
    exact h (included y hy)

def lead (seed : Nat) (keys : List String) := ((sampled seed keys)[0]?).getD ""
def promote (seed : Nat) (keys : List String) (wanted : String) :=
  keys.map (exchange (lead seed keys) wanted)

theorem lead_position (seed : Nat) {keys : List String} (lower : 5 ≤ keys.length) :
    (sampled seed keys)[0]? = some (lead seed keys) := by
  have pos : 0 < (sampled seed keys).length := by
    rw [sampled,(shuffle_perm _ _).length_eq]
    omega
  simp [lead,List.getElem?_eq_getElem pos]

theorem promote_perm (seed : Nat) {keys : List String} {wanted : String}
    (lower : 5 ≤ keys.length) (clear : keys.Nodup) (member : wanted ∈ keys) :
    (promote seed keys wanted).Perm keys :=
  exchange_perm clear ((shuffle_perm _ _).subset (List.mem_of_getElem? (lead_position seed lower))) member

theorem promote_first (seed : Nat) {keys : List String} (lower : 5 ≤ keys.length) (wanted : String) :
    (pool seed (promote seed keys wanted))[0]?.bind (·[0]?) = some wanted := by
  have column : 0 < width (promote seed keys wanted).length := by
    simpa only [promote,List.length_map] using (width_bounds lower).1
  rw [pool_at _ _ _ _ (by decide) column]
  simp only [Nat.zero_mul,Nat.zero_add,promote,sampled,shuffle_map,List.getElem?_map]
  rw [show (shuffle (advance 4 seed) keys)[0]? = _ from lead_position seed lower]
  simp [exchange]


private theorem rotated_row (rows : List α) (n offset actor : Nat) (size : rows.length = 5)
    (start : offset < 5) (seat : (rotate offset (List.range 5))[n]? = some actor) :
    (rotate offset rows)[n]? = rows[actor]? := by
  simp only [rotate,List.getElem?_append,List.length_drop,List.length_range,
    List.getElem?_drop,List.getElem?_take,size] at seat ⊢
  split at seat
  · rename_i h
    rw [List.getElem?_range (by omega),Option.some.injEq] at seat
    rw [if_pos h,seat]
  · rename_i h
    split at seat
    · rename_i small
      rw [List.getElem?_range (by omega),Option.some.injEq] at seat
      rw [if_neg h,if_pos small,seat]
    · contradiction

/-- Even with a nonzero lord, command n uses the actor's physical row,
    not row n and not another seat's equally valid admitted version. -/
theorem select_slot {seed : Nat} {keys chosen : List α} {picks : List Pick}
    (lower : 5 ≤ keys.length) (success : select seed keys picks = some chosen)
    {n : Nat} {p : Pick} (command : picks[n]? = some p) :
    chosen[n]? = (pool seed keys)[p.actor]?.bind (·[p.index]?) := by
  unfold select at success
  split at success
  · rename_i order
    have actor : (seatOrder seed)[n]? = some p.actor := by
      simp [← order,List.getElem?_map,command]
    have position : (picks.map Pick.index)[n]? = some p.index := by
      simp [List.getElem?_map,command]
    rw [choose_rows_at success n p.index position,
      rotated_row _ _ _ _ (pool_sizes seed lower).1 (role_layout seed).2.1 actor]
  · contradiction

theorem promote_at (seed : Nat) (keys : List String) (wanted : String) (s j : Nat) :
    (pool seed (promote seed keys wanted))[s]?.bind (·[j]?) =
      ((pool seed keys)[s]?.bind (·[j]?)).map (exchange (lead seed keys) wanted) := by
  rw [promote,pool_map,List.getElem?_map]
  cases (pool seed keys)[s]? <;> simp [List.getElem?_map]

/-! Admission is relative to a caller's admitted versions, not just to the
    full catalog. The historical names are checked against the Lean roster. -/

def catalog := Roster.identityBindings.map Prod.fst
def ruleIdentity (version : String) := (Roster.identityBindings.lookup version).getD ""

private theorem lookup_project {entries : List (String × String)}
    (distinct : (entries.map Prod.fst).Nodup) (item : String × String) (mem : item ∈ entries) :
    entries.lookup item.1 = some item.2 := by
  induction entries with
  | nil => contradiction
  | cons pair tail ih =>
    rw [List.map_cons,List.nodup_cons] at distinct
    rcases List.mem_cons.mp mem with eq | h
    · subst item
      exact List.lookup_cons_self
    · have ne : item.1 ≠ pair.1 := fun eq => distinct.1 (List.mem_map.mpr ⟨item,h,eq⟩)
      obtain ⟨k,v⟩ := pair
      have different : (item.1 == k) = false :=
        Bool.eq_false_iff.mpr (fun yes => ne (beq_iff_eq.mp yes))
      simp [List.lookup_cons,different,ih distinct.2 h]

set_option maxRecDepth 5000 in
set_option maxHeartbeats 2000000 in
theorem catalog_bound :
    catalog.Nodup ∧ (catalog.map ruleIdentity).Perm Roster.identityNames := by
  have distinct : catalog.Nodup := by decide
  have mapped : catalog.map ruleIdentity = Roster.identityBindings.map Prod.snd := by
    rw [catalog,List.map_map]
    apply List.map_inj_left.mpr
    intro item mem
    simp only [Function.comp_apply,ruleIdentity,lookup_project distinct item mem,Option.getD_some]
  refine ⟨distinct,?_⟩
  rw [mapped]
  decide

theorem rule_projection {keys : List String} (clear : keys.Nodup) (known : keys ⊆ catalog) :
    (keys.map ruleIdentity).Nodup ∧ keys.map ruleIdentity ⊆ Roster.identityNames := by
  have unique := catalog_bound.2.symm.nodup Roster.identity_unique
  constructor
  · exact map_distinct clear (fun _ ha _ hb => map_injective unique (known ha) (known hb))
  · intro name h
    obtain ⟨key,mem,rfl⟩ := List.mem_map.mp h
    exact catalog_bound.2.subset (List.mem_map.mpr ⟨key,known mem,rfl⟩)

structure Admitted (allowed keys : List String) : Prop where
  original : allowed.Nodup
  installed : ∀ key ∈ allowed, key ∈ catalog
  clear : keys.Nodup
  licensed : ∀ key ∈ keys, key ∈ allowed
  enough : 5 ≤ keys.length

instance (allowed keys : List String) : Decidable (Admitted allowed keys) :=
  decidable_of_iff (allowed.Nodup ∧ (∀ key ∈ allowed, key ∈ catalog) ∧
    keys.Nodup ∧ (∀ key ∈ keys, key ∈ allowed) ∧ 5 ≤ keys.length)
    ⟨fun ⟨a,b,c,d,e⟩ => ⟨a,b,c,d,e⟩,fun ⟨a,b,c,d,e⟩ => ⟨a,b,c,d,e⟩⟩

theorem Admitted.known {allowed keys : List String} (ok : Admitted allowed keys) :
    keys ⊆ catalog := fun _ h => ok.installed _ (ok.licensed _ h)

theorem Admitted.perm {allowed keys other : List String} (ok : Admitted allowed keys)
    (perm : other.Perm keys) : Admitted allowed other :=
  ⟨ok.original,ok.installed,perm.symm.nodup ok.clear,fun k h => ok.licensed k (perm.subset h),
    perm.length_eq.symm ▸ ok.enough⟩

/-- All candidate rows, considered together, respect the caller's subset.
    Projecting the version keys to replay identities never aliases a seat. -/
theorem admitted_pool (seed : Nat) {allowed keys : List String} (ok : Admitted allowed keys) :
    let candidates := (pool seed keys).flatten
    candidates.Nodup ∧ candidates ⊆ allowed ∧ (candidates.map ruleIdentity).Nodup ∧
    candidates.map ruleIdentity ⊆ Roster.identityNames := by
  have sub := pool_subset seed keys
  have clear := pool_unique seed ok.clear
  exact ⟨clear,fun _ h => ok.licensed _ (sub h),rule_projection clear (List.Subset.trans sub ok.known)⟩

theorem admitted_selection {seed : Nat} {allowed keys chosen : List String} {picks : List Pick}
    (ok : Admitted allowed keys) (success : select seed keys picks = some chosen) :
    chosen.length = 5 ∧ chosen.Nodup ∧ chosen ⊆ allowed ∧
    (chosen.map ruleIdentity).Nodup ∧ chosen.map ruleIdentity ⊆ Roster.identityNames := by
  obtain ⟨length,_,sub,perm⟩ := select_five seed keys picks ok.enough success
  have clear := List.Nodup.sublist sub (perm.symm.nodup (pool_unique seed ok.clear))
  have included := List.Subset.trans (List.Subset.trans sub.subset perm.subset) (pool_subset seed keys)
  exact ⟨length,clear,fun _ h => ok.licensed _ (included h),rule_projection clear (List.Subset.trans included ok.known)⟩

def opening (seed : Nat) (keys : List String) :=
  (roles seed, seatOrder seed, residual seed keys.length, deck seed keys.length)

theorem same_opening {keys other : List String} (seed : Nat) (same : other.Perm keys) :
    opening seed other = opening seed keys := by
  simp only [opening,same.length_eq]

theorem promoted_opening {allowed keys : List String} {wanted : String} (seed : Nat)
    (ok : Admitted allowed keys) (member : wanted ∈ keys) :
    let reordered := promote seed keys wanted
    reordered.Perm keys ∧ Admitted allowed reordered ∧ opening seed reordered = opening seed keys ∧
    (pool seed reordered)[0]?.bind (·[0]?) = some wanted := by
  have perm := promote_perm seed ok.enough ok.clear member
  exact ⟨perm,ok.perm perm,same_opening seed perm,promote_first seed ok.enough wanted⟩

private theorem indexOfLord {xs : List Nat} (lord : 0 ∈ xs) :
    xs[xs.idxOf 0]? = some 0 := by
  induction xs with
  | nil => contradiction
  | cons x xs ih =>
    by_cases h : x = 0
    · simp [h]
    · have ne := Ne.symm h
      have different : (x == 0) = false := Bool.eq_false_iff.mpr (fun yes => h (beq_iff_eq.mp yes))
      simp [List.idxOf_cons,different,ih ((List.mem_cons.mp lord).resolve_left ne)]

theorem first_lord (seed : Nat) : (roles seed)[first seed]? = some 0 :=
  indexOfLord ((role_layout seed).1.mem_iff.mpr (by simp))

theorem seat_order_at (seed i : Nat) (h : i < 5) :
    (seatOrder seed)[i]? = some ((first seed + i) % 5) := by
  have start := (role_layout seed).2.1
  simp only [seatOrder,rotate,List.getElem?_append,List.length_drop,List.length_range]
  split
  · rw [List.getElem?_drop,List.getElem?_range (by omega)]
    congr 1
    omega
  · rw [List.getElem?_take_of_lt (by omega),List.getElem?_range (by omega)]
    congr 1
    omega

theorem promoted_selection {seed : Nat} {keys chosen : List String} {picks : List Pick}
    {wanted : String} (lower : 5 ≤ keys.length)
    (success : select seed (promote seed keys wanted) picks = some chosen)
    {n : Nat} (command : picks[n]? = some ⟨0,0⟩) :
    chosen[n]? = some wanted := by
  have bound : 5 ≤ (promote seed keys wanted).length := by simpa [promote] using lower
  exact (select_slot bound success command).trans (promote_first _ lower _)

/-- Rule bundles follow catalog precedence independent of draft order. -/
def precedence (keys : List String) := catalog.filter keys.contains

theorem precedence_perm {keys other : List String} (same : other.Perm keys) :
    precedence other = precedence keys := by
  have stable : other.contains = keys.contains := by
    funext key
    simp [Bool.eq_iff_iff,same.mem_iff]
  rw [precedence,precedence,stable]

/-- Independently read and write the version of the rules and the ordered
    page list. An input must pass both directions of the codec. -/
def encodeId (edition : Nat) (keys : List String) : String :=
  (if edition = 2 then "identity-pool-4-5-" else if edition = 1 then "identity-pool-3-5-" else "identity-pool-2-5-") ++
    String.intercalate "." (keys.map fun key => (key.drop 5).dropRight 8)

def decodeId (id : String) : Option (Nat × List String) :=
  match id.splitOn "-" with
  | ["identity","pool",tag,"5",pages] =>
    let keys := (pages.splitOn ".").map fun page => "msgs-" ++ page ++ "-classic"
    if tag = "2" then some (0,keys) else if tag = "3" then some (1,keys) else if tag = "4" then some (2,keys) else none
  | _ => none

def Wire (id : String) (edition : Nat) (keys : List String) :=
  decodeId id = some (edition,keys) ∧ encodeId edition keys = id

instance (id : String) (edition : Nat) (keys : List String) : Decidable (Wire id edition keys) := by
  unfold Wire
  infer_instance

theorem wire_unique {id : String} {edition era : Nat} {keys other : List String}
    (a : Wire id edition keys) (b : Wire id era other) :
    edition = era ∧ keys = other :=
  Prod.mk.inj (Option.some.inj (a.1.symm.trans b.1))

structure Request where
  allowed : List String
  keys : List String
  seed : Nat
  edition : Nat
  id : String
  wanted : Option String
  picks : List Pick
  deriving Lean.FromJson

def Request.ordered (q : Request) :=
  match q.wanted with
  | none => q.keys
  | some key => promote q.seed q.keys key

def Target (q : Request) : Prop :=
  match q.wanted with
  | none => True
  | some key => key ∈ q.keys ∧ ∀ p ∈ q.picks, p.actor = 0 → p.index = 0

instance (q : Request) : Decidable (Target q) := by
  unfold Target
  cases q.wanted <;> infer_instance

def Authorized (q : Request) : Prop :=
  q.seed < 4294967296 ∧ q.edition ≤ 1 ∧ Admitted q.allowed q.keys ∧ Target q ∧
    Wire q.id q.edition q.ordered

instance (q : Request) : Decidable (Authorized q) := by
  unfold Authorized
  infer_instance

theorem authorized_order {q : Request} (ok : Authorized q) :
    q.ordered.Perm q.keys ∧ Admitted q.allowed q.ordered ∧
    opening q.seed q.ordered = opening q.seed q.keys ∧ precedence q.ordered = precedence q.keys := by
  have base := ok.2.2.1
  have perm : q.ordered.Perm q.keys := by
    have target := ok.2.2.2.1
    unfold Request.ordered
    unfold Target at target
    cases eq : q.wanted with
    | none => exact .refl _
    | some key =>
      rw [eq] at target
      exact promote_perm q.seed base.enough base.clear target.1
  exact ⟨perm,base.perm perm,same_opening _ perm,precedence_perm perm⟩

structure Report where
  id : String
  edition : Nat
  versions : List String
  bundleOrder : List String
  roles : List Nat
  first : Nat
  actors : List Nat
  count : Nat
  candidates : List (List String)
  projected : List (List String)
  rng : Nat
  initialOrder : List Nat
  chosen : List String
  generals : List String
  deriving Lean.ToJson, Lean.FromJson, DecidableEq

def observe (q : Request) (chosen : List String) : Report :=
  let keys := q.ordered
  let seed := q.seed
  let rows := pool seed keys
  ⟨encodeId q.edition keys,q.edition,keys,precedence keys,roles seed,first seed,seatOrder seed,
    width keys.length,rows,rows.map (List.map ruleIdentity),residual seed keys.length,
    deck seed keys.length,chosen,chosen.map ruleIdentity⟩

def run (q : Request) : Option Report :=
  if Authorized q then (select q.seed q.ordered q.picks).map (observe q)
  else none

theorem run_iff (q : Request) :
    (run q).isSome = true ↔ Authorized q ∧ q.picks.map Pick.actor = seatOrder q.seed ∧
      ∀ p ∈ q.picks, p.index < width q.keys.length := by
  by_cases h : Authorized q
  · obtain ⟨perm,bound,_⟩ := authorized_order h
    rw [run,if_pos h,Option.isSome_map',select_iff q.seed q.ordered q.picks bound.enough,perm.length_eq]
    simp only [h,true_and]
  · simp [run,h]

theorem run_sound {q : Request} {r : Report} (ok : run q = some r) :
    Authorized q ∧ r.id = q.id ∧ r.edition = q.edition ∧
    r.chosen.length = 5 ∧ r.chosen.Nodup ∧ r.chosen ⊆ q.allowed ∧
    r.generals = r.chosen.map ruleIdentity ∧ r.generals.Nodup ∧ r.generals ⊆ Roster.identityNames := by
  unfold run at ok
  split at ok
  · rename_i valid
    obtain ⟨chosen,success,rfl⟩ := Option.map_eq_some'.mp ok
    have adm := (authorized_order valid).2.1
    obtain ⟨len,clear,sub,uniq,subset⟩ := admitted_selection adm success
    exact ⟨valid,valid.2.2.2.2.2,rfl,len,clear,sub,rfl,uniq,subset⟩
  · contradiction

def check (q : Request) (actual : Report) := decide (run q = some actual)

theorem check_iff (q : Request) (actual : Report) :
    check q actual = true ↔ Authorized q ∧
      ∃ chosen, select q.seed q.ordered q.picks = some chosen ∧ observe q chosen = actual := by
  by_cases h : Authorized q <;> simp [check,run,h,Option.map_eq_some']

end OpenSha.IdentityPool
