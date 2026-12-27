import OpenSha.Run

namespace OpenSha.Kernel
open Closing

theorem keji_prompt {s : Frame} (h : s.Safe) (k : s.keji = true) :
    s.prompt = 2 ∧ s.canSkip = true ∧ 0 < s.owed := by
  obtain ⟨q,_,_,_,can,n,_,_,_⟩ := h.context.2.2.2.2.2.2.2.2 k
  exact ⟨q,can,n⟩

theorem discard_count {s : Frame} (h : s.Safe) (d : s.prompt = 4) :
    s.keji = false ∧ 0 < s.count ∧ s.count = s.owed := by
  have b := Checks.discard_forced h.prompt (by omega)
  have other : s.keji = false := by
    apply Bool.eq_false_iff.mpr
    intro k
    have := (keji_prompt h k).1
    omega
  rw [Frame.owed,Rules.discard_formula]
  exact ⟨other,by omega,by omega⟩

abbrev remaining := weight

def ClosingAt (turn : Nat) (s : Frame) :=
  s.turn = turn ∧ (s.keji = true ∨ s.prompt = 4 ∨ (pause s = true ∧ 0 < remaining s))

theorem remaining_positive {s : Frame} {turn : Nat} (h : s.Safe) (pending : ClosingAt turn s) :
    0 < remaining s := by
  rcases pending.2 with k|d|p
  · simp [remaining,weight,k]
  · obtain ⟨k,n,_⟩ := discard_count h d
    simp [remaining,weight,k,d,cost]
    split <;> omega
  · exact p.2

theorem forced {s t : Frame} {n : Nat} {hand : List Nat}
    (ok : t.Safe) (req : Force s t n hand) :
    ClosingAt s.turn t ∧ remaining t = cost s n := by
  obtain ⟨same,d,_,_,_,_,amount,hero⟩ := req
  exact ⟨⟨same,.inr (.inl d)⟩,by simp [remaining,weight,(discard_count ok d).1,d,amount,cost,hero]⟩

def closingBudget (s : Frame) :=
  cost s s.owed + (if s.canSkip = true ∧ 0 < s.owed then 1 else 0)

theorem end_starts_closing {s : Frame} {e : Entry} (accepted : accepts s e)
    (ended : e.action.kind = 4) :
    Past s.turn e.next ∨ (ClosingAt s.turn e.next ∧ remaining e.next = closingBudget s) := by
  have step := (accepts_iff _ _).mp accepted
  have req := step.closing
  rw [Required,if_pos ended,route_formula] at req
  by_cases empty : s.owed = 0
  · exact .inl (by simpa [empty] using req)
  right
  by_cases can : s.canSkip = true
  · have ask : Ask s e.next := by simpa [empty,can] using req
    obtain ⟨turn,k,hand,hp,_,_,hero⟩ := ask
    refine ⟨⟨turn,.inl k⟩,?_⟩
    have count : e.next.owed = s.owed := by simp only [Frame.owed,hand,hp]
    simp [remaining,weight,cost,hero,k,count,closingBudget,can,Nat.pos_of_ne_zero empty]
  · have force : Force s e.next s.owed s.activeHand := by simpa [empty,can] using req
    simpa [closingBudget,can] using forced step.valid force

theorem closing_decreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : ClosingAt turn s) (accepted : accepts s e) :
    Past turn e.next ∨ (ClosingAt turn e.next ∧ remaining e.next < remaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have ctrl := step.action.control
  unfold Checks.CommandOK at ctrl
  obtain ⟨rfl,wait⟩ := pending
  have req := step.closing
  by_cases k : s.keji
  · have prompt := (keji_prompt ok k).1
    rw [Required,if_neg (by omega),if_pos k] at req
    split at req
    · exact .inl req
    · obtain ⟨active,amount⟩ := forced step.valid req
      exact .inr ⟨active,by rw [amount]; simp [remaining,weight,k]⟩
  · rcases wait.resolve_left k with d|⟨paused,_⟩
    · have pos := (discard_count ok d).2.1
      rw [Required,if_neg (by omega),if_neg k,if_pos d] at req
      split at req
      · simp only [opens,marked,Bool.and_eq_true,decide_eq_true_iff,beq_iff_eq] at req
        obtain ⟨h,pos,dec⟩ := req
        have on := h.1.1.1.1.1.1.1.1.1.1.2
        have same := h.1.1.1.1.1.1.1.1.1.1.1.1.2
        exact .inr ⟨⟨same,.inr (.inr ⟨by simp [pause,on],pos⟩)⟩,dec⟩
      · split at req
        · exact .inl req
        · obtain ⟨active,amount⟩ := forced step.valid req
          refine .inr ⟨active,?_⟩
          rw [amount]
          simp [remaining,weight,k,d,cost]
          split <;> omega
    · have prompt : s.prompt = 2 ∨ s.prompt = 5 := by
        simp only [pause,offer,counter,Bool.or_eq_true,Bool.and_eq_true,beq_iff_eq] at paused
        rcases paused with h|h <;> omega
      rw [Required,if_neg (by omega),if_neg k,if_neg (by omega),if_pos paused] at req
      by_cases past : Past s.turn e.next
      · exact .inl past
      simp only [resumes,if_neg past,Bool.and_eq_true,decide_eq_true_iff,beq_iff_eq,
        Bool.or_eq_true] at req
      obtain ⟨_,⟨⟨⟨⟨⟨same,_⟩,_⟩,_⟩,pos,dec⟩,next⟩⟩ := req
      rcases next with ⟨on,_⟩|⟨⟨⟨d,_⟩,_⟩,_⟩
      · exact .inr ⟨⟨same,.inr (.inr ⟨by simp [pause,on],pos⟩)⟩,dec⟩
      · exact .inr ⟨⟨same,.inr (.inl d)⟩,dec⟩

theorem past_stays_past {s t : Frame} {turn : Nat} {xs : List Entry}
    (ok : s.Safe) (past : Past turn s) (path : replay s xs = some t) : Past turn t := by
  have next := (replay_safe ok path).forward
  unfold Past at *
  omega

theorem closing_countdown {s t : Frame} {turn : Nat} {xs : List Entry}
    (ok : s.Safe) (wait : ClosingAt turn s) (path : replay s xs = some t) :
    Past turn t ∨ (ClosingAt turn t ∧ xs.length + remaining t ≤ remaining s) := by
  induction xs generalizing s with
  | nil =>
    simp [replay] at path
    subst t
    exact .inr ⟨wait,by simp⟩
  | cons e xs ih =>
    rw [replay] at path
    split at path
    · rename_i yes
      have valid := ((accepts_iff _ _).mp yes).valid
      rcases closing_decreases ok wait yes with past|⟨middle,decrease⟩
      · exact .inl (past_stays_past valid past path)
      rcases ih valid middle path with past|⟨last,bound⟩
      · exact .inl past
      · exact .inr ⟨last,by rw [List.length_cons]; omega⟩
    · contradiction

/-- No strategy assumption. Once an end-play command is accepted, no
subsequent decision of this turn can be a play prompt. The ordinary budget gains one optional 克己 choice. Only Han Hao and
Shi Huan reserve extra steps per discard for 慎断 and its counter window. -/
theorem end_play_bound {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (ended : e.action.kind = 4) (path : replay e.next xs = some t) :
    (t.turn = s.turn → t.prompt ≠ 3) ∧
    (closingBudget s ≤ xs.length → Past s.turn t) ∧
    (¬ Past s.turn t → ClosingAt s.turn t ∧ xs.length + remaining t ≤ closingBudget s) := by
  have active := ((accepts_iff _ _).mp ok).valid
  have valid := (replay_safe active path).safe
  have finishes : Past s.turn t ∨
      (ClosingAt s.turn t ∧ xs.length + remaining t ≤ closingBudget s) := by
    rcases end_starts_closing ok ended with past|⟨middle,amount⟩
    · exact .inl (past_stays_past active past path)
    · rw [← amount]
      exact closing_countdown active middle path
  rcases finishes with past|⟨pending,bound⟩
  · refine ⟨?_,fun _ => past,fun h => (h past).elim⟩
    have screen := valid.prompt
    unfold Frame.PromptOK Checks.BoundaryOK at screen
    unfold Past at past
    omega
  · have pos := remaining_positive valid pending
    refine ⟨?_,by omega,fun _ => ⟨pending,bound⟩⟩
    rcases pending.2 with k|d|⟨paused,_⟩
    · have prompt := (keji_prompt valid k).1
      omega
    · omega
    · simp only [pause,offer,counter,Bool.or_eq_true,Bool.and_eq_true,beq_iff_eq] at paused
      rcases paused with h|h <;> omega

theorem attack_persists {s t : Frame} {xs : List Entry} (used : "usedAttack" ∈ s.flags)
    (same : s.turn = t.turn) (path : replay s xs = some t) : "usedAttack" ∈ t.flags := by
  induction xs generalizing s with
  | nil => simp [replay] at path; subst t; exact used
  | cons e xs ih =>
    rw [replay] at path
    split at path
    · rename_i yes
      have step := (accepts_iff _ _).mp yes
      have later := (replay_safe step.valid path).forward
      have clock := step.clock
      unfold Checks.AdvanceOK at clock
      exact ih (step.remembers (by omega) (.inl used)) (by omega) path
    · contradiction

theorem slash_blocks_keji {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (play : e.action.kind = 2)
    (slash : Targeting.tag (Intent.effective e.action) = 1)
    (same : s.turn = t.turn) (path : replay e.next xs = some t) : t.keji = false := by
  have step := (accepts_iff _ _).mp ok
  have later := replay_safe step.valid path
  have clock := step.clock
  have forward := later.forward
  unfold Checks.AdvanceOK at clock
  have used := step.remembers (by omega) (.inr ⟨play,slash⟩)
  have recorded := attack_persists used (by omega) path
  apply Bool.eq_false_iff.mpr
  intro k
  have can := (keji_prompt later.safe k).2.1
  simp [Frame.canSkip,recorded] at can

end OpenSha.Kernel
