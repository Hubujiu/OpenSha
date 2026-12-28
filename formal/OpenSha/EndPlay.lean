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

-- Only the private owner marks or an actual rescue window can supply
-- the extra credit. No field is added to the serialized game.
def reservedRemaining (s : Frame) := legacyRemaining s + xuCredit s
def reservedBudget (s : Frame) := legacyBudget s + xuCredit s

theorem xu_absent_exact (s : Frame) (h : s.xj = none) :
    reservedRemaining s = legacyRemaining s ∧ reservedBudget s = legacyBudget s := by
  simp [reservedRemaining,reservedBudget,xuCredit,xuRescue,xuCards,h]

theorem xu_prompt {s : Frame} (h : xuRescue s = true) :
    s.prompt = 5 ∧ s.count = 0 ∧ 0 < (xuSeats s).length := by
  simp only [xuRescue,Bool.and_eq_true,beq_iff_eq] at h
  obtain ⟨⟨⟨⟨⟨⟨⟨⟨_,pr⟩,ct⟩,_⟩,_⟩,_⟩,_⟩,_⟩,w⟩ := h
  refine ⟨pr,ct,?_⟩
  unfold xuSeats
  cases eq : s.windows.head? with
  | none => simp [eq] at w
  | some v =>
    cases seats : v.seats with
    | nil => simp [eq,seats] at w
    | cons => simp [seats]

theorem xu_amount {s : Frame} (ok : s.Safe) (p : s.prompt = 4 ∨ xuRescue s = true) :
    reservedRemaining s = s.count + xuCredit s := by
  unfold reservedRemaining
  rcases p with d|w
  · rw [discard_left ok d]
  have pr := (xu_prompt w).1
  have k : s.keji = false := by
    apply Bool.eq_false_iff.mpr
    intro h
    have := (keji_prompt ok h).1
    omega
  simp [legacyRemaining,k,stage,pr]

def remaining (s : Frame) := if qStage s then 5 else weighted s.qing.eligible (reservedRemaining s)
def closingBudget (s : Frame) := weighted s.qing.eligible (reservedBudget s)
def ClosingAt (turn : Nat) (s : Frame) := LegacyAt turn s ∨ (s.turn = turn ∧ qStage s ∧ s.prompt = 2) ∨ (s.turn = turn ∧ xuRescue s = true)

theorem weighted_strict (b : Bool) {m n : Nat} (h : m < n) : weighted b m < weighted b n := by
  cases b <;> simp [weighted] <;> omega

theorem old_exact (s : Frame) (h : s.qing.eligible = false) (k : ¬ qStage s) :
    remaining s = reservedRemaining s ∧ closingBudget s = reservedBudget s := by
  simp [remaining,closingBudget,k,h,weighted]

theorem remaining_positive {s : Frame} {turn : Nat} (h : s.Safe) (pending : ClosingAt turn s) :
    0 < remaining s := by
  by_cases q : qStage s
  · simp [remaining,q]
  have pos : 0 < reservedRemaining s := by
    rcases pending with legacy|stage|rescue
    · have pos := legacyRemaining_positive h legacy
      unfold reservedRemaining
      omega
    · exact (q stage.2.1).elim
    · have pos := (xu_prompt rescue.2).2.2
      rw [reservedRemaining,xuCredit,if_pos rescue.2]
      omega
  unfold remaining weighted
  simp only [if_neg q]
  split <;> omega

theorem end_starts_closing {s : Frame} {e : Entry} (accepted : accepts s e)
    (ended : e.action.kind = 4) :
    Past s.turn e.next ∨ (ClosingAt s.turn e.next ∧ remaining e.next = closingBudget s) := by
  have req := ((accepts_iff _ _).mp accepted).closing.2.2.2.2
  by_cases a : qStage s
  · rw [if_pos a] at req
    have kind := req.1.2.2.2.1
    omega
  by_cases b : qStage e.next
  · rw [if_neg a,if_pos b] at req
    have kind := req.1.2.1
    omega
  rw [if_neg a,if_neg b] at req
  split at req
  · exact (req.1 ended).elim
  rcases legacyEndStarts accepted ended req.1 with past|⟨pending,amount⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inl ended) past
  have stable := req.2.2.1 (.inl ended) past
  exact .inr ⟨.inl pending,by simp [remaining,closingBudget,reservedRemaining,reservedBudget,b,same,stable,amount]⟩

theorem closing_decreases {s : Frame} {e : Entry} {turn : Nat}
    (ok : s.Safe) (pending : ClosingAt turn s) (accepted : accepts s e) :
    Past turn e.next ∨ (ClosingAt turn e.next ∧ remaining e.next < remaining s) := by
  have step := (accepts_iff _ _).mp accepted
  have req := step.closing.2.2.2.2
  have same : s.turn = turn := pending.elim (fun h => h.1) (fun h => h.elim (fun v => v.1) (fun v => v.1))
  subst turn
  by_cases a : qStage s
  · rw [if_pos a] at req
    have b : ¬ qStage e.next := by unfold qStage; rw [req.1.2.2.2.2.1]; omega
    have rest := req.1.2.2.2.2.2
    split at rest
    · obtain ⟨same,_,_,_,prompt,used,count,_⟩ := rest
      refine .inr ⟨.inl ⟨same,.inr (.inl prompt)⟩,?_⟩
      rw [remaining,if_neg b,remaining,if_pos a,reservedRemaining,req.2,discard_left step.valid prompt,weighted,if_neg (by simp [used])]
      split at count <;> omega
    · exact .inl rest.2
  by_cases b : qStage e.next
  · rw [if_neg a,if_pos b] at req
    obtain ⟨prompt,_,count,_,token,same,_,_,_,_,after,_,_⟩ := req.1
    refine .inr ⟨.inr (.inl ⟨same,b,after⟩),?_⟩
    rw [remaining,if_pos b,remaining,if_neg a,reservedRemaining,req.2,discard_left ok prompt,weighted,if_pos token,count]
    decide
  rw [if_neg a,if_neg b] at req
  by_cases x : xuAction s e.action = true
  · rw [if_pos x] at req
    obtain ⟨_,off,off',src,_,_,next⟩ := req
    by_cases past : Past s.turn e.next
    · exact .inl past
    rw [if_neg past] at next
    obtain ⟨same',dest,_,lt⟩ := next
    refine .inr ⟨?_,?_⟩
    · rcases dest with d|r
      · exact .inl ⟨same',.inr (.inl d)⟩
      · exact .inr (.inr ⟨same',r⟩)
    · simpa [remaining,a,b,off,off',weighted,xu_amount ok src,xu_amount step.valid dest] using lt
  rw [if_neg x] at req
  have legacy : LegacyAt s.turn s := by
    rcases pending with l|q|r
    · exact l
    · exact (a q.2.1).elim
    · simp [xuAction,r.2] at x
  rcases legacyDecreases ok legacy accepted req.1 with past|⟨last,dec⟩
  · exact .inl past
  by_cases past : Past s.turn e.next
  · exact .inl past
  have same := req.2.1 (.inr legacy.2) past
  have stable := req.2.2.1 (.inr legacy.2) past
  have decr : reservedRemaining e.next < reservedRemaining s := by
    simp [reservedRemaining,stable,dec]
  exact .inr ⟨.inl last,by simpa [remaining,a,b,same] using weighted_strict s.qing.eligible decr⟩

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
number of hand cards plus the bounded optional windows and one
last-mark interruption can be required. -/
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
    rcases pending with legacy|q|rescue
    · rcases legacy.2 with k|d|w
      · have prompt := (keji_prompt valid k).1
        omega
      · omega
      · have q := (stage_facts w).1
        omega
    · have prompt := q.2.2
      omega
    · have prompt := (xu_prompt rescue.2).1
      omega

-- An ordinary repository with no entitlement retains the exact old bound.
theorem no_budget_end_play {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (ended : e.action.kind = 4) (empty : s.qing.eligible = false)
    (path : replay e.next xs = some t) :
    (t.turn = s.turn → t.prompt ≠ 3) ∧ (reservedBudget s ≤ xs.length → Past s.turn t) := by
  have h := end_play_bound ok ended path
  exact ⟨h.1,by simpa [closingBudget,weighted,empty] using h.2.1⟩

-- The actual accepted transition keeps the owner/recipient ledger in the
-- same round; only an accepted sealed reply appends the target.
theorem qingjian_ledger {s : Frame} {e : Entry} (ok : accepts s e) (same : s.round = e.next.round) :
    e.next.qing.used = (if qStage s ∧ e.action.choice = 0 then s.qing.used ++ [s.owner] else s.qing.used) := by
  have req := ((accepts_iff _ _).mp ok).closing.2.2.1
  simpa [qLedger,same] using req

-- For every pre-Xu-Jing frame the original exact hand excess bound
-- continues to hold, independently of the strategy or eventual result.
theorem no_xu_end_play {s t : Frame} {e : Entry} {xs : List Entry}
    (ok : accepts s e) (ended : e.action.kind = 4) (empty : s.qing.eligible = false)
    (old : s.xj = none) (path : replay e.next xs = some t) :
    (t.turn = s.turn → t.prompt ≠ 3) ∧ (legacyBudget s ≤ xs.length → Past s.turn t) := by
  simpa only [(xu_absent_exact s old).2] using no_budget_end_play ok ended empty path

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
