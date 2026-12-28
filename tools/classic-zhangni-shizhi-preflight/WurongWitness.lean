import Std
namespace ClassicRong
structure Witness where
  mode : Nat
  owner : Nat
  target : Nat
  hp : Nat
  first : Nat
  second : Nat
  rawA : Nat
  rawB : Nat
  faceA : Nat
  faceB : Nat
  ownedA : Nat
  ownedB : Nat
  quietA : Nat
  quietB : Nat
  quietC : Nat
  privateSame : Nat
  cue : Nat
  revA : Nat
  revB : Nat
  actorA : Nat
  actorB : Nat
  cardA : Nat
  cardB : Nat
  pay : Nat
  paidCard : Nat
  paySrc : Nat
  payDst : Nat
  discardSeq : Nat
  damageSource : Nat
  damageTarget : Nat
  amount : Nat
  normal : Nat
  damageSeq : Nat
  gain : Nat
  gained : Nat
  gainSrc : Nat
  gainDst : Nat
  publicCard : Nat
  gainSeq : Nat
  flag : Nat
  ownerRetains : Nat
  targetRetains : Nat
  gainActor : Nat
  gainTarget : Nat
  obtain : Nat
def decode : List Nat → Option Witness
  | [v0,v1,v2,v3,v4,v5,v6,v7,v8,v9,v10,v11,v12,v13,v14,v15,v16,v17,v18,v19,v20,v21,v22,v23,v24,v25,v26,v27,v28,v29,v30,v31,v32,v33,v34,v35,v36,v37,v38,v39,v40,v41,v42,v43,v44] => some ⟨v0,v1,v2,v3,v4,v5,v6,v7,v8,v9,v10,v11,v12,v13,v14,v15,v16,v17,v18,v19,v20,v21,v22,v23,v24,v25,v26,v27,v28,v29,v30,v31,v32,v33,v34,v35,v36,v37,v38,v39,v40,v41,v42,v43,v44⟩
  | _ => none
def common (w : Witness) : Bool :=
  decide (w.owner < 5) && decide (w.target < 5) && w.owner != w.target &&
  decide (w.hp > 0) && w.first != w.second && w.ownedA == 1 && w.ownedB == 1 &&
  w.quietA == 1 && w.quietB == 1 && w.quietC == 1 && w.privateSame == 1 &&
  decide (w.rawA <= 2) && decide (w.rawB <= 2) &&
  w.faceA == (if w.hp == 1 && w.rawA == 2 then 1 else w.rawA) && w.faceB == w.rawB &&
  decide (w.cue > 0) && w.revA == w.cue+1 && w.revB == w.revA+1 &&
  w.actorA == w.owner && w.actorB == w.target && w.cardA == w.first && w.cardB == w.second &&
  w.flag == 1 && w.targetRetains == 1
def paid (w : Witness) : Bool :=
  w.pay == 1 && w.paidCard == w.first && w.paySrc == 3+4*w.owner && w.payDst == 1 &&
  decide (w.discardSeq > w.revB) && w.ownerRetains == 0
def noDamage (w : Witness) : Bool :=
  w.amount == 0 && w.damageSeq == 0 && w.normal == 0 && w.damageSource == 0 && w.damageTarget == 0
def noGain (w : Witness) : Bool :=
  w.gain == 0 && w.gained == 0 && w.gainSrc == 0 && w.gainDst == 0 &&
  w.publicCard == 0 && w.gainSeq == 0 && w.gainActor == 0 && w.gainTarget == 0 && w.obtain == 0
def verify (w : Witness) : Bool :=
  common w &&
  (if w.mode == 1 || w.mode == 7 then
    w.faceA == 1 && w.faceB != 2 && paid w && w.damageSource == w.owner &&
    w.damageTarget == w.target && w.amount == 1 && w.normal == 1 &&
    decide (w.damageSeq > w.discardSeq) && noGain w &&
    (if w.mode == 7 then w.rawA == 2 && w.hp == 1 else w.rawA == 1)
  else if w.mode == 2 || w.mode == 3 || w.mode == 4 then
    w.faceA != 1 && w.faceB == 2 && paid w && noDamage w &&
    w.gain == 1 && w.gained != w.first && w.gainDst == 3+4*w.owner &&
    w.gainSrc == (if w.mode == 2 then 3+4*w.target else if w.mode == 3 then 4+4*w.target else 5+4*w.target) &&
    (if w.mode == 2 then w.publicCard == 0 else w.publicCard == w.gained+1) &&
    decide (w.gainSeq > w.discardSeq) && w.gainActor == w.owner && w.gainTarget == w.target && w.obtain == 1
  else if w.mode == 5 || w.mode == 6 then
    (if w.mode == 5 then w.faceA == 1 && w.faceB == 2 else w.faceA != 1 && w.faceB != 2) &&
    w.pay == 0 && w.paidCard == 0 && w.paySrc == 0 && w.payDst == 0 &&
    w.discardSeq == 0 && w.ownerRetains == 1 && noDamage w && noGain w
  else false)
def check (r : List Nat) : Bool := match decode r with | some w => verify w | none => false
def cancel : List Nat → Bool
  | [stage,quiet,play,owner,available] => (stage == 1 || stage == 2) && quiet == 1 && play == 1 && owner == 1 && available == 1
  | _ => false
end ClassicRong
