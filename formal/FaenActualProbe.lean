import OpenSha.Kernel
open Lean OpenSha

structure FaenPair where
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving Lean.FromJson

structure FaenSample where
  seed : Nat
  decline : Bool
  actor : Nat
  target : Nat
  seq : Nat
  triggerType : String
  active : Bool
  editIndex : Nat
  triggerPair : FaenPair
  offerPair : FaenPair
  deriving Lean.FromJson

def FaenSample.statusWitness (sample : FaenSample) : Bool :=
  let p := sample.triggerPair
  match p.before.people[sample.target]?, p.entry.next.people[sample.target]? with
  | some old, some newPerson =>
    let rs := OpenSha.Kernel.inUse p.before p.entry.action
    let cards := OpenSha.Kernel.activeCards p.before p.entry.next
    ((Status.run rs cards old.status (newPerson.edits.take sample.editIndex)).bind fun prior =>
      (newPerson.edits[sample.editIndex]?).bind fun edit =>
        (Status.step rs cards prior edit).map fun afterEdit =>
          if sample.triggerType == "link" then
            sample.active && edit.kind == 0 && !prior.linked && afterEdit.linked
          else sample.triggerType == "flip" && [2,4,5,6,7,8,9].contains edit.kind &&
            prior.faceDown != afterEdit.faceDown && afterEdit.faceDown == sample.active).getD false
  | _,_ => false

def FaenSample.offerWitness (sample : FaenSample) : Bool :=
  let p := sample.offerPair
  let cmd := p.entry.action
  let t := p.entry.next
  let flag := "msgs-3338-classic/sk-3340/" ++ toString sample.seq
  let expected := min 1 (p.before.draw.length+p.before.discard.length)
  let got := (t.transfers.find? (fun m => !(m.src == 1 && m.dst == 0)))
  p.before.prompt == 2 && p.before.count == 2 && p.before.actor == sample.actor &&
    (p.before.people[sample.actor]?).any (fun h => h.general == "msgs-3338-classic" && h.life == 0) &&
    (p.before.people[sample.target]?).any (fun h => h.life == 0) &&
    cmd.actor == sample.actor && cmd.kind == 0 && cmd.choice == (if sample.decline then 1 else 0) &&
    !p.before.flags.contains flag && (t.turn != p.before.turn || t.flags.contains flag) &&
    (sample.decline || (expected == 1 && got.any (fun m => m.src == 0 && m.dst == 3+4*sample.target && !m.bottom)))

def FaenSample.audit (sample : FaenSample) : Bool :=
  sample.triggerPair.entry.next.revision <= sample.offerPair.before.revision &&
    OpenSha.Kernel.accepts sample.triggerPair.before sample.triggerPair.entry &&
    OpenSha.Kernel.accepts sample.offerPair.before sample.offerPair.entry &&
    sample.statusWitness && sample.offerWitness

def demandReject (label : String) (sample : FaenSample) : IO Unit :=
  if sample.audit then throw (IO.userError ("negative accepted " ++ label))
  else IO.println ("FAEN_LEAN_REJECT " ++ label)

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected actual fixture path")
  let j ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let rows ← IO.ofExcept (j.getObjVal? "cases")
  let cases : Array FaenSample ← IO.ofExcept (fromJson? rows)
  unless cases.size == 48 do throw (IO.userError "actual offer count changed")
  let mut accepted := 0
  let mut declined := 0
  let mut linked := 0
  let mut down := 0
  let mut up := 0
  let mut negative := 0
  for sample in cases do
    unless sample.audit do throw (IO.userError ("actual Faen failed seed=" ++ toString sample.seed ++ " seq=" ++ toString sample.seq ++ " status=" ++ toString sample.statusWitness ++ " offer=" ++ toString sample.offerWitness))
    if sample.decline then declined := declined+1 else accepted := accepted+1
    if sample.triggerType == "link" then linked := linked+1 else if sample.active then down := down+1 else up := up+1
    if negative == 0 then
      demandReject "wrong-physical-index" {sample with editIndex := sample.editIndex+100}
      demandReject "wrong-status-target" {sample with target := sample.target+100}
      demandReject "wrong-branch-choice" {sample with decline := !sample.decline}
      demandReject "inactive-link" {sample with triggerType := "link", active := false}
      demandReject "wrong-trigger-type" {sample with triggerType := "unlink"}
      negative := 5
  unless accepted == 25 && declined == 23 && linked == 11 && down == 20 && up == 17 do
    throw (IO.userError "actual offer distribution changed")
  IO.println ("FAEN_LEAN_NARROW actual=48 genericKernel+statusWitness+offerWitness accept=" ++ toString accepted ++ " decline=" ++ toString declined ++ " link=" ++ toString linked ++ " flipDown=" ++ toString down ++ " flipUp=" ++ toString up ++ " negatives=" ++ toString negative)
