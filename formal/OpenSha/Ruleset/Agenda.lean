import OpenSha.Ruleset.Language

namespace OpenSha.Ruleset

def Unique (b : Library) := (b.map Rule.id).Nodup

theorem pool_exact {b : Library} {n : Nat} {k : Key} :
    k ∈ pool b n ↔ k.owner < n ∧ ∃ r ∈ b, r.id = k.id := by
  cases k with
  | mk o i =>
    simp [pool,List.mem_flatMap,List.mem_map,and_left_comm,eq_comm]

theorem pool_unique {b : Library} (ok : Unique b) (n : Nat) : (pool b n).Nodup := by
  unfold pool List.Nodup
  rw [List.pairwise_flatMap]
  constructor
  · intro r _
    apply List.pairwise_map.mpr
    exact List.Pairwise.imp (fun ne eq => ne (congrArg Key.owner eq)) List.nodup_range
  · unfold Unique List.Nodup at ok
    apply (List.pairwise_map.mp ok).imp
    intro a b ne x mem y mem' eq
    obtain ⟨i,_,rfl⟩ := List.mem_map.mp mem
    obtain ⟨j,_,rfl⟩ := List.mem_map.mp mem'
    exact ne (congrArg Key.id eq)

theorem lookup_present {b : Library} {r : Rule} {k : Key}
    (ok : Unique b) (hr : r ∈ b) (key : r.id = k.id) : lookup b k = some r := by
  induction b with
  | nil => contradiction
  | cons x xs ih =>
    obtain ⟨notIn,rest⟩ := List.nodup_cons.mp ok
    rcases List.mem_cons.mp hr with rfl|inside
    · simp [lookup,key]
    · have other : x.id ≠ k.id := by
        intro h
        exact notIn (List.mem_map.mpr ⟨r,inside,key.trans h.symm⟩)
      simpa [lookup,other] using ih rest inside

theorem lookup_functional {a b : Library} (ok : Unique a) (perm : a.Perm b) :
    lookup a = lookup b := by
  funext k
  have ok' : Unique b := (perm.map Rule.id).nodup_iff.mp ok
  cases h : lookup a k with
  | none =>
    apply Eq.symm
    rw [lookup,List.find?_eq_none]
    intro r hr eq
    have m := perm.mem_iff.mpr hr
    exact (List.find?_eq_none.mp h) r m eq
  | some r =>
    have key : r.id = k.id := by
      have found := List.find?_some h
      exact beq_iff_eq.mp found
    exact (lookup_present ok' (perm.mem_iff.mp (List.mem_of_find?_eq_some h)) key).symm

theorem queue_exact {b : Library} {xs : List Key} {v : View} {e : Signal} {c : Bool} {k : Key} :
    k ∈ queue b xs v e c ↔ k ∈ xs ∧ enabled b v e c k = true := by
  unfold queue
  rw [(complete _ _ _ _).mem_iff,List.mem_filter]

theorem queue_unique {b : Library} {xs : List Key} {v : View} {e : Signal} {c : Bool}
    (ok : xs.Nodup) : (queue b xs v e c).Nodup :=
  once_per_window _ _ _ (ok.sublist List.filter_sublist)

theorem queue_permute {a b : Library} (ok : Unique a) (perm : a.Perm b)
    {xs ys : List Key} (slots : xs.Perm ys) (v : View) (e : Signal) (c : Bool) :
    queue a xs v e c = queue b ys v e c := by
  unfold queue priorities enabled
  rw [lookup_functional ok perm]
  exact registration_independent _ _ _ (slots.filter _)

theorem canonical {a b : Library} (ok : Unique a) (perm : a.Perm b) (v : View) (e : Signal) :
    let xs := pool a v.people.length
    let ys := pool b v.people.length
    queue a xs v e = queue b ys v e ∧ ruling a xs v e = ruling b ys v e := by
  dsimp only
  have keys : (pool a v.people.length).Perm (pool b v.people.length) := perm.flatMap_right _
  constructor
  · exact queue_permute ok perm keys v e false
  · unfold ruling
    rw [queue_permute ok perm keys,lookup_functional ok perm]

theorem winning_override {b : Library} {xs : List Key} {v : View} {e : Signal} {k : Key} {n : Edit}
    (won : ruling b xs v e = some (k,n)) :
    k ∈ xs ∧ enabled b v e true k = true ∧
    ∀ y ∈ xs, enabled b v e true y = true →
      (priorities b k).layer ≤ (priorities b y).layer ∧
      ((priorities b k).layer = (priorities b y).layer →
        (priorities b y).priority ≤ (priorities b k).priority) := by
  cases h : (queue b xs v e true).head? with
  | none => simp [ruling,h] at won
  | some x =>
    have eq : x = k := by
      cases z : lookup b x with
      | none => simp [ruling,h,z] at won
      | some r =>
        cases v : r.replace <;> simp [ruling,h,z,v] at won
        exact won.1
    subst x
    have present := queue_exact.mp (List.mem_of_mem_head? (by rw [h]; rfl))
    exact ⟨present.1,present.2,fun y mem yes =>
      higher_source_wins h y (List.mem_filter.mpr ⟨mem,yes⟩)⟩

theorem live_owner {v : View} {k : Key} (ok : eligible v k) :
    v.stopped = false ∧ ∃ p, v.people[k.owner]? = some p ∧ p.alive = true := by
  cases index : v.people[k.owner]? <;> simp [eligible,View.atSeat,index] at ok ⊢
  exact ok

theorem smaller_pool {b : Library} {xs : List Key} {v : View} {e : Signal} {k : Key}
    (offered : k ∈ queue b xs v e) : (xs.erase k).length < xs.length := by
  have mem := (queue_exact.mp offered).1
  rw [List.length_erase_of_mem mem]
  have := List.length_pos_of_mem mem
  omega

theorem no_reentry {xs : List Key} (unique : xs.Nodup) (k : Key)
    (b : Library) (v : View) (e : Signal) (c : Bool) :
    k ∉ queue b (xs.erase k) v e c := by
  intro mem
  exact unique.not_mem_erase (queue_exact.mp mem).1

end OpenSha.Ruleset
