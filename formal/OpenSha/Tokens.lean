import Lean

/-! A private grant can span several rescue decisions. Receipts carry
only a seat number. Debits, transfers and redemptions are replayed in
order, with a fresh budget of one credit per point payment each step. -/
namespace OpenSha.Tokens
open Lean

structure Change where
  kind : Nat
  actor : Nat
  target : Nat
  deriving FromJson

structure Book where
  counts : List Nat
  pending : Option Nat
  credits : Nat
  deriving DecidableEq

structure Authority where
  provider : Option Nat
  enabled : Bool
  living : List Bool
  ended : List Bool

def allowed (a : Authority) (m : Change) :=
  let owner := a.provider == some m.actor
  let valid := a.living[m.target]? == some true
  match m.kind with
    | 0 => a.enabled && m.actor == m.target && valid
    | 3 => owner && m.actor != m.target
    | 5 => owner && m.actor != m.target &&
      (a.ended[m.actor]? == some true || a.ended[m.target]? == some true)
    | _ => a.enabled && owner && valid

def post (b : Book) (m : Change) : Option Book := do
  let x ← b.counts[m.actor]?
  let y ← b.counts[m.target]?
  match m.kind with
  | 0 => if 0 < x then some { b with counts := b.counts.set m.actor (x-1) } else none
  | 1 => if x = 0 ∧ m.actor = m.target then some { b with counts := b.counts.set m.actor 1 } else none
  | 2 => if 0 < b.credits ∧ b.pending = none ∧ m.actor ≠ m.target then
           some { b with pending := some m.target, credits := b.credits-1 } else none
  | 3 => if b.pending = some m.target then
           some { b with counts := b.counts.set m.target (y+1), pending := none } else none
  | 4 => if 0 < x ∧ m.actor ≠ m.target then
           some { b with counts := (b.counts.set m.actor (x-1)).set m.target (y+1) } else none
  | 5 => if b.pending = some m.target then some { b with pending := none } else none
  | _ => none

def run (a : Authority) : Book → List Change → Option Book
  | b, [] => some b
  | b, m::ms => if allowed a m then (post b m).bind (run a · ms) else none

theorem transfer {b c : Book} {i j : Nat} (h : post b ⟨4,i,j⟩ = some c) :
    i ≠ j ∧ ∃ x y, b.counts[i]? = some (x+1) ∧ b.counts[j]? = some y ∧
      c.counts[i]? = some x ∧ c.counts[j]? = some (y+1) := by
  cases a : b.counts[i]? with
  | none => simp [post,a] at h
  | some x =>
    cases d : b.counts[j]? with
    | none => simp [post,a,d] at h
    | some y =>
      simp [post,a,d] at h
      obtain ⟨⟨pos,ne⟩,rfl⟩ := h
      have hi := List.getElem?_eq_some_iff.mp a
      have hj := List.getElem?_eq_some_iff.mp d
      exact ⟨ne,x-1,y,by simp [Nat.sub_add_cancel pos],rfl,
        by simp [Ne.symm ne,hi.choose],by simp [hj.choose]⟩

theorem paid {b c : Book} {i j : Nat} (h : post b ⟨2,i,j⟩ = some c) :
    b.pending = none ∧ c.pending = some j ∧ b.credits = c.credits + 1 := by
  cases a : b.counts[i]? <;> cases d : b.counts[j]? <;> simp [post,a,d] at h
  obtain ⟨⟨pos,empty,_⟩,rfl⟩ := h
  exact ⟨empty,rfl,by dsimp; omega⟩

theorem redeem_once {b c : Book} {i j : Nat} (h : post b ⟨3,i,j⟩ = some c) :
    b.pending = some j ∧ c.pending = none ∧ ∀ k l, post c ⟨3,k,l⟩ = none := by
  cases a : b.counts[i]? <;> cases d : b.counts[j]? <;> simp [post,a,d] at h
  obtain ⟨owed,rfl⟩ := h
  refine ⟨owed,rfl,fun k l => ?_⟩
  simp only [post,reduceCtorEq,if_false]
  simp [Option.bind_eq_bind,Option.bind]
  split <;> simp_all only <;> split <;> rfl

theorem restock {b c : Book} {i j : Nat} (h : post b ⟨1,i,j⟩ = some c) :
    b.counts[i]? = some 0 ∧ c.counts[i]? = some 1 ∧ i = j := by
  cases a : b.counts[i]? <;> cases d : b.counts[j]? <;> simp [post,a,d] at h
  obtain ⟨⟨rfl,rfl⟩,rfl⟩ := h
  exact ⟨rfl,List.getElem?_set_self (List.getElem?_eq_some_iff.mp a).choose,rfl⟩

end OpenSha.Tokens
