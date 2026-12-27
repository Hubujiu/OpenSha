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
  lionEnabled : Bool := false
  vineEnabled : Bool := false
  rescueEnabled : Bool := false
  rescueOffer : List Nat := []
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
    let lionEnabled ← rolloutFlag j "lionEnabled"
    let vineEnabled ← rolloutFlag j "vineEnabled"
    let rescueEnabled ← rolloutFlag j "rescueEnabled"
    let rescueOffer ← match j.getObjVal? "rescueOffer" with
      | .ok value => Lean.fromJson? (α := List Nat) value
      | .error _ => .ok []
    pure ⟨issued, offer, shieldEnabled, baguaEnabled, lionEnabled, vineEnabled, rescueEnabled, rescueOffer⟩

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

private def decodedLion (raw : String) : Option Bool := do
  let j ← (Lean.Json.parse raw).toOption
  let state ← (Lean.fromJson? (α := JingxieState) j).toOption
  pure state.lionEnabled

#guard decodedLion "{\"issued\":[],\"offer\":[]}" == some false
#guard decodedLion "{\"issued\":[],\"offer\":[],\"lionEnabled\":true}" == some true
#guard decodedLion "{\"issued\":[],\"offer\":[],\"lionEnabled\":false}" == some false
#guard decodedLion "{\"issued\":[],\"offer\":[],\"lionEnabled\":null}" == none
#guard decodedLion "{\"issued\":[],\"offer\":[],\"lionEnabled\":1}" == none
#guard decodedLion "{\"issued\":[],\"offer\":[],\"lionEnabled\":\"true\"}" == none

private def decodedVine (raw : String) : Option Bool := do
  let j ← (Lean.Json.parse raw).toOption
  let state ← (Lean.fromJson? (α := JingxieState) j).toOption
  pure state.vineEnabled

#guard decodedVine "{\"issued\":[],\"offer\":[]}" == some false
#guard decodedVine "{\"issued\":[],\"offer\":[],\"vineEnabled\":true}" == some true
#guard decodedVine "{\"issued\":[],\"offer\":[],\"vineEnabled\":false}" == some false
#guard decodedVine "{\"issued\":[],\"offer\":[],\"vineEnabled\":null}" == none
#guard decodedVine "{\"issued\":[],\"offer\":[],\"vineEnabled\":1}" == none
#guard decodedVine "{\"issued\":[],\"offer\":[],\"vineEnabled\":\"true\"}" == none

private def decodedRescue (raw : String) : Option (Bool × List Nat) := do
  let j ← (Lean.Json.parse raw).toOption
  let state ← (Lean.fromJson? (α := JingxieState) j).toOption
  pure (state.rescueEnabled,state.rescueOffer)
#guard decodedRescue "{\"issued\":[],\"offer\":[]}" == some (false,[])
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueEnabled\":true,\"rescueOffer\":[148]}" == some (true,[148])
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueEnabled\":null}" == none
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueEnabled\":1}" == none
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueEnabled\":\"true\"}" == none
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueOffer\":null}" == none
#guard decodedRescue "{\"issued\":[],\"offer\":[],\"rescueOffer\":[\"148\"]}" == none

end OpenSha
