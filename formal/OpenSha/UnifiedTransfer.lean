import OpenSha.UnifiedLowering
import OpenSha.Ruleset.Transfer

/-!
Projection at the synchronous primitive boundary, before the first optional
callback. A missing result delegates an interactive window to the independent
damage/health ledgers. The projection reads only a resolved plan, never the
authored selector, key or event.
-/
namespace OpenSha.UnifiedTransfer
open Ruleset UnifiedLowering

def atLive (v : View) (i : Nat) (f : PublicSeat → Option View) : Option View :=
  match v.people[i]? with
  | none => some v
  | some p => if p.alive then f p else some v

def act (v : View) : Native → Option View
  | .logSkill .. => some v
  | .draw i n => atLive v i fun p => some (Transfer.draw v i p n)
  | .heal i n => atLive v i fun p => some (Transfer.heal v i p n)
  | .damage _ i _ _ => atLive v i fun p => if 0 < p.hp then none else some v
  | .loseHp i n => atLive v i fun p =>
    if 0 < p.hp ∧ p.hp ≤ n then none else
      some {v with people := v.people.set i {p with hp := p.hp - n}}
  | .loseMaxHp i n => atLive v i fun p =>
    if p.cap ≤ n then none else
      let cap := p.cap - n
      some {v with people := v.people.set i {p with hp := min p.hp cap, cap}}
  | .extraTurn i => atLive v i fun _ =>
    some (if v.extra then v else {v with extras := i :: v.extras})
  | .gain i id => atLive v i fun p =>
    if id ∈ v.processing then
      some {v with people := v.people.set i {p with hand := p.hand+1}, processing := v.processing.erase id}
    else some v

def project (v : View) : Plan → Option View
  | .signal _ => none
  | .mark k => some (if k ∈ v.marks then v else {v with marks := k :: v.marks})
  | .effects xs => xs.foldlM act v

theorem one (v : View) (x : Native) : project v (.effects [x]) = act v x := by
  simp [project]

private theorem value_cases (x : Option PublicSeat) : x = none ∨ ∃ p, x = some p := by
  cases x <;> simp

theorem exact (v : View) (e : Signal) (k : Key) (title : String) (op : Operation) :
    project v (lower v e k title op) = Transfer.exactResult v e k op := by
  cases op with
  | signal | announce | mark => rfl
  | draw w n | heal w n | loseHp w n | loseMaxHp w n | damage w n el | extraTurn w | takeJudgement w =>
    simp only [lower,subject,Option.some_bind,Transfer.exactResult,Transfer.onSeat]
    cases w.resolve v e k with
    | none => rfl
    | some i =>
      simp only [View.atSeat,Option.some_bind]
      rcases value_cases (v.people[i]?) with h | ⟨p,h⟩
      · simp [h,project]
      · cases live : p.alive
        · simp [live,h,project]
        simp only [Option.map_some,Option.getD_some,live,Bool.not_true,Bool.false_eq_true,
          if_false,if_true,one,act,atLive,h]
        all_goals try rfl
        all_goals try (cases extra : v.extra <;> simp [extra,project,act,atLive,h,live] <;> done)
        all_goals
          cases card : e.card with
          | none => simp [Transfer.claim,card,project]
          | some id =>
            by_cases used : e.point = "判定牌生效后" ∧ id ∈ v.processing
            · simp [used.1,used.2,Transfer.claim,card,one,act,atLive,h,live]
            · simp [used,Transfer.claim,card,project]

theorem deferred_iff (v : View) (e : Signal) (k : Key) (title : String) (op : Operation) :
    project v (lower v e k title op) = none ↔ Transfer.exactResult v e k op = none := by
  rw [exact]

end OpenSha.UnifiedTransfer
