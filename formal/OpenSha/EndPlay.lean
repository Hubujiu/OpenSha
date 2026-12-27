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

/-- A pending optional 克己 decision counts as one extra step. -/
def legacyRemaining (s : Frame) := if s.keji then s.owed + 1 else if stage s then left s else s.count
def LegacyAt (turn : Nat) (s : Frame) :=
  s.turn = turn ∧ (s.keji = true ∨ s.prompt = 4 ∨ stage s = true)

theorem stage_facts {s : Frame} (h : stage s = true) :
    s.prompt = 2 ∧ s.keji = false := by
  simp only [stage,Bool.and_eq_true,beq_iff_eq,Bool.not_eq_true'] at h
  exact h.1.1

theorem stage_left {s : Frame} (h : stage s = true) : legacyRemaining s = left s := by
  simp [legacyRemaining,(stage_facts h).2,h]

theorem discard_left {s : Frame} (ok : s.Safe) (d : s.prompt = 4) : legacyRemaining s = s.count := by
  simp [legacyRemaining,(discard_count ok d).1,stage,d]

theorem legacyRemaining_positive {s : Frame} {turn : Nat} (h : s.Safe) (pending : LegacyAt turn s) :
    0 < legacyRemaining s := by
  rcases pending.2 with k|d|w
  · simp [legacyRemaining,k]
  · rw [discard_left h d]
    exact (discard_count h d).2.1
  · rw [stage_left w]
    unfold left
    split <;> omega

theorem forced {s t : Frame} {n : Nat} {hand : List Nat}
    (ok : t.Safe) (req : Force s t n hand) :
    LegacyAt s.turn t ∧ legacyRemaining t = n := by
  obtain ⟨same,d,_,_,_,_,amount⟩ := req
  exact ⟨⟨same,.inr (.inl d)⟩,by rw [discard_left ok d,amount]⟩

/-- Upper bound on accepted decisions *after* end-play, before the turn
advances or the end phase is reached. 率言 reserves two choices and at most one additional discard. -/
def legacyBudget (s : Frame) :=
  if ready s then s.owed + 3 else s.owed + (if s.canSkip = true ∧ 0 < s.owed then 1 else 0)

theorem legacyEndStarts {s : Frame} {e : Entry} (accepted : accepts s e)
    (ended : e.action.kind = 4) (req : LegacyRequired s e.next e.action) :
    Past s.turn e.next ∨ (LegacyAt s.turn e.next ∧ legacyRemaining e.next = legacyBudget s) := by
  have step := (accepts_iff _ _).mp accepted
  rw [LegacyRequired,if_pos ended] at req
  by_cases h : ready s = true
  · rw [if_pos h] at req
    obtain ⟨_,w,turn,hleft⟩ := req
    exact .inr ⟨⟨turn,.inr (.inr w)⟩,by rw [stage_left w,hleft,legacyBudget,if_pos h]⟩
  rw [if_neg h,route_formula] at req
  by_cases empty : s.owed = 0
  · exact .inl (by simpa [empty] using req)
  right
  by_cases can : s.canSkip = true
  · have ask : Ask s e.next := by simpa [empty,can] using req
    obtain ⟨turn,k,hand,hp,_⟩ := ask
    refine ⟨⟨turn,.inl k⟩,?_⟩
    have count : e.next.owed = s.owed := by simp only [Frame.owed,hand,hp]
    simp [legacyRemaining,k,count,legacyBudget,h,can,Nat.pos_of_ne_zero empty]
  · have force : Force s e.next s.owed s.activeHand := by simpa [empty,can] using req
    simpa [legacyBudget,h,can] using forced step.valid force

theorem legacyDecreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : LegacyAt turn s) (accepted : accepts s e) (req : LegacyRequired s e.next e.action) :
    Past turn e.next ∨ (LegacyAt turn e.next ∧ legacyRemaining e.next < legacyRemaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have ctrl := step.action.control
  unfold Checks.CommandOK at ctrl
  obtain ⟨rfl,wait⟩ := pending
  by_cases k : s.keji
  · have prompt := (keji_prompt ok k).1
    rw [LegacyRequired,if_neg (by omega),if_pos k] at req
    split at req
    · exact .inl req
    · obtain ⟨active,amount⟩ := forced step.valid req
      exact .inr ⟨active,by rw [amount,legacyRemaining,if_pos k]; omega⟩
  · rcases Or.symm (wait.resolve_left k) with w|d
    ·
      have q := (stage_facts w).1
      rw [LegacyRequired,if_neg (by omega),if_neg k,if_neg (by omega),if_pos w] at req
      rw [stage_left w]
      rcases req.2 with past|⟨same,⟨wt,lt⟩|⟨d,lt⟩⟩
      · exact .inl past
      · exact .inr ⟨⟨same,.inr (.inr wt)⟩,by rw [stage_left wt]; exact lt⟩
      · exact .inr ⟨⟨same,.inr (.inl d)⟩,by rw [discard_left step.valid d]; exact lt⟩
    have pos := (discard_count ok d).2.1
    rw [LegacyRequired,if_neg (by omega),if_neg k,if_pos d] at req
    split at req
    · exact .inl req
    · obtain ⟨active,amount⟩ := forced step.valid req
      refine .inr ⟨active,?_⟩
      rw [amount,discard_left ok d]
      omega

-- Weighted finite supply: the exact old measure is retained with no
-- token. A sole real opening spends a compulsory discard, and answering
-- it consumes the token rather than resetting the countdown.
def weighted (available : Bool) (n : Nat) := if available then 2*n+4 else n

def remaining (s : Frame) := if qStage s then 5 else weighted s.qing.eligible (legacyRemaining s) + jToken s
def closingBudget (s : Frame) := weighted s.qing.eligible (legacyBudget s) + jToken s
def ClosingAt (turn : Nat) (s : Frame) := LegacyAt turn s ∨ (s.turn = turn ∧ qStage s ∧ s.prompt = 2)

theorem weighted_strict (b : Bool) {m n : Nat} (h : m < n) : weighted b m < weighted b n := by
  cases b <;> simp [weighted] <;> omega

theorem old_exact (s : Frame) (h : s.qing.eligible = false) (k : ¬ qStage s) (self : jToken s = 0) :
    remaining s = legacyRemaining s ∧ closingBudget s = legacyBudget s := by
  simp [remaining,closingBudget,k,h,weighted,self]

theorem remaining_positive {s : Frame} {turn : Nat} (h : s.Safe) (pending : ClosingAt turn s) :
    0 < remaining s := by
  by_cases q : qStage s
  · simp [remaining,q]
  have legacy := pending.resolve_right (by simp [q])
  have pos := legacyRemaining_positive h legacy
  unfold remaining weighted
  simp only [if_neg q]
  split <;> omega

theorem end_starts_closing {s : Frame} {e : Entry} (accepted : accepts s e)
    (ended : e.action.kind = 4) :
    Past s.turn e.next ∨ (ClosingAt s.turn e.next ∧ remaining e.next = closingBudget s) := by
  have req := ((accepts_iff _ _).mp accepted).closing.2.2.2.2.2
  by_cases a : qStage s
  · rw [if_pos a] at req
    have kind := req.2.2.2.1
    omega
  by_cases b : qStage e.next
  · rw [if_neg a,if_pos b] at req
    have kind := req.2.1
    omega
  rw [if_neg a,if_neg b] at req
  by_cases j : jRetry s e.action
  · have kind := j.2.1
    omega
  rw [if_neg j] at req
  rcases legacyEndStarts accepted ended req.1 with past|⟨pending,amount⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inl ended) past
  have self := req.2.2.2 (.inl ended) past
  exact .inr ⟨.inl pending,by simp [remaining,closingBudget,b,same,amount,self]⟩

theorem closing_decreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : ClosingAt turn s) (accepted : accepts s e) :
    Past turn e.next ∨ (ClosingAt turn e.next ∧ remaining e.next < remaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have co := step.closing.2.2.2.2.1
  have req := step.closing.2.2.2.2.2
  have same : s.turn = turn := pending.elim (fun h => h.1) (fun h => h.1)
  subst turn
  by_cases a : qStage s
  · rw [if_pos a] at req
    have b : ¬ qStage e.next := by unfold qStage; rw [req.2.2.2.2.1]; omega
    have rest := req.2.2.2.2.2
    split at rest
    · obtain ⟨same,_,_,_,prompt,used,count,_⟩ := rest
      refine .inr ⟨.inl ⟨same,.inr (.inl prompt)⟩,?_⟩
      rw [remaining,if_neg b,remaining,if_pos a,discard_left step.valid prompt,weighted,if_neg (by simp [used]),(co (.inl a)).2]
      split at count <;> omega
    · exact .inl rest.2
  have legacy := pending.resolve_right (by simp [a])
  by_cases b : qStage e.next
  · rw [if_neg a,if_pos b] at req
    obtain ⟨prompt,_,count,_,token,same,_,_,_,_,after,_,_⟩ := req
    refine .inr ⟨.inr ⟨same,b,after⟩,?_⟩
    rw [remaining,if_pos b,remaining,if_neg a,discard_left ok prompt,weighted,if_pos token,count,(co (.inr b)).1]
    decide
  rw [if_neg a,if_neg b] at req
  by_cases j : jRetry s e.action
  · rw [if_pos j] at req
    obtain ⟨q0,q1,token,spent,_,forceReq,_,_,_,_⟩ := req
    obtain ⟨active,amount⟩ := forced step.valid forceReq
    refine .inr ⟨.inl active,?_⟩
    simp [remaining,a,b,q0,q1,weighted,token,spent,amount,discard_left ok j.1]
  rw [if_neg j] at req
  rcases legacyDecreases ok legacy accepted req.1 with past|⟨last,dec⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inr legacy.2) past
  have self := req.2.2.2 (.inr legacy.2) past
  exact .inr ⟨.inl last,by simpa [remaining,a,b,same,self] using Nat.add_lt_add_right (weighted_strict s.qing.eligible dec) (jToken s)⟩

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
subsequent decision of this turn can be a play prompt. At most the excess
number of hand cards plus one optional 克己 choice or the bounded 率言 window can be required. -/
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
    rcases pending with legacy|q
    · rcases legacy.2 with k|d|w
      · have prompt := (keji_prompt valid k).1
        omega
      · omega
      · have q := (stage_facts w).1
        omega
    · have prompt := q.2.2
      omega

-- An ordinary repository with no entitlement retains the exact old bound.
theorem no_budget_end_play {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (ended : e.action.kind = 4) (empty : s.qing.eligible = false) (self : jToken s = 0)
    (path : replay e.next xs = some t) :
    (t.turn = s.turn → t.prompt ≠ 3) ∧ (legacyBudget s ≤ xs.length → Past s.turn t) := by
  have h := end_play_bound ok ended path
  exact ⟨h.1,by simpa [closingBudget,weighted,empty,self] using h.2.1⟩

-- The actual accepted transition keeps the owner/recipient ledger in the
-- same round; only an accepted sealed reply appends the target.
theorem qingjian_ledger {s : Frame} {e : Entry} (ok : accepts s e) (same : s.round = e.next.round) :
    e.next.qing.used = (if qStage s ∧ e.action.choice = 0 then s.qing.used ++ [s.owner] else s.qing.used) := by
  have req := ((accepts_iff _ _).mp ok).closing.2.2.1
  simpa [qLedger,same] using req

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
