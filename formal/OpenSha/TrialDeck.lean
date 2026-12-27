import OpenSha.Piles
import OpenSha.Attachments

/-! Order-sensitive lab ledger. Bottom draws and public discard recovery
extend the ordinary pile contract. All other moves keep the ordinary
shuffle rule, including the no-interleaving obligation. -/
namespace OpenSha.TrialDeck
open Routing Piles

def step (s : Piles.Piles) (m : Move) : Option Piles.Piles :=
  if m.src = 0 ∧ m.bottom then
    if s.sweeping then none
    else match s.stock.reverse with
      | id::rest => if id = m.id then some {s with stock := rest.reverse} else none
      | [] => none
  else if m.src = 1 ∧ Attachments.zone m.dst = 3 then
    if ¬m.bottom ∧ ¬s.sweeping ∧ m.id ∈ s.waste then
      some {s with waste := s.waste.erase m.id}
    else none
  else Piles.step s m

def run : Piles.Piles → List Move → Option Piles.Piles
  | s, [] => some s
  | s, m :: ms => (step s m).bind (fun t => run t ms)

theorem bottom {s t : Piles.Piles} {m : Move} (ok : step s m = some t)
    (draw : m.src = 0) (below : m.bottom = true) :
    s.sweeping = false ∧ s.stock = t.stock ++ [m.id] ∧ t.waste = s.waste := by
  cases h : s.stock.reverse with
  | nil => simp [step,draw,below,h] at ok
  | cons i rest =>
    simp [step,draw,below,h] at ok
    obtain ⟨a,b,rfl⟩ := ok
    have order := congrArg List.reverse h
    exact ⟨a,by simpa [b] using order,rfl⟩

theorem ends {s t : Piles.Piles} {m : Move} (ok : step s m = some t) (draw : m.src = 0) :
    s.sweeping = false ∧ t.waste = s.waste ∧
      s.stock = (if m.bottom then t.stock ++ [m.id] else m.id :: t.stock) := by
  cases h : m.bottom with
  | true =>
    obtain ⟨sweep,order,rest⟩ := bottom ok draw h
    exact ⟨sweep,rest,order⟩
  | false =>
    simp [step,draw,h] at ok
    obtain ⟨sweep,order,rest⟩ := Piles.draw_top ok draw
    exact ⟨sweep,rest,order⟩

theorem recover {s t : Piles.Piles} {m : Move} (ok : step s m = some t)
    (fromDiscard : m.src = 1) (toHand : Attachments.zone m.dst = 3) :
    s.sweeping = false ∧ m.id ∈ s.waste ∧ t.waste = s.waste.erase m.id ∧ t.stock = s.stock := by
  simp [step,fromDiscard,toHand] at ok
  obtain ⟨⟨_,a,b⟩,rfl⟩ := ok
  exact ⟨a,b,rfl,rfl⟩

theorem together {s t : Piles.Piles} {ms : List Move} (ok : run s ms = some t)
    {pre post : List Move} {m : Move} (inside : ms = pre ++ m::post) (draw : m.src = 0) :
    ∃ before after, run s pre = some before ∧ run after post = some t ∧
      before.sweeping = false ∧ after.waste = before.waste ∧
      before.stock = (if m.bottom then after.stock ++ [m.id] else m.id :: after.stock) := by
  subst ms
  induction pre generalizing s with
  | nil =>
    simp only [List.nil_append,run,Option.bind_eq_some] at ok
    obtain ⟨after,first,last⟩ := ok
    exact ⟨s,after,rfl,last,ends first draw⟩
  | cons a pre ih =>
    simp only [List.cons_append,run,Option.bind_eq_some] at ok
    obtain ⟨middle,first,last⟩ := ok
    obtain ⟨before,after,h,r⟩ := ih last
    exact ⟨before,after,by rw [run,first]; exact h,r⟩

end OpenSha.TrialDeck
