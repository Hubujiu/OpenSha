import OpenSha.Actions
import OpenSha.Budget

namespace OpenSha.Kernel

/-- Check either an unfinished save or a complete game. Uses the same
executable opening check and transition relation as validate. -/
def verifyPrefix (s : Frame) (es : List Entry) : Option Frame :=
  if opening s then replay s es else none

theorem verifyPrefix_iff {s t : Frame} {es : List Entry} :
    verifyPrefix s es = some t ↔ opening s = true ∧ replay s es = some t := by
  unfold verifyPrefix
  cases opening s <;> simp

theorem death_cannot_be_undone {s t : Frame} {es : List Entry}
    (ok : replay s es = some t) {i : Nat} {p : Person}
    (atSeat : s.people[i]? = some p) (dead : p.life = 2) :
    ∃ q : Person, t.people[i]? = some q ∧ q.life = 2 := by
  induction es generalizing s p with
  | nil =>
    simp [replay] at ok
    exact ⟨p,by rw [← ok]; exact atSeat,dead⟩
  | cons e es ih =>
    rw [replay] at ok
    split at ok
    · rename_i yes
      have step := (accepts_iff _ _).mp yes
      have size := congrArg List.length step.roles
      simp only [Frame.roles,List.length_map] at size
      obtain ⟨b,hp⟩ := List.getElem?_eq_some_iff.mp atSeat
      have b' : i < e.next.people.length := by omega
      have pair : (p,e.next.people[i]) ∈ s.people.zip e.next.people := by
        refine List.mem_iff_getElem.mpr ⟨i,by rw [List.length_zip]; omega,?_⟩
        rw [List.getElem_zip,hp]
      exact ih ok (List.getElem?_eq_getElem b') (no_revival (step.ledger _ pair) dead)
    · contradiction

structure Guarantees (s t : Frame) (es : List Entry) : Prop where
  history : History s t es.length
  stamp : t.revision = es.length
  conserved : ∀ id < 162, t.cards.count id = 1
  progress : (t.result = 0 ∧ authorizes t (fallback t) = true) ∨
    (t.result ≠ 0 ∧ ∀ actions, List.foldl commit t actions = t)
  uses :
    let a := currentTurn s es ([],0)
    a.1.count 0 ≤ 1 ∧ a.2 ≤ 1 ∧ (2 ∉ a.1 → t.usage.attacks ≤ 1)
  rollback : ∀ e, ¬Transition t e → commit t e = t
  closed : ∀ more, (List.foldl commit t more).Safe

theorem verified {s t : Frame} {es : List Entry} (ok : verifyPrefix s es = some t) :
    Guarantees s t es := by
  obtain ⟨init,path⟩ := verifyPrefix_iff.mp ok
  have base := (opening_iff s).mp init
  have hist := replay_safe base.1 path
  exact ⟨hist,by rw [hist.revision,base.2.1,Nat.zero_add],
    Cards.exactly_once hist.safe.deck,history_progress base.1 path,turn_budget init path,
    reject_preserves t,all_proposals_safe t hist.safe⟩

/-- Main safety theorem. Every cut of every accepted finite trace has
a safe, reachable intermediate frame. The suffix cannot resurrect any
dead seat or exchange an already selected general. -/
theorem game_safety {s t : Frame} {es : List Entry} (ok : verifyPrefix s es = some t) :
    ∀ xs ys : List Entry, es = xs ++ ys →
      ∃ m, verifyPrefix s xs = some m ∧ Guarantees s m xs ∧ replay m ys = some t ∧
       (m.prompt ≠ 1 → t.generals = m.generals) ∧
       (∀ (i : Nat) (p : Person), m.people[i]? = some p → p.life = 2 →
         ∃ q : Person, t.people[i]? = some q ∧ q.life = 2) := by
  obtain ⟨init,path⟩ := verifyPrefix_iff.mp ok
  intro xs ys splitAt
  obtain ⟨m,left,_,right⟩ := prefix_safe ((opening_iff s).mp init).1 (splitAt ▸ path :
    replay s (xs ++ ys) = some t)
  have pre := verifyPrefix_iff.mpr ⟨init,left⟩
  exact ⟨m,pre,verified pre,right,fun play => (generals_fixed play right).2,
    fun _ _ seat dead => death_cannot_be_undone right seat dead⟩

theorem validated_prefix {s t : Frame} {es : List Entry} (ok : validate s es = some t) :
    verifyPrefix s es = some t := by
  have h := (validate_iff _ _ _).mp ok
  exact verifyPrefix_iff.mpr ⟨h.1,h.2.1⟩

end OpenSha.Kernel
