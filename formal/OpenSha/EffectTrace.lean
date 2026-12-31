import OpenSha.EffectPort

/-! Incremental observation of the installed policy and the production stack
projection. Each row reports only the tickets delivered by that edit. -/
namespace OpenSha.EffectTrace
open EffectStack EffectPort

def checkpoints (ctx : EffectAuthority.Context) (xs : List Frame) :
    List (Edit Frame) → Option (List (Result Frame))
  | [] => some []
  | op :: rest => do
    let now ← step (permit ctx) xs op
    let more ← checkpoints ctx now.pending rest
    return now :: more

def finish (xs : List Frame) : List (Result Frame) → Result Frame
  | [] => ⟨xs,[]⟩
  | x :: rest =>
    let last := finish x.pending rest
    ⟨last.pending,x.delivered ++ last.delivered⟩

theorem checkpoint_equivalence (ctx : EffectAuthority.Context) (xs : List Frame)
    (ops : List (Edit Frame)) :
    (checkpoints ctx xs ops).map (finish xs) = run (permit ctx) xs ops := by
  induction ops generalizing xs with
  | nil => rfl
  | cons e ops ih =>
    rw [checkpoints, run]
    cases step (permit ctx) xs e with
    | none => rfl
    | some now =>
      simp only [Option.bind_eq_bind, Option.some_bind, ← ih]
      cases checkpoints ctx now.pending ops <;> rfl

def observe (input : Input) : Option (List (Result Frame)) :=
  if input.pending.all (permit input.context) then
    checkpoints input.context input.pending input.edits
  else none

theorem replay_equivalence (input : Input) :
    (observe input).map (finish input.pending) = replay input.context input.pending input.edits := by
  unfold observe replay
  split
  · exact checkpoint_equivalence ..
  · rfl

theorem all_steps (ctx : EffectAuthority.Context) (xs : List Frame)
    (ops : List (Edit Frame)) {rows : List (Result Frame)}
    (ok : checkpoints ctx xs ops = some rows) : rows.length = ops.length := by
  induction ops generalizing xs rows with
  | nil => cases ok; rfl
  | cons op ops ih =>
    simp only [checkpoints, Option.bind_eq_bind, Option.bind_eq_some] at ok
    obtain ⟨r, _, tail⟩ := ok

    obtain ⟨more, valid, eq⟩ := tail
    cases eq
    simp [ih r.pending valid]

def report (input : Input) : Option (List Report) :=
  (observe input).map fun rows => rows.map fun row =>
    ⟨true,row.pending.map Frame.ticket,row.delivered.map Frame.ticket⟩

end OpenSha.EffectTrace
