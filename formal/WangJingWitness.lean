import Lean
open Lean
namespace WangJingWitness

structure Move where
  id : Nat
  src : Nat
  dst : Nat
  deriving FromJson, DecidableEq
structure Mark where
  target : Nat
  hp : Int
  turn : Nat
  deriving FromJson, DecidableEq
structure Delta where
  kind : Nat
  amount : Nat
  deriving FromJson
structure Row where
  kind : String
  seed : Nat
  originRev : Nat
  originSeq : Nat
  actionChoice : Nat
  actionCard : Nat
  ownerKey : String
  owner : Nat
  actor : Nat
  promptActor : Nat
  stamp : Nat
  rev : Nat
  nextRev : Nat
  turn : Nat
  nextTurn : Nat
  phase : String
  action : String
  name : String
  raw : String
  family : String
  hp : Int
  cap : Int
  livingHp : List Int
  target : Nat
  source : Nat
  card : Nat
  costs : List Nat
  beforeHand : List Nat
  beforeFlags : List String
  afterFlags : List String
  transfers : List Move
  beforeMarks : List Mark
  afterMarks : List Mark
  chosen : List Nat
  finalTarget : Nat
  resolving : List Nat
  originActor : Nat
  originCard : Nat
  originTarget : Nat
  cue : Nat
  drawCount : Nat
  targetHp : Int
  closeTurn : Nat
  closeActor : Nat
  closeBaseHp : Int
  closeCap : Int
  closeDeltas : List Delta
  deriving FromJson
structure Batch where
  positive : List Row
  negative : List Row
  knownSelfConsistent : List Row
  anchorNegative : List Row
  deriving FromJson
structure CanonicalSave where
  version : Nat
  seed : Nat
  scenario : String
  moves : List (List Json)
  deriving FromJson

def hand (seat : Nat) := 3 + 4*seat
def oneCost (r : Row) :=
  r.costs == [r.card] && r.beforeHand.contains r.card &&
  r.family == "基本" && r.raw != r.name &&
  (r.transfers.filter fun x => x.id == r.card && x.src == hand r.owner && x.dst == 2).length == 1
def actorOK (r : Row) :=
  r.ownerKey == "msgs-13875-classic" && r.actor == r.promptActor &&
  r.stamp == r.rev && r.nextRev == r.rev+1
def currentBudget (r : Row) (key : String) :=
  !r.beforeFlags.contains key && (r.turn != r.nextTurn || r.afterFlags.contains key)
def drawn (r : Row) (n : Nat) :=
  r.drawCount == n &&
  (r.transfers.filter fun m => m.src == 0 && m.dst == hand r.owner).length == n
def marked (r : Row) := r.beforeMarks.any fun m => m.target == r.target
def costNames (r : Row) :=
  if r.kind == "slash" then
    r.name == "杀" && (decide (r.hp >= r.cap) || r.livingHp.any fun hp => decide (hp < r.hp))
  else (if r.kind == "dodge" then r.name == "闪" else r.name == "无懈可击") && decide (r.hp < r.cap)
def convertOK (r : Row) := r.actor == r.owner && (r.action == "play" || r.action == "respond") &&
  oneCost r && costNames r && currentBudget r ("wangjing/zujin/" ++ r.name) && r.cue == 1
def giftOK (r : Row) := r.actor == r.owner && r.phase == "prepare" && r.action == "choose" &&
  r.target != r.owner && !r.costs.isEmpty && decide r.costs.Nodup &&
  r.costs.all (fun id => r.beforeHand.contains id) &&
  (r.transfers.filter fun m => m.src == hand r.owner && m.dst == hand r.target).map Move.id == r.costs &&
  r.afterMarks == (r.beforeMarks.filter fun m => m.target != r.target) ++ [⟨r.target,r.targetHp,r.turn⟩] && r.cue == 1
def redirectOK (r : Row) := r.actor == r.owner && r.action == "choose" &&
  r.target != r.owner && r.source != r.owner && marked r &&
  r.chosen == [r.target] && ["杀","决斗"].contains r.name &&
  r.originActor == r.source && r.originCard == r.card && r.originTarget == r.target &&
  r.resolving.contains r.card && r.finalTarget == r.owner &&
  currentBudget r "wangjing/jiejian/redirect" && drawn r 1 && r.cue == 1
def hpStep (cap : Int) (hp : Int) (d : Delta) :=
  if d.kind == 0 || d.kind == 1 then hp - Int.ofNat d.amount
  else if d.kind == 2 then min cap (hp + Int.ofNat d.amount)
  else hp
def rewardOK (r : Row) :=
  match r.beforeMarks.find? (fun m => m.target == r.target) with
  | none => false
  | some m => r.closeActor == r.target && decide (r.closeTurn < r.nextTurn) &&
    decide (m.turn < r.closeTurn) && r.target != r.owner &&
    r.closeDeltas.all (fun d => decide (d.kind <= 2)) &&
    r.closeDeltas.foldl (hpStep r.closeCap) r.closeBaseHp == r.targetHp &&
    decide (r.targetHp > 0) &&
    !(r.afterMarks.contains m) &&
    (if r.kind == "reward" then decide (r.targetHp >= m.hp) && drawn r 2 && r.cue == 1
      else decide (r.targetHp < m.hp) && drawn r 0 && r.cue == 0)
def valid (r : Row) := actorOK r &&
  if ["slash","dodge","counter"].contains r.kind then convertOK r
  else if r.kind == "give" then giftOK r
  else if r.kind == "redirect" then redirectOK r
  else if r.kind == "reward" || r.kind == "noReward" then rewardOK r
  else false
/-- This verifier consumes the genuine compact action stream separately
from local witness rows. No source field supplied by the row can replace
the actual prior paid play command. -/
def natAt (xs : List Json) (i : Nat) : Option Nat :=
  match xs[i]? with
  | none => none
  | some j => match (fromJson? j : Except String Nat) with
    | .ok n => some n
    | .error _ => none
def tagOK (name : String) (tag : Nat) :=
  if name == "choose" then tag == 0
  else if name == "activate" then tag == 1
  else if name == "play" then tag == 2 || tag == 8
  else if name == "recast" then tag == 3
  else if name == "end" then tag == 4
  else if name == "discard" then tag == 5
  else if name == "respond" then tag == 6 || tag == 9
  else if name == "pass" then tag == 7
  else false
def latestPlay : List (List Json) → Nat → Nat → Option (Nat × List Json) → Option (Nat × List Json)
  | [], _, _, last => last
  | x::xs, card, rev, last =>
    latestPlay xs card (rev+1)
      (if (natAt x 2 == some 2 || natAt x 2 == some 8) && natAt x 3 == some card then some (rev,x) else last)
def anchored (saves : List CanonicalSave) (r : Row) : Bool :=
  match saves.find? (fun s => s.seed == r.seed) with
  | none => false
  | some s =>
    s.version == 3 && s.scenario == "identity-wangjing-jiejian-reward-preflight-5" &&
    (match s.moves[r.rev]? with
    | none => false
    | some a => natAt a 0 == some r.stamp && natAt a 1 == some r.actor &&
      tagOK r.action ((natAt a 2).getD 99) &&
      (r.action != "choose" || natAt a 3 == some r.actionChoice) &&
      ((r.action != "play" && r.action != "respond") || natAt a 3 == some r.actionCard)) &&
    (if r.kind != "redirect" then true else
      match latestPlay (s.moves.take r.rev) r.card 1 none with
      | none => false
      | some (rev,a) =>
        rev == r.originRev && natAt a 0 == some (rev-1) &&
        natAt a 1 == some r.source && natAt a 1 == some r.originActor &&
        natAt a 3 == some r.originCard && natAt a 4 == some r.originTarget &&
        natAt a 4 == some r.target)
structure EffectArchive where
  seed : Nat
  trace : List Json
  deriving FromJson
def field (j : Json) (k : String) : Option Json :=
  match j.getObjVal? k with
  | .ok x => some x
  | .error _ => none
def decodeField (α : Type) [FromJson α] (j : Json) (k : String) : Option α :=
  match field j k with
  | none => none
  | some x => match (fromJson? x : Except String α) with
    | .ok v => some v
    | .error _ => none
def nf := decodeField Nat
def sf := decodeField String
def jf (j : Json) (k : String) := (decodeField (List Json) j k).getD []
def paidPrefix (archives : List EffectArchive) (r : Row) : Bool :=
  if r.kind != "redirect" then true else
  match archives.find? (fun a => a.seed == r.seed) with
  | none => false
  | some a =>
    match a.trace[r.originRev-1]?, a.trace[r.rev]? with
    | some origin, some current =>
      let act := (field origin "action").getD Json.null
      let moves := (decodeField (List Move) origin "transfers").getD []
      let events := jf origin "events"
      let beforePrompt := (field current "beforePrompt").getD Json.null
      let opt := ((jf beforePrompt "options").head?).getD Json.null
      let step := ((jf opt "steps").head?).getD Json.null
      let u := (field step "use").getD Json.null
      nf origin "rev" == some r.originRev &&
      sf act "type" == some "play" && nf act "at" == some (r.originRev-1) &&
      nf act "actor" == some r.source && nf act "card" == some r.card && nf act "target" == some r.target &&
      (moves.filter fun x => x.id == r.card && x.src == hand r.source && x.dst == 2).length == 1 &&
      events.any (fun e => sf e "type" == some "play" && nf e "seq" == some r.originSeq &&
        nf e "actor" == some r.source && nf e "card" == some r.card && nf e "target" == some r.target) &&
      ((decodeField (List Nat) origin "resolving").getD []).contains r.card &&
      sf beforePrompt "kind" == some "pick" && nf beforePrompt "actor" == some r.owner &&
      sf step "kind" == some "wangRedirect" && nf step "actor" == some r.owner &&
      nf u "actor" == some r.source && nf u "card" == some r.card && nf u "target" == some r.target &&
      decodeField (List Nat) u "wangTargets" == some [r.target]
    | _, _ => false
end WangJingWitness

def main (args : List String) : IO Unit := do
  let some file := args[0]? | throw (IO.userError "usage: WangJingWitness trace.json")
  let some anchorFile := args[1]? | throw (IO.userError "missing genuine action archive")
  let some replacementFile := args[2]? | throw (IO.userError "missing replacement archive negative control")
  let some prefixFile := args[3]? | throw (IO.userError "missing trusted effect trace")
  let some falsePrefixFile := args[4]? | throw (IO.userError "missing substituted effect trace control")
  let s ← IO.FS.readFile (System.FilePath.mk file)
  let verified ← IO.Process.output {cmd := "node", args := #["tools/wang-zujin-preflight/verify-archive.mjs", anchorFile]}
  unless verified.exitCode == 0 do throw (IO.userError verified.stderr)
  IO.println verified.stderr
  let a := verified.stdout
  let decoded : Except String (List WangJingWitness.CanonicalSave) := (Json.parse a).bind (fun j => fromJson? j)
  let saves ← match decoded with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  let vp ← IO.Process.output {cmd := "node", args := #["tools/wang-zujin-preflight/verify-prefix.mjs", prefixFile]}
  unless vp.exitCode == 0 do throw (IO.userError vp.stderr)
  IO.println vp.stderr
  let pp : Except String (List WangJingWitness.EffectArchive) := (Json.parse vp.stdout).bind (fun j => fromJson? j)
  let prefixes ← match pp with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  let parsed : Except String WangJingWitness.Batch := (Json.parse s).bind (fun j => fromJson? j)
  let batch ←
    match parsed with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  for r in batch.positive do
    unless WangJingWitness.valid r && WangJingWitness.anchored saves r && WangJingWitness.paidPrefix prefixes r do
      throw (IO.userError s!"positive rejected: {r.kind} rev={r.rev}")
  for r in batch.negative do
    if WangJingWitness.valid r then
      throw (IO.userError s!"negative accepted: {r.kind} rev={r.rev}")
  for r in batch.knownSelfConsistent do
    unless WangJingWitness.valid r do
      throw (IO.userError "expected local consistency counterexample changed")
    if WangJingWitness.anchored saves r then throw (IO.userError "source forgery passed canonical anchor")
    if WangJingWitness.paidPrefix prefixes r then throw (IO.userError "source forgery passed trusted paid prefix")
  for r in batch.anchorNegative do
    unless WangJingWitness.valid r do throw (IO.userError "expected local origin-index counterexample changed")
    if WangJingWitness.anchored saves r then throw (IO.userError "false origin index passed canonical anchor")
  let replaced ← IO.FS.readFile (System.FilePath.mk replacementFile)
  let replacedDecoded : Except String (List WangJingWitness.CanonicalSave) := (Json.parse replaced).bind (fun j => fromJson? j)
  let replacedSaves ← match replacedDecoded with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  unless batch.knownSelfConsistent.any (WangJingWitness.anchored replacedSaves) do
    throw (IO.userError "expected whole-archive substitution counterexample changed")
  let rejected ← IO.Process.output {cmd := "node", args := #["tools/wang-zujin-preflight/verify-archive.mjs", replacementFile]}
  if rejected.exitCode == 0 || !rejected.stderr.startsWith "Pinned canonical save digest mismatch" then
    throw (IO.userError "whole-archive substitution passed pinned digest")
  IO.println "Whole-archive substitution: old action anchor accepted; pinned canonical digest rejected"
  let falseVP ← IO.Process.output {cmd := "node", args := #["tools/wang-zujin-preflight/verify-prefix.mjs", falsePrefixFile]}
  if falseVP.exitCode == 0 || !falseVP.stderr.startsWith "Pinned effect trace digest mismatch" then
    throw (IO.userError "substituted effect prefix passed pinned digest")
  IO.println s!"Trusted paid prefix: {(batch.positive.filter fun r => r.kind == "redirect").length} actual redirect origin checked, {batch.knownSelfConsistent.length} forged source rejected, replaced trace archive rejected"
  IO.println s!"Independent action anchor: {batch.positive.length} positive, {batch.knownSelfConsistent.length + batch.anchorNegative.length} self-consistent anchor forgeries rejected"
  IO.println s!"Wang Jing independent local frame checks: {batch.positive.length} positive, {batch.negative.length} negative rejected; {batch.knownSelfConsistent.length} known self-consistent source forgery accepted (NOT acceptance)"
