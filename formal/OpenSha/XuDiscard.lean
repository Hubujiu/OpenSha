import OpenSha.Intent

namespace OpenSha.Closing

def xuCards (s : Frame) := ((s.xj.bind fun x => x.marks[s.owner]?).getD [])
def xuHand (s : Frame) := (s.people[s.owner]?.map Person.hand).getD []
def xuSeats (s : Frame) := (s.windows.head?.map Windows.Window.seats).getD []
def xuGiver (s : Frame) := (List.range s.people.length).find? fun i =>
  (s.people[i]?).any fun p => p.general == "msgs-2584-classic" && p.life == 0

def xuRescue (s : Frame) : Bool :=
  s.xj.isSome && s.phase == 4 && s.prompt == 5 && s.count == 0 && s.demand == 4 &&
  s.owner == s.patient && (s.people[s.owner]?).any (fun p => p.life == 1 && p.hp == 0) &&
  (xuCards s).isEmpty && s.windows.length == 1 &&
  s.windows.head?.any (fun w => w.kind == 1 && w.subject == s.owner && w.seats.head? == some s.actor)

-- Exactly one last-mark exit can interrupt the discarder. Reserve at
-- most five rescue replies, one extra discard and the triggering step.
def xuCredit (s : Frame) : Nat :=
  if xuRescue s then (xuHand s).length + (xuSeats s).length
  else if (xuCards s).isEmpty || (xuGiver s).isNone then 0 else 7

def xuAction (s : Frame) (c : Command) : Bool :=
  xuRescue s || (s.prompt == 4 && (xuGiver s).isSome && xuCards s == [c.costs.headD 162])

def xuPaid (s t : Frame) (c : Command) : Bool :=
  if xuRescue s then c.kind == 6 || c.kind == 7 else
  c.kind == 5 && s.actor == s.owner &&
  t.transfers.head? == some ⟨c.costs.headD 162,3+4*s.owner,1,false⟩ &&
  (t.people[s.owner]?).any (fun p => p.changes.head? == some ⟨1,1⟩)

def xuContinue (s t : Frame) (c : Command) : Bool :=
  let aid := xuRescue s
  let kept := if aid then xuHand s else (xuHand s).erase (c.costs.headD 162)
  t.owner == s.owner && t.phase == 4 && (xuCards t).isEmpty &&
  (s.people[s.owner]?).any fun (p : Person) => (t.people[s.owner]?).any fun (q : Person) =>
    if xuRescue t then
      q.hand == kept &&
      if aid then c.kind == 7 && t.transfers.isEmpty && q.changes.isEmpty &&
        decide ((xuSeats t).length < (xuSeats s).length) &&
        xuSeats t == (xuSeats s).drop ((xuSeats s).length - (xuSeats t).length)
      else p.hp == (1:Int) && q.changes.length == 1 && t.transfers.length == 1
    else t.prompt == 4 && t.actor == s.owner && q.life == 0 && decide (t.count > 0) &&
      if aid then c.kind == 6 && q.hp == (1:Int) && q.changes.head? == some ⟨2,1⟩
      else match xuGiver s,t.transfers.getLast? with
        | some i,some draw =>
          decide (p.hp > (1:Int)) && q.hp == (p.hp - (1:Int)) && q.changes.length == 1 &&
          draw.src == 0 && draw.dst == 3+4*i && !draw.bottom &&
          t.transfers.tail.dropLast.all (fun m => m.src == 1 && m.dst == 0) &&
          q.hand == kept ++ (if i == s.owner then [draw.id] else []) &&
          t.count == s.count + (if i == s.owner then 1 else 0)
        | _,_ => false

def xuOutcome (s t : Frame) (c : Command) (past : Bool) : Bool :=
  let aid := xuRescue s
  let giver := (List.range s.people.length).find? fun i =>
    (s.people[i]?).any fun p => p.general == "msgs-2584-classic" && p.life != 2
  giver.any fun i =>
    if xuRescue t then !past else
    (t.people[s.owner]?).any fun (q : Person) =>
      (t.result != 0 || (i == s.owner && q.life == 2) ||
        t.transfers.any (fun m => m.src == 0 && m.dst == 3+4*i && !m.bottom)) &&
      if aid && c.kind == 6 then
        let size := ((xuHand s).filter fun id => !c.costs.contains id).length + (if i == s.owner then 1 else 0)
        q.life == 0 && q.hp == (1:Int) && q.changes.head? == some ⟨2,1⟩ &&
          (if past then decide (size ≤ 1) else size == t.count + 1)
      else !past || (q.life == 2 && (q.changes[if aid then 0 else 1]?).any (fun h => h.kind == 4) &&
          (aid || (s.people[s.owner]?).any (fun p => p.hp == (1:Int))))

end OpenSha.Closing
