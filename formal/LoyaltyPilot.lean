import OpenSha
import OpenSha.TrialDeck

/- Direct single physical slash and dodge only. This check is deliberately
   outside Kernel.accepts. It cannot grant a discard recovery in a match. -/
open Lean OpenSha
namespace LoyaltyPilot

structure Sample where
  initial : Frame
  before : List Entry
  slash : Entry
  dodge : Entry
  proposed : Routing.Move
  deriving FromJson

def issue (s : Frame) (x y : Entry) : Option Routing.Move := do
  let a := x.action
  let b := y.action
  let [i] := a.costs | none
  let [j] := b.costs | none
  guard (Kernel.accepts s x && Kernel.accepts x.next y)
  guard (s.owner == a.actor && a.kind == 2 && a.name == "" && Deck.face i == "杀")
  guard (a.targets == [b.actor] && x.next.demand == 1 && x.next.actor == b.actor)
  guard (b.kind == 6 && b.name == "" && Deck.face j == "闪")
  guard (y.next.turn == s.turn && y.next.owner == s.owner && y.next.prompt == 3)
  guard (x.next.transfers == [⟨i,3+4*s.owner,2,false⟩])
  guard (y.next.transfers == [⟨j,3+4*b.actor,2,false⟩,⟨j,2,1,false⟩,⟨i,2,1,false⟩])
  return ⟨j,1,3+4*s.owner,false⟩

def recover (p : Piles.Piles) (ticket : Option Routing.Move) (m : Routing.Move) :=
  if ticket == some m then TrialDeck.step p m else none

theorem exact {p t : Piles.Piles} {ticket : Option Routing.Move} {m : Routing.Move}
    (ok : recover p ticket m = some t) : ticket = some m := by
  unfold recover at ok
  split at ok
  · simpa using ‹(ticket == some m) = true›
  · contradiction

theorem order {p t : Piles.Piles} {ticket : Option Routing.Move} {m : Routing.Move}
    (ok : recover p ticket m = some t) (src : m.src = 1) (dst : Attachments.zone m.dst = 3) :
    p.sweeping = false ∧ m.id ∈ p.waste ∧ t.waste = p.waste.erase m.id ∧ t.stock = p.stock := by
  have h := exact ok
  subst ticket
  apply TrialDeck.recover _ src dst
  simpa [recover] using ok

def check (r : Sample) : Bool := Id.run do
  let some s := Kernel.audited r.initial r.before false | return false
  let ticket := issue s r.slash r.dodge
  let last := r.dodge.next
  let p : Piles.Piles := ⟨last.draw.reverse,last.discard.reverse,false⟩
  let m := r.proposed
  let some t := recover p ticket m | return false
  return (Piles.step p m).isNone && (recover t ticket m).isNone &&
    (recover p none m).isNone && (recover p ticket {m with dst := m.dst+4}).isNone &&
    (recover p ticket {m with id := r.slash.action.costs.headD 0}).isNone &&
    (recover {p with sweeping := true} ticket m).isNone

end LoyaltyPilot

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "Expected private sample")
  let sample ← IO.ofExcept <| (Json.parse (← IO.FS.readFile path)) >>= fromJson? (α := LoyaltyPilot.Sample)
  unless LoyaltyPilot.check sample do throw (IO.userError "Unverified direct response")
  IO.println "Checked isolated physical dodge recovery and rejected substitutions."
