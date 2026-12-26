import OpenSha.Kernel

namespace OpenSha.Kernel
open Verdict

theorem score_after {s : Frame} {e : Entry} (ok : accepts s e) :
    score s.first s.roles (e.next.ticks.foldl update s.clock.alive) = e.next.result := by
  have step := (accepts_iff _ _).mp ok
  have h := step.scheduler
  cases run : Schedule.run s.first s.clock e.next.ticks with
  | none => simp [scheduled,run] at h
  | some last =>
    have done : finishClock e.next.result last = e.next.clock := by
      simpa [scheduled,run] using h
    have alive : last.alive = e.next.clock.alive := by
      have eq := congrArg Schedule.Clock.alive done
      unfold finishClock at eq
      split at eq <;> exact eq
    rw [← run_alive run,alive,step.lord,step.roles]
    exact score_eq step.valid

theorem no_events_after_win {s : Frame} {e : Entry} (ok : accepts s e)
    {pre post : List Schedule.Tick} (split : e.next.ticks = pre ++ post)
    (won : score s.first s.roles (pre.foldl update s.clock.alive) ≠ 0) :
    post = [] := by
  cases post with
  | nil => rfl
  | cons x xs => exact (won (((accepts_iff _ _).mp ok).timely pre xs x split)).elim

/-- Every accepted transition into a decisive result ends in a death.
The proper prefix is undecided, including earlier deaths of other seats
during the same command. -/
theorem decisive_death {s : Frame} {e : Entry} (safe : s.Safe) (ok : accepts s e)
    (decided : e.next.result ≠ 0) :
    ∃ (pre : List Schedule.Tick) (i : Nat),
      e.next.ticks = pre ++ [⟨4,i⟩] ∧
      score s.first s.roles (pre.foldl update s.clock.alive) = 0 ∧
      score s.first s.roles ((pre.foldl update s.clock.alive).set i false) = e.next.result := by
  have last := score_after ok
  have step := (accepts_iff _ _).mp ok
  cases h : e.next.ticks.reverse with
  | nil =>
    have emp : e.next.ticks = [] := by simpa using congrArg List.reverse h
    have initial := step.action.control.1
    rw [emp,List.foldl_nil,score_eq safe,initial] at last
    omega
  | cons x xs =>
    have split : e.next.ticks = xs.reverse ++ [x] := by
      simpa using congrArg List.reverse h
    have before := step.timely xs.reverse [] x split
    rw [split,List.foldl_append,List.foldl_cons,List.foldl_nil,update] at last
    split at last
    · rename_i death
      exact ⟨xs.reverse,x.value,by rw [split,← death],before,last⟩
    · omega

theorem accounted_at {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) : Row s e.next r i :=
  ((accepts_iff _ _).mp ok).deaths.2 (r,i) (List.mem_zipIdx_iff_getElem?.mpr atRow)

theorem terminal_cleanup {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) (won : resultAt e.next i ≠ 0) :
    r.start = r.stop ∧ Sweep e.next r := by
  obtain ⟨_,_,_,_,_,endOnly,due⟩ := accounted_at ok atRow
  have outcome : (resultAt e.next i : Int) ≠ 0 := by omega
  exact ⟨by simpa [Obligation,award,reward_formula,outcome] using due,endOnly won⟩

/-- Decisive death really has a final entry in the independent transfer
ledger. It cannot be omitted to bypass the terminal cleanup restriction. -/
theorem decisive_cleanup {s : Frame} {e : Entry} (safe : s.Safe) (ok : accepts s e)
    (decided : e.next.result ≠ 0) :
    ∃ (prior : List Death) (last : Death),
      e.next.deaths = prior ++ [last] ∧
      e.next.ticks.getLast? = some ⟨4,last.victim⟩ ∧
      last.start = last.stop ∧ Sweep e.next last := by
  obtain ⟨pre,victim,order,_,_⟩ := decisive_death safe ok decided
  have rows := ((accepts_iff _ _).mp ok).deaths.1
  rw [order] at rows
  have suffix : deaths (pre ++ [⟨4,victim⟩]) = deaths pre ++ [victim] := by
    simp [deaths]
  rw [suffix] at rows
  cases h : e.next.deaths.reverse with
  | nil =>
    have emp : e.next.deaths = [] := by simpa using congrArg List.reverse h
    simp [emp] at rows
  | cons r rs =>
    have split : e.next.deaths = rs.reverse ++ [r] := by simpa using congrArg List.reverse h
    rw [split,List.map_append,List.map_singleton] at rows
    have same : r.victim = victim := by
      simpa using congrArg List.getLast? rows
    have found : e.next.deaths[rs.reverse.length]? = some r := by
      rw [split,List.getElem?_append_right (Nat.le_refl rs.reverse.length)]
      simp
    have won : resultAt e.next rs.reverse.length ≠ 0 := by
      simp [resultAt,split,decided]
    exact ⟨rs.reverse,r,split,by simp [order,same],terminal_cleanup ok found won⟩

theorem uncredited_no_reward {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) (none : r.credit = Option.none) :
    r.start = r.stop := by
  obtain ⟨_,_,_,_,_,_,due⟩ := accounted_at ok atRow
  have noRole : role s (killer s r) = 4 := by
    simp [role,killer,none,Frame.roles,List.getElem?_eq_none (Nat.le_refl s.people.length)]
  simpa [Obligation,award,reward_formula,noRole] using due

theorem reward_for_rebel {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) (continues : resultAt e.next i = 0)
    (credited : role s (killer s r) < 4) (rebel : role s r.victim = 2) :
    Draws (killer s r) (boardAt s e.next r) (slice e.next r) := by
  obtain ⟨_,_,_,_,_,_,due⟩ := accounted_at ok atRow
  have elig : (role s (killer s r) : Int) < 4 := by omega
  simpa [Obligation,award,reward_formula,continues,elig,credited,rebel] using due

theorem penalty_for_loyalist {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) (continues : resultAt e.next i = 0)
    (lord : role s (killer s r) = 0) (loyalist : role s r.victim = 1) :
    Penalty (killer s r) (boardAt s e.next r) (slice e.next r) := by
  obtain ⟨_,_,_,_,_,_,due⟩ := accounted_at ok atRow
  simpa [Obligation,award,reward_formula,continues,lord,loyalist] using due

theorem penalty_spares_delays {s : Frame} {e : Entry} {r : Death} {i : Nat} (ok : accepts s e)
    (atRow : e.next.deaths[i]? = some r) (continues : resultAt e.next i = 0)
    (lord : role s (killer s r) = 0) (loyalist : role s r.victim = 1) :
    ∀ m ∈ slice e.next r, m.src ≠ 5 + 4*killer s r := by
  intro m present
  have h := (penalty_for_loyalist ok atRow continues lord loyalist).1 m present
  simp [privateZone] at h
  omega

end OpenSha.Kernel
