import OpenSha.Ruleset.Authority
import OpenSha.Ruleset.Observation

/-!
Only a rule that writes its own key can declare a match-long marker.
Turn changes may occur several times within one submission. Filter out
the ordinary turn markers and replay the persistent writes in journal
order. This also checks the intermediate views used by live guards.
-/
namespace OpenSha.Ruleset

theorem Program.writesMark_iff (p : Program) (id : Nat) :
    p.writesMark id = true ↔ p.mentions (.mark id) := by
  induction p with
  | skip => simp [writesMark, mentions]
  | act op => cases op <;> simp [writesMark, mentions]
  | seq a b ha hb | branch _ a b ha hb | ask a b ha hb =>
    simp [writesMark, mentions, ha, hb]

namespace MarkLedger

def writer (b : Library) (k : Key) : Bool :=
  (lookup b k).any (fun r => r.replace.isNone && r.body.writesMark k.id)

def persistent (b : Library) (k : Key) : Bool :=
  (lookup b k).any (fun r => r.markScope?.isSome)

def retained (b : Library) (marks : List Key) := marks.filter (persistent b)

theorem retained_iff {b : Library} {keys : List Key} {k : Key} :
    k ∈ retained b keys ↔ k ∈ keys ∧ persistent b k = true := List.mem_filter

theorem persistent_writer {b : Library} {k : Key} (valid : approved b)
    (keep : persistent b k = true) :
    ∃ r ∈ b, r.id = k.id ∧ r.markScope? = some .«match» ∧
      r.replace = none ∧ r.body.mentions (.mark k.id) := by
  unfold persistent at keep
  cases eq : lookup b k with
  | none => simp [eq] at keep
  | some r =>
    have mem := List.mem_of_find?_eq_some eq
    have id : r.id = k.id := by
      have same := List.find?_some eq
      exact beq_iff_eq.mp same
    have scope : r.markScope? = some .«match» := by
      cases h : r.markScope? with
      | none => simp [eq,h] at keep
      | some value => cases value; rfl
    have all : b.all Rule.ok := (Bool.and_eq_true _ _).mp valid |>.2
    have ok := List.all_eq_true.mp all r mem
    simp only [Rule.ok, Bool.and_eq_true] at ok
    refine ⟨r, mem, id, scope, ?_⟩
    simpa [scope, id, Program.writesMark_iff] using ok.1.2

def issued (k : Key) : Observation := .step (.automatic (.execute k (.mark k.id)))

private def write : Observation → Option Key
  | .step (.automatic (.execute k (.mark n))) => if n = k.id then some k else none
  | _ => none

private theorem write_iff (o : Observation) (k : Key) :
    write o = some k ↔ issued k = o := by
  unfold issued
  cases o with
  | step label =>
    cases label with
    | automatic note =>
      cases note with
      | execute key op =>
        cases op with
        | mark n =>
          by_cases h : key = k
          · subst key; simp [write, eq_comm]
          · simp [write, h, Ne.symm h]
        | _ => simp [write]
      | _ => simp [write]
    | _ => simp [write]
  | _ => simp [write]

private def update (b : Library) (held : List Key) (o : Observation) : List Key :=
  match write o with
  | some k => if persistent b k && !held.contains k then k :: held else held
  | none => held

private theorem update_iff (b : Library) (held : List Key) (o : Observation) (k : Key)
    (keep : persistent b k = true) :
    k ∈ update b held o ↔ k ∈ held ∨ issued k = o := by
  rw [← write_iff]
  unfold update
  cases write o with
  | none => simp
  | some j =>
    by_cases h : k = j
    · subst j
      by_cases mem : k ∈ held <;> simp [keep, List.contains_iff_mem, mem]
    · simp [h, Ne.symm h]
      split <;> simp [h]

def agrees (b : Library) (seats : Nat) (held : List Key) : Observation → Bool
  | .begin v _ | .output v | .query v .. => decide (retained b v.marks = held)
  | .step (.automatic (.execute k (.mark n))) =>
    k.owner < seats && n == k.id && writer b k
  | _ => true

def walk (b : Library) (seats : Nat) (held : List Key) : List Observation → Option (List Key)
  | [] => some held
  | o :: tail =>
    if agrees b seats held o then walk b seats (update b held o) tail else none

def check (b : Library) (seats : Nat) (before after : List Key) (journal : List Observation) : Bool :=
  decide (walk b seats (retained b before) journal = some (retained b after))

theorem walk_iff {b : Library} {seats : Nat} {held final : List Key} {journal : List Observation}
    (ok : walk b seats held journal = some final) {k : Key} (keep : persistent b k = true) :
    k ∈ final ↔ k ∈ held ∨ issued k ∈ journal := by
  induction journal generalizing held with
  | nil => simp [walk] at ok; simp [ok]
  | cons o tail ih =>
    rw [walk] at ok
    split at ok
    · rw [ih ok, update_iff _ _ _ _ keep, List.mem_cons, or_assoc]
    · contradiction

/-- Both directions hold for the complete owner/key pair. A write by
    another seat using the same definition cannot create this marker. -/
theorem exact {b : Library} {seats : Nat} {before after : List Key} {journal : List Observation}
    (ok : check b seats before after journal = true) {k : Key} (keep : persistent b k = true) :
    k ∈ after ↔ k ∈ before ∨ issued k ∈ journal := by
  have replayed := of_decide_eq_true ok
  simpa [retained_iff, keep] using walk_iff replayed keep

end MarkLedger
end OpenSha.Ruleset
