def mengKey := "msgs-1462-classic"
def mengCheck (s t : Frame) (c : Command) : Bool :=
  let raid := c.kind == 2 && c.costs.any (fun id => Deck.face id == "南蛮入侵") &&
    (c.name == "" || c.name == "南蛮入侵")
  let source := s.people.zipIdx.any fun x =>
    x.1.general == mengKey && x.1.life == 0 && x.2 != s.actor
  let selecting := t.flags.contains "meng.selecting"
  let start := ((raid && source) || s.flags.contains "meng.selecting") ==
    (t.flags.contains "meng.source" || selecting) &&
    (!selecting || (t.flags.contains "meng.active" && t.flags.contains "meng.pending" &&
      !t.flags.contains "meng.source"))
  let active := t.flags.contains "meng.active"
  let ongoing := t.resolving.any fun id => Deck.face id == "南蛮入侵"
  let closed := t.flags.contains "meng.closed"
  let owned := s.flags.contains "meng.active" || (raid && source)
  let claimed := t.transfers.any fun m => m.src == 2 && decide (3 ≤ m.dst) &&
    (m.dst - 3) % 4 == 0 && Deck.face m.id == "南蛮入侵"
  let valid := start && (!closed || (owned && !ongoing)) &&
    active == (owned && !closed && t.result == 0) &&
    t.flags.contains "meng.taken" == (active && !ongoing) &&
    (!active || ongoing || claimed || s.flags.contains "meng.taken")
  let pending := t.flags.contains "meng.pending"
  let immune := t.flags.contains "meng.immune"
  let served := !(pending && immune) && (!pending || active) &&
    (t.result != 0 || ((raid && source) || s.flags.contains "meng.pending") == (immune || pending))
  let hits := t.flags.all fun f => !(f.startsWith "meng.hit.") ||
    (((raid && source) || s.flags.contains "meng.active") && s.people.zipIdx.any fun x =>
      x.1.general == mengKey && t.people.zipIdx.any fun y =>
        x.2 != y.2 && f == ("meng.hit." ++ toString x.2 ++ "." ++ toString y.2) &&
          y.1.changes.any (·.kind == 0))
  let cards := t.transfers.filter fun m => m.src == 0 && m.dst == 2
  let hearts := cards.filter fun m => (Deck.card m.id).suit == 1
  let chosen := s.flags.contains "meng.offer" && c.kind == 0 && c.choice == 0
  valid && served && hits && t.flags.contains "meng.reveal" == chosen &&
    (!chosen || match s.people[s.actor]?,t.people[s.actor]? with
    | some p, some q =>
      p.general == mengKey && s.phase == 2 && s.owner == s.actor && s.prompt == 2 &&
      p.life == 0 && decide (p.hp < p.cap) && cards.length == p.cap - p.hp &&
      q.hp == p.hp + hearts.length &&
      !(t.transfers.any fun m => m.src == 0 && m.dst == 3 + 4*s.actor) &&
      cards.all (fun m => t.transfers.any fun r =>
        r.src == 2 && r.id == m.id &&
          r.dst == (if (Deck.card m.id).suit == 1 then 1 else 3 + 4*s.actor))
    | _,_ => false)
