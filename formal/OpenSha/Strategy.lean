import OpenSha.Attachments
import OpenSha.Injury

/-! Military plans. An action can spend the entire prior balance, then
earn fresh marks from hits that actually finished resolving. The target
list, disarm ledger and final shot survive intervening decisions. -/
namespace OpenSha.Strategy

structure Order where
  actor : Nat
  kind : String
  targets : List Nat
  deriving Lean.FromJson

structure Line where
  actor : Nat
  targets : List Nat
  next : Nat
  deriving Lean.FromJson, DecidableEq

structure Source where
  owner : Nat
  actor : Nat
  active : Nat
  marks : Nat
  ready : Bool
  spent : Bool
  living : List Nat
  linked : List Nat
  line : Option Line

def credit (i : Nat) (hits : List Injury.Hit) :=
  ((hits.filter (·.source == some i)).map Injury.Hit.amount).sum +
  ((hits.filter (·.target == i)).map Injury.Hit.amount).sum

theorem both_roles (i n : Nat) : credit i [⟨some i,i,n⟩] = n + n := by
  simp [credit]

/-- A temporary one-HP silence can cover a subset of the hits in a
    decision. With no such curse every point is required. -/
def balance (prior now earned : Nat) (paid muted lost : Bool) :=
  let kept := if paid then 0 else prior
  if lost then now == 0 else kept ≤ now && now ≤ kept + earned && (muted || now == kept + earned)

theorem full_price {prior now earned : Nat} (ok : balance prior now earned true false false) :
    now = earned := by
  simpa [balance] using ((Bool.and_eq_true _ _).mp ok).2

theorem no_mint {prior now earned : Nat} {paid muted lost : Bool}
    (ok : balance prior now earned paid muted lost) :
    now ≤ (if paid then 0 else prior) + earned := by
  cases lost <;> simp [balance] at ok
  · exact ok.1.2
  · simp [ok]

def lineAllowed (c : Source) (targets : List Nat) :=
  !c.spent && 0 < targets.length && targets.length ≤ c.marks &&
    decide targets.Nodup && targets.all c.linked.contains &&
    targets == c.living.filter targets.contains

theorem linked_subset {c : Source} {xs : List Nat} (ok : lineAllowed c xs) :
    c.spent = false ∧ 0 < xs.length ∧ xs.length ≤ c.marks ∧ xs.Nodup ∧
    ∀ i ∈ xs, i ∈ c.linked := by
  simpa [lineAllowed,List.all_eq_true,and_assoc] using ((Bool.and_eq_true _ _).mp ok).1

def aimed (c : Source) (targets : List Nat) :=
  c.line.any fun b => b.actor == c.owner && b.next == b.targets.length &&
    targets.length == 1 && targets.all (fun i => b.targets.contains i && c.living.contains i)

theorem only_selected {c : Source} {i : Nat} (ok : aimed c [i]) :
    ∃ b, c.line = some b ∧ b.actor = c.owner ∧ b.next = b.targets.length ∧
      i ∈ b.targets ∧ i ∈ c.living := by
  cases h : c.line with
  | none => simp [aimed,h] at ok
  | some b => simpa [aimed,h,and_assoc] using ok

def approved (c : Source) (d : Order) :=
  d.actor == c.owner && c.actor == c.owner && c.active == c.owner && c.living.contains c.owner &&
  if d.kind == "点火" then aimed c d.targets else
    c.ready && c.line.isNone &&
    match d.kind with
    | "奇袭" => c.marks % 2 == 1 && d.targets.length == 1 && d.targets.all c.living.contains
    | "横置" => c.marks % 2 == 0 && d.targets.length == 1 && d.targets.all c.living.contains
    | "齐攻" => !d.targets.isEmpty && c.marks > 7 && d.targets == c.living.filter (· != c.owner)
    | "绽火" => lineAllowed c d.targets
    | _ => false

theorem parity {c : Source} {d : Order} (ok : approved c d)
    (mode : d.kind = "奇袭" ∨ d.kind = "横置") :
    d.targets.length = 1 ∧ (c.marks % 2 = 1 ↔ d.kind = "奇袭") := by
  rcases mode with odd|even
  · simp [approved,odd] at ok
    simp [odd,ok.2.2.1.1,ok.2.2.1.2]
  · simp [approved,even] at ok
    simp [even,ok.2.2.1.1,ok.2.2.1.2]

theorem threshold {c : Source} {d : Order} (ok : approved c d) (mode : d.kind = "齐攻") :
    7 < c.marks ∧ d.targets = c.living.filter (· != c.owner) := by
  simp [approved,mode] at ok
  exact ⟨ok.2.2.1.2,ok.2.2.2⟩

def belongings (i z : Nat) := z == 4 + 4*i || z == 6 + 4*i
def batch (loc : Array Nat) (i : Nat) := (loc.toList.filter (belongings i)).length

def strip (n : Nat) (xs : Array Nat) (ms : List Routing.Move) (i k : Nat) : Option Nat := do
  let loc ← Attachments.run n xs (ms.take k)
  let count := batch loc i
  if k + count ≤ ms.length &&
    ((ms.drop k).take count).all (fun m => belongings i m.src && m.dst == 1)
    then some (k + count) else none

theorem whole_zone {n i k stop : Nat} {xs : Array Nat} {ms : List Routing.Move}
    (ok : strip n xs ms i k = some stop) :
    ∃ loc, Attachments.run n xs (ms.take k) = some loc ∧
      stop = k + batch loc i ∧ stop ≤ ms.length ∧
      ∀ m ∈ (ms.drop k).take (batch loc i), belongings i m.src ∧ m.dst = 1 := by
  cases h : Attachments.run n xs (ms.take k) with
  | none => simp [strip,h] at ok
  | some loc =>
    simp [strip,h,List.all_eq_true] at ok
    exact ⟨loc,rfl,ok.2.symm,ok.2 ▸ ok.1.1,ok.1.2⟩

def ordered (n : Nat) (xs : Array Nat) (ms : List Routing.Move) :
    List Nat → Nat → List Nat → Bool
  | _,_,[] => true
  | [],_,_::_ => false
  | i::rest,start,k::ks => start ≤ k &&
    (strip n xs ms i k).any fun stop => ordered n xs ms rest stop ks

def advance (c : Source) (d : Option Order) (after : Option Line) (offsets : List Nat)
    (n : Nat) (xs : Array Nat) (ms : List Routing.Move) (dead : List Nat) :=
  let before : Option Line := match d with
    | some o => if o.kind == "绽火" then some ⟨o.actor,o.targets,0⟩ else c.line
    | none => c.line
  match before with
  | none => offsets.isEmpty && after.isNone
  | some b =>
    let next := b.next + offsets.length
    (!d.any (fun (o : Order) => o.kind == "绽火") || offsets.head? == some 0) &&
    ordered n xs ms (b.targets.drop b.next) 0 offsets &&
      if d.any (fun (o : Order) => o.kind == "点火") then after.isNone
      else if after.isNone then
        next == b.targets.length && (dead.contains b.actor || b.targets.all dead.contains)
      else decide (after = some {b with next})

end OpenSha.Strategy
