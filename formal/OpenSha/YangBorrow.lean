import OpenSha.EventBook
import OpenSha.State
import OpenSha.Intent
namespace OpenSha.YangBorrow
def observed := EventProgram.subscription "actualDamage"
def version := (observed.map EventProgram.RecordPlan.versionKey).getD ""
def pool (p : Person) := p.hand ++ p.equipment
def ticket (s : Frame) := s.pilot.yangDamage.find? (fun h => h.seq == s.pilot.yangMenuHit)
def targets (s : Frame) (h : YangDamage) : List Nat :=
  s.people.zipIdx.filterMap fun (p,i) =>
    if observed.any (fun a => EventProgram.eligible a.excludeSource (p.life == 0) h.actor h.source i &&
      (!a.needsPool || !(pool p).isEmpty)) then some (i+1) else none
def orderedOpen (xs : List Nat) (last : Nat) : Bool :=
  match xs with
  | [] => true
  | x::rest => x > last && orderedOpen rest x
def scope (s : Frame) : Bool :=
  let x := s.pilot
  (s.revision != 0 && s.people.any (fun p => p.general == version)) ||
    (x.yangDamage.isEmpty && x.yangClosed.isEmpty && x.yangReceipt.isEmpty && x.yangOpen.isEmpty &&
      x.yangEquipment.isEmpty && x.tag != "yangBorrow" && x.yangMenuHit == 0 && x.yangRng == 0 && x.yangTargets.isEmpty)
def menu (s : Frame) : Bool :=
  let x := s.pilot
  decide x.yangOpen.Nodup && orderedOpen x.yangOpen 0 &&
    x.yangOpen.all (fun id => !x.yangClosed.contains id && x.yangDamage.any (fun h => h.seq == id)) &&
  (if x.tag != "yangBorrow" then x.yangMenuHit == 0 && x.yangRng == 0 && x.yangTargets.isEmpty
  else match ticket s with
    | none => false
    | some h =>
      !(s.book.any fun r => r.point == "@canGain") &&
      s.actor == h.actor && s.prompt == 2 &&
      (s.people[h.actor]?).any (fun p => p.general == version && p.life == 0) &&
      x.yangOpen.contains h.seq && !x.yangClosed.contains h.seq && x.yangRng < 4294967296 &&
      !(targets s h).isEmpty && x.yangTargets == targets s h ++ [0] && s.count == x.yangTargets.length)
def damageValid (t : Frame) (h : YangDamage) : Bool :=
  h.revision == t.revision && h.source <= t.people.length && h.amount > 0 &&
  (t.people[h.actor]?).any (fun p => p.general == version &&
    (p.changes[h.index]?).any (fun d => d.kind == 0 && d.amount == h.amount))
def ordered (xs : List YangDamage) (last : Nat) : Bool :=
  match xs with
  | [] => true
  | x::rest => x.seq > last && ordered rest x.seq
def expected (t : Frame) : List (Nat × Nat) :=
  t.people.zipIdx.flatMap fun (p,i) =>
    if p.general == version then p.changes.zipIdx.filterMap (fun (d,j) =>
      if d.kind == 0 then some (i,j) else none) else []
def acquire (s t : Frame) (h : YangDamage) (target : Nat) (r : YangReceipt) : Bool :=
  match s.people[target-1]? with
  | none => false
  | some donor =>
    match Challenge.sample (pool donor) s.pilot.yangRng with
    | none => false
    | some (card,rng) =>
      let src := (if donor.hand.contains card then 3 else 4) + 4*(target-1)
      let moves := t.transfers.dropWhile (fun m => !(m.id == card && m.src == src && m.dst == 3+4*h.actor && !m.bottom))
      let later := moves.drop 1
      !moves.isEmpty && r.card == card+1 && r.rngBefore == s.pilot.yangRng && r.rngAfter == rng &&
      (r.equip == later.any (fun m => m.id == card && m.src == 3+4*h.actor && m.dst == 2))
def exitMove (t : Frame) (x : YangEquipTicket) :=
  t.transfers.find? (fun m => m.id == x.card && m.src == 2)
def equipment (s t : Frame) : Bool :=
  let entries := s.pilot.yangEquipment ++ t.pilot.yangReceipt.filterMap (fun r =>
    if r.equip then some (⟨r.seq,r.actor,r.card-1⟩ : YangEquipTicket) else none)
  decide (entries.map (·.card)).Nodup &&
  entries.all (fun x => Deck.gear x.card != "" &&
    (t.people[x.actor]?).any (fun p => p.general == version &&
      match exitMove t x with
      | some m => m.dst == 4+4*x.actor || (m.dst == 1 && (p.life == 2 || t.result != 0))
      | none => t.resolving.contains x.card)) &&
  (let left := entries.filter (fun x => (exitMove t x).isNone)
   (t.result == 0 || left.isEmpty) && t.pilot.yangEquipment == left)
def accepts (s t : Frame) (c : Command) : Bool :=
  let p := s.pilot
  let q := t.pilot
  let added := q.yangDamage.drop p.yangDamage.length
  let keys := added.map (fun h => (h.actor,h.index))
  let wanted := expected t
  scope s && scope t && equipment s t && menu s && menu t && q.yangDamage.take p.yangDamage.length == p.yangDamage &&
    decide (q.yangDamage.map (·.seq)).Nodup && ordered added ((p.yangDamage.getLast?).map (·.seq) |>.getD 0) &&
    added.all (damageValid t) && keys.length == wanted.length && decide keys.Nodup &&
    wanted.all keys.contains && q.yangOpen.all (fun id => p.yangOpen.contains id || added.any (fun h => h.seq == id)) &&
  (if p.tag != "yangBorrow" then q.yangClosed == p.yangClosed && q.yangReceipt.isEmpty
   else match ticket s,p.yangTargets[c.choice]?,q.yangReceipt with
    | some h,some target,[r] =>
      c.kind == 0 && r.seq == h.seq && r.actor == h.actor && r.target == target &&
      q.yangClosed == p.yangClosed ++ [h.seq] &&
      (if target == 0 then r.card == 0 && r.rngBefore == 0 && r.rngAfter == 0 && !r.equip else acquire s t h target r)
    | _,_,_ => false)
end OpenSha.YangBorrow
