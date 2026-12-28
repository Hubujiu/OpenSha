import Std
namespace ClassicBlade
structure Witness where
  mode : Nat
  owner : Nat
  target : Nat
  turn : Nat
  startRev : Nat
  defenseRev : Nat
  menuRev : Nat
  hpStart : Nat
  hpMenu : Nat
  weapon : Nat
  weaponNamed : Nat
  first : Nat
  dodge : Nat
  rawFirst : Nat
  rawDodge : Nat
  firstSrc : Nat
  firstDst : Nat
  dodgeSrc : Nat
  dodgeDst : Nat
  firstSeq : Nat
  dodgeSeq : Nat
  atkSource : Nat
  atkTarget : Nat
  atkCard : Nat
  atkNeeded : Nat
  atkNormalSlash : Nat
  converted : Nat
  ordinary : Nat
  rawConverted : Nat
  rawOrdinary : Nat
  convIndex : Nat
  plainIndex : Nat
  declineIndex : Nat
  sameTarget : Nat
  actor : Nat
  stamp : Nat
  choice : Nat
  followCard : Nat
  followFace : Nat
  payCount : Nat
  paidCard : Nat
  paySrc : Nat
  payDst : Nat
  playActor : Nat
  playTarget : Nat
  playSeq : Nat
  cues : Nat
  extraMode : Nat
  convertedRetained : Nat
  plainRetained : Nat
  hit : Nat
  heal : Nat
  menuAgain : Nat
def decode (r : List Nat) : Option Witness :=
  if r.length == 53 then some ⟨r[0]!,r[1]!,r[2]!,r[3]!,r[4]!,r[5]!,r[6]!,r[7]!,r[8]!,r[9]!,r[10]!,r[11]!,r[12]!,r[13]!,r[14]!,r[15]!,r[16]!,r[17]!,r[18]!,r[19]!,r[20]!,r[21]!,r[22]!,r[23]!,r[24]!,r[25]!,r[26]!,r[27]!,r[28]!,r[29]!,r[30]!,r[31]!,r[32]!,r[33]!,r[34]!,r[35]!,r[36]!,r[37]!,r[38]!,r[39]!,r[40]!,r[41]!,r[42]!,r[43]!,r[44]!,r[45]!,r[46]!,r[47]!,r[48]!,r[49]!,r[50]!,r[51]!,r[52]!⟩ else none
def common (w : Witness) : Bool :=
  decide (w.owner < 5) && decide (w.target < 5) && w.owner != w.target &&
  decide (w.turn > 0) && w.defenseRev == w.startRev+1 && w.menuRev == w.defenseRev+1 &&
  w.hpStart == 1 && w.hpMenu == 1 && w.weaponNamed == 1 &&
  ([w.weapon,w.first,w.dodge,w.converted,w.ordinary].eraseDups.length == 5) &&
  w.rawFirst == 2 && w.rawDodge == 2 && w.firstSrc == 3+4*w.owner && w.firstDst == 2 &&
  w.dodgeSrc == 3+4*w.target && w.dodgeDst == 2 && decide (w.dodgeSeq > w.firstSeq) &&
  w.atkSource == w.owner && w.atkTarget == w.target && w.atkCard == w.first &&
  w.atkNeeded == 1 && w.atkNormalSlash == 1 &&
  w.rawConverted == 2 && w.rawOrdinary == 1 &&
  ([w.convIndex,w.plainIndex,w.declineIndex].eraseDups.length == 3) && w.sameTarget == 1 &&
  w.heal == 0
def follow (w : Witness) : Bool :=
  w.actor == w.owner && w.stamp == w.menuRev && w.payCount == 1 &&
  w.paidCard == w.followCard && w.paySrc == 3+4*w.owner && w.payDst == 2 &&
  w.playActor == w.owner && w.playTarget == w.target && decide (w.playSeq > w.dodgeSeq) && w.extraMode == 1
def noFollow (w : Witness) : Bool :=
  w.followCard == 0 && w.followFace == 0 && w.payCount == 0 &&
  w.paidCard == 0 && w.paySrc == 0 && w.payDst == 0 &&
  w.playActor == 0 && w.playTarget == 0 && w.playSeq == 0 &&
  w.cues == 0 && w.extraMode == 0 && w.convertedRetained == 1 && w.plainRetained == 1 && w.menuAgain == 0
def check (r : List Nat) : Bool :=
  match decode r with
  | none => false
  | some w => common w &&
    (if w.mode == 1 then follow w && w.choice == w.convIndex && w.followCard == w.converted &&
      w.followFace == 2 && w.cues == 1 && w.convertedRetained == 0 && w.plainRetained == 1
    else if w.mode == 3 then follow w && w.choice == w.plainIndex && w.followCard == w.ordinary &&
      w.followFace == 1 && w.cues == 0 && w.convertedRetained == 1 && w.plainRetained == 0
    else if w.mode == 2 then noFollow w && w.actor == w.owner && w.stamp == w.menuRev && w.choice == w.declineIndex && w.hit == 0
    else if w.mode == 4 then noFollow w && w.actor == w.target && w.stamp == w.defenseRev && w.choice == 99 && w.hit == 1
    else false)
end ClassicBlade
