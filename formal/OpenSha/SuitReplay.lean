import OpenSha.Intent
import OpenSha.SuitBook

namespace OpenSha.Suit

def window (s : Frame) := s.pilot.suitWindow
def targeting (s : Frame) := s.pilot.tag == "suitTarget"
def paying (s : Frame) := s.pilot.tag == "suitPay"
def reward (s : Frame) := s.pilot.tag == "suitReward"
def inMenu (s : Frame) := targeting s || paying s || reward s
def installed (s : Frame) (kind : String) :=
  s.people[s.owner]?.bind fun p => forOwner p.general kind

def valid (s : Frame) : Bool := Id.run do
  let x := window s
  let a := installed s "distinct"
  if a.isNone && !x.scraps.isEmpty then return false
  if !inMenu s then return x.program == 0 && x.menu.isEmpty
  let some p := s.people[s.owner]? | return false
  if s.prompt != 2 || p.life != 0 || x.menu.isEmpty then return false
  if reward s then
    let some r := a | return false
    return r.id == x.program && Intent.has s s.owner p r.key && !s.flags.contains r.key &&
      s.phase == 5 && s.owner == s.actor && decide (eligible r.minimum (x.scraps.map fun id => (Deck.card id).suit)) &&
      x.menu == benefits r p.hp p.cap && s.count == x.menu.length+1
  let some b := installed s "payment" | return false
  if x.program != b.id then return false
  let seats := Intent.suitTargets s b
  if targeting s then return s.owner == s.actor && x.menu == seats && s.count == x.menu.length+1
  return seats.contains s.actor && x.menu == Intent.discardableHand s s.actor s.actor && s.count == x.menu.length

def flip (s : Frame) (c : Command) (p : Person) : Option Nat := do
  guard (paying s && c.kind == 0 && decide (s.people[s.owner]? = some p) && valid s)
  let a ← installed s "payment"
  let id ← paidCard (window s).menu c.choice
  guard (amount a (Deck.card id).suit > 0)
  return id

/-- A legal single target is sufficient for optional additional targets.
Only the weapon-borrowing trick requires a pair of ordered targets. -/
def admits (s : Frame) (p : Person) (seats costs : List Nat) (face : String) :=
  let c : Command := ⟨s.revision,s.owner,2,0,costs,[],face⟩
  Intent.material s p c &&
    if Targeting.tag (Intent.effective c) == 8 then
      seats.any fun i => seats.any fun j => i != j && Intent.cardOrSkill s p {c with targets := [i,j]}
    else Intent.cardOrSkill s p c || seats.any (fun i => Intent.cardOrSkill s p {c with targets := [i]})

/-- Compute legal plays after the target payment and suit prohibition but
before the queued health loss. This uses no proposed legal-action list. -/
def remaining (s : Frame) (a : Program) (id : Nat) (marks : List String) : List Nat := Id.run do
  let some q := s.people[s.actor]? | return []
  let people := s.people.set s.actor {q with hand := q.hand.erase id}
  let u := {s with people, actor := s.owner, prompt := 3, flags := s.flags ++ marks, discard := s.discard ++ [id]}
  let some p := people[s.owner]? | return []
  let seats := people.zipIdx.filterMap fun (t,i) => if t.life == 0 then some i else none
  let ids := p.hand ++ p.storage
  return p.hand.zipIdx.filterMap fun (k,i) =>
    let face := Intent.aliasOf u p k
    let forms := ["",face,"火杀"] ++ (Intent.queries u u.actor p "viewAs" (Intent.observedMaterial u p k face)).map (·.value)
    if !u.flags.contains (mark a u.owner (Deck.card k).suit) &&
        (forms.any (admits u p seats [k]) || (ids.drop (i+1)).any fun j => admits u p seats [k,j] "杀")
    then some k else none

def persistent (a : Program) (f : String) :=
  f.startsWith ("suit/" ++ a.key ++ "/") || f.startsWith ("picked/" ++ a.key ++ "/")
def tracked (a : Program) (f : String) :=
  f == a.key || f == stopped a || persistent a f

def paid (s t : Frame) (c : Command) (a : Program) : Bool := Id.run do
  let some id := paidCard (window s).menu c.choice | return false
  let some n := (window t).note | return false
  let some p := t.people[s.actor]? | return false
  let suit := (Deck.card id).suit
  let loss := amount a suit
  let marks := locks a s.owner s.actor suit
  let plays := remaining s a id marks
  let added := if plays.isEmpty then marks ++ [stopped a] else marks
  return c.kind == 0 && n.program == a.id && n.actor == s.owner && n.target == some s.actor &&
    n.card == some id && a.cues[(decide (loss > 0)).toNat]? == some n.branch &&
    (t.transfers.filter (fun m => m == ⟨id,3+4*s.actor,1,false⟩)).length == 1 &&
    (p.changes.filter (fun d => d.kind == 1)).map (·.amount) == (if loss > 0 then [loss] else []) &&
    n.playable == plays && (s.turn != t.turn ||
      s.flags.filter (tracked a) ++ added == t.flags.filter (tracked a))

def benefit (s t : Frame) (c : Command) : Bool := Id.run do
  let some a := installed s "distinct" | return false
  let some p := s.people[s.owner]? | return false
  let some q := t.people[s.owner]? | return false
  let x := window s
  if c.kind != 0 || c.choice >= s.count then return false
  let draws := (t.transfers.filter (fun m => m.src == 0 && m.dst == 3+4*s.owner)).length
  let heals := (q.changes.filter (fun d => d.kind == 2)).map (·.amount)
  if c.choice == x.menu.length then return (window t).note.isNone && draws == 0 && heals.isEmpty
  let some i := x.menu[c.choice]? | return false
  let some op := a.options[i]? | return false
  let some n := a.amounts[i]? | return false
  let some branch := a.cues[i]? | return false
  return (window t).note == some ⟨a.id,s.owner,branch,none,none,[]⟩ &&
    (s.turn != t.turn || t.flags.contains a.key) &&
    if op == "draw" then draws == min n (s.draw.length+s.discard.length) && heals.isEmpty
    else op == "heal" && draws == 0 && heals == [min n ((p.cap : Int)-p.hp).toNat]

def updateScraps (s t : Frame) (c : Command) : Bool := Id.run do
  let same := s.turn == t.turn
  let x := (window s).scraps
  if same && (installed s "distinct").isSome && (s.people[s.owner]?).any (·.life == 0) &&
      s.phase == 4 && s.actor == s.owner && s.prompt == 4 && c.kind == 5 then
    let [id] := c.costs | return false
    return t.transfers.contains ⟨id,3+4*s.owner,1,false⟩ && (window t).scraps == scraps x true (some id)
  return (window t).scraps == scraps x same none

def menus (s t : Frame) (c : Command) : Bool := Id.run do
  let x := window s
  let y := window t
  let ask := if c.kind == 1 then payment c.name else none
  if let some a := ask then
    if installed s "payment" != some a || s.actor != s.owner || !targeting t ||
        t.owner != s.owner || t.turn != s.turn || y.menu != Intent.suitTargets s a then return false
  else if targeting t then return false
  if targeting s && (c.kind != 0 || c.choice >= s.count) then return false
  if let some seat := (if targeting s then x.menu[c.choice]? else none) then
    return paying t && t.actor == seat && t.owner == s.owner && t.turn == s.turn &&
      y.menu == Intent.discardableHand s seat seat
  return !paying t

def settle (s t : Frame) (c : Command) :=
  let a := installed s "payment"
  if paying s then a.any (paid s t c) else
    (s.turn != t.turn || !a.any (fun b => s.flags.filter (persistent b) != t.flags.filter (persistent b))) &&
    (if reward s then benefit s t c else (window t).note.isNone)

def accepts (s t : Frame) (c : Command) :=
  valid s && valid t && updateScraps s t c && menus s t c && settle s t c

theorem accepted {s t : Frame} {c : Command} (h : accepts s t c) :
    valid s ∧ valid t ∧ updateScraps s t c ∧ menus s t c ∧ settle s t c := by
  simpa [accepts,and_assoc] using h

theorem payment_required {s t : Frame} {c : Command} (h : accepts s t c) (w : paying s) :
    ∃ a, installed s "payment" = some a ∧ paid s t c a := by
  have ok := (accepted h).2.2.2.2
  simp [settle,w] at ok
  cases h₁ : installed s "payment" with
  | none => simp [h₁] at ok
  | some a => exact ⟨a,rfl,by simpa [h₁] using ok⟩

end OpenSha.Suit
