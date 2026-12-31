import OpenSha.Intent
import OpenSha.Conversions

/- Isolated payment witness for the tagged conversion. The ordinary
   identity gate checks the installed skill owner as well. This checker
   does not grant priority, legal targets or rescue permission. -/
namespace OpenSha.Progress
open Conversions

theorem no_spear_credit {owner awake owned} {c : Command} (h : c.choice = 0) :
    paid owner awake owned c = false := by simp [paid, h, no_default]

theorem no_duplicate {owner awake owned} {c : Command} (ok : paid owner awake owned c) :
    c.costs.Nodup := by
  exact paid_nodup ok

theorem mask_secondary_receipt {c : Command} {a b : Nat} (h : c.costs = [a,b]) (distinct : a ≠ b) :
    recognizes (receipts c) b "酒" = false := by
  have wine : code "酒" = 4 := rfl
  simp [receipts, h, issuePair, recognizes, wine, Ne.symm distinct, distinct]

structure Sample where
  owner : Nat
  awake : Bool
  owned : List Nat
  action : Command
  issued : List Receipt
  deriving Lean.FromJson

def validate (s : Sample) := paid s.owner s.awake s.owned s.action && receipts s.action == s.issued
end OpenSha.Progress

def main (args : List String) : IO Unit := do
  let bytes ← IO.FS.readFile args.head!
  let samples ← IO.ofExcept (Lean.Json.parse bytes >>= Lean.fromJson? (α := List OpenSha.Progress.Sample))
  unless samples.length ≥ 2 && samples.all OpenSha.Progress.validate do
    throw (IO.userError "invalid tagged payment")
  IO.println s!"Checked {samples.length} tagged payments"
