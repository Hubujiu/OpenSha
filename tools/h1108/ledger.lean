def rongKey := "msgs-1108-classic"
def rongCheck (s t : Frame) (c : Command) : Bool :=
  let seats := s.people.zipIdx
  let owner := seats.find? (fun x => x.1.general == rongKey)
  let i := (owner.map Prod.snd).getD s.people.length
  let first := s.flags.contains "rong.first"
  let second := s.flags.contains "rong.second"
  let offer := s.flags.contains "rong.offer"
  let loot := s.flags.contains "rong.loot"
  let paid := fun seat id => t.transfers.any fun m => m.id == id && m.src == 3+4*seat && m.dst == 1
  let carry := fun j => t.flags.contains ("rong.opp." ++ toString j)
  let challenge := fun j => s.flags.contains ("rong.opp." ++ toString j)
  let picking := c.kind == 0 && s.prompt == 2
  let timing := !t.flags.contains "rong.offer" || (t.actor == i && t.people.zipIdx.any fun x =>
    carry x.2 && (s.flags.contains ("rong.wait." ++ toString x.2) ||
      (t.flags.contains ("rong.slash." ++ toString x.2) && x.1.changes.any (·.kind == 0))))
  let compareOk := match owner with
    | none => !(offer || first || second || loot)
    | some (p,_) =>
      (!(offer || first || second || loot) || (picking && p.life == 0 &&
        seats.any fun x =>
          let j := x.2
          let q := x.1
          challenge j && i != j && q.life == 0 &&
          if loot then
            let moves := t.transfers.filter fun m => (m.src == 3+4*j || m.src == 4+4*j) && m.dst == 3+4*i
            s.actor == i && moves.length == 1 && moves.any (fun m =>
              s.flags.contains ("rong.take." ++ toString c.choice ++ ":" ++
                (if m.src == 3+4*j then "hand" else toString m.id)))
          else !p.hand.isEmpty && !q.hand.isEmpty &&
            if offer then s.actor == i && (c.choice == 0) == t.flags.contains "rong.first" &&
              (c.choice != 0 || carry j)
            else if first then s.actor == i && t.flags.contains "rong.second" && t.actor == j && carry j &&
              t.transfers.isEmpty && p.hand[c.choice]?.any (fun id => t.flags.contains ("rong.seal." ++ toString id))
            else s.actor == j && p.hand.any fun a =>
              s.flags.contains ("rong.seal." ++ toString a) && paid i a &&
              q.hand[c.choice]?.any fun b => paid j b &&
                let win := decide ((Deck.card b).rank < (Deck.card a).rank)
                t.flags.contains "rong.win" == win && (win || !t.flags.contains "rong.loot")))
  let raid := c.kind == 2 && c.costs.any (fun id => Deck.face id == "南蛮入侵") &&
    (c.name == "" || c.name == "南蛮入侵") && i != s.actor && (owner.map (fun x => x.1.life)) == some 0
  let pending := t.flags.contains "rong.pending"
  let immune := t.flags.contains "rong.immune"
  let active := t.flags.contains "rong.active"
  let owned := raid || s.flags.contains "rong.active"
  let claimed := t.flags.contains "rong.claim"
  let closing := t.flags.contains "rong.closed"
  let belongs := fun (id : Nat) => if raid then c.costs.contains id else s.flags.contains ("rong.raid." ++ toString id)
  let continuity := !active || (raid && c.costs.any (fun id => t.flags.contains ("rong.raid." ++ toString id))) ||
    s.flags.any (fun f => f.startsWith "rong.raid." && t.flags.contains f)
  let skipped := closing && (t.people[i]?.map Person.life) == some 0 &&
    t.transfers.any fun m => m.src == 2 && m.dst == 1 && belongs m.id
  let gained := t.transfers.filter fun m => m.src == 2 && m.dst == 3+4*i && Deck.face m.id == "南蛮入侵"
  let gain := !gained.isEmpty
  timing && continuity && !skipped && gained.all (fun m => belongs m.id && t.flags.contains ("rong.material." ++ toString m.id)) && compareOk && !(pending && immune) && (!pending || active) &&
    (t.result != 0 || (raid || s.flags.contains "rong.pending") == (pending || immune)) &&
    active == (owned && !closing && t.result == 0) && (!closing || owned) &&
    claimed == gain && (!claimed || (closing && (t.people[i]?.map Person.life) == some 0))
