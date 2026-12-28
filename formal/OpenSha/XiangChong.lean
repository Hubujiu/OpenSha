import OpenSha.Intent
import OpenSha.XiangChongScope

namespace OpenSha.XiangChong
open Checks

def physical (t : Frame) (r : XcReceipt) (id src dst : Nat) :=
  (t.transfers.take r.cursor).any (fun m => m.id == id && m.src == src && m.dst == dst)
def fullMove (t : Frame) (id src dst : Nat) :=
  t.transfers.any (fun m => m.id == id && m.src == src && m.dst == dst)
def ownedAt (s t : Frame) (i cursor : Nat) :=
  (t.transfers.take cursor).foldl (fun cs m =>
    let xs := if own i m.src then cs.erase m.id else cs
    if own i m.dst then xs ++ [m.id] else xs) (owned s i)
def selected (a : XcView) (c : Command) : Option XcMenu :=
  if c.kind == 0 then (a.menu[c.choice]?).join else none
def matchTrack (p : XcOrigin) (r : XcReceipt) :=
  r.kind == "track" && p.card == r.card && p.turn == r.turn && p.src == r.src && p.«at» == r.«at»
def tracks (b : XcView) := b.receipts.filter (fun r => r.kind == "track")
def comp (r : XcReceipt) := r.kind == "give" || r.kind == "return"
def hasKind (b : XcView) (kind : String) := b.receipts.any (fun r => r.kind == kind)

def checkReceipt (s t : Frame) (c : Command) (a b : XcView) (r : XcReceipt) : Bool :=
  let i := a.owner
  let m := selected a c
  r.turn >= s.turn &&
  (if r.kind == "track" then
    r.target != i && r.turn == s.turn && a.usedTurn != r.turn && c.actor == i &&
    (c.kind == 2 || c.kind == 6) && c.costs == [r.card] && own i r.src &&
    physical t r r.card r.src 2 && r.ids.isEmpty
   else if r.kind == "hold" then
    b.held.any (fun h => r.target != i && a.usedTurn != r.turn && r.turn == t.turn &&
      r.target == t.owner && live t i && r.ids.isEmpty && h.card == r.card && h.src == r.src && h.«at» == r.«at» && h.turn == r.turn &&
      (if h.kind == "discard" then
        c.kind == 0 && r.target == s.owner &&
        (a.takeMenu[c.choice]?).any (fun take => take.actor == c.actor && take.target == i &&
          (take.card == some r.card || (take.card.isNone && r.src == hand i && (s.people[i]?).any (fun p => p.hand.contains r.card)))) &&
        physical t r r.card r.src 2
       else a.paid.any (fun p => p.card == r.card && p.turn == r.turn && p.src == r.src && p.kind == h.kind) ||
         (tracks b).any (fun p => p.card == r.card && p.turn == r.turn && p.src == r.src && p.cursor <= r.cursor)))
   else if comp r then
    a.held.any (fun h => h.card == r.card && h.turn == r.turn && r.turn == s.turn && a.usedTurn != r.turn &&
      r.target == s.owner && s.actor == r.target && c.kind == 0 &&
      m.any (fun v => v.stage == "compensate" && v.choice == some r.kind) &&
      (if r.kind == "give" then
        r.ids.length == 1 && own r.target r.src && physical t r r.card 2 1 &&
        r.ids.all (fun id => physical t r id r.src (hand i))
       else r.src == 2 && r.ids == [r.card] && physical t r r.card 2 (hand i) &&
        (Deck.gear r.card == "" || (fullMove t r.card (hand i) 2 && fullMove t r.card 2 (gear i)))))
   else if r.kind == "pay" then
    m.any (fun v => v.stage == "pay" && v.actor == i && v.card == some r.card) &&
      r.target == i && s.owner == i && s.phase == 0 && r.turn == s.turn &&
      r.ids == [r.card] && own i r.src && physical t r r.card r.src 1
   else if r.kind == "clear" then
    r.target == i && r.card == 0 && r.src == 0 && r.ids.isEmpty && (ownedAt s t i r.cursor).isEmpty &&
    ((s.owner == i && s.phase == 0) || (t.owner == i && t.turn == r.turn))
   else if r.kind == "gift" then
    m.any (fun v => v.stage == "giftDone" && v.actor == i && v.card == some r.card && v.target == some r.target &&
      r.ids.map some == [v.first,v.second] && decide r.ids.Nodup) &&
    s.owner == i && s.phase == 3 && !s.flags.contains (flag 1) && t.flags.contains (flag 1) &&
    r.ids.all (fun id => physical t r id (hand i) (hand r.target) || physical t r id (gear i) (hand r.target)) &&
    r.src == gear r.target && physical t r r.card r.src (hand i)
   else if r.kind == "place" then
    m.any (fun v => v.stage == "placeDone" && v.actor == i && v.card == some r.card && v.target == some r.target) &&
    s.owner == i && s.phase == 3 && !s.flags.contains (flag 2) && t.flags.contains (flag 2) &&
    (placesTo s i r.card).contains r.target && own i r.src &&
    (if r.src == hand i then physical t r r.card r.src 2 && physical t r r.card 2 (gear r.target)
      else physical t r r.card r.src (gear r.target)) &&
    r.ids.length <= 1 && r.ids.all (fun id => physical t r id (hand r.target) (hand i)) &&
    (!r.ids.isEmpty || (s.people[r.target]?).any (fun p => p.hand.isEmpty))
   else false)

def debtStep (d : Nat) (r : XcReceipt) : Option Nat :=
  if comp r then some (d+1)
  else if r.kind == "pay" then if d > 0 then some (d-1) else none
  else if r.kind == "clear" then if d > 0 then some 0 else none
  else some d
def debtPath (d : Nat) (rs : List XcReceipt) := rs.foldl (fun x r => x.bind (fun n => debtStep n r)) (some d)

theorem paid_debt_exact (d : Nat) (r : XcReceipt) (k : r.kind = "pay") (positive : d > 0) :
    debtStep d r = some (d-1) := by simp [debtStep,comp,k,positive]

theorem compensated_debt_exact (d : Nat) (r : XcReceipt) (h : comp r = true) :
    debtStep d r = some (d+1) := by simp [debtStep,h]

def nextStage (stage : String) : String :=
  if stage == "giftTarget" then "giftFirst" else if stage == "giftFirst" then "giftSecond"
  else if stage == "giftSecond" then "giftTake" else if stage == "giftTake" then "giftDone"
  else if stage == "placeCard" then "placeTarget" else if stage == "placeTarget" then "placeDone" else ""
def carry (a b : XcMenu) :=
  (a.target.isNone || a.target == b.target) && (a.card.isNone || a.card == b.card) &&
  (a.first.isNone || a.first == b.first) && (a.second.isNone || a.second == b.second)
def menuStep (s t : Frame) (c : Command) (a b : XcView) :=
  (if c.kind == 1 && c.name == key then
    b.menu.head?.join.any (fun n => n.stage == "giftTarget" || n.stage == "placeCard")
   else true) &&
  (if c.kind == 0 && a.menu[c.choice]? == some none then
    s.flags == t.flags && t.transfers.isEmpty && b.receipts.isEmpty && b.menu.isEmpty
   else match selected a c with
   | none => true
   | some m =>
     (if m.stage == "compensate" then m.choice.any (hasKind b)
      else if m.stage == "pay" then hasKind b "pay"
      else if m.stage == "giftDone" then hasKind b "gift"
      else if m.stage == "placeDone" then hasKind b "place"
      else true) &&
     (if nextStage m.stage == "" then true else b.menu.head?.join.any (fun n => n.stage == nextStage m.stage && carry m n)))

def departed (t : Frame) (id : Nat) := t.transfers.any (fun m => m.id == id && m.src == 2)
def exitsAfter (t : Frame) (r : XcReceipt) :=
  (t.transfers.drop r.cursor).any (fun m => m.id == r.card && m.src == 2)
def paidPath (t : Frame) (a b : XcView) :=
  let old := a.paid.filter (fun p => t.resolving.contains p.card && !departed t p.card)
  old.all (b.paid.contains) &&
  b.paid.all (fun p => old.contains p || (tracks b).any (fun r => matchTrack p r && t.resolving.contains p.card && !exitsAfter t r)) &&
  (tracks b).all (fun r => !t.resolving.contains r.card || exitsAfter t r || b.paid.any (fun p => matchTrack p r))
def holdsPath (a b : XcView) :=
  let offered := b.receipts.filter (fun r => r.kind == "hold")
  let settled := b.receipts.filter comp
  offered.length <= 1 && settled.length <= 1 &&
  (if !offered.isEmpty then b.held.isSome else if !settled.isEmpty then b.held.isNone else b.held == a.held) &&
  (a.held.isNone || !settled.isEmpty) &&
  b.usedTurn == ((settled.head?).map XcReceipt.turn).getD a.usedTurn

def accepts (s t : Frame) (c : Command) : Bool :=
  fields s && fields t &&
  match s.pilot.xc,t.pilot.xc with
  | none,none => true
  | none,some b =>
    s.prompt == 1 && c.kind == 0 && b.owner == c.actor &&
    (t.people[b.owner]?).any (fun p => p.general == version) &&
    b.usedTurn == 0 && b.debt == 0 && b.paid.isEmpty && b.held.isNone && b.receipts.isEmpty && b.menu.isEmpty
  | some a,some b =>
    a.owner == b.owner && b.receipts.all (checkReceipt s t c a b) &&
    debtPath a.debt b.receipts == some b.debt && holdsPath a b && paidPath t a b && menuStep s t c a b
  | _,_ => false

end OpenSha.XiangChong
