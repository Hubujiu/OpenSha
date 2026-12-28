-- Inserted in OpenSha.Kernel after the ordinary ledger.
def shanKey := "msgs-1753-classic"
def shanBalanced (deal : Bool) (size : Nat) (p q : Person) : Bool :=
  if q.changes.any (·.kind == 5) then
    p.life == 0 && q.general == shanKey && q.role == 0 && q.base == 3 &&
    (q.changes.take 2 == [⟨5,1⟩, ⟨2,1⟩]) &&
    (Endowment.run (startingVitals deal size p q) q.changes true == some q.vitals)
  else balanced deal size p q

theorem shan_no_revival {deal : Bool} {size : Nat} {p q : Person}
    (ok : shanBalanced deal size p q) (dead : p.life = 2) : q.life = 2 := by
  unfold shanBalanced at ok
  split at ok
  · simp [dead] at ok
  · exact no_revival ok dead

def shanGrowth (s t : Frame) : Bool :=
  let used := s.flags.contains "shan.awake"
  let now := t.flags.contains "shan.awake"
  let promoted := t.people.any (fun p => p.changes.any (·.kind == 5))
  let i := t.first
  let opening := (s.people.zip t.people).map fun x => startingVitals (dealing s t) s.people.length x.1 x.2
  let prepare := (t.ticks.zip (t.ticks.drop 1)).any fun r =>
    decide (r.1.kind < 2) && r.1.value == i && r.2.kind == 2 && r.2.value == 0
  let due := match opening[i]? with
    | none => false
    | some v => !used && prepare && v.life == 0 &&
      (t.people[i]?.map Person.general) == some shanKey &&
      opening.all (fun w => w.life == 2 || decide (v.hp ≤ w.hp))
  (s.turn != 0 || !used) && promoted == due && now == (used || due)

def shanCosts (s t : Frame) (c : Command) : Bool :=
  let extra := t.ticks.filter (·.kind == 3)
  let owner := (s.people[s.actor]?.map Person.general) == some shanKey
  let paid := t.transfers.filter fun m => m.src == 3+4*s.actor && m.dst == 1
  let pay := fun (tag : String) (id : Nat) => s.flags.contains
    (tag ++ toString c.choice ++ ":" ++ toString id)
  let pick := c.kind == 0 && s.prompt == 2 && decide (c.choice + 1 < s.count)
  let gift := pick && s.flags.contains "shan.gift"
  let tax := pick && s.flags.contains "shan.tax"
  let costs := if gift then
      owner && s.actor == s.owner && s.phase == 5 && s.flags.contains "放权" &&
      match extra,paid with
      | [k],[m] => k.value != s.actor && (s.people[k.value]?.map Person.life) == some 0 &&
          pay ("shan.give." ++ toString k.value ++ ".") m.id
      | _,_ => false
    else extra.isEmpty
  costs && (!tax || paid.any (fun m => Intent.family (Deck.face m.id) == "基本" && pay "shan.pay." m.id)) &&
    (!(s.flags.contains "shan.skip" && c.kind == 0) ||
      (owner && s.actor == s.owner &&
        (if c.choice == 0 then
          if s.turn == t.turn then t.flags.contains "放权" && t.phase != 3
          else (s.people[s.actor]?.map (fun p => p.hand.isEmpty)) == some true
        else s.turn == t.turn && t.phase == 3 && !t.flags.contains "放权")))

