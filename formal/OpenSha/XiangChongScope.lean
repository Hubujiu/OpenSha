import OpenSha.State

namespace OpenSha.XiangChong
open Checks

def version := "msgs-2890-classic"
def key := "msgs-2890-classic/sk-2903"
def hand (i : Nat) := 3+4*i
def gear (i : Nat) := 4+4*i
def own (i z : Nat) := z == hand i || z == gear i
def owned (s : Frame) (i : Nat) :=
  (s.people[i]?).map (fun p => p.hand ++ p.equipment) |>.getD []
def live (s : Frame) (i : Nat) := (s.people[i]?).any (fun p => p.life == 0)
def other (s : Frame) (i : Nat) := (List.range s.people.length).filter (fun j => j != i && live s j)
def gifts (s : Frame) (i : Nat) := (other s i).filter (fun j => (s.people[j]?).any (fun p => !p.equipment.isEmpty))
def placesTo (s : Frame) (i c : Nat) := if c < 162 && Deck.gear c != "" then
  (other s i).filter (fun j => (s.people[j]?).any (fun p => !p.slots.contains (Deck.gear c)))
  else []
def places (s : Frame) (i : Nat) := (owned s i).filter (fun c => !(placesTo s i c).isEmpty)
def flag (k : Nat) := key ++ "/" ++ toString k
def modes (s : Frame) (i : Nat) : List String :=
  (if !s.flags.contains (flag 1) && (owned s i).length >= 2 && !(gifts s i).isEmpty then ["giftTarget"] else []) ++
  (if !s.flags.contains (flag 2) && !(places s i).isEmpty then ["placeCard"] else [])
def available (s : Frame) : Bool :=
  s.pilot.xc.any (fun x => x.owner == s.actor && s.owner == s.actor && s.phase == 3 && live s s.actor && !(modes s s.actor).isEmpty)
def scope (s : Frame) :=
  s.people.length == 5 && s.book == Ruleset.standard.rules &&
  s.pool.flatten.all (fun n => n == version || Roster.names.contains n) &&
  s.people.all (fun p => p.general == "" || p.general == version || Roster.names.contains p.general)
def opening (s : Frame) :=
  s.pilot.xc.isNone && (!s.pool.flatten.contains version || scope s)

def item (s : Frame) (stage : String) : XcMenu :=
  {kind := "xc",stage := stage,actor := s.actor,«at» := s.revision}
def withCancel (xs : List XcMenu) : List (Option XcMenu) := xs.map some ++ [none]

def menus (s : Frame) (x : XcView) : Bool :=
  if x.menu.isEmpty then x.held.isNone
  else
    s.prompt == 2 && s.count == x.menu.length && live s s.actor &&
    match x.menu.head?.join with
    | none => false
    | some h =>
      let i := x.owner
      let all := owned s i
      let t := h.target.getD 162
      let c := h.card.getD 162
      let f := h.first.getD 162
      let d := h.second.getD 162
      let mk := item s h.stage
      if h.stage == "compensate" then
        x.held.isSome && s.actor == s.owner && s.actor != i &&
        x.menu == ((if (owned s s.actor).isEmpty then [] else [some {mk with choice := some "give"}]) ++ [some {mk with choice := some "return"}])
      else if h.stage == "pay" then
        x.held.isNone && x.debt > 0 && s.owner == i && s.actor == i && s.phase == 0 &&
        x.menu == all.map (fun c => some {mk with card := some c})
      else
        x.held.isNone && s.actor == i && s.owner == i && s.phase == 3 &&
        (if h.stage == "giftTarget" || h.stage == "placeCard" then
          x.menu == withCancel ((modes s i).map (item s))
        else if h.stage == "giftFirst" then
          !s.flags.contains (flag 1) && all.length >= 2 &&
          x.menu == withCancel ((gifts s i).map (fun t => {mk with target := some t}))
        else if h.stage == "giftSecond" then
          !s.flags.contains (flag 1) && (gifts s i).contains t && all.length >= 2 &&
          x.menu == withCancel (all.map (fun f => {mk with target := some t,first := some f}))
        else if h.stage == "giftTake" then
          !s.flags.contains (flag 1) && (gifts s i).contains t && all.contains f &&
          x.menu == withCancel ((all.filter (· != f)).map (fun d => {mk with target := some t,first := some f,second := some d}))
        else if h.stage == "giftDone" then
          !s.flags.contains (flag 1) && (gifts s i).contains t && f != d && all.contains f && all.contains d &&
          (s.people[t]?).any (fun p => x.menu == withCancel (p.equipment.map (fun c => {mk with target := some t,first := some f,second := some d,card := some c})))
        else if h.stage == "placeTarget" then
          !s.flags.contains (flag 2) && x.menu == withCancel ((places s i).map (fun c => {mk with card := some c}))
        else if h.stage == "placeDone" then
          !s.flags.contains (flag 2) && (places s i).contains c &&
          x.menu == withCancel ((placesTo s i c).map (fun t => {mk with card := some c,target := some t}))
        else false)

def originOK (s : Frame) (i : Nat) (p : XcOrigin) :=
  p.card < 162 && p.turn > 0 && p.turn <= s.turn && p.«at» > 0 && p.«at» <= s.revision &&
  own i p.src && s.resolving.contains p.card
def receiptOK (s : Frame) (i : Nat) (r : XcReceipt) :=
  r.«at» == s.revision && r.actor == i && r.target < s.people.length && r.card < 162 &&
  r.cursor <= s.transfers.length && r.turn > 0 && r.turn <= s.turn && r.ids.all (· < 162)
def monotoneCursor (rs : List XcReceipt) := (rs.zip (rs.drop 1)).all (fun (a,b) => a.cursor <= b.cursor)

def fields (s : Frame) : Bool :=
  let owners := (List.range s.people.length).filter (fun i => (s.people[i]?).any (fun p => p.general == version))
  match s.pilot.xc with
  | none => owners.isEmpty
  | some x =>
    scope s && owners == [x.owner] && x.usedTurn <= s.turn && x.debt <= s.turn &&
    decide (x.paid.map XcOrigin.card).Nodup &&
    x.paid.all (fun p => originOK s x.owner p && (p.kind == "use" || p.kind == "response")) &&
    (x.held.isNone || x.held.any (fun h => originOK s x.owner h && h.turn == s.turn && h.«at» == s.revision &&
      x.usedTurn != s.turn && s.owner != x.owner && live s x.owner && ["use","response","discard"].contains h.kind)) &&
    decide (x.receipts.map XcReceipt.kind).Nodup && x.receipts.all (receiptOK s x.owner) && monotoneCursor x.receipts &&
    (x.takeMenu.isEmpty || (x.menu.isEmpty && s.prompt == 2 && s.count == x.takeMenu.length && s.actor != x.owner &&
      x.takeMenu.all (fun m => m.actor == s.actor && m.target == x.owner &&
        (s.people[x.owner]?).any (fun p => match m.card with
          | none => !p.hand.isEmpty
          | some c => (p.hand ++ p.equipment ++ p.delays).contains c)))) &&
    menus s x

end OpenSha.XiangChong
