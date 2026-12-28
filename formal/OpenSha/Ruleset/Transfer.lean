import OpenSha.Ruleset.Process

/-!
The portable host's single-step contract, independent of the JS reducers.
Simple operations have an exact result, including their frame conditions.
A damage or life change that may call back into the game is handed to the
native ledger (armour, rescue, death, reward, propagation). Such a call
returns only after its own nested transactions have finished.
-/
namespace OpenSha.Ruleset.Transfer
open Process

def onSeat (v : View) (e : Signal) (k : Key) (w : Who)
    (f : Nat → PublicSeat → Option View) : Option View :=
  match w.resolve v e k with
  | none => some v
  | some i => match v.people[i]? with
    | some p => if p.alive then f i p else some v
    | none => some v

def draw (v : View) (i : Nat) (p : PublicSeat) (n : Nat) : View :=
  let got := min n v.stock
  { v with people := v.people.set i {p with hand := p.hand+got}, stock := v.stock-got }

def heal (v : View) (i : Nat) (p : PublicSeat) (n : Nat) : View :=
  {v with people := v.people.set i {p with hp := min (p.cap:Int) (p.hp+n)}}

def claim (v : View) (e : Signal) (i : Nat) (p : PublicSeat) : View :=
  match e.card with
  | some id =>
    if e.point = "判定牌生效后" ∧ id ∈ v.processing then
      { v with people := v.people.set i {p with hand := p.hand+1}, processing := v.processing.erase id }
    else v
  | none => v

def exactResult (v : View) (e : Signal) (k : Key) : Operation → Option View
  | .draw w n => onSeat v e k w fun i p => some (draw v i p n)
  | .heal w n => onSeat v e k w fun i p => some (heal v i p n)
  | .takeJudgement w => onSeat v e k w fun i p => some (claim v e i p)
  | .mark n =>
    let m := Key.mk k.owner n
    some (if m ∈ v.marks then v else {v with marks := m :: v.marks})
  | .extraTurn w => onSeat v e k w fun i _ =>
    some (if v.extra then v else {v with extras := i :: v.extras})
  | .announce => some v
  | .activationStage .. => some v
  | .loseHp w n => onSeat v e k w fun i p =>
    if 0 < p.hp ∧ p.hp ≤ n then none
    else some {v with people := v.people.set i {p with hp := p.hp - n}}
  | .loseMaxHp w n => onSeat v e k w fun i p =>
    if p.cap ≤ n then none else
      let cap := p.cap - n
      some {v with people := v.people.set i {p with hp := min p.hp cap, cap}}
  | .damage w _ _ => onSeat v e k w fun _ p => if 0 < p.hp then none else some v
  | .signal _ => none

theorem draw_exact {v : View} {i : Nat} {p : PublicSeat} (atSeat : v.people[i]? = some p) (n : Nat) :
    let t := draw v i p n
    t.stock + min n v.stock = v.stock ∧
    t.people[i]? = some {p with hand := p.hand + min n v.stock} ∧
    (∀ j, i ≠ j → t.people[j]? = v.people[j]?) ∧ t.processing = v.processing := by
  have h := (List.getElem?_eq_some_iff.mp atSeat).choose
  refine ⟨by simp only [draw]; omega,?_,?_,rfl⟩
  · simp [draw,List.getElem?_set,h]
  · intro j other; simp [draw,List.getElem?_set,other,Ne.symm other]

theorem heal_capped (v : View) (i : Nat) (p : PublicSeat) (n : Nat)
    (legal : v.people[i]? = some p) :
    ∃ q, (heal v i p n).people[i]? = some q ∧ q.hp ≤ q.cap ∧
      q.hp = min (p.cap:Int) (p.hp+n) ∧ q.hand = p.hand := by
  have h := (List.getElem?_eq_some_iff.mp legal).choose
  simp [heal,List.getElem?_set,h]
  omega

theorem judgement_once (v : View) (e : Signal) (i : Nat) (p : PublicSeat) (id : Nat)
    (card : e.card = some id) (ok : v.processing.Nodup) (point : e.point = "判定牌生效后") :
    id ∉ (claim v e i p).processing := by
  by_cases mem : id ∈ v.processing
  · simpa [claim,card,mem,point] using ok.not_mem_erase (a:=id)
  · simp [claim,card,mem]

end OpenSha.Ruleset.Transfer
