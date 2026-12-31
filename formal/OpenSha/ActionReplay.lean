import OpenSha.Kernel

namespace OpenSha.ActionProgram

inductive Pending where
  | select (a : Plan) (s : Selection)
  | suit (owner target : Nat)
  deriving Repr

/-- The selected cards and targets are reconstructed from accepted menu
    offsets. Opening, adding an item and cancellation are private steps.
    In particular they cannot charge a price or change turn history. -/
def unchanged (s t : Frame) :=
  t.turn == s.turn && t.owner == s.owner && t.phase == s.phase && t.flags == s.flags &&
    t.transfers.isEmpty && t.draw == s.draw && t.resolving == s.resolving &&
    t.discard == s.discard && t.ruleMarks == s.ruleMarks &&
    t.people == s.people.map (fun p => {p with changes := [], edits := []})

theorem private_step_no_payment {s t : Frame} (ok : unchanged s t) :
    t.transfers = [] ∧ t.flags = s.flags ∧ t.ruleMarks = s.ruleMarks := by
  simp [unchanged] at ok
  exact ⟨ok.1.1.1.1.1.2,ok.1.1.1.1.1.1.2,ok.1.2⟩

def offered (s : Frame) (a : Plan) (sel : Selection) : Option Menu := do
  let p ← s.people[s.actor]?
  let m ← menu a (Intent.actionCards s p a) (Intent.actionSeats s a sel.seats) sel
  guard (s.prompt == 2 && s.actor == s.owner && s.count == m.size)
  return m

/-- A transfer takes the actual treasure and every stored card, including
    the one just placed. A regular loss drops the cargo in a separate step. -/
def storeRoute (s t : Frame) (sel : Selection) : Option Unit := do
  let [card] := sel.cards | none
  let [target] := sel.seats | none
  let owner ← s.people[s.actor]?
  let other ← s.people[target]?
  let after ← t.people[s.actor]?
  let holder ← t.people[target]?
  let gear ← owner.equipment.find? (fun i => Deck.gear i == "treasure")
  let cargo := owner.storage ++ [card]
  let hand := 3 + 4*s.actor
  let dst := 4 + 4*target
  let first : Routing.Move := ⟨card,hand,hand+3,false⟩
  guard (s.owner == s.actor && t.turn == s.turn && t.owner == s.owner)
  guard (owner.hand.contains card && holder.equipment.contains gear && holder.storage == cargo)
  if target == s.actor then
    guard (t.transfers == [first])
  else
    guard (!other.treasure && !after.treasure && after.storage.isEmpty)
    let rest : List Routing.Move := cargo.map fun id => ⟨id,hand+3,dst+2,false⟩
    guard (t.transfers == first :: ⟨gear,hand+1,dst,false⟩ :: rest)

def paidLimit (s t : Frame) (a : Plan) (sel : Selection) :=
  if s.reviewed? == some true && a.pay == "store" then
    !s.flags.contains a.key && (storeRoute s t sel).isSome &&
      t.flags == (if sel.seats == [s.actor] then s.flags ++ [a.key] else s.flags)
  else !a.once || s.turn != t.turn || t.flags.contains a.key

def charged (s t : Frame) (a : Plan) (sel : Selection) :=
  let hand := 3+4*s.actor
  let dst := if a.pay == "give" then 3+4*sel.seats.headD 0 else if a.pay == "store" then hand+3 else 1
  let paid := (t.transfers.filter (fun x => x.src == hand || x.src == hand+1)).take sel.cards.length
  paid.map Routing.Move.id == sel.cards && paid.all (fun x => x.dst == dst) &&
    paidLimit s t a sel

theorem payment_order {s t : Frame} {a : Plan} {sel : Selection} (ok : charged s t a sel) :
    ((t.transfers.filter (fun x => x.src == 3+4*s.actor || x.src == 3+4*s.actor+1)).take
      sel.cards.length).map Routing.Move.id = sel.cards := by
  simp [charged] at ok
  simpa using ok.1.1

theorem store_limit {s t : Frame} {a : Plan} {sel : Selection}
    (scope : s.reviewed? = some true) (pay : a.pay = "store") (ok : charged s t a sel) :
    t.flags = (if sel.seats = [s.actor] then s.flags ++ [a.key] else s.flags) := by
  simp only [charged, Bool.and_eq_true] at ok
  have receipt := ok.2
  simp [paidLimit, scope, pay] at receipt
  exact receipt.2

def answer (s : Frame) (c : OpenSha.Command) (owner target : Nat) (p : Person) (m : Routing.Move) :=
  s.actor == target && c.kind == 0 && c.choice < 4 && p.hand.contains m.id &&
    m.src == 3+4*owner && m.dst == 3+4*target

theorem suit_owned {s : Frame} {c : OpenSha.Command} {owner target : Nat} {p : Person} {m : Routing.Move}
    (ok : answer s c owner target p m) :
    m.id ∈ p.hand ∧ m.src = 3+4*owner ∧ m.dst = 3+4*target := by
  simp [answer] at ok
  exact ⟨ok.1.1.2,ok.1.2,ok.2⟩

theorem answer_bounded {s : Frame} {c : OpenSha.Command} {owner target : Nat} {p : Person} {m : Routing.Move}
    (ok : answer s c owner target p m) : s.actor = target ∧ c.choice < 4 := by
  simp [answer] at ok
  exact ⟨ok.1.1.1.1.1,ok.1.1.1.2⟩

def step (s : Frame) (e : Entry) (pending : Option Pending) : Option (Option Pending) := do
  let t := e.next
  let c := e.action
  match pending with
  | none =>
    if c.kind != 1 then return none
    let some a := lookup c.name | return none
    guard (unchanged s t && t.actor == s.actor && (offered t a {}).isSome)
    return some (.select a {})
  | some (.suit owner target) =>
    let p ← s.people[owner]?
    let m ← t.transfers.head?
    guard (answer s c owner target p m)
    return none
  | some (.select a sel) =>
    let m ← offered s a sel
    guard (c.kind == 0 && c.choice < m.size)
    if c.choice + 1 == m.size then
      guard (unchanged s t && t.prompt == 3 && t.actor == s.actor)
      return none
    if c.choice == m.cards.length + m.targets.length then
      guard (m.confirm && charged s t a sel)
      if a.askSuit then
        let target ← sel.seats.head?
        guard (t.prompt == 2 && t.actor == target && t.count == 4 && t.transfers.isEmpty)
        return some (.suit s.actor target)
      return none
    let next ← pushed sel m c.choice
    guard (unchanged s t && t.actor == s.actor && (offered t a next).isSome)
    return some (.select a next)

def walk (s : Frame) (pending : Option Pending) : List Entry → Bool
  | [] => pending.isNone || (s.result == 0 && s.prompt == 2)
  | e :: es =>
    match step s e pending with
    | none => false
    | some rest => walk e.next rest es

theorem completed_no_choice {s : Frame} {p : Option Pending}
    (endGame : s.result ≠ 0) (ok : walk s p []) : p = none := by
  simp [walk,endGame] at ok
  exact ok

end OpenSha.ActionProgram
