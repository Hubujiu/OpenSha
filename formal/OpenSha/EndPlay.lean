import OpenSha.Run

namespace OpenSha.Kernel
open Closing

theorem skip_prompt {s : Frame} (h : s.Safe) (k : s.asking = true) :
    s.prompt = 2 ∧ s.canSkip = true ∧ (s.ruleEdition = 1 ∨ 0 < s.owed) ∧
      s.phaseWindow.request = s.skipRequest := by
  obtain ⟨q,_,_,_,active,_,_,_⟩ := h.context.2.2.2.2.2.2.2.2 k
  exact ⟨q,by simpa [Frame.activeSkip,and_assoc] using active⟩

theorem archived_skip_debt {s : Frame} (h : s.Safe) (k : s.asking = true)
    (edition : s.ruleEdition = 0) : 0 < s.owed := by
  have old := (skip_prompt h k).2.2.1
  omega

theorem discard_count {s : Frame} (h : s.Safe) (d : s.prompt = 4) :
    s.asking = false ∧ 0 < s.count ∧ s.count = s.owed := by
  have b := Checks.discard_forced h.prompt (by omega)
  have other : s.asking = false := by
    apply Bool.eq_false_iff.mpr
    intro k
    have := (skip_prompt h k).1
    omega
  rw [Frame.owed,Rules.discard_formula]
  exact ⟨other,by omega,by omega⟩

/-- A pending optional phase skip decision counts as one extra step. -/
def legacyRemaining (s : Frame) := if s.asking then s.owed + 1 else if stage s then left s else s.count
def LegacyAt (turn : Nat) (s : Frame) :=
  s.turn = turn ∧ (s.asking = true ∨ s.prompt = 4 ∨ stage s = true)

theorem stage_facts {s : Frame} (h : stage s = true) :
    s.prompt = 2 ∧ s.asking = false := by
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
    have pos := Gift.extra_positive s
    omega

theorem forced {s t : Frame} {n : Nat} {hand : List Nat}
    (ok : t.Safe) (req : Force s t n hand) :
    LegacyAt s.turn t ∧ legacyRemaining t = n := by
  obtain ⟨same,d,_,_,_,_,amount⟩ := req
  exact ⟨⟨same,.inr (.inl d)⟩,by rw [discard_left ok d,amount]⟩

/-- Upper bound on accepted decisions *after* end-play, before the turn
advances or the end phase is reached. A request reserves the largest
selectable payment and the resulting compulsory discards. -/
def legacyBudget (s : Frame) :=
  if ready s then s.owed + Gift.reserved s else s.owed + (if mayOffer s then 1 else 0)

/-- A reviewed owner's query, when no discard-gift stage is pending,
    forces its installed program onto the exact next request. The amount
    owed is irrelevant, including the case of an empty hand. -/
theorem accepted_skip {s : Frame} {e : Entry} {id : Nat} (accepted : accepts s e)
    (ended : e.action.kind = 4) (edition : s.ruleEdition = 1)
    (enabled : s.skipSource = some id) (noGift : ready s = false) :
    e.next.asking = true ∧ e.next.phaseWindow.request = [id,4] := by
  have req := ((accepts_iff _ _).mp accepted).closing.2.2.2.2.2
  by_cases a : refundStage s
  · rw [if_pos a] at req
    have kind := req.2.2.2.1
    omega
  by_cases b : refundStage e.next
  · rw [if_neg a,if_pos b] at req
    have kind := req.2.1
    omega
  rw [if_neg a,if_neg b] at req
  have can : s.canSkip := by simp [Frame.canSkip,enabled]
  have ask : Ask s e.next := by
    simpa [LegacyRequired,ended,noGift,offer_without_debt edition can] using req.1
  exact ⟨ask.2.1,by simpa [Frame.skipRequest,enabled] using ask.2.2.2.2.2.2⟩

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
  by_cases can : mayOffer s = true
  · have ask : Ask s e.next := by simpa [can] using req
    obtain ⟨turn,k,hand,hp,_⟩ := ask
    refine .inr ⟨⟨turn,.inl k⟩,?_⟩
    have count : e.next.owed = s.owed := by simp only [Frame.owed,hand,hp]
    simp [legacyRemaining,k,count,legacyBudget,h,can]
  by_cases empty : s.owed = 0
  · exact .inl (by simpa [empty,can] using req)
  have force : Force s e.next s.owed s.activeHand := by simpa [empty,can] using req
  exact .inr (by simpa [legacyBudget,h,can] using forced step.valid force)

theorem legacyDecreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : LegacyAt turn s) (accepted : accepts s e) (req : LegacyRequired s e.next e.action) :
    Past turn e.next ∨ (LegacyAt turn e.next ∧ legacyRemaining e.next < legacyRemaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have ctrl := step.action.control
  unfold Checks.CommandOK at ctrl
  obtain ⟨rfl,wait⟩ := pending
  by_cases k : s.asking
  · have prompt := (skip_prompt ok k).1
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

def remaining (s : Frame) := if refundStage s then 5 else weighted s.refund.eligible (legacyRemaining s)
def closingBudget (s : Frame) := weighted s.refund.eligible (legacyBudget s)
def ClosingAt (turn : Nat) (s : Frame) := LegacyAt turn s ∨ (s.turn = turn ∧ refundStage s ∧ s.prompt = 2)

theorem weighted_strict (b : Bool) {m n : Nat} (h : m < n) : weighted b m < weighted b n := by
  cases b <;> simp [weighted] <;> omega

theorem old_exact (s : Frame) (h : s.refund.eligible = false) (k : ¬ refundStage s) :
    remaining s = legacyRemaining s ∧ closingBudget s = legacyBudget s := by
  simp [remaining,closingBudget,k,h,weighted]

theorem remaining_positive {s : Frame} {turn : Nat} (h : s.Safe) (pending : ClosingAt turn s) :
    0 < remaining s := by
  by_cases q : refundStage s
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
  by_cases a : refundStage s
  · rw [if_pos a] at req
    have kind := req.2.2.2.1
    omega
  by_cases b : refundStage e.next
  · rw [if_neg a,if_pos b] at req
    have kind := req.2.1
    omega
  rw [if_neg a,if_neg b] at req
  rcases legacyEndStarts accepted ended req.1 with past|⟨pending,amount⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inl ended) past
  exact .inr ⟨.inl pending,by simp [remaining,closingBudget,b,same,amount]⟩

theorem closing_decreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : ClosingAt turn s) (accepted : accepts s e) :
    Past turn e.next ∨ (ClosingAt turn e.next ∧ remaining e.next < remaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have req := step.closing.2.2.2.2.2
  have same : s.turn = turn := pending.elim (fun h => h.1) (fun h => h.1)
  subst turn
  by_cases a : refundStage s
  · rw [if_pos a] at req
    have b : ¬ refundStage e.next := by unfold refundStage; rw [req.2.2.2.2.1]; omega
    have rest := req.2.2.2.2.2
    split at rest
    · obtain ⟨same,_,_,_,prompt,used,count,_⟩ := rest
      refine .inr ⟨.inl ⟨same,.inr (.inl prompt)⟩,?_⟩
      rw [remaining,if_neg b,remaining,if_pos a,discard_left step.valid prompt,weighted,if_neg (by simp [used])]
      split at count <;> omega
    · exact .inl rest.2
  have legacy := pending.resolve_right (by simp [a])
  by_cases b : refundStage e.next
  · rw [if_neg a,if_pos b] at req
    obtain ⟨prompt,_,count,_,token,same,_,_,_,_,after,_,_⟩ := req
    refine .inr ⟨.inr ⟨same,b,after⟩,?_⟩
    rw [remaining,if_pos b,remaining,if_neg a,discard_left ok prompt,weighted,if_pos token,count]
    decide
  rw [if_neg a,if_neg b] at req
  rcases legacyDecreases ok legacy accepted req.1 with past|⟨last,dec⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inr legacy.2) past
  exact .inr ⟨.inl last,by simpa [remaining,a,b,same] using weighted_strict s.refund.eligible dec⟩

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
number of hand cards plus one optional phase skip choice or the bounded 率言 window can be required. -/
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
      · have prompt := (skip_prompt valid k).1
        omega
      · omega
      · have q := (stage_facts w).1
        omega
    · have prompt := q.2.2
      omega

-- An ordinary repository with no entitlement retains the exact old bound.
theorem no_budget_end_play {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (ended : e.action.kind = 4) (empty : s.refund.eligible = false)
    (path : replay e.next xs = some t) :
    (t.turn = s.turn → t.prompt ≠ 3) ∧ (legacyBudget s ≤ xs.length → Past s.turn t) := by
  have h := end_play_bound ok ended path
  exact ⟨h.1,by simpa [closingBudget,weighted,empty] using h.2.1⟩

-- The actual accepted transition keeps the owner/recipient ledger in the
-- same round; only an accepted sealed reply appends the target.
theorem refund_ledger {s : Frame} {e : Entry} (ok : accepts s e) (same : s.round = e.next.round) :
    e.next.refund.used = (if refundStage s ∧ e.action.choice = 0 then s.refund.used ++ [s.owner] else s.refund.used) := by
  have req := ((accepts_iff _ _).mp ok).closing.2.2.1
  simpa [refundLedger,same] using req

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

theorem attack_blocks_skip {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (paid : e.action.kind = 2 ∨
      (s.ruleEdition = 1 ∧ s.phase = 3 ∧ e.action.kind = 6 ∧ e.action.actor = s.owner))
    (slash : Targeting.tag (Intent.effective e.action) = 1)
    (same : s.turn = t.turn) (path : replay e.next xs = some t) : t.asking = false := by
  have step := (accepts_iff _ _).mp ok
  have later := replay_safe step.valid path
  have clock := step.clock
  have forward := later.forward
  unfold Checks.AdvanceOK at clock
  have used := step.remembers (by omega) (.inr ⟨paid,slash⟩)
  have recorded := attack_persists used (by omega) path
  apply Bool.eq_false_iff.mpr
  intro k
  have can := (skip_prompt later.safe k).2.1
  have blocked := Frame.used_cannot_skip (s:=t) (by simpa using recorded)
  simp [blocked] at can

theorem slash_blocks_skip {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (play : e.action.kind = 2)
    (slash : Targeting.tag (Intent.effective e.action) = 1)
    (same : s.turn = t.turn) (path : replay e.next xs = some t) : t.asking = false :=
  attack_blocks_skip ok (.inl play) slash same path

theorem reply_blocks_skip {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (edition : s.ruleEdition = 1) (during : s.phase = 3)
    (reply : e.action.kind = 6) (own : e.action.actor = s.owner)
    (slash : Targeting.tag (Intent.effective e.action) = 1)
    (same : s.turn = t.turn) (path : replay e.next xs = some t) : t.asking = false :=
  attack_blocks_skip ok (.inr ⟨edition,during,reply,own⟩) slash same path

end OpenSha.Kernel
