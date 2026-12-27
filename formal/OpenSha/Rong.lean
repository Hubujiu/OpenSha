import OpenSha.Kernel

namespace OpenSha.Rong

def key := "msgs-13237-classic/sk-13244"
inductive Stage where
  | idle
  | target
  | order (seat : Nat)
  | reply (seat : Nat) (hostile : Bool)
  | take (seat : Nat)

def targets (s : Frame) := (List.range s.people.length).filter fun i =>
  i != s.owner && (s.people[i]?.map (·.life)) == some 0

def quiet (s t : Frame) :=
  t.people == s.people.map (fun p => {p with changes := [], edits := []}) && t.owner == s.owner && t.turn == s.turn &&
  t.transfers.isEmpty && t.flags == s.flags && t.rongBranch == ""

def menu (s t : Frame) (seat count : Nat) :=
  quiet s t && t.prompt == 2 && t.actor == seat && t.count == count

def finished (s t : Frame) (seat : Nat) (branch : String) :=
  t.rongBranch == branch && t.rongTarget == seat &&
    (t.turn != s.turn || t.flags.contains key)

def sources (p : Person) := (!p.hand.isEmpty).toNat + p.equipment.length + p.delays.length

-- Validate the private actor switches and bind both ballots to the public
-- outcome. A blind hand is exactly one option regardless of its size.
def walk (s : Frame) (stage : Stage) : List Entry → Bool
  | [] => true
  | e :: es =>
    let a := e.action
    let t := e.next
    let cancel := quiet s t && t.actor == s.owner && t.prompt == 3
    match stage with
    | .idle =>
      if a.kind == 1 && a.name == key then
        menu s t s.owner ((targets s).length+1) && walk t .target es
      else t.rongBranch == "" && walk t .idle es
    | .target =>
      a.kind == 0 &&
      match (targets s)[a.choice]? with
      | none => cancel && walk t .idle es
      | some i => menu s t s.owner 3 && walk t (.order i) es
    | .order i =>
      a.kind == 0 &&
        if a.choice == 2 then cancel && walk t .idle es
        else menu s t i 2 && walk t (.reply i (a.choice == 0)) es
    | .reply i hostile =>
      a.kind == 0 &&
      match s.people[i]? with
      | none => false
      | some p =>
        if a.choice == 0 then
          finished s t i (if hostile then "strike" else "wound") && walk t .idle es
        else if !hostile then
          finished s t i (if p.hand.length + p.equipment.length < 2 then "skip" else "tribute") &&
            walk t .idle es
        else if sources p == 0 then finished s t i "exchange" && walk t .idle es
        else menu s t s.owner (sources p) && walk t (.take i) es
    | .take i =>
      a.kind == 0 && finished s t i "exchange" &&
      -- Cargo can leave storage before the actual equipment transfer.
      match s.people[i]?, t.transfers.find? (fun x => x.src != 6+4*i) with
      | some p, some x =>
        x.dst == 3+4*s.owner &&
          (if !p.hand.isEmpty && a.choice == 0 then p.hand.contains x.id
           else (p.equipment ++ p.delays)[a.choice - (!p.hand.isEmpty).toNat]? == some x.id) &&
          walk t .idle es
      | _, _ => false

end OpenSha.Rong
