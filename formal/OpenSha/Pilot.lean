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

def check (s : Frame) : List Entry → Bool
  | [] => true
  | e :: es => commandStep s e && check e.next es
end OpenSha.PilotReplay
