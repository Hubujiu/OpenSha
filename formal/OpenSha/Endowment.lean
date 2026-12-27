import OpenSha.Health
import OpenSha.Traits

/-! Extension of the lab's vitals ledger. The ordinary kernel keeps using
Health.run with no growth instruction. A fresh, certified right permits
exactly one increase of one point. Recording a right but omitting its
increase is also rejected. -/
namespace OpenSha.Endowment
open Health

def run : Vitals → List Delta → Bool → Option Vitals
  | v, [], grant => if grant then none else some v
  | v, d :: ds, grant =>
    if d.kind = 5 then
      if Traits.growth.code.eval [v.life,d.amount,if grant then 1 else 0] = 1
      then Health.run {v with cap := v.cap + 1} ds else none
    else if permitted.code.eval (args v d) = 1 then run (applyDelta v d) ds grant
    else none

theorem ordinary (v : Vitals) (ds : List Delta) : run v ds false = Health.run v ds := by
  induction ds generalizing v with
  | nil => rfl
  | cons d ds ih =>
    rw [run,Health.run]
    by_cases k : d.kind = 5
    · have a : permitted.code.eval (args v d) ≠ 1 := by
        rw [Ne,allowed_iff]; simp [Allowed,k]
      have b : Traits.growth.code.eval [v.life,d.amount,0] ≠ 1 := by
        rw [Ne,Traits.growth_exact]; simp
      rw [if_pos k,if_neg a]
      exact if_neg b
    · rw [if_neg k,ih]

theorem required {v w : Vitals} {ds : List Delta} (h : run v ds true = some w) :
    ∃ before after middle, ds = before ++ (⟨5,1⟩ : Delta) :: after ∧
      Health.run v before = some middle ∧ middle.life = 0 ∧
      Health.run {middle with cap := middle.cap + 1} after = some w := by
  induction ds generalizing v with
  | nil => simp [run] at h
  | cons d ds ih =>
    rw [run] at h
    split at h
    · rename_i k
      simp only [if_true] at h
      split at h
      · rename_i g
        obtain ⟨live,amount,_⟩ := (Traits.growth_exact _ _ _).mp g
        have eq : d = ⟨5,1⟩ := by
          cases d; simp at k amount; simp [k]; omega
        exact ⟨[],ds,v,by simp [eq],rfl,live,h⟩
      · contradiction
    · split at h
      · rename_i ok
        obtain ⟨before,after,middle,eq,left,live,right⟩ := ih h
        exact ⟨d :: before,after,middle,by simp [eq],by rw [Health.run,if_pos ok]; exact left,live,right⟩
      · contradiction

theorem preserved {v w : Vitals} {ds : List Delta} {grant : Bool}
    (valid : Valid v) (h : run v ds grant = some w) : Valid w := by
  cases grant with
  | false => rw [ordinary] at h; exact run_preserves valid h
  | true =>
    obtain ⟨_,_,_,_,left,_,right⟩ := required h
    have := run_preserves valid left
    apply run_preserves _ right
    unfold Valid at *
    dsimp only
    omega

theorem no_revival {v w : Vitals} {ds : List Delta} {grant : Bool}
    (dead : v.life = 2) (h : run v ds grant = some w) : w = v := by
  cases grant with
  | false => rw [ordinary] at h; exact (death_stable dead h).2
  | true =>
    obtain ⟨_,_,_,_,left,live,_⟩ := required h
    rw [(death_stable dead left).2] at live
    omega

end OpenSha.Endowment
