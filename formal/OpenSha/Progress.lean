import OpenSha.Kernel

namespace OpenSha.Kernel
open Checks

/-- No game strategy is assumed here. These are the fallback commands:
first draft/choice, end play, discard the first eligible hand card, or pass. -/
def fallback (s : Frame) : Command :=
  let k := if s.prompt = 3 then 4 else if s.prompt = 4 then 5 else if s.prompt = 5 then 7 else 0
  ⟨s.revision,s.actor,k,0,if s.prompt = 4 then s.choices.take 1 else [],[],""⟩

theorem prompt_options {s : Frame} (ok : s.Safe) (playing : s.result = 0) :
    ((s.prompt = 1 ∨ s.prompt = 2) ∧ 0 < s.count) ∨
    s.prompt = 3 ∨ (s.prompt = 4 ∧ 0 < s.activeHand.length) ∨ s.prompt = 5 := by
  have h := ok.prompt
  unfold Frame.PromptOK BoundaryOK at h
  omega

theorem can_finish_discard {s : Frame} (ok : s.Safe) (d : s.prompt = 4) :
    0 < s.count ∧ s.count ≤ s.choices.length := by
  have h := discard_forced ok.prompt (by omega)
  unfold Frame.discardAllowance at h
  omega

/-- Constructive progress at every valid decision boundary. This says that
the command gate is nonempty. It does not assume a winning strategy. -/
theorem progress {s : Frame} (ok : s.Safe) (playing : s.result = 0) :
    authorizes s (fallback s) = true := by
  rcases prompt_options ok playing with ⟨a|b,n⟩ | c | ⟨d,n⟩ | e
  · simp [-Test.correct, authorizes, Intent.check, fallback, a, playing, command_iff, CommandOK, charge, n]
  · simp [-Test.correct, authorizes, Intent.check, fallback, b, playing, command_iff, CommandOK, charge, n]
  · simp [-Test.correct, authorizes, Intent.check, fallback, c, playing, command_iff, CommandOK, charge]
  · cases h : s.choices with
    | nil =>
      have amount := can_finish_discard ok d
      rw [h,List.length_nil] at amount
      omega
    | cons id rest =>
      simp [-Test.correct, authorizes, Intent.check, fallback, d, playing, command_iff, CommandOK, charge, possessions, h]
  · simp [-Test.correct, authorizes, Intent.check, fallback, e, playing, command_iff, CommandOK, charge]

theorem no_terminal_command {s : Frame} (ended : s.result ≠ 0) (c : Command) :
    authorizes s c = false := by
  apply Bool.eq_false_iff.mpr
  exact fun h => ended (right_seat h).2.2

theorem gate_nonempty_iff {s : Frame} (ok : s.Safe) :
    (∃ c, authorizes s c = true) ↔ s.result = 0 := by
  constructor
  · rintro ⟨_,h⟩; exact (right_seat h).2.2
  · intro h; exact ⟨fallback s, progress ok h⟩

/-- Clock monotonicity includes all accepted prefixes, even if responses
insert other command windows before the turn can resume. -/
theorem no_replay_of_consumed_stamp {s : Frame} {e : Entry}
    (accepted : accepts s e = true) : authorizes e.next e.action = false := by
  have step := (accepts_iff _ _).mp accepted
  have old := (right_seat ((authorizes_iff _ _).mpr step.action)).2.1
  have clock := step.clock.1
  apply Bool.eq_false_iff.mpr
  intro again
  have fresh := (right_seat again).2.1
  omega

theorem deck_unchanged {s t : Frame} {es : List Entry} (h : s.Safe)
    (accepted : replay s es = some t) : t.cards.Perm s.cards :=
  (replay_safe h accepted).safe.deck.trans h.deck.symm

theorem history_progress {s t : Frame} {es : List Entry} (h : s.Safe)
    (accepted : replay s es = some t) :
    (t.result = 0 ∧ authorizes t (fallback t) = true) ∨
    (t.result ≠ 0 ∧ ∀ actions, List.foldl commit t actions = t) := by
  by_cases done : t.result = 0
  · exact .inl ⟨done,progress (replay_safe h accepted).safe done⟩
  · exact .inr ⟨done,terminal_forever t done⟩

end OpenSha.Kernel
