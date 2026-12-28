import Std
namespace ClassicShizhi
structure Witness where
  mode : Nat
  owner : Nat
  hp : Nat
  hpAfter : Nat
  face : Nat
  effective : Nat
  cmd : Nat
  legal : Nat
  count : Nat
  card : Nat
  card2 : Nat
  paid : Nat
  paid1 : Nat
  src1 : Nat
  dst1 : Nat
  paid2 : Nat
  src2 : Nat
  dst2 : Nat
  cue : Nat
  heal : Nat
  source : Nat
  target : Nat
  amount : Nat
  normal : Nat
  owned : Nat
  removed : Nat
def decode : List Nat → Option Witness
  | [a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z] =>
    some ⟨a,b,c,d,e,f,g,h,i,j,k,l,m,n,o,p,q,r,s,t,u,v,w,x,y,z⟩
  | _ => none
def payOne (w : Witness) : Bool :=
  w.count == 1 && w.card2 == 0 && w.paid == 1 && w.paid1 == w.card &&
  w.src1 == 3 + 4*w.owner && w.dst1 == 2 && w.paid2 == 0 &&
  w.src2 == 0 && w.dst2 == 0 && w.owned == 1 && w.removed == 1
def ordinary (w : Witness) : Bool :=
  w.hp == 1 && decide (w.hpAfter <= 1) && w.face == 1 && w.effective == 2 &&
  w.legal == 1 && payOne w && w.cue == 1 && w.source == w.owner &&
  w.heal == 0
def result (w : Witness) : Nat :=
  if !(decide (w.owner < 5) && decide (w.source < 5) && decide (w.target < 5) && w.heal == 0) then 0
  else if w.mode == 1 then if ordinary w && w.cmd == 1 && w.target != w.owner then 1 else 0
  else if w.mode == 2 || w.mode == 3 then if ordinary w && w.cmd == 2 then 1 else 0
  else if w.mode == 4 then
    if w.hp == 1 && decide (w.hpAfter < 1) && w.face == 1 && w.effective == 2 &&
      w.cmd == 2 && w.legal == 0 && w.count == 1 && w.paid == 0 &&
      w.owned == 1 && w.cue == 0 && w.source != w.owner && w.target == w.owner &&
      w.amount == 1 && w.normal == 1 then 1 else 0
  else if w.mode == 5 then
    if decide (w.hp > 1) && w.hpAfter == w.hp && w.face == 1 && w.effective == 1 &&
       w.cmd == 2 && w.legal == 1 && payOne w && w.cue == 0 && w.source == w.owner then 1 else 0
  else if w.mode == 6 then
    if w.hp == 1 && decide (w.hpAfter <= 1) && w.effective == 2 && w.legal == 1 &&
      (w.cmd == 1 || w.cmd == 2) && w.count == 2 && w.card != w.card2 &&
      w.paid == 2 && w.paid1 == w.card && w.paid2 == w.card2 &&
      w.src1 == 3+4*w.owner && w.src2 == 3+4*w.owner &&
      w.dst1 == 2 && w.dst2 == 2 && w.owned == 1 && w.removed == 1 && w.cue == 0 then 1 else 0
  else if w.mode == 7 then if ordinary w && w.cmd == 1 then 2 else 0
  else if w.mode == 8 then
    if w.hp == 1 && w.hpAfter == 1 && w.count == 0 && w.paid == 0 &&
      w.source == w.owner && w.target != w.owner && w.amount == 1 && w.normal == 1 &&
      w.cue == 0 && w.legal == 1 then 1 else 0
  else 0
def check (r : List Nat) : Nat := match decode r with
  | some w => result w
  | none => 0
end ClassicShizhi
