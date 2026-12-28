import OpenSha.XunYou
import OpenSha.Dian
import OpenSha.Hong
import OpenSha.Xiaoguo
import OpenSha.Kernel

namespace OpenSha.PilotReplay
def commandHero := "msgs-3670-classic"
def muster := "msgs-3670-classic/sk-3676"

def available (s : Frame) (test : Person → Bool) :=
  (List.range s.people.length).filter fun i => (s.people[i]?.map fun p => p.life == 0 && test p).getD false

def privateStep (s t : Frame) :=
  t.turn == s.turn && t.owner == s.owner && t.transfers.isEmpty &&
    t.people == s.people.map (fun p => {p with changes := [], edits := []})

def gear (s t : Frame) (i : Nat) :=
  match s.people[i]?, t.people[i]? with
  | some p, some q =>
    let slots := ["weapon","armor","offensive","defensive","treasure"]
    let fill := slots.filter fun k => !p.slots.contains k && s.draw.any (fun id => Deck.gear id == k)
    let ids := (t.transfers.filter (fun (x : Routing.Move) => x.dst == 4+4*i)).map (fun (x : Routing.Move) => x.id)
    ids.map Deck.gear == fill && ids.all s.draw.contains && q.equipment == p.equipment ++ ids &&
      t.draw == s.draw.filter (fun id => !ids.contains id) && t.pilot.spent
  | _, _ => false

def targets (s : Frame) := (available s (fun p => !p.hand.isEmpty)).filter (· != s.owner)
def vacancies (s : Frame) := available s (fun p => p.equipment.length < 5)
def winner (a b : Nat) := decide (min 13 ((Deck.card a).rank + 2) > (Deck.card b).rank)

theorem tie (a b : Nat) (eq : min 13 ((Deck.card a).rank + 2) = (Deck.card b).rank) :
    winner a b = false := by simp [winner,eq]

def answer (s t : Frame) (n : Nat) :=
  let id := s.pilot.shown - 1
  match s.people[s.actor]? with
  | none => false
  | some p =>
    match p.hand[n]? with
    | none => false
    | some other =>
      let paid := (t.transfers.filter fun (x : Routing.Move) => x.dst == 1 && Routing.kind x.src != 6).take 2
      s.pilot.shown > 0 && s.actor != s.owner && s.count == p.hand.length &&
        paid.map (fun (x : Routing.Move) => x.id) == [id,other] && t.pilot.shown == 0 &&
        (t.pilot.blocked == !winner id other)

def commandStep (s : Frame) (e : Entry) :=
  let a := e.action
  let t := e.next
  let tag := s.pilot.tag
  let active := s.generals[s.owner]? == some commandHero
  let keep := t.pilot.spent == s.pilot.spent
  let block := t.pilot.blocked == (s.pilot.blocked && t.turn == s.turn && t.phase != 5)
  if a.kind == 1 && a.name == muster then
    privateStep s t && keep && t.pilot.tag == "muster" && t.count == (vacancies s).length + 1
  else if tag == "muster" then
    active && a.kind == 0 && !s.pilot.spent && s.actor == s.owner &&
    match (vacancies s)[a.choice]? with
    | none => privateStep s t && keep && t.prompt == 3
    | some i => gear s t i
  else if tag == "show" then
    active && a.kind == 0 && s.phase == 5 && s.actor == s.owner && keep &&
    match s.people[s.owner]? with
    | none => false
    | some p =>
      let xs := p.hand ++ p.equipment
      s.count == xs.length + 1 && t.pilot.shown == ((xs[a.choice]?).map (·+1)).getD 0
  else if tag == "duel" then
    active && a.kind == 0 && s.phase == 3 && s.actor == s.owner && keep &&
    s.pilot.shown > 0 && s.count == (targets s).length + 1 && privateStep s t &&
    match (targets s)[a.choice]? with
    | none => t.pilot.shown == 0 && t.prompt == 3
    | some i => t.actor == i && t.pilot.tag == "answer" && t.pilot.shown == s.pilot.shown
  else if tag == "answer" then active && a.kind == 0 && keep && answer s t a.choice
  else keep && block && (t.pilot.shown == 0 || s.pilot.shown == t.pilot.shown) &&
    t.pilot.tag != "answer" && t.pilot.tag != "muster"

def loyalHero := "msgs-2973-classic"
def loyal (s : Frame) := s.generals[s.owner]? == some loyalHero
def recipients (s : Frame) := (available s (fun _ => true)).filter fun i =>
  i != s.owner && !s.pilot.aims.contains i
def hand (i : Nat) := 3+4*i
def routes (ids : List Nat) (src dst : Nat) : List Routing.Move :=
  ids.map fun i => ⟨i,src,dst,false⟩

-- One ticket per physical evade. Its processing materials identify the
-- particular slash even when a follow-up slash is nested above it.
abbrev Tickets := List (Nat × List Nat)
def retain (t : Frame) (r : Nat × List Nat) :=
  r.2.all t.resolving.contains && t.discard.contains r.1 &&
    !t.transfers.any (fun x => x.src == 1 && x.id == r.1)

def issue (s : Frame) (e : Entry) (old : Tickets) : Tickets :=
  let t := e.next
  let keep := old.filter (retain t)
  if loyal s && e.action.kind == 6 && s.demand == 1 &&
     s.pilot.aims.contains s.actor && !s.pilot.slash.isEmpty &&
     s.pilot.slash.all s.resolving.contains then
    keep ++ (e.action.costs.filter (fun i => t.discard.contains i &&
      t.transfers.any (fun x => x.id == i && x.src == 2 && x.dst == 1))).map
        (fun i => (i,s.pilot.slash))
  else keep

def selection (s : Frame) (e : Entry) (tickets : Tickets) :=
  let t := e.next
  let choice := e.action.choice
  let a := s.pilot.slash
  let d := s.pilot.dodges
  let seats := recipients s
  let stride := if a.isEmpty then 1 else 2
  let count := if d.isEmpty then 2 else 2 + stride*seats.length
  let declined := choice+1 == count
  let pass := !declined && choice > 0 && (stride == 1 || choice%2 == 0)
  let dest := (seats[(choice-1)/stride]?).getD s.owner
  let gift := !declined && choice > 0 && !pass
  let gains := if declined || pass then [] else if d.isEmpty then a else d
  let payment := if declined then [] else
    routes d 1 (hand (if pass then dest else s.owner)) ++
    (if gift || d.isEmpty then routes a 2 (hand (if gift then dest else s.owner)) else [])
  loyal s && s.actor == s.owner && s.phase == 3 && s.prompt == 2 &&
    e.action.kind == 0 && s.count == count && !a.isEmpty && a.all s.resolving.contains &&
    d.all (fun i => tickets.contains (i,a)) &&
    t.transfers.take payment.length == payment &&
    t.transfers.filter (fun x => x.src == 1 && Routing.kind x.dst == 3) == payment.filter (fun x => x.src == 1) &&
    t.pilot.extra == s.pilot.extra + pass.toNat &&
    t.pilot.boost == (s.pilot.boost || pass) && t.pilot.banned == s.pilot.banned ++ gains

def loyaltyStep (s : Frame) (e : Entry) (tickets : Tickets) :=
  let t := e.next
  if s.pilot.tag == "loyalty" then selection s e tickets
  else if t.turn != s.turn || !loyal s then
    t.pilot.extra == 0 && !t.pilot.boost && t.pilot.banned.isEmpty
  else
    let used := t.modes.any fun m => m == 1 || m == 2 || m == 3
    t.pilot.extra == s.pilot.extra && t.pilot.banned == s.pilot.banned &&
      t.pilot.boost == (s.pilot.boost && !used)

def walk (s : Frame) (tickets : Tickets) : List Entry → Bool
  | [] => true
  | e :: es => Msgs2161.check s e && Msgs1983.check s e && Msgs2224.check s e && commandStep s e && loyaltyStep s e tickets && walk e.next (issue s e tickets) es

def check (s : Frame) (es : List Entry) := Msgs2217.walk s none [] es && walk s [] es
end OpenSha.PilotReplay
