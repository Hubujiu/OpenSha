def wolongKey := "msgs-1097-classic"
def wolongCheck (s t : Frame) (c : Command) : Bool :=
  let has := fun (f : String) => s.flags.contains ("wl." ++ f)
  let now := fun (f : String) => t.flags.contains ("wl." ++ f)
  let actor := (s.people[s.actor]?.map Person.general) == some wolongKey
  let fire := actor && c.kind == 2 && c.name == "火攻"
  let counter := actor && c.kind == 6 && c.name == "无懈可击"
  let cast := now "fire" == fire && now "counter" == counter &&
    (!(fire || counter) || c.costs.any fun id =>
      t.transfers.any fun m => m.id == id && m.src == 3+4*s.actor && m.dst == 2)
  let noArmor := fun (f : Frame) => f.people.any fun p =>
    p.general == wolongKey && !p.slots.contains "armor"
  let accepted := has "offer" && c.kind == 0 && c.choice == 0
  let due := accepted || has "judging"
  let judged := now "red" || now "black"
  let armor := (!now "offer" || (noArmor t && (t.people[t.actor]?.map Person.general) == some wolongKey)) &&
    (!accepted || (actor && noArmor s)) && !(now "red" && now "black") &&
    due == (judged || now "judging" || now "empty") &&
    (!now "empty" || (!judged && !now "judging" && s.draw.isEmpty && s.discard.isEmpty)) &&
    (!judged || (noArmor s && !now "judging" && t.transfers.any fun m =>
      m.src == 2 && m.dst == 1 && now ("card." ++ toString m.id) && Deck.red m.id == now "red"))
  let paid := has "match" && c.kind == 0 && decide (c.choice + 1 < s.count)
  let cost := !paid || (actor && t.transfers.any fun m =>
    m.src == 3+4*s.actor && m.dst == 1 &&
    has ("pay." ++ toString c.choice ++ "." ++ toString m.id) &&
    has ("suit." ++ toString (Deck.card m.id).suit))
  let shown := !now "match" || (has "show" && c.kind == 0 &&
    (t.people[t.actor]?.map Person.general) == some wolongKey &&
    s.people[s.actor]?.any (fun p => p.hand[c.choice]?.any fun id =>
      now ("suit." ++ toString (Deck.card id).suit)))
  cast && armor && cost && shown
