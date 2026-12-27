namespace OpenSha.Msgs4084

def avoid (actor : Nat) (targets : List Nat) (ordinary accept : Bool) :=
  if ordinary && accept && targets.any (· != actor) then targets.erase actor else targets

theorem single (a ordinary accept) : avoid a [a] ordinary accept = [a] := by simp [avoid]
theorem decline (a ts ordinary) : avoid a ts ordinary false = ts := by simp [avoid]
theorem delay (a ts accept) : avoid a ts false accept = ts := by simp [avoid]
theorem other_kept {a b : Nat} (h : b ≠ a) (ts ordinary accept) :
    b ∈ avoid a ts ordinary accept ↔ b ∈ ts := by
  unfold avoid
  split
  · exact List.mem_erase_of_ne h
  · rfl

def blocked (turn source declared now actor family : Nat) (inHand : Bool) : Prop :=
  inHand = true ∧ turn = now ∧ source = actor ∧ declared = family

theorem expires {turn now} (h : turn ≠ now) (s d a f hand) :
    ¬ blocked turn s d now a f hand := fun b => h b.2.1

theorem no_gear (t s d n a f) : ¬ blocked t s d n a f false := by simp [blocked]
theorem source_only {t s d n a f hand} (b : blocked t s d n a f hand) :
    s = a ∧ d = f := b.2.2

end OpenSha.Msgs4084
