import OpenSha.Kernel

namespace OpenSha.Atlas
open Intent

def hero := "msgs-4367-classic"
def grant := "msgs-4367-classic/sk-4368"

def grantRank (cards : List Nat) :=
  let r := (cards.map (fun i => (Deck.card i).rank)).sum % 13
  if r = 0 then 13 else r

theorem grant_range (cards : List Nat) : 1 ≤ grantRank cards ∧ grantRank cards ≤ 13 := by
  simp only [grantRank]
  split <;> omega

def pool (s : Frame) :=
  match s.people[s.actor]? with
  | some p => (p.hand ++ p.equipment).filter (grantable s)
  | none => []

def eligible (s : Frame) (paid : List Nat) :=
  decide paid.Nodup && paid.length >= 2 && paid.all (pool s).contains

theorem paid {s : Frame} {cards : List Nat} (ok : eligible s cards) :
    cards.Nodup ∧ 2 ≤ cards.length ∧ ∀ i ∈ cards, i ∈ pool s := by
  simpa [eligible, List.all_eq_true, and_assoc] using ok

def remaining (s : Frame) (paid : List Nat) := (pool s).filter fun i => !paid.contains i

def menu (s : Frame) (paid : List Nat) :=
  s.actor == s.owner && s.prompt == 2 && s.generals[s.actor]? == some hero &&
    s.count == (remaining s paid).length + (if paid.length >= 2 then 2 else 1)

-- The ordinary private deck ledger checks each top transfer. Here additionally
-- bind the particular cost and matching card, including a failed search.
def settlement (s t : Frame) (paid : List Nat) :=
  let found := s.draw.filter (fun i => (Deck.card i).rank == grantRank paid)
  -- Unequipping a loaded treasure discards its cargo before the treasure.
  let moved := (t.transfers.filter (fun x => x.src != 6+4*s.actor)).take paid.length
  let gained := (t.transfers.filter (fun x => x.dst == 3+4*s.actor)).map (·.id)
  eligible s paid && moved.map (·.id) == paid && moved.all (fun x => x.dst == 1) &&
    if found.isEmpty then gained.isEmpty && t.draw == s.draw
    else match gained with
      | [i] => found.contains i && t.draw == s.draw.erase i
      | _ => false

-- Use, rescue, borrowed slash and counter consume the previous number.
-- A response to a duel and a recast are not uses. A spear has no rank.
def used (s : Frame) (e : Entry) : Option Nat :=
  let a := e.action
  if s.generals[s.actor]? != some hero then none
  else if a.kind == 2 || (a.kind == 6 && (s.borrowUse || s.demand == 3 || s.demand == 4)) then
    some (atlasRank a.costs)
  else if a.kind == 0 && s.followUps.contains a.choice then
    some (atlasRank ((e.next.transfers.filter fun x => x.dst == 2 && x.src == 3+4*s.actor).map (·.id)))
  else none

def history (s : Frame) (e : Entry) :=
  let t := e.next
  let n := (used s e).getD 0
  let draws := n > 0 && s.atlasRank > 0 && s.atlasRank % n == 0
  let drink := e.action.kind == 2 && Targeting.tag (effective e.action) == 3 && repeatDrink s e.action
  let spent := t.modes.any fun m => m == 1 || m == 2 || m == 3 || m == 4
  t.atlasRank == (used s e).getD s.atlasRank &&
    (!draws || (s.draw.isEmpty && s.discard.isEmpty) ||
      t.transfers.any (fun x => x.src == 0 && x.dst == 3+4*s.actor)) &&
    t.atlasWine == (if spent || t.turn != s.turn then 0 else s.atlasWine + drink.toNat)

def walk (s : Frame) (pending : Option (List Nat)) : List Entry → Bool
  | [] => true
  | e :: es =>
    let a := e.action
    let t := e.next
    history s e &&
      match pending with
      | none =>
        if a.kind == 1 && a.name == grant then
          menu t [] && pool t == pool s && t.transfers.isEmpty && walk t (some []) es
        else walk t none es
      | some paid =>
        let xs := remaining s paid
        menu s paid && a.kind == 0 &&
          match xs[a.choice]? with
          | some i =>
            let next := paid ++ [i]
            menu t next && t.people == s.people.map (fun p => {p with changes := [], edits := []}) && t.transfers.isEmpty && walk t (some next) es
          | none =>
            if a.choice == xs.length && paid.length >= 2 then
              settlement s t paid && walk t none es
            else a.choice+1 == s.count && t.prompt == 3 && t.actor == s.actor &&
              t.people == s.people.map (fun p => {p with changes := [], edits := []}) && t.transfers.isEmpty && walk t none es

def check (s : Frame) (es : List Entry) :=
  s.atlasRank == 0 && s.atlasWine == 0 && walk s none es

end OpenSha.Atlas
