import OpenSha.State
import OpenSha.Targeting

namespace OpenSha

structure Command where
  stamp : Nat
  actor : Nat
  kind : Nat
  choice : Nat
  costs : List Nat
  targets : List Nat
  name : String
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

namespace Intent
open Targeting

def held (p : Person) (id : Nat) := p.hand.contains id || p.storage.contains id
def has (p : Person) (skill : String) := Roster.has p.general skill
def weapon (p : Person) (paid : List Nat := []) :=
  ((p.equipment.find? (fun i => Deck.gear i == "weapon" && !paid.contains i)).map Deck.face).getD ""

def effective (c : Command) : String :=
  if c.name = "" then Deck.face (c.costs.headD 162) else c.name

/-- Conversion has to be witnessed by the physical cards and an actual
skill or weapon. Ownership and disjointness are checked by the outer gate. -/
def material (s : Frame) (p : Person) (c : Command) : Bool :=
  match c.costs with
  | [i] =>
    let face := Deck.face i
    if c.name = "" then held p i
    else c.name != face && (
      (c.name == "杀" && ((has p "武圣" && Deck.red i) || (has p "龙胆" && face == "闪"))) ||
      (c.name == "闪" && ((has p "龙胆" && tag face == 1) ||
       (has p "倾国" && !Deck.red i && held p i))) ||
      (c.name == "过河拆桥" && has p "奇袭" && !Deck.red i) ||
      (c.name == "乐不思蜀" && has p "国色" && Deck.diamond i) ||
      (c.name == "桃" && has p "急救" && s.owner != s.actor && Deck.red i && s.demand == 4) ||
      (c.name == "火杀" && weapon p == "朱雀羽扇" && face == "杀"))
  | [i,j] => weapon p == "丈八蛇矛" && c.name == "杀" && held p i && held p j
  | _ => false

theorem physical_or_spear {s : Frame} {p : Person} {c : Command}
    (ok : material s p c) :
    c.costs.length = 1 ∨
    (c.costs.length = 2 ∧ weapon p = "丈八蛇矛" ∧ c.name = "杀" ∧
      ∀ i ∈ c.costs, held p i = true) := by
  unfold material at ok
  split at ok
  · left; simp_all only [List.length_singleton]
  · rename_i i j h
    simp only [Bool.and_eq_true, beq_iff_eq] at ok
    right
    simp [h,ok.1.1.1,ok.1.1.2,ok.1.2,ok.2]
  · contradiction

def unlimited (p : Person) (paid : List Nat) := has p "咆哮" || weapon p paid == "诸葛连弩"
def halberd (p : Person) (c : Command) :=
  weapon p == "方天画戟" && p.hand.length == 1 && p.hand.contains (c.costs.headD 162)

def shapeArgs (s : Frame) (p : Person) (c : Command) : List Int :=
  [tag (effective c),c.targets.length,p.hp,p.cap,bit s.usage.drank,s.usage.attacks,
    bit (unlimited p c.costs),bit (halberd p c)]

def living (s : Frame) : List Nat :=
  (List.range s.people.length).filter (fun i => (s.people[i]?.map Person.alive).getD false)
/-- A consumed item loses both its printed value and all passive
bindings for the target query. Hand costs do not remove unrelated items. -/
def afterPayment (s : Frame) (a : Nat) (p : Person) (paid : List Nat) : Ruleset.View :=
  let v := s.rulesView
  let remaining := (p.equipment.filter (fun id => !paid.contains id)).map Deck.face
  match v.people[a]? with
  | none => v
  | some seat => {v with people := v.people.set a {seat with equipment := remaining}}

def reach (s : Frame) (a : Nat) (p : Person) (paid : List Nat) : Int :=
  let base : Int := max 1 (Deck.weapon (weapon p paid))
  let e := Ruleset.Signal.mk "@reach" a none "" "" base.toNat none
  Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length)
    (afterPayment s a p paid) e ⟨1,65535⟩ base

theorem reach_positive (s : Frame) (a : Nat) (p : Person) (paid : List Nat) :
    1 ≤ reach s a p paid := Ruleset.Modifiers.distance_positive _ _ _ _ _ (by decide) _

def distance (s : Frame) (a t : Nat) (p q : Person) (paid : List Nat) : Int :=
  let seats := living s
  let i := seats.idxOf a
  let j := seats.idxOf t
  let gap := max i j - min i j
  let horse := p.equipment.any (fun id => Deck.gear id == "offensive" && !paid.contains id)
  let base := Rules.distance.eval [gap,seats.length - gap,bit (q.slots.contains "defensive"),
    bit horse]
  let e := Ruleset.Signal.mk "@distance" a (some t) "" "" base.toNat none
  Ruleset.Modifiers.query s.book (Ruleset.pool s.book s.people.length) (afterPayment s a p paid) e ⟨1,65535⟩ base

def remaining (s : Frame) (t : Nat) (q : Person) (c : Command) :=
  (q.hand.filter (fun id => s.actor != t || !c.costs.contains id)).length

def duplicate (q : Person) (k : Nat) :=
  (k == 11 && q.delayKinds.contains 2) || (k == 12 && q.delayKinds.contains 0) ||
    (k == 13 && q.delayKinds.contains 1)

def targetArgs (s : Frame) (c : Command) (k a t : Nat) (p q : Person) : List Int :=
  let paid := if a = s.actor then c.costs else []
  let hand := remaining s t q c
  [k,bit (a == t),hand,q.hand.length + q.equipment.length + q.delays.length,
   bit (q.slots.contains "weapon"),bit (has q "空城" && hand == 0),bit (has q "谦逊"),
   bit (has p "奇才"),distance s a t p q paid,reach s a p paid,bit (duplicate q k)]

def allows (s : Frame) (c : Command) (k a t : Nat) : Bool :=
  match s.people[a]?, s.people[t]? with
  | some p, some q => decide (target.code.eval (targetArgs s c k a t p q) = 1)
  | _, _ => false

def targets (s : Frame) (c : Command) : Bool :=
  let k := tag (effective c)
  if k = 8 then
    match c.targets with
    | [a,t] => allows s c k s.actor a && allows s c 1 a t
    | _ => false
  else c.targets.all (allows s c k s.actor)

def canAsk (s : Frame) (p : Person) (name : String) :=
  p.role == 0 && has p name && s.callAllowed &&
  ((name == "护驾" && s.demand == 1) || (name == "激将" && s.demand == 2))

def activatedName (id : Nat) := "rule#" ++ toString id

def canInvoke (s : Frame) (id : Nat) :=
  s.actor == s.owner && !s.flags.contains (activatedName id) &&
    Ruleset.enabled s.book s.rulesView ⟨"主动发动",s.actor,none,"","",id,none⟩ false ⟨s.actor,id⟩

def activate (s : Frame) (p : Person) (name : String) :=
  if s.prompt = 5 then canAsk s p name
  else if name = "激将" then p.role == 0 && has p name && s.callAllowed
  else !s.flags.contains name &&
    (if name = "木牛流马" then p.treasure && !p.hand.isEmpty
     else (has p name && ["苦肉","制衡","仁德","反间","青囊","结姻","离间"].contains name) ||
       s.book.any fun r => name == activatedName r.id && canInvoke s r.id)

def cardOrSkill (s : Frame) (p : Person) (c : Command) : Bool :=
  match c.kind with
  | 1 => activate s p c.name
  | 2 => material s p c && decide (shape.code.eval (shapeArgs s p c) = 1) && targets s c
  | 3 => c.name == "" && material s p c && effective c == "铁索连环"
  | 6 => material s p c &&
    decide (reply.code.eval [s.demand,tag (effective c),s.actor,s.patient] = 1)
  | _ => false

def check (s : Frame) (c : Command) : Bool :=
  if c.kind = 1 ∨ c.kind = 2 ∨ c.kind = 3 ∨ c.kind = 6 then
    (s.people[s.actor]?.map (fun p => cardOrSkill s p c)).getD false
  else c.name == ""

/-- Charge the user's budget once, even when an ally supplies the
physical card or several targets share the use. A duel response is free. -/
def debits (s : Frame) (c : Command) : List Nat :=
  let k := tag (effective c)
  if c.kind = 2 ∧ k = 3 then [0]
  else if (c.kind = 2 ∧ k = 1) ∨ (c.kind = 6 ∧ s.slashReply = 1) then
    let unlim := (s.people[s.owner]?.map (fun p => unlimited p c.costs)).getD false
    [if unlim then 2 else 1]
  else if (c.kind = 0 ∧ c.choice ∈ s.followUps) ∨ (c.kind = 6 ∧ s.slashReply = 2) then [3]
  else []

def debitOK (s t : Frame) (c : Command) : Bool :=
  if debits s c = [0] then t.modes == [0] || t.modes == [0,5] || t.modes == [0,6]
  else if debits s c = [] then
    t.modes.isEmpty || (s.usage.pending && (t.modes == [5] || t.modes == [6])) ||
      (s.usage.wine && (t.turn != s.turn || t.phase == 5) && t.modes == [4])
  else t.modes == debits s c

theorem slash_charged {s t : Frame} {c : Command} {p : Person}
    (ok : debitOK s t c) (play : c.kind = 2) (slash : tag (effective c) = 1)
    (actor : s.people[s.owner]? = some p) :
    t.modes = [if unlimited p c.costs then 2 else 1] := by
  have h : debits s c = [if unlimited p c.costs then 2 else 1] := by
    simp [debits,play,slash,actor]
  cases flag : unlimited p c.costs <;> simp [debitOK,h,flag] at ok ⊢ <;> exact ok

theorem drink_charged {s t : Frame} {c : Command}
    (ok : debitOK s t c) (play : c.kind = 2) (drink : tag (effective c) = 3) :
    (t.modes = [0] ∨ t.modes = [0,5]) ∨ t.modes = [0,6] := by
  have h : debits s c = [0] := by simp [debits,play,drink]
  simpa [debitOK,h] using ok

end Intent
end OpenSha
