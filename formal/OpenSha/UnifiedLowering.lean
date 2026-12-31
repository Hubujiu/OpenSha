import OpenSha.Ruleset.Language

namespace OpenSha.UnifiedLowering
open Lean Ruleset

inductive Native where
  | logSkill (actor : Nat) (name : String)
  | draw (actor count : Nat)
  | heal (actor amount : Nat)
  | damage (source target amount : Nat) (nature : Element)
  | loseHp (target amount : Nat)
  | loseMaxHp (target amount : Nat)
  | extraTurn (target : Nat)
  | gain (actor card : Nat)
  deriving Repr, DecidableEq

inductive Plan where
  | signal (event : Signal)
  | mark (key : Key)
  | effects (steps : List Native)
  deriving Repr, DecidableEq

def subject : Operation → Option Who
  | .draw who _ | .heal who _ | .damage who _ _ | .loseHp who _ |
    .loseMaxHp who _ | .extraTurn who | .takeJudgement who => some who
  | _ => none

def lower (view : View) (event : Signal) (key : Key) (title : String) : Operation → Plan
  | .announce => .effects [.logSkill key.owner title]
  | .signal name => .signal {event with point := "signal/" ++ name, actor := key.owner}
  | .mark id => .mark ⟨key.owner, id⟩
  | operation =>
    match (subject operation).bind (Who.resolve view event key) with
    | none => .effects []
    | some target =>
      if !view.atSeat (some target) PublicSeat.alive then .effects [] else
      match operation with
      | .draw _ count => .effects [.draw target count]
      | .heal _ amount => .effects [.heal target amount]
      | .damage _ amount nature => .effects [.damage key.owner target amount nature]
      | .loseHp _ amount => .effects [.loseHp target amount]
      | .loseMaxHp _ amount => .effects [.loseMaxHp target amount]
      | .extraTurn _ => if view.extra then .effects [] else .effects [.extraTurn target]
      | .takeJudgement _ =>
        match event.card with
        | some card => if event.point == "判定牌生效后" && view.processing.contains card
          then .effects [.gain target card] else .effects []
        | none => .effects []
      | _ => .effects []

theorem owner_scoped_mark (view : View) (event : Signal) (key : Key) (title : String) (id : Nat) :
    lower view event key title (.mark id) = .mark ⟨key.owner, id⟩ := rfl

theorem signal_namespace (view : View) (event : Signal) (key : Key) (title name : String) :
    lower view event key title (.signal name) =
      .signal {event with point := "signal/" ++ name, actor := key.owner} := rfl

theorem no_recursive_extra_turn (view : View) (event : Signal) (key : Key) (title : String)
    (who : Who) (extra : view.extra = true) :
    lower view event key title (.extraTurn who) = .effects [] := by
  simp only [lower, subject, Option.bind_some, extra]
  split <;> simp

theorem missing_target_no_draw (view : View) (event : Signal) (key : Key) (title : String)
    (count : Nat) (missing : event.target = none) :
    lower view event key title (.draw .target count) = .effects [] := by
  simp [lower, subject, Who.resolve, missing]

theorem damage_attribution (view : View) (event : Signal) (key : Key) (title : String)
    (who : Who) (target amount : Nat) (nature : Element)
    (addressed : who.resolve view event key = some target)
    (living : view.atSeat (some target) PublicSeat.alive = true) :
    lower view event key title (.damage who amount nature) =
      .effects [.damage key.owner target amount nature] := by
  simp [lower, subject, addressed, living]

theorem judgement_requires_card (view : View) (event : Signal) (key : Key) (title : String)
    (who : Who) (missing : event.card = none) :
    lower view event key title (.takeJudgement who) = .effects [] := by
  simp only [lower, subject, Option.bind_some, missing]
  split <;> simp

def Native.json : Native → Json
  | .logSkill actor name => Json.mkObj [("kind", toJson "logSkill"), ("actor", toJson actor), ("name", toJson name)]
  | .draw actor count => Json.mkObj [("kind", toJson "draw"), ("actor", toJson actor), ("count", toJson count)]
  | .heal actor amount => Json.mkObj [("kind", toJson "heal"), ("actor", toJson actor), ("amount", toJson amount)]
  | .damage source target amount nature => Json.mkObj [("kind", toJson "damage"),
    ("source", toJson source), ("target", toJson target), ("damage", toJson amount),
    ("nature", toJson nature), ("spread", toJson true)]
  | .loseHp target amount => Json.mkObj [("kind", toJson "loseHp"), ("target", toJson target), ("amount", toJson amount)]
  | .loseMaxHp target amount => Json.mkObj [("kind", toJson "loseMaxHp"), ("target", toJson target), ("amount", toJson amount)]
  | .extraTurn target => Json.mkObj [("kind", toJson "extraTurn"), ("target", toJson target)]
  | .gain actor card => Json.mkObj [("kind", toJson "gain"), ("actor", toJson actor), ("card", toJson card)]

def Plan.json : Plan → Json
  | .signal event => Json.mkObj [("kind", toJson "signal"), ("event", toJson event)]
  | .mark key => Json.mkObj [("kind", toJson "mark"), ("key", toJson key)]
  | .effects steps => Json.mkObj [("kind", toJson "effects"), ("steps", toJson (steps.map Native.json))]

end OpenSha.UnifiedLowering
