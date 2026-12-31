import OpenSha.AtomicTransfers
import OpenSha.Physical

/- Material payment is checked against the ledger before the first loss.
   Storage order matters when an installed treasure is detached. Escrow
   shares the attachment zone code with fields and cannot pay a use. -/
namespace OpenSha.AtomicMaterials

open AtomicCommands
open AtomicTransfers (gear source)

structure Wallet where
  board : Board
  cargo : Array (List Nat)
  fields : Array (List Nat)
  deriving Repr, Lean.FromJson

inductive Mode where
  | play | response | commitHand | compareRanks
  deriving Repr, DecidableEq, Lean.FromJson

structure Order where
  mode : Mode
  owner : Nat
  target : Nat
  cards : List Nat
  deriving Repr, Lean.FromJson

def Shape (w : Wallet) (r : Order) : Prop :=
  r.owner < w.board.life.size ∧
    match r.mode with
    | .play | .response => True
    | .commitHand => r.cards.length = 1
    | .compareRanks => r.target ≠ r.owner ∧ r.cards.length = 2

instance (w : Wallet) (r : Order) : Decidable (Shape w r) := by
  unfold Shape
  cases r.mode <;> infer_instance

inductive Role where
  | inHand | material | cargo
  deriving Repr, DecidableEq

structure Charge where
  owner : Nat
  id : Nat
  role : Role
  deriving Repr, DecidableEq

def direct (r : Order) : List Charge :=
  match r.mode with
  | .compareRanks =>
    match r.cards with
    | [a,b] => [⟨r.owner,a,.inHand⟩,⟨r.target,b,.inHand⟩]
    | _ => []
  | .commitHand => r.cards.map fun id => ⟨r.owner,id,.inHand⟩
  | .play | .response => r.cards.map fun id => ⟨r.owner,id,.material⟩

def stored (seat : Nat) := 6 + 4 * seat
def field (seat : Nat) := 43 + seat

def collateral (w : Wallet) (prior : List Nat) (c : Charge) : List Nat :=
  if source w.board c.id = gear c.owner ∧ Deck.gear c.id = "treasure" then
    ((w.cargo[c.owner]?).getD []).filter fun id => id ∉ prior
  else []

def expand (w : Wallet) : List Nat → List Charge → List Charge
  | _,[] => []
  | prior,c::cs =>
    ((collateral w prior c).map fun id => ⟨c.owner,id,.cargo⟩) ++
      c :: expand w (c.id::prior) cs

def bill (w : Wallet) (r : Order) := expand w [] (direct r)

def Funded (w : Wallet) (c : Charge) : Prop :=
  c.owner < w.board.life.size ∧ w.board.life[c.owner]? ≠ some .dead ∧ c.id < w.board.zones.size ∧
    match c.role with
    | .inHand => source w.board c.id = hand c.owner
    | .cargo => source w.board c.id = stored c.owner
    | .material => source w.board c.id = hand c.owner ∨ source w.board c.id = gear c.owner ∨
        source w.board c.id = stored c.owner ∨
        (source w.board c.id = field c.owner ∧ c.id ∈ (w.fields[c.owner]?).getD [])

instance (w : Wallet) (c : Charge) : Decidable (Funded w c) := by
  unfold Funded
  cases c.role <;> infer_instance

def Payable (w : Wallet) (r : Order) : Prop :=
  Shape w r ∧ ((bill w r).map Charge.id).Nodup ∧ ∀ c ∈ bill w r, Funded w c

instance (w : Wallet) (r : Order) : Decidable (Payable w r) := by
  unfold Payable
  infer_instance

def debit (w : Wallet) (c : Charge) : Routing.Move :=
  ⟨c.id,source w.board c.id,if c.role = .cargo then 1 else 2,false⟩

def moves (w : Wallet) (r : Order) : List Routing.Move :=
  if Payable w r then (bill w r).map (debit w) else []

theorem rejected (w : Wallet) (r : Order) (bad : ¬Payable w r) :
    moves w r = [] := if_neg bad

theorem unique_charges (w : Wallet) (r : Order) : ((moves w r).map Routing.Move.id).Nodup := by
  unfold moves
  split
  · rename_i ok
    simpa [List.map_map,Function.comp_def,debit] using ok.2.1
  · simp

theorem cargo_exact (w : Wallet) (prior : List Nat) (c : Charge) (id : Nat)
    (held : source w.board c.id = gear c.owner) (treasure : Deck.gear c.id = "treasure") :
    id ∈ collateral w prior c ↔ id ∈ (w.cargo[c.owner]?).getD [] ∧ id ∉ prior := by
  simp [collateral,held,treasure]

theorem billed_later (w : Wallet) (prior : List Nat) (cs : List Charge) (c : Charge)
    (later : c ∈ cs) : c.id ∈ (expand w prior cs).map Charge.id := by
  induction cs generalizing prior with
  | nil => simp at later
  | cons head rest ih =>
    rw [expand,List.map_append,List.mem_append]
    right
    rcases List.mem_cons.mp later with rfl|mem
    · exact List.mem_cons_self
    exact List.mem_cons_of_mem _ (ih _ mem)

theorem cargo_followed_rejected (w : Wallet) (r : Order) (c d : Charge) (rest : List Charge)
    (first : direct r = c::rest) (later : d ∈ rest) (held : source w.board c.id = gear c.owner)
    (treasure : Deck.gear c.id = "treasure") (storedCard : d.id ∈ (w.cargo[c.owner]?).getD []) :
    ¬Payable w r := by
  intro ok
  have unique := ok.2.1
  rw [bill,first,expand,List.map_append,List.Nodup,List.pairwise_append] at unique
  have spent : d.id ∈ collateral w [] c :=
    (cargo_exact w [] c d.id held treasure).mpr ⟨storedCard,by simp⟩
  have conflict := unique.2.2 d.id (by simpa [List.map_map,Function.comp_def] using spent) d.id
  exact conflict (List.mem_cons_of_mem _ (billed_later w _ rest d later)) rfl

theorem hand_keeps_cargo (w : Wallet) (prior : List Nat) (c : Charge)
    (held : source w.board c.id = hand c.owner) : collateral w prior c = [] := by
  have diff : hand c.owner ≠ gear c.owner := by unfold hand gear; omega
  simp [collateral,held,diff]

theorem escrow_excluded (w : Wallet) (i id : Nat)
    (attached : source w.board id = field i) (small : i < 10)
    (privateCard : id ∉ (w.fields[i]?).getD []) : ¬Funded w ⟨i,id,.material⟩ := by
  simp [Funded,attached,privateCard,hand,gear,field,stored]
  omega

def announced (m : Routing.Move) := if m.dst = 2 then some m.id else none
def price (c : Charge) := if c.role = .cargo then none else some c.id

theorem expand_order (w : Wallet) (prior : List Nat) (cs : List Charge) :
    ((expand w prior cs).map (debit w)).filterMap announced = cs.filterMap price := by
  induction cs generalizing prior with
  | nil => rfl
  | cons c cs ih =>
    have skip (ids : List Nat) :
        ((ids.map fun id => Charge.mk c.owner id .cargo).map (debit w)).filterMap announced = [] := by
      induction ids with
      | nil => rfl
      | cons id ids more => simp [debit,announced] at more ⊢
    have one : announced (debit w c) = price c := by
      unfold debit price announced
      split <;> simp_all
    rw [expand,List.map_append,List.filterMap_append,skip,List.nil_append,List.map_cons]
    rw [List.filterMap_cons,List.filterMap_cons,one,ih]

theorem direct_order {w : Wallet} {r : Order} (ok : Shape w r) :
    (direct r).filterMap price = r.cards := by
  rcases r with ⟨mode,owner,target,cards⟩
  cases mode
  · simp [direct,List.filterMap_map,Function.comp_def,price]
  · simp [direct,List.filterMap_map,Function.comp_def,price]
  · simp [direct,List.filterMap_map,Function.comp_def,price]
  · simp [Shape] at ok
    match cards with
    | [] => simp at ok
    | [_] => simp at ok
    | [_,_] => rfl
    | _::_::_::_ => simp at ok

theorem exact_processing {w : Wallet} {r : Order} (ok : Payable w r) :
    (moves w r).filterMap announced = r.cards := by
  rw [moves,if_pos ok,bill,expand_order,direct_order ok.1]

theorem funded_route (w : Wallet) (c : Charge) (bound : w.board.life.size ≤ 10)
    (ok : Funded w c) : Routing.Legal w.board.life.size w.board.zones (debit w c) := by
  obtain ⟨seat,_,id,held⟩ := ok
  have zones : source w.board c.id = hand c.owner ∨ source w.board c.id = gear c.owner ∨
      source w.board c.id = stored c.owner ∨ source w.board c.id = field c.owner := by
    cases h : c.role <;> simp [h] at held <;> simp_all
    rcases held with a|b|d|⟨e,_⟩ <;> simp [*]
  have dst : (debit w c).dst = 1 ∨ (debit w c).dst = 2 := by
    simp only [debit]
    split <;> simp
  have high : (debit w c).src = source w.board c.id := rfl
  refine ⟨by simp [debit,source,id], ?_, ?_⟩
  · unfold hand gear stored field at zones; omega
  by_cases attached : source w.board c.id = field c.owner
  · right
    left
    unfold field at attached
    exact ⟨by omega,by omega,dst⟩
  left
  unfold hand gear stored field at zones
  unfold field at attached
  have small : (debit w c).src < 3 + 4 * w.board.life.size := by omega
  have lo : 3 ≤ (debit w c).src := by omega
  have hi : (debit w c).src < 43 := by omega
  refine ⟨small,by omega,Or.inl ?_⟩
  have dl : (debit w c).dst < 3 := by omega
  simp [Routing.Path,Routing.kind,dl,Nat.not_lt.mpr lo,Nat.not_le.mpr hi]
  omega

theorem routing (w : Wallet) (r : Order) (small : w.board.life.size ≤ 10) :
    ∃ after, Routing.run w.board.life.size w.board.zones (moves w r) = some after := by
  have each : ∀ m ∈ moves w r, Routing.Legal w.board.life.size w.board.zones m := by
    intro m mem
    unfold moves at mem
    split at mem
    · rename_i ok
      obtain ⟨c,inBill,rfl⟩ := List.mem_map.mp mem
      exact funded_route w c small (ok.2.2 c inBill)
    · simp at mem
  obtain ⟨after,cert⟩ := AtomicTransfers.funded _ _ (unique_charges w r) each
  exact ⟨after,Routing.run_iff.mpr cert⟩

end OpenSha.AtomicMaterials
