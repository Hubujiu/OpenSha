import OpenSha.Intent
import OpenSha.Piles

namespace OpenSha.Huomo

def slash (name : String) : Bool := ["杀","火杀","雷杀"].contains name
def budget (actor : Nat) (name : String) := "huomo/" ++ toString actor ++ "/" ++ (if slash name then "杀" else name)

def source (s : Frame) (c : Command) : Bool :=
  match s.people[s.actor]?, c.costs with
  | some p, [id] =>
    let raw := Deck.card id
    let d := s.pilot.huomoDemand
    let target := s.pilot.huomoTarget - 1
    c.choice == 2658 && c.actor == s.actor && p.general == "msgs-2593-classic" &&
      id < Deck.table.size && raw.family != 0 && raw.suit % 2 == 0 &&
      (p.hand.contains id || p.equipment.contains id) &&
      !s.flags.contains (budget s.actor c.name) && s.pilot.huomoActive.isEmpty &&
      (if c.kind == 2 then
        d == 1 && p.life == 0 && s.prompt == 3 && s.phase == 3 && s.actor == s.owner &&
        ["杀","火杀","雷杀","桃","酒"].contains c.name &&
        (if slash c.name then
          match c.targets with
          | [t] => t != s.actor && (s.people[t]?.map Person.life) == some 0 && Intent.allows s c 1 s.actor t
          | _ => false
        else c.targets.isEmpty)
      else c.kind == 6 && s.prompt == 5 && c.targets.isEmpty && s.pilot.huomoTarget > 0 &&
        (if d == 2 then
          s.demand == 1 && p.life == 0 && target == s.actor && s.pilot.huomoNeed > 0 && c.name == "闪"
        else if d == 3 then
          s.borrowUse && s.demand == 2 && p.life == 0 && target != s.actor &&
          (s.people[target]?.map Person.life) == some 0 && slash c.name && Intent.allows s c 1 s.actor target
        else if d == 4 then
          s.demand == 4 && target == s.patient && (s.people[target]?.map Person.life) == some 1 &&
          (p.life == 0 || (p.life == 1 && target == s.actor)) &&
          (c.name == "桃" || (c.name == "酒" && target == s.actor))
        else false))
  | _, _ => false

def price (s : Frame) (c : Command) (m : Routing.Move) : Bool :=
  source s c &&
    (match s.people[c.actor]?, c.costs with
    | some p, [id] => m.id == id && m.src == (if p.hand.contains id then 3+4*c.actor else 4+4*c.actor) && m.dst == 0 && !m.bottom
    | _, _ => false)

def expected (s : Frame) (c : Command) (m : Routing.Move) : HuomoReceipt :=
  let mode := if c.kind == 2 then "active" else if s.pilot.huomoDemand == 2 then "evade" else if s.pilot.huomoDemand == 3 then "borrow" else "rescue"
  let target := if c.kind == 2 then c.targets.headD c.actor else s.pilot.huomoTarget - 1
  ⟨c.actor,target,m.id,c.name,mode,if mode == "evade" then s.pilot.huomoNeed else 0,s.turn,c.stamp,m.src⟩

def hitOK (h : HuomoReceipt) (t : Frame) (x : HuomoHit) : Bool :=
  slash h.name && x.token == h.token && x.source == h.actor && x.amount > 0 &&
    (match t.people[x.target]?.bind (fun p => p.changes[x.index]?) with
    | some d => d.kind == 0 && d.amount == x.amount
    | none => false)

def effectOK (h : HuomoReceipt) (t : Frame) (e : HuomoEffect) : Bool :=
  e.token == h.token && e.actor == h.actor && e.target == h.target &&
    (if e.kind == "heal" then
      (h.name == "桃" || (h.name == "酒" && h.mode == "rescue")) &&
      (match t.people[e.target]? with
      | some p =>
        if e.amount > 0 then
          (match p.changes[e.index]? with
          | some d => d.kind == 2 && d.amount == e.amount
          | none => false)
        else p.hp == p.cap && (p.changes[e.index]?.map (·.kind)) != some 2
      | none => false)
    else if e.kind == "wine" then h.name == "酒" && h.mode == "active" && e.amount == 1 && t.modes[e.index]? == some 5
    else if e.kind == "evade" then h.name == "闪" && h.mode == "evade" && e.amount == 1 && e.index == h.need && e.index > 0
    else false)

def finalLedger (s t : Frame) (active : Option HuomoReceipt) : Bool :=
  let resolved := s.pilot.huomoResolved.head?
  match active with
  | none => t.pilot.huomoHits.isEmpty && t.pilot.huomoEffects.isEmpty && t.pilot.huomoClosed.isEmpty &&
    t.pilot.huomoActive.isEmpty && t.pilot.huomoResolved.isEmpty && resolved.isNone
  | some h =>
    (resolved.isNone || (!slash h.name && resolved == some h.token)) &&
    t.pilot.huomoHits.all (hitOK h t) &&
    decide ((t.pilot.huomoHits.map fun x => (x.target,x.index)).Nodup) &&
    (match t.pilot.huomoEffects with
      | [] => true
      | [e] => resolved.isNone && effectOK h t e
      | _ => false) &&
    (let now := if t.pilot.huomoEffects.isEmpty then resolved else some h.token
     if t.pilot.huomoClosed.isEmpty then
       t.pilot.huomoActive == [h] && t.pilot.huomoResolved == now.toList
     else t.pilot.huomoClosed == [h.token] &&
       (slash h.name || t.result != 0 || now == some h.token) &&
       t.pilot.huomoActive.isEmpty && t.pilot.huomoResolved.isEmpty)

def budgetMatches (s t : Frame) (c : Command) : Bool :=
  let old := s.flags.filter (·.startsWith "huomo/")
  let now := t.flags.filter (·.startsWith "huomo/")
  let expected := if t.turn != s.turn then [] else if c.choice == 2658 then old ++ [budget c.actor c.name] else old
  decide old.Nodup && now == expected

def ledgerMatches (s t : Frame) (c : Command) : Bool :=
  budgetMatches s t c && s.pilot.huomoActive.length <= 1 && s.pilot.huomoResolved.length <= 1 &&
    (if c.choice == 2658 then
      source s c && s.pilot.huomoResolved.isEmpty &&
      (match t.transfers.filter (price s c), t.pilot.huomoIssued with
      | [m], [h] => h == expected s c m &&
          (t.turn != s.turn || t.flags.contains (budget c.actor c.name)) &&
          !t.receipts.any (fun x => x.id == m.id) && finalLedger s t (some h)
      | _, _ => false)
    else t.pilot.huomoIssued.isEmpty && finalLedger s t s.pilot.huomoActive.head?)

def deckStep (s : Piles.Piles) (m : Routing.Move) (paid : Routing.Move) : Option Piles.Piles :=
  if m == paid then
    if s.sweeping then none else some {s with stock := m.id :: s.stock}
  else Piles.step s m

def deckRun (paid : Routing.Move) : Piles.Piles → List Routing.Move → Option Piles.Piles
  | s, [] => some s
  | s, m :: ms => (deckStep s m paid).bind (fun t => deckRun paid t ms)

def deckMatches (s t : Frame) (c : Command) : Bool :=
  match t.transfers.filter (price s c) with
  | [m] => t.initialOrder.isEmpty &&
    deckRun m ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩
  | _ => false

-- Candidate route witness only. Inventory checks the source and ledgerMatches
-- binds the same receipt to the exact command before Kernel accepts.
def deckFromIssued (s t : Frame) : Bool :=
  match t.pilot.huomoIssued with
  | [h] =>
    let m : Routing.Move := ⟨h.cost,h.src,0,false⟩
    (t.transfers.filter (· == m)) == [m] &&
    t.initialOrder.isEmpty &&
    deckRun m ⟨s.draw.reverse,s.discard.reverse,false⟩ t.transfers ==
      some ⟨t.draw.reverse,t.discard.reverse,false⟩
  | _ => false

end OpenSha.Huomo
