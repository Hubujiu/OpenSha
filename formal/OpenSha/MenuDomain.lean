import OpenSha.Kernel

namespace OpenSha.MenuDomain
open Intent Targeting

/-- Material identities and payment order matter. The pair of cards used
    by a weapon keeps the holdings order. A tagged conversion reverses it. -/
def pairs : List Nat → List (List Nat)
  | [] => []
  | i :: rest => rest.map (fun j => [i,j]) ++ pairs rest

/-- The choice of cost, including the conversion source, is independent
    of the target list and of the actual command the player submitted. -/
def body (s : Frame) (kind : Nat) (costs : List Nat := []) (name : String := "")
    (wire : Nat := 0) : Command := ⟨s.revision,s.actor,kind,wire,costs,[],name⟩

def faces (s : Frame) (p : Person) (kind id : Nat) : List Command :=
  let face := aliasOf s p id
  let printed := if held p id then [body s kind [id] (if face == Deck.face id then "" else face)] else []
  let clauses := queries s s.actor p "viewAs" (observedMaterial s p id face)
  let weaponFaces := if fanConversion s p kind id face (clauses.any (·.value == "杀")) then ["火杀"] else []
  printed ++ ((clauses.map (·.value) ++ weaponFaces).eraseDups.filter (· != face)).map
    fun name => body s kind [id] name

def basics := ((Deck.rows.filter (·.family == 0)).map (·.name)).eraseDups

def tagged (s : Frame) (p : Person) (kind : Nat) : List Command :=
  let ids := p.hand ++ p.equipment
  Progress.conversions.flatMap fun a =>
    if a.version != p.general || !(has s s.actor p a.key) then [] else
    let price := Progress.price a (Progress.discounted s s.actor a)
    let payments := if price == 1 then ids.map (fun i => [i]) else (pairs ids).map List.reverse
    (payments.filter (fun xs => xs.any (fun i => (Deck.card i).family == 0))).flatMap
      (fun xs => basics.map fun name => body s kind xs name a.wire)

def costs (s : Frame) (p : Person) (kind : Nat) : List Command :=
  let ids := p.hand ++ p.storage
  let conversion := if weapon p == "丈八蛇矛" then
    (pairs ids).map (fun xs => body s kind xs "杀") else []
  (ids ++ p.equipment).flatMap (faces s p kind) ++ conversion ++ tagged s p kind

/-- Ordinary multi-target commands use ascending seat order. The two
    targets of a compelled attack instead have distinct, ordered roles. -/
def expand (s : Frame) (p : Person) (c : Command) : List Command :=
  let k := tag (effective c)
  let seats := (List.range s.people.length).filter (Kernel.targetable s)
  let choices := if k == 8 then
      seats.flatMap fun i => (seats.filter (· != i)).map (fun j => [i,j])
    else if k == 1 || k == 9 then
      let n := if k == 9 then (2 : Int) else targetLimit s p c
      seats.flatMap fun i =>
        let rest := seats.filter (· > i)
        [i] :: (if n < 2 then [] else rest.map (fun j => [i,j])) ++
          (if n < 3 then [] else (pairs rest).map (fun js => i :: js))
    else if k == 2 || k == 3 || k == 4 then [[]]
    else if k >= 5 && k <= 13 then seats.map fun i => [i]
    else []
  choices.map fun ts => {c with targets := ts}

def domain (s : Frame) (p : Person) : List Command :=
  let keys := ownedKeys s s.actor p
  if s.prompt == 3 then
    let equipment := (ActionProgram.book.filter (·.equipment)).map (·.key)
    let active := (keys ++ equipment ++ s.book.map (fun r => activatedName r.id)).map (fun key => body s 1 [] key)
    (costs s p 2).flatMap (expand s p) ++
      (p.hand ++ p.storage).map (fun i => body s 3 [i]) ++ active ++ [body s 4]
  else if s.prompt == 5 then
    costs s p 6 ++ keys.map (fun key => body s 1 [] key) ++ [body s 7]
  else []

def expected (s : Frame) : List Command :=
  ((s.people[s.actor]?.toList.flatMap (domain s)).filter (Kernel.authorizes s))

theorem expected_iff {s : Frame} {c : Command} : c ∈ expected s ↔
    (∃ p, s.people[s.actor]? = some p ∧ c ∈ domain s p) ∧ Kernel.Admissible s c := by
  simp [expected,Kernel.authorizes_iff]

def agrees (s : Frame) (xs : List Command) : Bool :=
  let ys := expected s
  ys.all xs.contains && xs.all ys.contains

theorem exact_commands {s : Frame} {xs : List Command} (ok : agrees s xs) (c : Command) :
    c ∈ xs ↔ (∃ p, s.people[s.actor]? = some p ∧ c ∈ domain s p) ∧ Kernel.Admissible s c := by
  rw [← expected_iff]
  simp [agrees] at ok
  exact ⟨ok.2 c, ok.1 c⟩

end OpenSha.MenuDomain
