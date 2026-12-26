import OpenSha.Ruleset.Arena

namespace OpenSha.Ruleset
variable {σ : Type}

theorem serial_eq {xs ys : List Key}
    {f : { k // k ∈ xs } → σ → Process σ}
    {g : { k // k ∈ ys } → σ → Process σ}
    (same : xs = ys)
    (each : ∀ k (m : k ∈ xs) (n : k ∈ ys), f ⟨k,m⟩ = g ⟨k,n⟩) (s : σ) :
    serial f xs.attach s = serial g ys.attach s := by
  subst ys
  have eq : f = g := funext fun k => each k.val k.property k.property
  rw [eq]

theorem handler_eq {a b : Library} (lookupEq : lookup a = lookup b)
    (h : Host σ) (e : Signal) (k : Key) (child : Signal → σ → Process σ) :
    handler h a e k child = handler h b e k child := by
  unfold handler enabled bodyOf
  rw [lookupEq]

/-- A permutation changes neither the input port nor ANY reachable
branch, even when queries and reactions are nested. -/
theorem dispatch_eq (h : Host σ) {a b : Library} (ok : Unique a) (perm : a.Perm b)
    (xs ys : List Key) (slots : xs.Perm ys) (e : Signal) (s : σ) :
    dispatch h a xs e s = dispatch h b ys e s := by
  conv => lhs; rw [dispatch]
  conv => rhs; rw [dispatch]
  have q := queue_permute ok perm slots (h.view s) e false
  congr 1
  · rw [q]
  funext u
  apply congrArg (fun p : Process σ => p.bind (fun t => .tick t (.closed e) fun _ => .done t))
  apply serial_eq q
  intro k m _
  rw [handler_eq (lookup_functional ok perm)]
  have nested : dispatch h a (xs.erase k) = dispatch h b (ys.erase k) :=
    funext fun _ => funext fun _ => dispatch_eq h ok perm _ _ (slots.erase k) _ _
  rw [nested]
termination_by xs.length
decreasing_by exact smaller_pool m

theorem program_canonical (h : Host σ) {a b : Library} (ok : Unique a) (perm : a.Perm b)
    (e : Signal) (s : σ) : start h a e s = start h b e s :=
  dispatch_eq h ok perm _ _ (perm.flatMap_right _) _ _

namespace Arena

theorem same_host {a b : Library} (ok : Unique a) (perm : a.Perm b) :
    host a = host b := by
  have eq : adjusted a = adjusted b := by
    funext s k i op
    cases op <;> try rfl
    simp only [adjusted]
    rw [Modifiers.query_canonical ok perm (show (pool a s.people.length).Perm (pool b s.people.length)
      from perm.flatMap_right _)]
  unfold host execute
  rw [eq]

theorem sandbox_canonical {a b : Library} (ok : Unique a) (perm : a.Perm b)
    (e : Signal) (s : Board) : start (host a) a e s = start (host b) b e s := by
  rw [same_host ok perm,program_canonical (host b) ok perm]

end Arena
end OpenSha.Ruleset
