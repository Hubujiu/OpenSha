import OpenSha.Quantities
import OpenSha.SourcePrograms
import OpenSha.Ruleset.Transfer
import Lean

open Lean OpenSha OpenSha.Quantities OpenSha.Ruleset OpenSha.SourcePrograms

run_cmd do
  let env ← getEnv
  for name in #[`OpenSha.Quantities.Op.translate, `OpenSha.Quantities.Expr.scoped_of_classify,
      `OpenSha.Quantities.Expr.affine, `OpenSha.Quantities.Expr.fixed_independent,
      `OpenSha.Quantities.Expr.draw_clamp, `OpenSha.Quantities.Expr.lower_sound, `OpenSha.SourcePrograms.first_match,
      `OpenSha.SourcePrograms.first_living, `OpenSha.SourcePrograms.invoke_semantics,
      `OpenSha.SourcePrograms.scale_semantics] do
    unless ((env.find? name).map (·.isTheorem)).getD false do
      throwError "Missing source theorem {name}"
    for ax in ← collectAxioms name do
      unless #[`propext, `Classical.choice, `Quot.sound].contains ax do
        throwError "Untrusted axiom {ax} in {name}"

namespace QuantityChecks

/-- Parse the actual v3 source, without seeing the TypeScript operand or
its acceptance decision. A full binary expression of 31 nodes has at most
15 operator tuples and 16 two-field leaves, so it fits the JSON budget. -/
def parse : Nat → Json → Except String Quantities.Expr
  | 0, _ => .error "expression depth"
  | fuel+1, j => do
    if let .ok k := j.getInt? then return .leaf (.literal k)
    let fields := (← j.getObj?).fold (fun xs k v => (k,v) :: xs) []
    match fields with
    | [("lostHp", .str "owner")] => return .leaf .lost
    | [("count", .str "paidCards")] => return .leaf .paid
    | [("offset", d), ("base", .str name)] => return .leaf (.event name (← d.getInt?))
    | [("who", .str who), ("stat", .str name)] => return .leaf (.stat name who)
    | [(tag, .arr #[a,b])] =>
      let op : Op ← match tag with
        | "add" => pure .add
        | "subtract" => pure .subtract
        | "min" => pure .lower
        | "max" => pure .upper
        | _ => throw "quantity operation"
      return .app op (← parse fuel a) (← parse fuel b)
    | _ => throw "quantity syntax"

def readScope (j : Json) : Except String Scope := do
  let payment ← match ← j.getObjVal? "payment" with
    | .null => pure Payment.absent
    | .str "variable" => pure Payment.selected
    | k => pure (Payment.exact (← k.getNat?))
  -- Neither a child menu nor the decline continuation inherits a price.
  let localPayment := match j.getObjVal? "position" with
    | .ok (.str "after") | .error _ => payment
    | _ => Payment.absent
  return ⟨← j.getObjValAs? Slot "slot", localPayment, ← j.getObjValAs? String "point",
    ← j.getObjValAs? String "subject"⟩

def operand (slot : Slot) (o : Operand) : Json :=
  match slot, o.base with
  | .draw, .normal => toJson ("normal",o.displacement)
  | .draw, .amount => toJson ("amount",o.displacement)
  | .draw, .fixed => toJson (o.displacement,0)
  | _, .fixed => toJson o.displacement
  | .action, .cards => .str "selected"
  | .offer, .cards => .str "priceCount"
  | .ceiling, .cards => .str "cards"
  | .price, .loss => .str "loss"
  | .hand, .hp => .str "hp"
  | .hand, .maxHp => .str "maxHp"
  | _, _ => .null

def quantity (s : Scope) (json : Json) (v : Values) : Option Json := do
  let e ← (parse 7 json).toOption
  let out := operand s.slot (← e.lower s)
  let n := e.eval s v
  return Json.mkObj [("operand",out),("value",toJson (if s.slot = .draw then max 0 n else n))]

structure Sample where
  cards : Nat
  loss : Nat
  normal : Nat
  amount : Nat
  hp : Int
  maxHp : Nat
  deriving FromJson

def Sample.read (s : Sample) : Values
  | .fixed => 0
  | .cards => s.cards
  | .loss => s.loss
  | .normal => s.normal
  | .amount => s.amount
  | .hp => s.hp
  | .maxHp => s.maxHp

/-- At the five installed programs the observation is a real payment,
draw or conditional follow-up. Inputs contain source and pre-state only. -/
def installed (j : Json) : Except String Json := do
  let id ← j.getObjValAs? Nat "id"
  let sample ← j.getObjValAs? Sample "sample"
  let read := fun (key : String) (s : Scope) => do
    let e ← parse 7 (← j.getObjVal? key)
    unless (e.lower s).isSome do throw "invalid installed operand"
    return (e.eval s sample.read).toNat
  match id with
  | 200002 | 900003 =>
    let slot := if id = 200002 then Slot.action else Slot.offer
    let draw ← read "expr" ⟨slot,.selected,"",""⟩
    return toJson (sample.cards,draw)
  | 800006 =>
    let price ← read "expr" ⟨.price,.absent,"",""⟩
    let targets ← j.getObjValAs? Nat "targets"
    let upper ← read "ceiling" ⟨.ceiling,.selected,"",""⟩
    let ok := decide (0 < price ∧ sample.cards = price ∧ 1 ≤ targets ∧ targets ≤ upper)
    return toJson (ok,if ok then (price,targets) else (0,0))
  | 300004 =>
    let draw ← read "expr" ⟨.draw,.absent,"replaceDraw",""⟩
    return toJson draw
  | 300015 =>
    let limit ← read "expr" ⟨.hand,.absent,"","recipient"⟩
    let hand ← j.getObjValAs? Nat "hand"
    let alive ← j.getObjValAs? Bool "alive"
    return toJson (2, if alive && hand + 2 < limit then 1 else 0)
  | _ => throw "unexpected installed program"

/-- The v2 probes use lexical target binding, never the compiler's output.
Only the source forms exercised by the probes are decoded here. -/
def bindWho (seat : Option Nat) : Who → Who
  | .target => (seat.map Who.seat).getD .target
  | w => w

def predicate (seat : Option Nat) : Nat → Json → Except String SourcePrograms.Test
  | 0, _ => .error "predicate depth"
  | n+1, j => do
    if let .ok args := j.getObjVal? "not" then
      return .neg (← predicate seat n (← args.getObjVal? "test"))
    for tag in ["all","any"] do
      if let .ok args := j.getObjVal? tag then
        let items ← (← args.getObjValAs? (List Json) "items").mapM (predicate seat n)
        return if tag = "all" then items.foldr SourcePrograms.Test.both (.constant true)
          else items.foldr SourcePrograms.Test.either (.constant false)
    let bind := bindWho seat
    match ← fromJson? (α := Guard) j with
    | .isActor w => return .leaf (.isActor (bind w))
    | .living w => return .leaf (.living (bind w))
    | .injured w => return .leaf (.injured (bind w))
    | .hasSkill w name => return .leaf (.hasSkill (bind w) name)
    | .handAtLeast w k => return .leaf (.handAtLeast (bind w) k)
    | .amountAtLeast k => return .leaf (.amountAtLeast k)
    | _ => throw "unexpected guard"

/-- Each probe has one state-changing leaf. All prior nodes are tests,
bindings, prompts, or announcements. Thus the direct measurement from
the initial view is the one in SourcePrograms.scale_semantics. -/
def program (v : View) (e : Signal) (k : Key) : Nat → Option Nat → Json → Except String Program
  | 0, _, _ => .error "program depth"
  | n+1, seat, j => do
    let visit := program v e k n
    let bind := bindWho seat
    if let .ok args := j.getObjVal? "scale" then
      let m ← args.getObjValAs? Measure "from"
      let offset ← args.getObjValAs? Int "offset"
      let cap ← args.getObjValAs? Nat "cap"
      let who := bind (← args.getObjValAs? Who "who")
      let op : Nat → Operation ← match ← args.getObjValAs? String "op" with
        | "draw" => pure (.draw who)
        | "heal" => pure (.heal who)
        | "loseHp" => pure (.loseHp who)
        | "loseMaxHp" => pure (.loseMaxHp who)
        | _ => throw "scaled command"
      let bound := match m with
        | .hp w => Measure.hp (bind w)
        | .hand w => Measure.hand (bind w)
        | .amount => Measure.amount
      let total := ((bound.read v e k).map (fun x => min cap (x+offset).toNat)).getD 0
      return single op total
    if let .ok args := j.getObjVal? "forSeats" then
      let [i] ← args.getObjValAs? (List Nat) "seats" | throw "expected one outer binding"
      return ← visit (some i) (← args.getObjVal? "body")
    if let .ok args := j.getObjVal? "invoke" then
      return invoke (← visit seat (← args.getObjVal? "body"))
    if let .ok args := j.getObjVal? "choose" then
      let fallback ← visit seat (← args.getObjVal? "otherwise")
      let rows ← (← args.getObjValAs? (List Json) "cases").mapM fun row => do
        let test ← predicate seat 8 (← row.getObjVal? "test")
        return (test, ← visit seat (← row.getObjVal? "body"))
      return choose fallback rows
    if let .ok args := j.getObjVal? "firstSeat" then
      let seats ← args.getObjValAs? (List Nat) "seats"
      let fallback ← visit seat (← args.getObjVal? "otherwise")
      let rows ← seats.mapM fun i => do
        let test ← predicate (some i) 8 (← args.getObjVal? "test")
        return (i,test,← visit (some i) (← args.getObjVal? "body"))
      let lookup := fun i => ((rows.find? (·.1 == i)).map Prod.snd).getD (.constant false,.skip)
      return firstSeat seats (fun i => (lookup i).1) (fun i => (lookup i).2) fallback
    let .act (.draw w count) ← fromJson? (α := Program) j | throw "unexpected leaf"
    return .act (.draw (bind w) count)

def host (initial : View) : Host (Option View) :=
  ⟨(·.getD initial), fun s e k op => (s.bind (fun v => Transfer.exactResult v e k op),[])⟩

def observe (answer : Bool) : Process (Option View) → Except String (List Process.Label × View)
  | .done (some v) => pure ([],v)
  | .done none => .error "outside synchronous transfer contract"
  | .tick _ note next => do
    let (tail, v) ← observe answer (next ())
    return (.automatic note :: tail, v)
  | .ask _ key next => do
    let (tail, v) ← observe answer (next answer)
    return (.answer key answer :: tail, v)

def run (j : Json) : Except String Json := do
  let v ← j.getObjValAs? View "view"
  let e ← j.getObjValAs? Signal "event"
  let k ← j.getObjValAs? Key "key"
  let body ← program v e k 12 none (← j.getObjVal? "source")
  let proc := Ruleset.eval (host v) (fun _ _ => .done none) e k body (some v)
  let (labels, after) ← observe (← j.getObjValAs? Bool "accept") proc
  let prompts := labels.filterMap fun label => match label with
    | .answer key _ => some key.owner
    | _ => none
  return Json.mkObj [("labels", toJson labels),("prompts", toJson prompts),("after", toJson after)]

def check (j : Json) : Except String Json := do
  match ← j.getObjValAs? String "domain" with
  | "quantity" =>
    let sample ← j.getObjValAs? Sample "sample"
    return (quantity (← readScope j) (← j.getObjVal? "expr") sample.read).getD .null
  | "installed" => installed j
  | "scale" | "branch" => run j
  | _ => throw "unexpected probe domain"

end QuantityChecks

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  let mut i := 0
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    i := i + 1
    match Json.parse line >>= QuantityChecks.check with
    | .error msg => throw (IO.userError s!"probe {i}: {msg}")
    | .ok result => output.putStrLn result.compress
  return 0
