import Lean.Data.Json

namespace OpenSha

structure JingxieIssue where
  card : Nat
  issuer : Nat
  stamp : Nat
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure JingxieState where
  issued : List JingxieIssue := []
  offer : List Nat := []
  shieldEnabled : Bool := false
  baguaEnabled : Bool := false
  deriving Lean.ToJson, Repr, DecidableEq

/-- Missing rollout flags represent older replay versions. Explicit malformed values do not. -/
private def rolloutFlag (j : Lean.Json) (key : String) : Except String Bool :=
  match j.getObjVal? key with
  | .ok value => Lean.fromJson? value
  | .error _ => .ok false

instance : Lean.FromJson JingxieState where
  fromJson? j := do
    let issued ← j.getObjValAs? (List JingxieIssue) "issued"
    let offer ← j.getObjValAs? (List Nat) "offer"
    let shieldEnabled ← rolloutFlag j "shieldEnabled"
    let baguaEnabled ← rolloutFlag j "baguaEnabled"
    pure ⟨issued, offer, shieldEnabled, baguaEnabled⟩

private def decodedFlags (raw : String) : Option (Bool × Bool) := do
  let j ← (Lean.Json.parse raw).toOption
  let state ← (Lean.fromJson? (α := JingxieState) j).toOption
  pure (state.shieldEnabled, state.baguaEnabled)

#guard decodedFlags "{\"issued\":[],\"offer\":[]}" == some (false, false)
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":true}" == some (true, false)
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":true,\"baguaEnabled\":true}" == some (true, true)
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":false,\"baguaEnabled\":false}" == some (false, false)
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":null}" == none
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":1}" == none
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"shieldEnabled\":\"true\"}" == none
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"baguaEnabled\":null}" == none
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"baguaEnabled\":1}" == none
#guard decodedFlags "{\"issued\":[],\"offer\":[],\"baguaEnabled\":\"true\"}" == none
#guard decodedFlags "{\"offer\":[]}" == none
#guard decodedFlags "{\"issued\":[]}" == none
#guard decodedFlags "null" == none

end OpenSha
