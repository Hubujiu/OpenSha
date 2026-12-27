import OpenSha.Intent
namespace OpenSha.Jingxie

-- Real projected transition, not the earlier abstract host contract.
-- Version 1 upgrades only the two physical crossbow copies; version 2
-- additionally permits the exact shield ID, v3 adds the two Bagua IDs.
-- Mode is immutable in replay.
def activation (c : Command) := c.kind == 1 && c.name == "msgs-2457-classic/sk-2458"
def quiet (s t : Frame) := t.jingxie.shieldEnabled == s.jingxie.shieldEnabled && t.jingxie.baguaEnabled == s.jingxie.baguaEnabled && t.jingxie.lionEnabled == s.jingxie.lionEnabled && t.jingxie.vineEnabled == s.jingxie.vineEnabled && t.turn == s.turn && t.phase == 3 && t.owner == s.owner && t.actor == s.actor &&
  t.result == s.result && t.transfers.isEmpty && t.ticks.isEmpty && t.usage == s.usage && t.flags == s.flags &&
  t.draw == s.draw && t.discard == s.discard && t.people == s.people.map (fun p => {p with changes := [], edits := []})

def opened (s t : Frame) := s.prompt == 3 && s.jingxie.offer.isEmpty && !s.jingxieChoices.isEmpty && quiet s t &&
  t.prompt == 2 && t.count == s.jingxieChoices.length+1 && t.jingxie.offer == s.jingxieChoices && t.jingxie.issued == s.jingxie.issued

def addIssue : List JingxieIssue → JingxieIssue → List JingxieIssue
  | [], e => [e]
  | p :: ps, e => if e.card < p.card then e :: p :: ps else p :: addIssue ps e

def answered (s t : Frame) (c : Command) := c.kind == 0 && c.choice <= s.jingxie.offer.length && quiet s t &&
  t.prompt == 3 && t.jingxie.offer.isEmpty &&
  if c.choice == s.jingxie.offer.length then t.jingxie.issued == s.jingxie.issued
  else match s.jingxie.offer[c.choice]? with
    | some id => t.jingxie.issued == addIssue s.jingxie.issued ⟨id,s.actor,t.revision⟩
    | none => false

def check (s t : Frame) (c : Command) := s.jingxieValid && t.jingxieValid &&
  if activation c then opened s t
  else if !s.jingxie.offer.isEmpty then answered s t c else s.jingxie == t.jingxie

theorem ordinary {s t : Frame} {c : Command} (ok : check s t c = true) (other : activation c = false)
    (empty : s.jingxie.offer = []) : t.jingxie = s.jingxie := by
  simp [check,other,empty,Bool.and_eq_true,beq_iff_eq,and_assoc] at ok
  exact ok.2.2.symm

theorem issued_exact {s t : Frame} {c : Command} {id : Nat} (ok : check s t c = true)
    (other : activation c = false) (pending : s.jingxie.offer.isEmpty = false)
    (selected : s.jingxie.offer[c.choice]? = some id) (notCancel : c.choice ≠ s.jingxie.offer.length) :
    t.jingxie.offer = [] ∧ t.jingxie.issued = addIssue s.jingxie.issued ⟨id,s.actor,t.revision⟩ := by
  have answer : answered s t c = true := by
    simp [check,other,pending,Bool.and_eq_true,and_assoc] at ok
    exact ok.2.2
  simp [answered,notCancel,selected,Bool.and_eq_true,beq_iff_eq,List.isEmpty_iff,and_assoc] at answer
  exact ⟨answer.2.2.2.2.1,answer.2.2.2.2.2⟩

theorem upgraded_reach (s : Frame) (p : Person) (paid : List Nat) (h : Intent.exactCrossbow s p paid = true) :
    Intent.reachBase s p paid = 3 := by simp [Intent.reachBase,h]

theorem old_reach (s : Frame) (p : Person) (paid : List Nat) (empty : s.jingxie.issued = []) :
    Intent.reachBase s p paid = max 1 (Deck.weapon (Intent.weapon p paid)) := by
  unfold Intent.reachBase Intent.exactCrossbow
  cases h : p.equipment.find? (fun i => Deck.gear i == "weapon" && !paid.contains i) <;> simp [h,empty]

end OpenSha.Jingxie
