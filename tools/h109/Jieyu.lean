import OpenSha.Intent
import OpenSha.TrialDeck

namespace OpenSha.Jieyu
open Routing

-- Only the recovery extension is needed. TrialDeck's bottom draw is
-- explicitly excluded, even when a forged log preserves card ownership.
def check (deal : Bool) (initial before old after waste : List Nat) (moves : List Move) : Bool :=
  (if deal then Cards.check 162 initial else initial.isEmpty) &&
  moves.all (fun m => !m.bottom || (m.src == 2 && m.dst == 0)) &&
  (TrialDeck.run ⟨(if deal then initial else before).reverse,old.reverse,false⟩ moves ==
    some ⟨after.reverse,waste.reverse,false⟩)

def Valid (deal : Bool) (initial before old after waste : List Nat) (moves : List Move) :=
  (if deal then Cards.Conserved 162 initial else initial = []) ∧
  (∀ m ∈ moves, (!m.bottom || (m.src == 2 && m.dst == 0)) = true) ∧
  TrialDeck.run ⟨(if deal then initial else before).reverse,old.reverse,false⟩ moves =
    some ⟨after.reverse,waste.reverse,false⟩

theorem check_iff (deal : Bool) (initial before old after waste : List Nat) (moves : List Move) :
    check deal initial before old after waste moves = true ↔ Valid deal initial before old after waste moves := by
  cases deal <;> simp [check,Valid,Cards.check_iff,and_assoc]

def basic (id : Nat) : String :=
  let k := Deck.face id
  if ["杀","火杀","雷杀"].contains k then "杀"
  else if ["闪","桃","酒"].contains k then k else ""

def recovery (m : Move) := m.src == 1 && m.dst != 0

def authorized (s t : Frame) : Bool :=
  let moves := t.transfers.filter recovery
  match t.jieyu with
  | [] => moves.isEmpty
  | [seat,offset,hits,tick] => Id.run do
    let some clock := Schedule.run s.first s.clock (t.ticks.take tick) | return false
    let some piles := TrialDeck.run ⟨s.draw.reverse,s.discard.reverse,false⟩
      (t.transfers.take offset) | return false
    let available := ((piles.waste.map basic).filter (· != "")).eraseDups
    let names := moves.map (fun m => basic m.id)
    return s.people.length == 4 && s.prompt != 1 &&
      (s.people[seat]?.map Person.general == some "msgs-13582-classic") &&
      clock.owner == seat && clock.alive[seat]? == some true &&
      (t.ticks[tick-1]?.map (fun x => (x.kind,x.value)) == some (2,5)) &&
      decide (0 < tick ∧ tick ≤ t.ticks.length ∧ offset ≤ t.transfers.length) &&
      !piles.sweeping && moves.length == min available.length (max 1 (3-hits)) &&
      decide names.Nodup && names.all available.contains &&
      moves.all (fun m => m.dst == 3+4*seat && piles.waste.contains m.id) &&
      (t.transfers.drop offset |>.take moves.length) == moves
  | _ => false
end OpenSha.Jieyu
