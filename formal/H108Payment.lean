import OpenSha.Intent
import OpenSha.Conversions

/- Isolated payment witness for the tagged conversion. The ordinary
   identity gate continues to reject every tagged action. This checker
   does not grant priority, legal targets or rescue permission. -/
namespace OpenSha.Yizan
open Conversions

def paid (owner : Nat) (awake : Bool) (owned : List Nat) (c : Command) : Bool :=
  c.actor == owner && c.choice == 2469 && (c.kind == 2 || c.kind == 6) &&
  ["杀","火杀","雷杀","闪","桃","酒"].contains c.name &&
  c.costs.length == (if awake then 1 else 2) && decide c.costs.Nodup &&
  c.costs.all (fun id => id < Deck.table.size && owned.contains id) &&
  c.costs.any (fun id => (Deck.card id).family == 0)

def receipts (c : Command) : List Receipt :=
  match c.costs with
  | [a,b] => [⟨a,code c.name⟩,⟨b,6⟩]
  | _ => issue c.kind c.name c.costs

theorem no_spear_credit {owner awake owned} {c : Command} (h : c.choice = 0) :
    paid owner awake owned c = false := by simp [paid, h]

theorem no_duplicate {owner awake owned} {c : Command} (ok : paid owner awake owned c) :
    c.costs.Nodup := by
  simp only [paid, Bool.and_eq_true, decide_eq_true_eq] at ok
  exact ok.1.1.2

theorem mask_secondary {c : Command} {a b : Nat} (h : c.costs = [a,b]) (distinct : a ≠ b) :
    recognizes (receipts c) b "酒" = false := by
  have wine : code "酒" = 4 := rfl
  simp [receipts, h, recognizes, wine, Ne.symm distinct, distinct]

structure Sample where
  owner : Nat
  awake : Bool
  owned : List Nat
  action : Command
  issued : List Receipt
  deriving Lean.FromJson

def validate (s : Sample) := paid s.owner s.awake s.owned s.action && receipts s.action == s.issued
end OpenSha.Yizan

def main (args : List String) : IO Unit := do
  let bytes ← IO.FS.readFile args.head!
  let samples ← IO.ofExcept (Lean.Json.parse bytes >>= Lean.fromJson? (α := List OpenSha.Yizan.Sample))
  unless samples.length ≥ 2 && samples.all OpenSha.Yizan.validate do
    throw (IO.userError "invalid tagged payment")
  IO.println s!"Checked {samples.length} tagged payments"
