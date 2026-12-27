import OpenSha.Attachments

/-! The camp is a single transferable entitlement. Collection moves
    only hand cards and must move the complete hand at that prefix. -/
namespace OpenSha.Camp

structure Token where
  owner : Nat
  holder : Nat
  deriving Lean.FromJson, DecidableEq

structure Receipt where
  owner : Nat
  holder : Nat
  kind : Nat
  start : Nat
  deriving Lean.FromJson

structure Context where
  n : Nat
  owner : Nat
  actor : Nat
  active : Nat
  starts : List Nat
  lost : List Nat
  loc : Array Nat
  moves : List Routing.Move

def hand (i : Nat) := 3 + 4*i
def exactHand (xs : Array Nat) (ms : List Routing.Move) (a b : Nat) :=
  let count := xs.count (hand a)
  count ≤ ms.length &&
    (ms.take count).all (fun m => m.src == hand a && m.dst == hand b) &&
    decide ((ms.take count).map Routing.Move.id).Nodup

theorem no_equipment {xs : Array Nat} {ms : List Routing.Move} {a b : Nat}
    (ok : exactHand xs ms a b) :
    let cards := ms.take (xs.count (hand a))
    cards.length = xs.count (hand a) ∧ (cards.map Routing.Move.id).Nodup ∧
      ∀ m ∈ cards, m.src = hand a ∧ m.dst = hand b := by
  simp only [exactHand,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true,beq_iff_eq] at ok
  exact ⟨by simp [List.length_take,Nat.min_eq_left ok.1.1],ok.2,ok.1.2⟩

def permitted (c : Context) (a : Option Token) (r : Receipt) :=
  r.owner == c.owner && r.owner < c.n && r.holder < c.n && r.start ≤ c.moves.length &&
    match r.kind with
    | 0 => a.isNone && r.owner == r.holder && c.starts.contains r.owner
    | 1 => a == some ⟨r.owner,r.owner⟩ && c.actor == r.owner && c.active == r.owner && r.holder != r.owner
    | 2 => a == some ⟨r.owner,r.holder⟩ && r.owner != r.holder &&
      (c.active == r.holder || c.starts.contains r.holder) &&
      (Attachments.run c.n c.loc (c.moves.take r.start)).any fun table =>
        exactHand table (c.moves.drop r.start) r.holder r.owner
    | 3 => a == some ⟨r.owner,r.holder⟩ && (c.lost.contains r.holder || c.lost.contains r.owner)
    | _ => false

def next (r : Receipt) : Option Token :=
  if r.kind < 2 then some ⟨r.owner,r.holder⟩ else none

def run (c : Context) : Option Token → Nat → List Receipt → Option (Option Token)
  | a,_,[] => some a
  | a,k,r::rs => if k ≤ r.start ∧ permitted c a r then run c (next r) r.start rs else none

theorem conserved {c : Context} {a b : Option Token} {k : Nat} (ok : run c a k [] = some b) :
    a = b := Option.some.inj ok

theorem owner_only {c : Context} {a : Option Token} {r : Receipt}
    (ok : permitted c a r) (give : r.kind = 1) :
    a = some ⟨c.owner,c.owner⟩ ∧ c.actor = c.owner ∧ r.holder ≠ c.owner := by
  simp [permitted,give] at ok
  obtain ⟨⟨⟨⟨owner,_⟩,_⟩,_⟩,⟨⟨⟨source,actor⟩,_⟩,other⟩⟩ := ok
  exact ⟨owner ▸ source,owner ▸ actor,owner ▸ other⟩

theorem claim {c : Context} {a : Option Token} {r : Receipt}
    (ok : permitted c a r) (take : r.kind = 2) :
    a = some ⟨r.owner,r.holder⟩ ∧ next r = none ∧ ∃ loc,
      Attachments.run c.n c.loc (c.moves.take r.start) = some loc ∧
      exactHand loc (c.moves.drop r.start) r.holder r.owner := by
  simp [permitted,take] at ok
  refine ⟨ok.2.1.1.1,by simp [next,take],?_⟩
  cases h : Attachments.run c.n c.loc (c.moves.take r.start) with
  | none => simp [h] at ok
  | some loc => exact ⟨loc,rfl,by simpa [h] using ok.2.2⟩

theorem no_double_claim {c : Context} {t u : Receipt} {a b : Option Token} {k : Nat} {rs : List Receipt}
    (x : t.kind = 2) (y : u.kind = 2) : run c a k (t::u::rs) ≠ some b := by
  intro h
  rw [run] at h
  split at h
  · simp [run,next,x,permitted,y] at h
  · contradiction

end OpenSha.Camp
