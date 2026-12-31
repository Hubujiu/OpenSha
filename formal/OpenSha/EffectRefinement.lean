import OpenSha.EffectStack
import OpenSha.EffectSettlement

/-! An accepted physical transition erases to the host's structural stack.
    The converse need not hold: the stack can deliver a valid address
    whose payment has become unaffordable. -/
namespace OpenSha.EffectRefinement

open EffectSettlement

def erase : Event → List (EffectStack.Edit Job)
  | .push jobs => [.push jobs]
  | .pop => [.pop]
  | .life .. => []

private theorem stable {a b : AtomicCommands.Board}
    (seats : a.life.size = b.life.size) (cards : a.zones.size = b.zones.size) :
    addressed a = addressed b := by
  funext j
  simp [addressed,seats,cards]

-- Even an expired job consumed by the live interpreter has real addresses.
-- No initial well-formedness assumption is needed for this direction.
private theorem popped {b : AtomicCommands.Board} {j : Job}
    (ok : accepted j (live b j) = true) : addressed b j = true := by
  by_cases seat : j.request.seat < b.life.size
  · by_cases card : j.request.card < b.zones.size
    · cases op : j.request.op <;> simp [addressed,op,seat,card]
    have missing : b.zones[j.request.card]? = none := Array.getElem?_eq_none (Nat.le_of_not_gt card)
    cases op : j.request.op <;> first
      | solve | simp [addressed,op,seat]
      | simp [live,AtomicCommands.authorize,accepted,op,seat,missing] at ok
  · have missing : b.life[j.request.seat]? = none := Array.getElem?_eq_none (Nat.le_of_not_gt seat)
    simp [live,AtomicCommands.authorize,accepted,missing] at ok

variable {s t : State} {events : List Event} {log : List Receipt}

private theorem step {e : Event} (ok : advance s e = some (t,log)) :
    addressed t.board = addressed s.board ∧
    EffectStack.run (addressed s.board) s.pending.reverse (erase e) =
      some ⟨t.pending.reverse, log.map Receipt.job⟩ := by
  cases e with
  | push jobs =>
    obtain ⟨allowed,eq⟩ := (push_iff ..).mp ok
    cases eq
    simp [erase,EffectStack.run,EffectStack.step,EffectStack.issued,List.all_eq_true.mpr allowed]
  | life seat value =>
    simp only [advance] at ok
    split at ok
    · cases Option.some.inj ok
      exact ⟨stable (by simp [update]) rfl,rfl⟩
    contradiction
  | pop =>
    rcases s with ⟨b,_|⟨j,rest⟩⟩
    · contradiction
    simp only [advance] at ok
    split at ok
    · rename_i kept
      cases Option.some.inj ok
      refine ⟨stable ?_ (AtomicCommands.preserves_count b _),?_⟩
      · change (AtomicCommands.apply b (live b j)).life.size = _
        cases live b j with
        | commit m => cases m <;> rfl
        | _ => rfl
      simp [erase,EffectStack.run,EffectStack.pop_top,popped kept]
    contradiction

theorem run_refines (ok : run s events = some (t,log)) :
    EffectStack.run (addressed s.board) s.pending.reverse (events.flatMap erase) =
      some ⟨t.pending.reverse, log.map Receipt.job⟩ := by
  induction events generalizing s log with
  | nil => cases Option.some.inj ok; rfl
  | cons e es ih =>
    simp [run,Option.bind_eq_some] at ok
    obtain ⟨u,first,one,_,last,rest,rfl,rfl⟩ := ok
    obtain ⟨same,left⟩ := step one
    have right := ih rest
    rw [same] at right
    simp [EffectStack.run_append,left,right]

theorem no_mint (ok : run s events = some (t,log)) (p : Job → Bool) :
    (log.map Receipt.job).countP p + t.pending.countP p ≤
      s.pending.countP p + ((events.flatMap erase).flatMap EffectStack.issued).countP p := by
  have bound := EffectStack.no_mint p (run_refines ok)
  rw [List.countP_append,Nat.add_comm] at bound
  simpa using bound

/-- For any class issued at most once, a receipt rules out both duplicate
    delivery and a stale pending copy, including when that receipt expired. -/
theorem once (ok : run s events = some (t,log)) (p : Job → Bool)
    (single : s.pending.countP p + ((events.flatMap erase).flatMap EffectStack.issued).countP p ≤ 1)
    (delivered : 0 < (log.map Receipt.job).countP p) :
    (log.map Receipt.job).countP p = 1 ∧ t.pending.countP p = 0 := by
  have bound := no_mint ok p
  omega

private theorem submitted (ok : submit s events = (true,t,log)) :
    (s.board.life.size ≤ 10 ∧ s.pending.all (addressed s.board) = true) ∧
    run s events = some (t,log) := by
  unfold submit at ok
  split at ok
  · refine ⟨by assumption,?_⟩
    cases h : run s events <;> simp [h] at ok ⊢
    exact ok
  simp at ok

theorem snapshot (ok : submit s events = (true,t,log)) :
    t.board.life.size ≤ 10 ∧ t.pending.all (addressed t.board) = true := by
  obtain ⟨⟨size,valid⟩,ran⟩ := submitted ok
  obtain ⟨seats,cards,_⟩ := certified (run_trace ran) size
  have saved := EffectStack.run_preserves (by simpa using valid) (run_refines ran)
  rw [seats,stable seats cards]
  exact ⟨size,by simpa using saved.1⟩

/-- Revalidating a suspended snapshot gives the uninterrupted result.
    A late denial still restores the original candidate boundary. -/
theorem resume (ok : submit s events = (true,t,log)) (later : List Event) :
    submit s (events ++ later) =
      let next := submit t later
      if next.1 then (true,next.2.1,log ++ next.2.2) else (false,s,[]) := by
  obtain ⟨valid,ran⟩ := submitted ok
  unfold submit
  rw [if_pos valid,if_pos (snapshot ok),run_append ran]
  cases run t later <;> rfl

theorem report (i : Input) (ok : (check i).accepted = true) :
    EffectStack.run (addressed i.board) i.pending.reverse (i.events.flatMap erase) =
      some ⟨(check i).pending.reverse,(check i).popped⟩ := by
  unfold check at *
  cases h : submit ⟨i.board,i.pending⟩ i.events with
  | mk yes out =>
    obtain ⟨u,log⟩ := out
    simp [h] at ok
    subst yes
    exact run_refines (submitted h).2

end OpenSha.EffectRefinement
