import OpenSha.Ruleset.Canonical
import OpenSha.Ruleset.Contract

namespace OpenSha.Ruleset
open Lean Process

structure Preview (σ : Type) where
  state : σ
  labels : List Label
  remaining : List Bool
  waiting : Option Key
  deriving ToJson

variable {σ : Type}

def Preview.prepend (l : Label) (p : Preview σ) : Preview σ :=
  { p with labels := l :: p.labels }

/-- A local player. Pause at the first unanswered question. -/
def preview : Process σ → List Bool → Preview σ
  | .done s, xs => ⟨s,[],xs,none⟩
  | .tick _ n next, xs => Preview.prepend (.automatic n) (preview (next ()) xs)
  | .ask s k _, [] => ⟨s,[],[],some k⟩
  | .ask _ k next, b :: xs => Preview.prepend (.answer k b) (preview (next b) xs)

theorem preview_run (p : Process σ) (xs : List Bool) (done : (preview p xs).waiting = none) :
    Runs p (preview p xs).labels (preview p xs).state := by
  induction p generalizing xs with
  | done s => exact .done _
  | tick s n next ih =>
    simp only [preview,Preview.prepend] at *
    exact .tick (ih () xs done)
  | ask s k next ih =>
    cases xs with
    | nil => contradiction
    | cons b xs =>
      simp only [preview,Preview.prepend] at *
      exact .ask (ih b xs done)

theorem preview_safe {I : σ → Prop} {p : Process σ} (good : p.Throughout I) (xs : List Bool) :
    I (preview p xs).state := by
  induction p generalizing xs with
  | done => exact good
  | tick _ _ _ ih => exact ih () (good.2 _) _
  | ask _ _ _ ih =>
    cases xs with
    | nil => exact good.1
    | cons b xs => exact ih b (good.2 _) xs

structure Request where
  pack : Pack
  board : Arena.Board
  event : Signal
  choices : List Bool
  deriving FromJson, ToJson

def inspectRequest (r : Request) : Except String (Preview Arena.Board) :=
  if r.pack.ok then
    if Arena.Safe r.board.people.length r.board.slots.length r.board then
      let b := r.pack.rules
      .ok (preview (start (Arena.host b) b r.event r.board) r.choices)
    else .error "invalid initial board"
  else .error "invalid rule pack"

theorem inspect_safe {r : Request} {out : Preview Arena.Board}
    (h : inspectRequest r = .ok out) :
    Arena.Safe r.board.people.length r.board.slots.length out.state := by
  unfold inspectRequest at h
  split at h <;> try contradiction
  split at h <;> try contradiction
  rename_i good
  cases h
  exact preview_safe (extension_safe (Arena.primitives_safe _ _ _) _ _ _ good) _

end OpenSha.Ruleset
