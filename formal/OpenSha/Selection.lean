import OpenSha.State

namespace OpenSha.Selection

def candidate (s : Frame) (i : Nat) := s.pool[s.actor]?.bind (fun row => (row.take s.count)[i]?)

def remaining (s : Frame) (name : String) :=
  if s.reviewed? = some true then s.pool.map (·.erase name) else s.pool

def check (s t : Frame) (i : Nat) : Bool :=
  if s.prompt = 1 then
    match candidate s i with
    | none => false
    | some n =>
      (t.generals == s.generals.set s.actor n) &&
      if s.revision + 1 < s.people.length then
        t.prompt == 1 && t.pool == remaining s n && t.draw == s.draw
      else
        t.prompt != 1 && t.owner == s.first && t.turn == 1 &&
        decide ("" ∉ t.generals) && decide t.generals.Nodup
  else t.prompt != 1 && t.generals == s.generals

def Valid (s t : Frame) (i : Nat) : Prop :=
  if s.prompt = 1 then
    ∃ n, candidate s i = some n ∧ t.generals = s.generals.set s.actor n ∧
      if s.revision + 1 < s.people.length then
        t.prompt = 1 ∧ t.pool = remaining s n ∧ t.draw = s.draw
      else
        t.prompt ≠ 1 ∧ t.owner = s.first ∧ t.turn = 1 ∧
        "" ∉ t.generals ∧ t.generals.Nodup
  else t.prompt ≠ 1 ∧ t.generals = s.generals

theorem check_iff (s t : Frame) (i : Nat) : check s t i = true ↔ Valid s t i := by
  unfold check Valid
  split
  · cases candidate s i with
    | none => simp
    | some name =>
      by_cases h : s.revision + 1 < s.people.length <;> simp [h, and_assoc]
  · simp

theorem chosen {s t : Frame} {i : Nat} (safe : s.Safe) (draft : s.prompt = 1)
    (step : Valid s t i) :
    ∃ n ∈ Roster.identityNames, candidate s i = some n ∧ t.generals[s.actor]? = some n ∧
      ∀ j, j ≠ s.actor → t.generals[j]? = s.generals[j]? := by
  have h := safe.draft
  rw [Frame.DraftOK, if_pos draft] at h
  rw [Valid, if_pos draft] at step
  obtain ⟨name,cand,updates,_⟩ := step
  have selected := cand
  unfold candidate at selected
  cases row : s.pool[s.actor]? with
  | none => simp [row] at selected
  | some names =>
    simp only [row, Option.bind_some] at selected
    have found := List.mem_of_getElem? row
    have known := h.2.2.1 name (List.mem_flatten.mpr ⟨names,found,List.mem_of_mem_take (List.mem_of_getElem? selected)⟩)
    have bound : s.actor < s.generals.length := by
      rw [Frame.generals,List.length_map]
      exact (Frame.acting_seat safe (by
        have := safe.prompt
        unfold Frame.PromptOK Checks.BoundaryOK at this
        omega)).1
    refine ⟨name,known,cand,?_,?_⟩
    · simp [updates,List.getElem?_set,bound]
    · intro j ne
      simp [updates,List.getElem?_set,ne,Ne.symm ne]

theorem completed {s t : Frame} {i : Nat} (draft : s.prompt = 1)
    (step : Valid s t i) (done : t.prompt ≠ 1) (valid : s.Safe) :
    s.revision + 1 = s.people.length ∧ t.owner = s.first ∧ t.turn = 1 ∧
    "" ∉ t.generals ∧ t.generals.Nodup := by
  have h := valid.draft
  rw [Frame.DraftOK, if_pos draft] at h
  rw [Valid, if_pos draft] at step
  obtain ⟨_,_,_,go⟩ := step
  split at go
  · exact (done go.1).elim
  · exact ⟨by omega,go.2⟩

end OpenSha.Selection
