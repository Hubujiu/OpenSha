import OpenSha.Ruleset.Process

namespace OpenSha.Ruleset

/-- Observable traffic between the live host and the rule interpreter.
A native operation can start another event before returning its view. -/
inductive Observation where
  | begin (initial : View) (event : Signal)
  | step (label : Process.Label)
  | output (view : View)
  | finish
  | query (view : View) (event : Signal) (lo hi result : Int)
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

end OpenSha.Ruleset
