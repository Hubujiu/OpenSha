import OpenSha.Kernel
import OpenSha.StrikeBook
import OpenSha.PhysicalCost

namespace OpenSha.Strike

def banks (s : Frame) := (s.pilot.strike?.map (·.banks)).getD []
def marks (bs : List StrikeBank) (owner : Nat) :=
  ((bs.find? fun b => b.owner == owner).map (·.suits)).getD []
def locks (s : Frame) := (s.pilot.strike?.map (·.locks)).getD []
def menu (s : Frame) := s.pilot.strike?.bind (·.menu?)
def notes (s : Frame) := (s.pilot.strike?.map (·.notes)).getD []
def stages := ["planOffer","sealPlan","counterPlan","planObtain","suitOffer"]
def after (s : Frame) := (menu s).all fun w => w.stage == "suitOffer" || w.stage == "planOffer"

def valid (s : Frame) : Bool := Id.run do
  let serial := (s.pilot.strike?.map (·.evading)).getD 0
  let relevant := if s.demand == 1 then (locks s).filter (·.target == s.actor) else []
  if relevant.isEmpty then
    if serial != 0 then return false
  else if !relevant.any (fun l => l.serial == serial) then return false
  let some w := menu s | return !stages.contains s.pilot.tag
  let some p := s.people[w.owner]? | return false
  let some t := s.people[w.target]? | return false
  let some a := lookup p.general | return false
  if w.serial == 0 || w.owner == w.target || p.life != 0 || t.life != 0 || s.prompt != 2 ||
     s.count != w.choices.length || s.pilot.tag != w.stage || !Intent.has s w.owner p a.key ||
     s.actor != (if w.stage == "counterPlan" then w.target else w.owner) then return false
  if w.stage == "suitOffer" then return a.scope == "onlyTarget" && w.plan == 0 && w.choices == [0,1]
  if a.scope != "eachTarget" then return false
  if w.stage == "planOffer" then
    return s.pilot.silenceTarget? == some w.target && w.plan == 0 && w.choices == [0,1]
  if !s.pilot.silenced.contains w.target then return false
  if w.stage == "sealPlan" then
    return s.pilot.silenceTarget? == some w.target && w.plan == 0 && w.choices == List.range a.plans.length
  if w.plan == 0 then return false
  let some plan := a.plans[w.plan-1]? | return false
  if w.stage == "counterPlan" then return w.choices == replyMenu a (w.plan-1)
  return w.stage == "planObtain" && plan.reward == "obtain" && !w.choices.isEmpty &&
    w.choices == opaqueMenu (!t.hand.isEmpty) t.equipment

def sameLock (l : StrikeLock) (n : StrikeNote) :=
  l.owner == n.owner && bound l.serial l.target n.serial n.target

def advance (s t : Frame) : Bool := Id.run do
  let mut bs := banks s
  let mut active := locks s
  for n in notes t do
    let some p := t.people[n.owner]? | return false
    let some a := lookup p.general | return false
    if n.serial == 0 || n.target ≥ t.people.length then return false
    if n.kind == "publish" then
      if n.user != 0 || n.card != 0 || n.suit != 0 then return false
      if a.scope == "onlyTarget" then
        if active.any (fun l => l.serial == n.serial) then return false
        active := ⟨n.owner,n.target,n.serial,marks bs n.owner⟩ :: active
    else
      if a.scope != "onlyTarget" || n.bonus != 0 || !n.shown.isEmpty || n.cue != "" then return false
      let other := bs.filter fun b => b.owner != n.owner
      if n.kind == "record" then
        let xs := marks bs n.owner
        if n.user ≥ t.people.length || (n.user != n.owner && n.target != n.owner) ||
          (!s.resolving.contains n.card && !t.transfers.any (fun m => m.id == n.card && m.dst == 2)) ||
          n.card ≥ 162 || n.suit != (Intent.suit {t with actor := n.user} n.card).toNat ||
          xs.contains n.suit then return false
        bs := ⟨n.owner,record xs n.suit⟩ :: other
      else if n.kind == "clear" then
        if !active.any (fun l => sameLock l n) || n.user != 0 || n.card != 0 || n.suit != 0 then return false
        active := active.filter (fun l => !sameLock l n)
        bs := other
      else return false
  return bs.length == (banks t).length && bs.all (fun b => b.suits == marks (banks t) b.owner) &&
    active.length == (locks t).length && active.all (locks t).contains

def hand (i : Nat) := 3 + 4*i

def payments (t : Frame) := t.transfers.filter fun m => !(m.src == 1 && m.dst == 0)

def reveal (s t : Frame) (a : Program) (n : StrikeNote) :=
  let xs := marks (banks s) n.owner
  let seen := n.shown
  let count := min (xs.length - a.subtract) (s.draw.length + s.discard.length)
  let moves := (seen.map fun id => Routing.Move.mk id 0 2 false) ++
    (seen.map fun id => Routing.Move.mk id 2 1 false)
  decide seen.Nodup && seen.length == count && seen.all (· < 162) &&
    n.bonus == bonus a xs (seen.map fun id => (Deck.card id).suit) &&
    (payments t).take moves.length == moves

def obtains (s t : Frame) (w : StrikeMenu) (code : Nat) : Bool :=
  s.people[w.target]?.any fun p =>
    let id := if code == 0 then (t.transfers.head?.map Routing.Move.id).getD 162 else code - 1
    let moves := PhysicalCost.deliver p w.target w.owner id
    (if code == 0 then p.hand else p.equipment).contains id &&
      !moves.isEmpty && t.transfers.take moves.length == moves

theorem receives_loaded (s t : Frame) (w : StrikeMenu) (id : Nat) {p : Person}
    (src : s.people[w.target]? = some p) (offHand : id ∉ p.hand)
    (gear : id ∈ p.equipment) (treasure : Deck.gear id = "treasure") :
    obtains s t w (id + 1) = true ↔
      t.transfers.take (p.storage.length + 1) =
        (p.storage.map fun card => Routing.Move.mk card (6+4*w.target) 1 false) ++
        [⟨id,4+4*w.target,hand w.owner,false⟩] := by
  simp [obtains,src,PhysicalCost.deliver_loaded offHand gear treasure,gear,hand]

def drawReward (s t : Frame) (i amount : Nat) : Bool :=
  let count := min amount (s.draw.length + s.discard.length)
  ((payments t).takeWhile fun m => m.src == 0 && m.dst == hand i && !m.bottom).length ≥ count

def quiet (s t : Frame) (w : StrikeMenu) (stage : String) (plan : Nat) :=
  t.turn == s.turn && t.owner == s.owner && t.transfers.isEmpty &&
  t.people == s.people.map (fun p => {p with changes := [], edits := []}) &&
  (menu t).any fun v => v.owner == w.owner && bound w.serial w.target v.serial v.target &&
    v.stage == stage && v.plan == plan

def cue (a : Program) (branch : String) := a.key ++ "/printed/" ++ branch

def selected (s t : Frame) (c : Command) : Bool := Id.run do
  let pub := (notes t).filter fun n => n.kind == "publish"
  let some w := menu s | return after t && pub.isEmpty
  let some k := w.choices[c.choice]? | return false
  if c.kind != 0 || c.actor != s.actor then return false
  if w.stage == "planOffer" then
    return pub.isEmpty && if k == 0 then quiet s t w "sealPlan" 0 else after t
  if w.stage == "sealPlan" then return (notes t).isEmpty && quiet s t w "counterPlan" (k+1)
  if w.stage == "planObtain" then return pub.isEmpty && after t && obtains s t w k
  if w.stage == "suitOffer" && k != 0 then
    return after t && pub.isEmpty && t.transfers.all (fun m => m.src != 0 || m.dst != 2)
  let [n] := pub | return false
  let some a := (s.generals[w.owner]?).bind lookup | return false
  if (notes t).head? != some n || w.owner != n.owner || !bound w.serial w.target n.serial n.target then
    return false
  if a.scope == "onlyTarget" then return after t && n.cue == cue a a.cue && reveal s t a n
  if !n.shown.isEmpty || n.bonus != 0 then return false
  let some plan := resolve a (w.plan-1) k | return after t && n.cue == cue a a.cue
  if n.cue != cue a plan.cue then return false
  if plan.reward == "draw" then return after t && drawReward s t w.owner plan.amount
  let some p := s.people[w.target]? | return false
  if p.hand.isEmpty && p.equipment.isEmpty then return after t
  return quiet s t w "planObtain" w.plan

def step (s : Frame) (e : Entry) :=
  valid s && valid e.next && advance s e.next && selected s e.next e.action

theorem receipt_exact {s : Frame} {e : Entry} (h : step s e) :
    advance s e.next ∧ selected s e.next e.action := by
  simp only [step,Bool.and_eq_true] at h
  exact ⟨h.1.2,h.2⟩

theorem sealed_choice {s t : Frame} {w : StrikeMenu} {c : Command} {k : Nat}
    (openMenu : menu s = some w) (stage : w.stage = "sealPlan")
    (choice : w.choices[c.choice]? = some k) (ok : selected s t c) :
    (notes t).isEmpty ∧ quiet s t w "counterPlan" (k+1) := by
  by_cases h : c.kind = 0 ∧ c.actor = s.actor
  · simpa [selected,openMenu,stage,choice,Id.run,h.1,h.2] using ok
  · have bad : c.kind ≠ 0 ∨ c.actor ≠ s.actor := by omega
    simp [selected,openMenu,stage,choice,Id.run,bad] at ok

end OpenSha.Strike
