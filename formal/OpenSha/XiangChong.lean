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
