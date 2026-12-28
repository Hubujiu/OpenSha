import OpenSha.Kernel

namespace OpenSha.Fleet

def build := "msgs-4743-classic/sk-4744"
def cut := "msgs-4743-classic/sk-4745"

structure Menu where
  actor : Nat
  key : String
  chosen : List Nat

def eligible (s : Frame) (k : String) (i : Nat) : Bool :=
  match s.people[i]? with
  | none => false
  | some p => p.life == 0 && (if k == build then !p.equipment.isEmpty else p.status.linked)

def ready (s : Frame) (m : Menu) : Bool :=
  decide m.chosen.Nodup && m.chosen.all (eligible s m.key) &&
    m.chosen.length >= (if m.key == build then 2 else 1)

theorem targets {s : Frame} {m : Menu} (h : ready s m) :
    m.chosen.Nodup ∧ (∀ i ∈ m.chosen, eligible s m.key i) ∧
    (if m.key == build then 2 else 1) ≤ m.chosen.length := by
  simpa [ready, List.all_eq_true, and_assoc] using h

def options (s : Frame) (m : Menu) :=
  (List.range s.people.length).filter fun i => eligible s m.key i && !m.chosen.contains i

def pending (s : Frame) (m : Menu) : Bool :=
  s.actor == m.actor && s.owner == m.actor && s.prompt == 2 && !s.flags.contains m.key &&
    s.count == (options s m).length + (if ready s m then 2 else 1)

-- Only the first draw is synchronous when a custom pack interrupts receipt.
-- The ordinary identity pack has no such window. A release precedes damage.
def outcome (s t : Frame) (m : Menu) : Bool :=
  -- A lethal self-target can finish the turn before the next decision.
  -- Its phase flag expires. Require both the selected owner and a death.
  let fatal := m.key == cut && m.chosen.contains m.actor && t.turn > s.turn &&
    (t.people[m.actor]?.map (·.life)) == some 2
  (if t.turn == s.turn then t.flags.contains m.key else fatal) &&
    if m.key == build then
      let seats := ((List.range s.people.length).map fun i => (s.owner+i)%s.people.length).filter m.chosen.contains
      let expected := seats.take (s.draw.length+s.discard.length)
      let got := (t.transfers.filter fun x => x.src == 0).map (·.dst)
      let required := if s.book.any (fun r => r.point == "获得牌后") then expected.take 1 else expected
      got.take required.length == required.map (fun i => 3+4*i)
    else m.chosen.all fun i =>
      match t.people[i]? with
      | none => false
      | some p => p.edits.head? == some ⟨1,1⟩ && !p.status.linked && !p.status.faceDown

-- The native menu is private. Reconstruct its indices from the public
-- eligibility predicates and the authenticated command stream.
def check (s : Frame) (menu : Option Menu) : List Entry → Bool
  | [] => true
  | e :: es =>
    let a := e.action
    let t := e.next
    match menu with
    | none =>
      if a.kind == 1 && (a.name == build || a.name == cut) then
        let m : Menu := ⟨a.actor,a.name,[]⟩
        pending t m && check t (some m) es
      else check t none es
    | some m =>
      let xs := options s m
      pending s m && a.kind == 0 && a.actor == m.actor &&
        match xs[a.choice]? with
        | some i =>
          let next := {m with chosen := m.chosen ++ [i]}
          pending t next && check t (some next) es
        | none =>
          if a.choice == xs.length && ready s m then
            outcome s t m && check t none es
          else a.choice+1 == s.count && t.prompt == 3 && t.actor == m.actor &&
            t.flags == s.flags && t.people == s.people && t.transfers.isEmpty && check t none es

end OpenSha.Fleet
