import OpenSha.Kernel

/-! Consequences of an accepted *actual* entry. The client cannot provide
its own computed distance, attack range, face, or health limit. -/
namespace OpenSha.Kernel
open Intent Targeting

theorem play_legal {s : Frame} {e : Entry} (ok : accepts s e)
    (play : e.action.kind = 2) :
    ∃ p, s.people[s.actor]? = some p ∧ material s p e.action = true ∧
    shape.code.eval (shapeArgs s p e.action) = 1 ∧ targets s e.action = true := by
  have h := ((accepts_iff _ _).mp ok).action.intent
  cases row : s.people[s.actor]? with
  | none => simp [Intent.check,play,row] at h
  | some p =>
    simp [-Test.correct,Intent.check,play,row,cardOrSkill] at h
    exact ⟨p,rfl,h.1.1.2,h.1.2,h.2⟩

theorem paid_material_allowed {s : Frame} {e : Entry} (ok : accepts s e)
    (card : e.action.kind = 2 ∨ e.action.kind = 3 ∨ e.action.kind = 6) :
    ∀ id ∈ e.action.costs, gate s "@canPay" (Deck.face id) := by
  apply payment_policy
  have h := ((accepts_iff _ _).mp ok).action.intent
  cases row : s.people[s.actor]? with
  | none =>
    rcases card with play|play|play <;> simp [Intent.check,play,row] at h
  | some p =>
    rcases card with play|play|play <;> simp [-Test.correct,Intent.check,play,row,cardOrSkill] at h
    · exact h.1.1.1.2.1
    · exact h.1
    · exact h.1.1.2.1

theorem no_proactive_reply {s : Frame} {e : Entry} (ok : accepts s e)
    (play : e.action.kind = 2) :
    effective e.action ≠ "闪" ∧ effective e.action ≠ "无懈可击" := by
  obtain ⟨_,_,_,h,_⟩ := play_legal ok play
  unfold shapeArgs at h
  have invalid := never_play_reply h
  constructor <;> intro eq <;> rw [eq] at invalid
  · exact invalid.1 rfl
  · exact invalid.2 rfl

theorem can_only_save_self_with_wine {s : Frame} {e : Entry} (safe : s.Safe) (ok : accepts s e)
    (respond : e.action.kind = 6) (wine : effective e.action = "酒") :
    s.demand = 4 ∧ s.actor = s.patient ∧ (s.people[s.actor]?.map Person.life) = some 1 := by
  have h := ((accepts_iff _ _).mp ok).action.intent
  cases row : s.people[s.actor]? with
  | none => simp [Intent.check,respond,row] at h
  | some p =>
    simp [-Test.correct,Intent.check,respond,row,cardOrSkill,wine] at h
    have answer := wine_self_only s.demand s.actor s.patient h.2
    have d : s.demand = 4 := by omega
    have a : s.actor = s.patient := by omega
    have health := safe.reply.2
    rw [if_pos d] at health
    rw [← a,row] at health
    exact ⟨d,a,health⟩

theorem legal_slash {s : Frame} {e : Entry} (ok : accepts s e)
    (play : e.action.kind = 2) (slash : tag (effective e.action) = 1) :
    ∃ p, s.people[s.actor]? = some p ∧
      1 ≤ e.action.targets.length ∧ e.action.targets.length ≤ 3 ∧
      (e.action.targets.length ≠ 1 → (halberd p e.action || s.book.any (·.point == "@selectTarget") || decide (extraNearTargets s p e.action > 0)) = true) ∧
      (0 < s.usage.attacks → extended s p e.action = true) := by
  obtain ⟨p,row,_,sh,_⟩ := play_legal ok play
  unfold shapeArgs at sh
  rw [slash] at sh
  have facts := slash_iff _ _ _ _ _ _ _ |>.mp sh
  unfold bit at facts
  refine ⟨p,row,by omega,by omega,?_,?_⟩
  · intro multiple
    apply Classical.byContradiction
    intro no
    rw [if_neg no] at facts
    omega
  · intro used
    apply Classical.byContradiction
    intro no
    rw [if_neg no] at facts
    omega

theorem slash_bounds {s : Frame} {e : Entry} (ok : accepts s e)
    (play : e.action.kind = 2) (slash : tag (effective e.action) = 1) :
    ∃ p, s.people[s.actor]? = some p ∧ admitted s e.action = true ∧
      (e.action.targets.length : Int) ≤ targetLimit s p e.action := by
  have h := ((accepts_iff _ _).mp ok).action.intent
  cases row : s.people[s.actor]? with
  | none => simp [Intent.check,play,row] at h
  | some p =>
    simp [-Test.correct,Intent.check,play,row,cardOrSkill] at h
    have b := h.1.1.1.2.2
    simp [bounds,play,slash] at b
    exact ⟨p,rfl,b⟩

theorem slash_in_range {s : Frame} {e : Entry} {t : Nat} (ok : accepts s e)
    (play : e.action.kind = 2) (slash : tag (effective e.action) = 1)
    (chosen : t ∈ e.action.targets) :
    ∃ p q, s.people[s.actor]? = some p ∧ s.people[t]? = some q ∧ q.life = 0 ∧
      s.actor ≠ t ∧ ¬ (has s t q "空城" = true ∧ remaining s t q e.action = 0) ∧
      distance s s.actor t p q e.action.costs ≤ attackReach s e.action s.actor t p q e.action.costs := by
  obtain ⟨p,row,_,_,legal⟩ := play_legal ok play
  have life := ((accepts_iff _ _).mp ok).action.living t chosen
  simp only [targets,slash,show (1:Nat) ≠ 8 by decide,if_false,List.all_eq_true] at legal
  have one := legal t chosen
  cases targetRow : s.people[t]? with
  | none => simp [targetRow] at life
  | some q =>
    simp only [allows,row,targetRow,decide_eq_true_eq,targetArgs,if_pos rfl] at one
    change Targeting.target.code.eval [1,_,_,_,_,_,_,_,distance s s.actor t p q e.action.costs,_,_] = 1 at one
    have h := (slash_target_iff _ _ _ _ _ _ _ _ _ _).mp one
    simp [bit] at h
    refine ⟨p,q,row,rfl,by simpa [targetRow] using life,?_,?_,?_⟩
    · exact h.1
    · intro bad
      have denied := empty_block s t q (effective e.action) bad.1
      simpa [bad.2,denied] using h.2.1
    · omega

theorem paid_slash {s : Frame} {e : Entry} (safe : s.Safe) (ok : accepts s e)
    (play : e.action.kind = 2) (slash : tag (effective e.action) = 1)
    (same : s.turn = e.next.turn) :
    e.next.usage.attacks = s.usage.attacks + 1 ∧
    e.next.bonuses = s.usage.wine.toNat ∧ e.next.usage.wine = false := by
  have step := (accepts_iff _ _).mp ok
  have own : s.actor = s.owner := by
    have c := step.action.control
    have b := safe.prompt
    unfold Checks.CommandOK at c
    unfold Frame.PromptOK Checks.BoundaryOK at b
    omega
  obtain ⟨p,row,_,_,_⟩ := play_legal ok play
  rw [own] at row
  have paid := slash_charged step.debited play slash row
  have run := step.usage
  let m := if extended s p e.action then 2 else 1
  change e.next.modes = [m] at paid
  have strike : m = 1 ∨ m = 2 := by unfold m; split <;> simp
  by_cases allowed : Usage.permit.code.eval (Usage.args s.usage m 1) = 1
  · simp [-Test.correct,usageMatches,paid,Usage.run,allowed,same] at run
    rw [run.2,← run.1]
    rcases strike with eq|eq <;> simp [eq,Usage.next,Usage.extra]
  · simp [-Test.correct,usageMatches,paid,Usage.run,allowed] at run

end OpenSha.Kernel
