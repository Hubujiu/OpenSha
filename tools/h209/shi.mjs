// Opt-in identity replay. Keep the original frame schema for older receipts.
export function installShi(patch){
  patch("engine/invariants.ts",[['!!g.scenario.training, "unexpected attachment"',
    '!!g.scenario.training || (g.h209?.s.jiang?.shi?.source===p.seat && p.fields.length===1 && p.fields[0]===g.h209.s.jiang.shi.card), "unexpected attachment"']]);
  patch("engine/kernel.ts",[
    ['m.src===table || (hand(victim)', 'm.src===table || m.src===43+victim || (hand(victim)'],
    ["storage:p.storage,","storage:p.storage,shi:p.fields??[],"],
    ["add(p.delays);","add(p.delays);add(p.shi);"],
    ["+ p.delays.length;","+ p.delays.length + p.shi.length;"],
    ["mark(p.delays,delay(i));","mark(p.delays,delay(i));mark(p.shi,43+i);"],
    ["flags:g.scenario.id===",'flags:g.h209?.s.jiang?.spent?[...g.turn.flags,"h209#spent"]:g.scenario.id==='],
    ['m.dst < 3+4*n && rule("path",category(m.src),category(m.dst))',
      '(m.src===2 && m.dst>=43 && m.dst<43+n || m.src>=43 && m.src<43+n && (m.dst===2 || m.dst===1) || m.src<3+4*n && m.dst<3+4*n && rule("path",category(m.src),category(m.dst)))'],
    ["const deal = before.prompt",`const shi=next.transfers.filter(m=>m.src>=43 || m.dst>=43 || before.people.some(p=>p.shi.includes(m.id)));
  const spent=before.flags.includes("h209#spent"),used=next.flags.includes("h209#spent");
  const zone=43+before.owner,j=before.people.findIndex(p=>p.general==="msgs-4363-classic");
  const held=before.people.flatMap(p=>p.shi),heldAfter=next.people.flatMap(p=>p.shi);
  if(!shi.length)requireRule(spent===used && (!held.length || before.turn===next.turn),"shi continuity");
  else {
    const [m,k]=shi;
    requireRule(before.people[j]?.life===0 && used,"shi owner");
    if(!spent)requireRule(shi.length===1 && !held.length && before.turn===next.turn &&
      m.src===2 && m.dst===zone && c.kind===2 && c.actor===before.owner &&
      c.name==="" && sameList(c.costs,[m.id]) && sameList(c.targets,[j]) &&
      before.people[before.owner].hand.includes(m.id) && sameList(heldAfter,[m.id]) &&
      before.people[j].hp===1 && next.people[j].hp===1,"shi attach");
    else if(shi.length===1)requireRule(sameList(held,[m.id]) && !heldAfter.length &&
      m.src===zone && m.dst===1 && before.people[before.owner].life!==2 &&
      next.people[before.owner].life===2 && next.deaths.some(d=>d.victim===before.owner) &&
      next.discard.includes(m.id),"shi death cleanup");
    else requireRule(shi.length===2 && sameList(held,[m.id]) && !heldAfter.length &&
      before.turn<next.turn && m.src===zone && m.dst===2 && k.id===m.id && k.src===2 &&
      k.dst===hand(before.owner) && next.people[before.owner].hand.includes(m.id),"shi return");
  }
  const deal = before.prompt`]]);
  patch("formal/OpenSha/State.lean",[
    ["edits : List Status.Change","edits : List Status.Change\n  shi : List Nat"],
    ["p.privateCards ++ p.delays","p.privateCards ++ p.delays ++ p.shi"]]);
  patch("formal/OpenSha/Match.lean",[['0,[],"",[],[]⟩','0,[],"",[],[],[]⟩']]);
  patch("formal/OpenSha/Inventory.lean",[
    ["import OpenSha.Intent","import OpenSha.Intent\nimport OpenSha.Attachments"],
    ["mark (5+4*i) p.delays","mark (5+4*i) p.delays ++ mark (43+i) p.shi"],
    ["(run s.people.length","(Attachments.run s.people.length"],
    ["moves : Transfers s.people.length (board s) t.transfers (board t)",
      "moves : Attachments.run s.people.length (board s) t.transfers = some (board t)"],
    ["beq_iff_eq,run_iff,deal","beq_iff_eq,deal"]]);
  patch("formal/OpenSha/Verdict.lean",[
    ["m.src = 2 ∨ (3+4*r.victim","m.src = 2 ∨ m.src = 43+r.victim ∨ (3+4*r.victim"]]);
  patch("formal/OpenSha/Kernel.lean",[
    ["Routing.untouched step.transfers.moves","Attachments.untouched step.transfers.moves"],
    ["def goldOK",`def shiOK (s t : Frame) (c : Command) : Bool :=
  let jiang := s.people.findIdx (fun p => p.general == "msgs-4363-classic")
  let zone := 43+s.owner
  let moves := t.transfers.filter fun m => decide (43 ≤ m.src ∨ 43 ≤ m.dst) || s.people.any (fun p => p.shi.contains m.id)
  -- Attachments.extra also supports trash recovery in the lab. Never grant it here.
  let paths := t.transfers.all fun m => !(m.src == 1 && decide (3 ≤ m.dst))
  let held := s.people.flatMap Person.shi
  let heldAfter := t.people.flatMap Person.shi
  let spent := s.flags.contains "h209#spent"
  let used := t.flags.contains "h209#spent"
  paths && ((moves.isEmpty && spent == used && (held.isEmpty || s.turn == t.turn)) ||
    ((s.people[jiang]?.map Person.life) == some 0 && used &&
    match moves with
    | [m] => if !spent then
        held.isEmpty && s.turn == t.turn && m.src == 2 && m.dst == zone &&
        c.kind == 2 && c.actor == s.owner && c.name == "" && c.costs == [m.id] &&
        c.targets == [jiang] && (s.people[s.owner]?.map fun p => p.hand.contains m.id) == some true &&
        heldAfter == [m.id] &&
        (s.people[jiang]?.map Person.hp) == some 1 && (t.people[jiang]?.map Person.hp) == some 1
      else held == [m.id] && heldAfter.isEmpty && m.src == zone && m.dst == 1 &&
        (s.people[s.owner]?.map Person.life) != some 2 && (t.people[s.owner]?.map Person.life) == some 2 &&
        (t.deaths.any fun d => d.victim == s.owner) && t.discard.contains m.id
    | [m,k] => spent && held == [m.id] && heldAfter.isEmpty && decide (s.turn < t.turn) &&
        m.src == zone && m.dst == 2 && k.id == m.id && k.src == 2 && k.dst == 3+4*s.owner &&
        (t.people[s.owner]?.map fun p => p.hand.contains m.id) == some true
    | _ => false))

def goldOK`],
    ["goldOK s e.next = true","(shiOK s e.next e.action && goldOK s e.next) = true"]]);
}
