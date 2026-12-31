import OpenSha.Training
import OpenSha.Seizure
import OpenSha.Endurance
import OpenSha.Injury
import OpenSha.Rage
import OpenSha.Contest
import OpenSha.Endowment
import OpenSha.Defiance
import OpenSha.Oath
import OpenSha.Masks
import OpenSha.Patterns
import OpenSha.Sentence
import OpenSha.Weather
import OpenSha.Strategy
import OpenSha.Camp
import OpenSha.Fury
import OpenSha.Attachments
import OpenSha.Tokens
import OpenSha.TrialDeck
import OpenSha.Areas

/-! This projection reads only the closed table of printed permissions.
The evaluator reconstructs use and ownership from the input history. The same ledger, vitals and
one-use rights must remain consistent across suspended decisions. -/
namespace OpenSha.Laboratory
open Lean

structure Body where
  team : Nat
  name : String
  hp : Int
  cap : Nat
  life : Nat
  captain : Bool
  silenced : Bool
  resent : Bool
  areas : Areas.State
  checkpoint : Option Nat
  linked : Bool
  yin : Bool
  nightmares : Nat
  strategy : Nat
  oranges : Nat
  raided : List Nat
  spent : List String
  changes : List Health.Delta
  deriving FromJson

def Body.vitals (p : Body) : Health.Vitals := ⟨p.hp,p.cap,p.life⟩

def Body.licensed (p : Body) (skill : String) := Training.licensed p.name p.captain skill

def Body.printed (p : Body) (skill : String) := Training.printed p.name skill

def Body.exempt (p : Body) := p.printed Training.lastStandKey && !p.silenced && 0 < p.cap

def Body.ok (p : Body) :=
  p.life ≤ 2 && p.hp ≤ (p.cap : Int) && ((p.life == 0) == decide (0 < p.hp) || (p.life == 0 && p.exempt)) &&
    !p.name.isEmpty && decide p.spent.Nodup && p.spent.all p.licensed

def grant (a b : Body) := !a.spent.contains "若愚" && b.spent.contains "若愚"
def applyHealth (c : Defiance.Evidence) (a b : Body) (ds : List Health.Delta) :=
  if a.printed Training.lastStandKey then Defiance.run c a.vitals ds
  else Endowment.run a.vitals ds (grant a b)
def execute (c : Defiance.Evidence) (a b : Body) :=
  Sentence.terminal (applyHealth c a b) b.changes

def follows (c : Defiance.Evidence) (a b : Body) :=
  a.name == b.name && a.team == b.team && a.spent.isPrefixOf b.spent &&
    a.captain == b.captain && decide (execute c a b = some b.vitals)

theorem follows_sound {c : Defiance.Evidence} {a b : Body} (h : follows c a b) :
    a.name = b.name ∧ a.team = b.team ∧ a.spent <+: b.spent ∧
    a.captain = b.captain ∧ execute c a b = some b.vitals := by
  simpa [follows,and_assoc] using h

theorem no_reset {c : Defiance.Evidence} {a b : Body} (h : follows c a b) :
    ∀ k ∈ a.spent, k ∈ b.spent := fun _ already => (follows_sound h).2.2.1.subset already

theorem count_unique {α : Type} [BEq α] [LawfulBEq α] {k : α} {xs : List α} (seen : k ∈ xs) (uniq : xs.Nodup) :
    xs.count k = 1 := by
  induction xs with
  | nil => contradiction
  | cons x xs ih =>
    rw [List.nodup_cons] at uniq
    rcases List.mem_cons.mp seen with eq|inside
    · subst x
      simp [List.count_cons,List.count_eq_zero_of_not_mem uniq.1]
    · have neq : x ≠ k := fun e => uniq.1 (e.symm ▸ inside)
      simp [List.count_cons,neq,ih inside uniq.2]

theorem limited_once {c : Defiance.Evidence} {a b : Body} (h : follows c a b) (ok : b.ok) {k : String} (used : k ∈ a.spent) :
    b.spent.count k = 1 := by
  have uniq : b.spent.Nodup := by
    simp only [Body.ok,Bool.and_eq_true,decide_eq_true_eq] at ok
    exact ok.1.2
  exact count_unique (no_reset h k used) uniq

theorem no_unlogged_change {c : Defiance.Evidence} {a b : Body} (h : follows c a b) (none : b.changes = []) :
    a.vitals = b.vitals := by
  have run := (follows_sound h).2.2.2.2
  simp only [execute,none,Sentence.terminal,List.reverse_nil,applyHealth] at run
  split at run
  · simpa [Defiance.run] using run
  · rw [Endowment.run] at run
    split at run
    · contradiction
    · exact Option.some.inj run

theorem no_revival {c : Defiance.Evidence} {a b : Body} (h : follows c a b) (dead : a.life = 2) :
    b.vitals = a.vitals := by
  have run := (follows_sound h).2.2.2.2
  apply Sentence.stable (by simp [Body.vitals,dead]) _ run
  intro ds u eq
  unfold applyHealth at eq
  split at eq
  · exact Defiance.no_revival (by simp [Body.vitals,dead]) eq
  · exact Endowment.no_revival (by simp [Body.vitals,dead]) eq

structure Snapshot where
  raid : Seizure.Book
  rage : Option Rage.Book
  endurance : Option Endurance.State
  hits : List Injury.Hit
  waitingHits : List Injury.Hit
  settledHits : List Injury.Hit
  stratagem : Option Strategy.Order
  fireline : Option Strategy.Line
  disarms : List Nat
  rotated : Option Nat
  camp : Option Camp.Token
  camps : List Camp.Receipt
  sky : Option Weather.Sky
  starts : List Nat
  fate : Option Sentence.Fate
  queued : Nat
  verdictAt : Option Nat
  patterns : List Patterns.Cost
  masks : Option Masks.Book
  oath : Option Oath.Claim
  turn : Nat
  active : Nat
  pending : Option Nat
  tokens : List Tokens.Change
  curse : Option Nat
  revision : Nat
  actor : Nat
  result : Nat
  winners : List Nat
  stock : List Nat
  waste : List Nat
  locations : Array Nat
  seats : List Body
  deriving FromJson

structure Step where
  actor : Nat
  stamp : Nat
  moves : List Routing.Move
  next : Snapshot
  deriving FromJson

structure Record where
  initial : Snapshot
  initialOrder : List Nat
  initialMoves : List Routing.Move
  initialCaps : List Nat
  steps : List Step
  deriving FromJson

def present (s : Snapshot) := ((s.seats.filter (·.life != 2)).map Body.team).eraseDups
def winners (s : Snapshot) := s.seats.zipIdx.filterMap fun (p,i) =>
  if p.team + 2 == s.result then some i else none

def survival (s : Snapshot) (i : Nat) (p : Body) :=
  if p.life = 0 ∧ p.hp ≤ 0 then p.exempt && Defiance.support s.locations i p.hp else true

theorem living_witness {s : Snapshot} {i : Nat} {p : Body}
    (ok : survival s i p) (active : p.life = 0) (low : p.hp ≤ 0) :
    p.printed Training.lastStandKey = true ∧ p.silenced = false ∧ 0 < p.cap ∧ p.hp + (Defiance.ranks s.locations i).length = 1 ∧
      (Defiance.ranks s.locations i).Nodup := by
  simpa [survival,active,low,Body.exempt,Defiance.support,and_assoc] using ok

def registered (s : Snapshot) :=
  let names := s.seats.map Body.name
  match s.masks with
  | none => !s.seats.any (·.printed "化身")
  | some b => s.seats[b.owner]?.any fun (p : Body) =>
    Masks.permitted names s.actor p.silenced b

def borrowed (s t : Snapshot) :=
  match s.masks,t.masks with
  | none,none => true
  | some a,some b => t.seats[b.owner]?.any fun (p : Body) =>
    Masks.follows a b s.actor p.silenced p.changes
  | _,_ => false

def linked (p : Body) := !p.printed Training.rotationKey || p.silenced || p.life == 2 ||
  (p.resent && p.hp == 1) || p.linked

theorem cannot_unlink {p : Body} (ok : linked p) (holder : p.printed Training.rotationKey = true)
    (live : p.life ≠ 2) (grant : p.silenced = false) (on : ¬(p.resent ∧ p.hp = 1)) :
    p.linked = true := by simpa [linked,holder,grant,live,on] using ok

def manifest (s : Snapshot) :=
  let n := s.seats.length
  s.seats.all linked && 2 ≤ n && n ≤ 10 && s.active < n && registered s && (s.seats.filter Body.captain).length ≤ 1 && s.seats.all Body.ok && decide (s.seats.map Body.name).Nodup &&
    s.seats.zipIdx.all (fun (p,i) => Areas.legal s.locations i p.areas && survival s i p) &&
    s.locations.size == 162 && s.locations.all (fun z =>
      Attachments.present n z && (z < 3 || (s.seats[Attachments.owner z]?.map Body.life) != some 2)) &&
    if s.result == 0 then s.winners.isEmpty && s.actor < n && (s.seats[s.actor]?.map Body.life) != some 2
    else s.actor == n && !s.locations.contains 2 &&
      s.result == Contest.decideWinner (present s) && s.winners == winners s

def ledger := Attachments.run

theorem keeps_unmoved {n id : Nat} {xs ys : Array Nat} {ms : List Routing.Move}
    (h : ledger n xs ms = some ys) (untouched : id ∉ ms.map Routing.Move.id) :
    ys[id]? = xs[id]? := by
  exact Attachments.untouched h untouched

/-- Each seat keeps a lost loadout disabled. A newly lost loadout needs
    a unique creditor and the death of an unsilenced holder of 断肠.
    This verifies the timing and owner of the loss, not damage attribution. -/
def lossAt (s t : Snapshot) (i : Nat) (a b : Body) :=
  b.silenced == (a.silenced || t.curse == some i) &&
  (!a.silenced || a.spent == b.spent) &&
  (t.curse != some i || (a.life != 2 && !a.silenced && i < s.seats.length))

def loss (s t : Snapshot) :=
  ((s.seats.zip t.seats).zipIdx.all fun ((a,b),i) => lossAt s t i a b) &&
    match t.curse with
    | none => true
    | some killer =>
      killer < s.seats.length && (s.seats.zip t.seats).zipIdx.any fun ((a,b),i) =>
        killer != i && a.printed Training.deathSilenceKey && !a.silenced && a.life != 2 && b.life == 2

theorem no_restoration {s t : Snapshot} {i : Nat} {a b : Body}
    (h : lossAt s t i a b) (lost : a.silenced = true) :
    b.silenced = true ∧ a.spent = b.spent := by
  simp [lossAt,lost] at h
  exact ⟨h.1.1,h.1.2⟩

theorem loss_on_death {s t : Snapshot} {i : Nat}
    (h : loss s t) (charged : t.curse = some i) :
    ∃ pair ∈ (s.seats.zip t.seats).zipIdx, i ≠ pair.2 ∧ pair.1.1.printed Training.deathSilenceKey = true ∧
      pair.1.1.silenced = false ∧ pair.1.1.life ≠ 2 ∧ pair.1.2.life = 2 := by
  have witness := (Bool.and_eq_true _ _).mp h |>.2
  simp [charged,List.any_eq_true,and_assoc] at witness
  simpa [and_assoc] using witness.2

def raids (n i : Nat) (b c : Body) :=
  b.raided.isPrefixOf c.raided && decide c.raided.Nodup &&
    (c.raided.isEmpty || b.printed Training.previousTargetsKey) && c.raided.all fun j => j < n && j != i

theorem not_new_again {n i j : Nat} {b c : Body} (ok : raids n i b c) (seen : j ∈ b.raided) :
    c.raided.count j = 1 ∧ j < n ∧ j ≠ i := by
  simp only [raids,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true,bne_iff_ne] at ok
  have included : b.raided <+: c.raided := by simpa using ok.1.1.1
  exact ⟨count_unique (included.subset seen) ok.1.1.2,ok.2 j (included.subset seen)⟩

def resources (s t : Snapshot) :=
  let issuer := s.seats.zipIdx.find? fun (p,_) => p.printed Training.tokenSupplyKey
  let authority : Tokens.Authority := ⟨issuer.map Prod.snd, issuer.any fun (p,_) => !p.silenced && p.life != 2,
    s.seats.map (·.life != 2), t.seats.map (·.life == 2)⟩
  let budget := (t.seats.filter (·.printed Training.tokenSupplyKey)).foldl
    (fun n p => n + p.changes.countP (fun d => d.kind == 1 && d.amount == 1)) 0
  let before : Tokens.Book := ⟨s.seats.map Body.oranges,s.pending,budget⟩
  let after := Tokens.run authority before t.tokens
  (after.any (fun b => b.counts == t.seats.map Body.oranges && b.pending == t.pending)) &&
    (s.seats.zip t.seats).zipIdx.all fun ((a,b),i) => raids s.seats.length i a b

theorem no_mint {s t : Snapshot} (ok : resources s t) (zero : t.tokens = []) :
    s.seats.map Body.oranges = t.seats.map Body.oranges ∧ s.pending = t.pending := by
  simpa [resources,zero,Tokens.run] using ((Bool.and_eq_true _ _).mp ok).1

def piles (s : Snapshot) : Piles.Piles := ⟨s.stock.reverse,s.waste.reverse,false⟩

def acquired (a b : Body) :=
  ["凿险","鸿举"].any fun skill => b.spent.contains skill && !a.spent.contains skill

def capPayments (b : Body) :=
  b.changes.countP (fun d => d.kind == 3 && d.amount == 1)

/-- Multiple transfers can occur during one action. Check the count at
    the stated payment prefix instead of assuming it at the end. -/
def paidAt (s : Snapshot) (e : Step) (i : Nat) (a b : Body) :=
  if acquired a b then
    b.checkpoint.any fun k =>
      k ≤ e.moves.length && capPayments b == 1 &&
        (ledger s.seats.length s.locations (e.moves.take k)).any fun loc =>
          3 ≤ loc.count (Attachments.slot i)
  else b.checkpoint.isNone

def thresholds (s : Snapshot) (e : Step) :=
  (s.seats.zip e.next.seats).zipIdx.all fun ((a,b),i) => paidAt s e i a b

def camping (s t : Snapshot) (ms : List Routing.Move) (previous : Option Camp.Token) :=
  match s.seats.zipIdx.find? fun (p,_) => p.printed "劫营" with
  | none => t.camp.isNone && t.camps.isEmpty
  | some (_,i) =>
    let lost : List Nat := t.seats.zipIdx.filterMap fun ((b : Body),j) => if b.life == 2 || i == j && b.silenced then some j else none
    let c : Camp.Context := ⟨s.seats.length,i,s.actor,s.active,t.starts,lost,s.locations,ms⟩
    decide (Camp.run c previous 0 t.camps = some t.camp) &&
      t.camp.all (fun (b : Camp.Token) => !lost.contains b.owner && !lost.contains b.holder)

def rotation (before : Option Snapshot) (t : Snapshot) :=
  t.rotated.all (fun i => t.seats[i]?.any (·.printed Training.rotationKey)) &&
  t.seats.zipIdx.all fun (p,i) =>
    let old := before.bind (fun s => s.seats[i]?)
    !p.printed Training.rotationKey ||
      Fury.transition ((old.map Body.yin).getD false) p.yin (t.rotated == some i) p.changes

def initialEndurance (s : Snapshot) :=
  match s.endurance with
  | none => !s.seats.any (·.printed Training.enduranceKey)
  | some a => Endurance.initial a && s.seats[a.owner]?.any (fun (p : Body) => p.printed Training.enduranceKey)

def rageOwner (s : Snapshot) := s.seats.zipIdx.find? (fun (p,_) => p.printed Training.furyKey)

def rageOpening (s : Snapshot) :=
  match rageOwner s, s.rage with
  | none,none => true
  | some (_,i),some b => Rage.initial i b
  | _,_ => false

def ragePaid (s : Snapshot) (e : Step) :=
  let t := e.next
  match rageOwner s, s.rage, t.rage with
  | none,none,none => true
  | some (p,i),some a,some b => t.seats[i]?.any fun (q : Body) =>
    let revoked := q.silenced || q.life == 2
    let c : Rage.Context := ⟨i,s.actor,s.active,s.turn == t.turn,t.result != 0,revoked,
      p.resent || q.resent,s.seats.map (fun (x : Body) => x.life == 0),s.locations,e.moves,q.changes,t.settledHits⟩
    Rage.menu b t.actor t.active t.locations (!revoked && !(q.resent && q.hp == 1)) &&
      Rage.transition c a b
  | _,_,_ => false

def opening (r : Record) :=
  let s := r.initial
  s.stratagem.isNone && s.fireline.isNone && s.disarms.isEmpty && s.seats.all (·.strategy == 0) &&
  Seizure.initial s.raid && rageOpening s && initialEndurance s &&
  s.hits.isEmpty && s.waitingHits.isEmpty && s.settledHits.isEmpty &&
  rotation none s && camping s s r.initialMoves none && s.sky.isNone && (s.seats.zipIdx.all fun (p,i) =>
    !p.printed Training.weatherKey || s.locations.count (Attachments.slot i) == 7) &&
    s.fate.isNone && s.verdictAt.isNone && s.queued == 0 && s.seats.all (·.nightmares == 0) &&
    s.patterns.isEmpty && s.masks.all Masks.initial && s.oath.isNone && s.seats.all (fun p => !p.resent) && s.revision == 0 && s.result == 0 && manifest s && s.curse.isNone &&
    s.pending.isNone && s.tokens.isEmpty &&
    s.seats.all (fun p => Areas.initial p.areas && !p.silenced && p.checkpoint.isNone && p.raided.isEmpty && p.oranges == (if p.printed Training.tokenSupplyKey then 3 else 0)) &&
    r.initialCaps.length == s.seats.length &&
    (r.initialCaps.zip s.seats).all (fun (cap,p) =>
      cap > 0 && ((Training.opening p.name).all fun (initial,amount) => cap == initial && decide (p.changes = [⟨1,amount⟩])) && p.spent.all (· == "若愚") &&
      decide (Endowment.run ⟨cap,cap,0⟩ p.changes (p.spent.contains "若愚") = some p.vitals)) &&
    Cards.check 162 r.initialOrder &&
    TrialDeck.run ⟨r.initialOrder.reverse,[],false⟩ r.initialMoves == some (piles s) &&
    ledger s.seats.length (Array.replicate 162 0) r.initialMoves == some s.locations

def equipment (s : Snapshot) (e : Step) :=
  (s.seats.zip e.next.seats).zipIdx.all fun ((a,b),i) =>
    Areas.transition a.name a.areas b.areas b.spent e.moves i

def witness (s : Snapshot) (e : Step) (i : Nat) (a : Body) : Defiance.Evidence :=
  ⟨s.seats.length,i,s.locations,e.moves,!a.silenced,e.next.curse == some i⟩

def challengeOrder (s : Snapshot) :=
  (List.range s.seats.length).filterMap fun n =>
    let i := (s.active+n)%s.seats.length
    if i != s.actor && s.seats[i]?.any (fun p => p.life != 2 && !p.resent) then some i else none

def blame (s t : Snapshot) : Option Nat :=
  if s.oath.any (·.state == "pending") then
    t.oath.bind fun b => if b.state == "honest" then b.judge else none
  else none

def payment (s : Snapshot) (e : Step) :=
  let t := e.next
  match t.oath with
  | none => s.oath.isNone
  | some b =>
    (if b.state = "pending" then t.turn == b.turn && b.queue.head? == some t.actor &&
      t.locations[b.card]? == some 2 else true) &&
    match s.oath with
    | some a =>
      if a.state = "pending" then Oath.accepts a b s.actor &&
        (b.state != "false" || Oath.moved e.moves b.card 2 1)
      else if b = a then true
      else (s.seats[s.actor]?).any (fun (p : Body) => p.printed "蛊惑" && !p.silenced) &&
        Oath.opens s.oath b s.turn s.actor (challengeOrder s) s.locations e.moves
    | none => (s.seats[s.actor]?).any (fun (p : Body) => p.printed "蛊惑" && !p.silenced) &&
        Oath.opens none b s.turn s.actor (challengeOrder s) s.locations e.moves

def declarations (s : Snapshot) (e : Step) :=
  let t := e.next
  payment s e && s.turn ≤ t.turn &&
    (s.seats.zip t.seats).zipIdx.all fun ((a,b),i) =>
      b.resent == ((a.resent || blame s t == some i) && t.curse != some i)

def patternsPaid (s : Snapshot) (e : Step) :=
  decide (e.next.patterns.map Patterns.Cost.start).Nodup &&
    e.next.patterns.all (Patterns.valid (s.seats.map Body.name) s.locations e.moves)

def creditors (s : Snapshot) : List Sentence.Creditor :=
  s.seats.zipIdx.map fun (p,i) => ⟨i,p.nightmares,p.life != 2⟩

def selects (s t : Snapshot) (b : Sentence.Fate) :=
  b.owner == s.actor && s.seats[b.owner]?.any (fun p => p.printed Training.nightmareKey &&
    !p.silenced && p.life == 1) && (t.seats[b.owner]?.map Body.life) == some 2 &&
    Sentence.highest (creditors s) b

def debt (s : Snapshot) := (s.seats.map Body.nightmares).sum + s.queued
def credits (s : Snapshot) :=
  (s.seats.filter (·.printed Training.nightmareKey)).foldl (fun n p => n +
    ((p.changes.filter (·.kind == 0)).map Health.Delta.amount).sum) 0

def sentence (s : Snapshot) (e : Step) :=
  let t := e.next
  debt t ≤ debt s + credits t &&
    ((s.seats.zip t.seats).zipIdx.all fun ((a,b),i) =>
      a.nightmares ≤ b.nightmares &&
        b.changes.countP (·.kind == 8) == (if Sentence.condemned s.fate t.fate == some i then 1 else 0)) &&
    Sentence.authorized s.fate t.fate t.verdictAt (selects s t)
      (fun prior b => Sentence.verdict s.seats.length s.locations e.moves prior b t.verdictAt)

def sky (s : Snapshot) (e : Step) :=
  let t := e.next
  match s.seats.zipIdx.find? fun (p,_) => p.printed Training.weatherKey with
  | none => t.sky.isNone
  | some (_,i) => t.seats[i]?.any fun (p : Body) =>
    Weather.balanced s.locations t.locations e.moves i &&
      Weather.update s.seats.length i s.actor s.active (Weather.paid e.moves i)
        (p.life == 2 || p.silenced || t.starts.contains i) s.sky t.sky

def sacrifice (s : Snapshot) (e : Step) :=
  (s.seats.zip e.next.seats).zipIdx.all fun ((a,b),i) =>
    let paid := e.next.patterns.filter (fun c => c.skill == "业炎" && c.actor == i)
    let invoked := b.spent.contains "业炎" && !a.spent.contains "业炎"
    paid.length == (if invoked then 1 else 0) &&
      paid.all (fun c => c.bonus == 0 || b.changes.any (fun d => d.kind == 1 && d.amount == 3))

def Body.unmuted (p : Body) := !p.silenced && !(p.resent && p.hp == 1)

def intimidated (s : Snapshot) (i j : Nat) (other : Body) :=
  let living := s.seats.zipIdx.filterMap fun (p,k) => if p.life != 2 then some k else none
  let fast := s.raid.active.any fun l => l.skill == "马术" || l.skill == "义从"
  let guard := other.unmuted &&
    ((other.printed "飞影" && !(s.raid.active.any fun l => l.target == j && l.skill == "飞影")) ||
     (other.hp ≤ 2 && ((other.printed "义从" && !(s.raid.active.any fun l => l.target == j && l.skill == "义从")) ||
       s.masks.any fun m => m.owner == j && m.skill == "义从")))
  other.hp < (other.cap : Int) && Seizure.inRange s.locations living i j fast guard

def opportunity (s : Snapshot) (w : Seizure.Window) :=
  w.owner == s.actor && w.target != w.owner &&
  s.seats[w.owner]?.any fun p => p.printed Training.loanKey && p.life == 0 && p.unmuted &&
    s.seats[w.target]?.any fun q => q.life == 0 &&
    if w.cause == "夺锐" then
      s.active == w.owner && s.raid.playing && s.raid.loan.isNone && q.unmuted &&
        Seizure.portable.any (fun entry => entry.1 == q.name && !entry.2.isEmpty)
    else ["受伤","拼点","决斗"].contains w.cause && !p.areas.closed.isEmpty && intimidated s w.owner w.target q

def seizure (s : Snapshot) (e : Step) :=
  let t := e.next
  match s.seats.zipIdx.find? fun (p,_) => p.printed Training.loanKey with
  | none => Seizure.initial t.raid
  | some (a,i) => t.seats[i]?.any fun (b : Body) =>
    let gone := fun j => t.result != 0 || b.silenced || b.life == 2 ||
      t.seats[j]?.any (fun (p : Body) => p.life == 2) ||
      (j == s.active && t.turn > s.turn) || t.starts.dropLast.contains j
    t.raid.clashes.all (fun c => c.owner == i && c.target < t.seats.length && Seizure.clash e.moves c) &&
      Seizure.suspension s.locations i s.raid t.raid &&
      Seizure.queued s.raid.waiting t.settledHits t.raid &&
      t.raid.waiting.all (fun w => w.owner == i && w.target != i && w.target < t.seats.length) &&
      t.raid.offer.all (opportunity t) &&
      Seizure.transition s.locations e.moves (s.seats.map Body.name) i a.areas.closed b.areas.closed s.raid t.raid gone

def injuries (s t : Snapshot) :=
  Injury.payments (t.seats.map Body.changes) t.hits &&
    Injury.balance (s.waitingHits ++ t.hits) t.waitingHits t.settledHits (t.result != 0)

def strategy (s : Snapshot) (e : Step) :=
  let t := e.next
  t.seats.all (fun p => p.strategy == 0 || p.printed Training.flameKey) &&
  match s.seats.zipIdx.find? fun (p,_) => p.printed Training.flameKey with
  | none => t.stratagem.isNone && t.fireline.isNone && t.disarms.isEmpty
  | some (p,i) => t.seats[i]?.any fun (q : Body) =>
    let n := s.seats.length
    let living := (List.range n).filterMap fun j =>
      let k := (i+j)%n
      if s.seats[k]?.any (·.life == 0) then some k else none
    let linkedSeats := living.filter fun j => s.seats[j]?.any Body.linked
    let dead := t.seats.zipIdx.filterMap fun (a,j) => if a.life == 2 then some j else none
    let ready := !p.silenced && !(p.resent && p.hp == 1)
    let c : Strategy.Source := ⟨i,s.actor,s.active,p.strategy,ready,p.spent.contains "绽火",living,linkedSeats,s.fireline⟩
    let burned := t.stratagem.any fun (d : Strategy.Order) => d.kind == "绽火"
    let paid := burned || t.stratagem.any (fun (d : Strategy.Order) => d.kind == "齐攻")
    t.stratagem.all (Strategy.approved c) && q.spent.contains "绽火" == (c.spent || burned) &&
      Strategy.balance p.strategy q.strategy (Strategy.credit i t.settledHits)
        paid (p.resent || q.resent) (q.silenced || q.life == 2) &&
      Strategy.advance c t.stratagem t.fireline t.disarms n s.locations e.moves dead

def endurance (s : Snapshot) (e : Step) :=
  let t := e.next
  match s.endurance, t.endurance with
  | none, none => true
  | some a, some b =>
    match s.seats[a.owner]?, t.seats[a.owner]? with
    | some p, some q =>
      let deaths := (s.seats.zip t.seats).zipIdx.filterMap fun (entry : (Body × Body) × Nat) =>
        if entry.1.1.life != 2 && entry.1.2.life == 2 then some entry.2 else none
      let c : Endurance.Context := {
        actor := s.actor, active := s.active, starts := t.starts, sameTurn := s.turn == t.turn,
        finished := t.result != 0, ready := p.life == 0 && !p.silenced && !(p.resent && p.hp == 1),
        delegated := s.seats[s.actor]?.any (fun (d : Body) => d.printed "放权" && d.life == 0),
        lost := q.silenced || q.life == 2, resent := p.resent || q.resent, awake := p.spent.contains "拜印",
        awakening := !p.spent.contains "拜印" && q.spent.contains "拜印",
        changes := q.changes, moves := e.moves, pending := s.waitingHits ++ t.hits, settled := t.settledHits,
        deaths := deaths }
      p.printed Training.enduranceKey && Endurance.transition c a b
    | _,_ => false
  | _,_ => false

def constraints (s : Snapshot) (e : Step) :=
  sky s e && sacrifice s e && camping s e.next e.moves s.camp && rotation (some s) e.next &&
    injuries s e.next && seizure s e && strategy s e && ragePaid s e && endurance s e

def abilities (s : Snapshot) (e : Step) :=
  loss s e.next && declarations s e && borrowed s e.next && patternsPaid s e && sentence s e

def accepts (s : Snapshot) (e : Step) :=
  decide (Contest.admits.code.eval [s.result,s.revision,e.next.revision,s.actor,e.actor,e.stamp] = 1) &&
    s.seats.length == e.next.seats.length && (s.seats.zip e.next.seats).zipIdx.all (fun ((p,q),i) => follows (witness s e i p) p q) &&
    ledger s.seats.length s.locations e.moves == some e.next.locations && manifest e.next &&
      ((equipment s e && thresholds s e) && (resources s e.next && TrialDeck.run (piles s) e.moves == some (piles e.next))) && (abilities s e && constraints s e)

def run : Snapshot → List Step → Option Snapshot
  | s,[] => some s
  | s,e::es => if accepts s e then run e.next es else none

theorem step_sound {s : Snapshot} {e : Step} (h : accepts s e) :
    s.result = 0 ∧ s.revision + 1 = e.next.revision ∧ s.actor = e.actor ∧ e.stamp = s.revision ∧
    (∀ pair ∈ (s.seats.zip e.next.seats).zipIdx, follows (witness s e pair.2 pair.1.1) pair.1.1 pair.1.2) ∧
    ledger s.seats.length s.locations e.moves = some e.next.locations ∧ manifest e.next := by
  simp only [accepts,Bool.and_eq_true,decide_eq_true_eq,beq_iff_eq,List.all_eq_true] at h
  obtain ⟨⟨⟨⟨⟨⟨clock,_⟩,players⟩,cards⟩,ok⟩,_⟩,_⟩ := h
  rw [Contest.admits_iff] at clock
  exact ⟨by omega,by omega,by omega,by omega,players,cards,ok⟩

theorem area_steps {s : Snapshot} {e : Step} (ok : accepts s e) :
    equipment s e ∧ thresholds s e := by
  exact (Bool.and_eq_true _ _).mp
    ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ok).1).2).1

theorem threshold_paid {s : Snapshot} {e : Step} (ok : accepts s e)
    {i : Nat} {a b : Body} (seat : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (gain : acquired a b) :
    ∃ k loc, b.checkpoint = some k ∧ k ≤ e.moves.length ∧ capPayments b = 1 ∧
      ledger s.seats.length s.locations (e.moves.take k) = some loc ∧
      3 ≤ loc.count (Attachments.slot i) := by
  have h := (area_steps ok).2
  have chosen : paidAt s e i a b := List.all_eq_true.mp h _ seat
  cases ck : b.checkpoint with
  | none => simp [paidAt,gain,ck] at chosen
  | some k =>
    cases data : ledger s.seats.length s.locations (e.moves.take k) with
    | none => simp [paidAt,gain,ck,data] at chosen
    | some loc =>
      simp [paidAt,gain,ck,data] at chosen
      exact ⟨k,loc,rfl,chosen.1.1,chosen.1.2,data,chosen.2⟩

theorem resources_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    resources s e.next = true ∧ TrialDeck.run (piles s) e.moves = some (piles e.next) := by
  simpa only [Bool.and_eq_true,beq_iff_eq] using
    ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp h).1).2).2

theorem exact_draw {s : Snapshot} {e : Step} (h : accepts s e)
    {pre post : List Routing.Move} {m : Routing.Move} (inside : e.moves = pre ++ m::post) (draw : m.src = 0) :
    ∃ before after, TrialDeck.run (piles s) pre = some before ∧ TrialDeck.run after post = some (piles e.next) ∧
      before.sweeping = false ∧ after.waste = before.waste ∧
      before.stock = (if m.bottom then after.stock ++ [m.id] else m.id :: after.stock) :=
  TrialDeck.together (resources_checked h).2 inside draw

theorem ability_steps {s : Snapshot} {e : Step} (h : accepts s e) :
    loss s e.next ∧ declarations s e ∧ borrowed s e.next ∧ patternsPaid s e ∧ sentence s e := by
  simpa only [abilities,Bool.and_eq_true,and_assoc] using
    ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp h).2).1

theorem constraint_steps {s : Snapshot} {e : Step} (h : accepts s e) :
    sky s e ∧ sacrifice s e ∧ camping s e.next e.moves s.camp ∧ rotation (some s) e.next ∧
      injuries s e.next ∧ seizure s e ∧ strategy s e ∧ ragePaid s e ∧ endurance s e := by
  simpa only [constraints,Bool.and_eq_true,and_assoc] using
    ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp h).2).2

theorem sky_checked {s : Snapshot} {e : Step} (h : accepts s e) : sky s e :=
  (constraint_steps h).1

theorem camp_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    camping s e.next e.moves s.camp := (constraint_steps h).2.2.1

theorem rotation_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    rotation (some s) e.next := (constraint_steps h).2.2.2.1

theorem injury_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    injuries s e.next := (constraint_steps h).2.2.2.2.1

theorem seizure_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    seizure s e := (constraint_steps h).2.2.2.2.2.1

theorem strategy_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    strategy s e := (constraint_steps h).2.2.2.2.2.2.1

theorem rage_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    ragePaid s e := (constraint_steps h).2.2.2.2.2.2.2.1

theorem endurance_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    endurance s e := (constraint_steps h).2.2.2.2.2.2.2.2

theorem heavy_cost {s : Snapshot} {e : Step} {i : Nat} {a b : Body} {p : Patterns.Cost}
    (ok : accepts s e) (member : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx)
    (proof : p ∈ e.next.patterns) (seat : p.actor = i) (paid : p.skill = "业炎") (heavy : p.bonus ≠ 0) :
    ∃ d ∈ b.changes, d.kind = 1 ∧ d.amount = 3 := by
  have group := List.all_eq_true.mp (constraint_steps ok).2.1 _ member
  have matchCost : p ∈ e.next.patterns.filter (fun c => c.skill == "业炎" && c.actor == i) := by
    simp [proof,seat,paid]
  have known := List.all_eq_true.mp ((Bool.and_eq_true _ _).mp group).2 _ matchCost
  simpa [heavy,List.any_eq_true] using known

theorem loss_checked {s : Snapshot} {e : Step} (h : accepts s e) : loss s e.next = true :=
  (ability_steps h).1

theorem oath_checked {s : Snapshot} {e : Step} (h : accepts s e) : declarations s e = true :=
  (ability_steps h).2.1

theorem borrowed_checked {s : Snapshot} {e : Step} (h : accepts s e) : borrowed s e.next = true :=
  (ability_steps h).2.2.1

theorem costs_checked {s : Snapshot} {e : Step} (h : accepts s e) :
    (e.next.patterns.map Patterns.Cost.start).Nodup ∧
    ∀ c ∈ e.next.patterns, Patterns.valid (s.seats.map Body.name) s.locations e.moves c := by
  simpa only [patternsPaid,Bool.and_eq_true,decide_eq_true_eq,List.all_eq_true] using
    (ability_steps h).2.2.2.1

theorem sentence_checked {s : Snapshot} {e : Step} (h : accepts s e) : sentence s e :=
  (ability_steps h).2.2.2.2

theorem mark_bound {s : Snapshot} {e : Step} (ok : accepts s e) :
    debt e.next ≤ debt s + credits e.next := by
  have h := sentence_checked ok
  simp only [sentence,Bool.and_eq_true,decide_eq_true_eq] at h
  exact h.1.1

theorem rightful_owner {s : Snapshot} {e : Step} {b : Sentence.Fate}
    (ok : accepts s e) (old : s.fate = none) (fresh : e.next.fate = some b) :
    b.owner = s.actor ∧ Sentence.highest (creditors s) b := by
  have h := ((Bool.and_eq_true _ _).mp (sentence_checked ok)).2
  simp only [old,fresh,Sentence.authorized,Bool.and_eq_true,selects,beq_iff_eq] at h
  exact ⟨h.1.1.1.1,h.1.2⟩

theorem single_execution {s : Snapshot} {e : Step} {i : Nat} {a b : Body} (ok : accepts s e)
    (member : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx) (direct : 0 < b.changes.countP (·.kind == 8)) :
    Sentence.condemned s.fate e.next.fate = some i ∧ b.changes.countP (·.kind == 8) = 1 := by
  have h := List.all_eq_true.mp
    ((Bool.and_eq_true _ _).mp ((Bool.and_eq_true _ _).mp (sentence_checked ok)).1).2 _ member
  simp only [Bool.and_eq_true,beq_iff_eq] at h
  split at h
  · rename_i chose
    exact ⟨chose,h.2⟩
  · omega

theorem penalty_authorized {s : Snapshot} {e : Step} {a b : Body} {i : Nat}
    (ok : accepts s e) (member : ((a,b),i) ∈ (s.seats.zip e.next.seats).zipIdx)
    (before : a.resent = false) (after : b.resent = true) :
    blame s e.next = some i ∧ e.next.curse ≠ some i := by
  have change := List.all_eq_true.mp ((Bool.and_eq_true _ _).mp (oath_checked ok)).2 _ member
  simpa [before,after] using change

theorem completed {s t : Snapshot} {events : List Step}
    (h : run s events = some t) (ok : manifest s) :
    t.revision = s.revision + events.length ∧ manifest t := by
  induction events generalizing s with
  | nil => simp [run] at h; subst t; exact ⟨rfl,ok⟩
  | cons e es ih =>
    rw [run] at h
    split at h
    · rename_i allowed
      obtain ⟨_,tick,_,_,_,_,live⟩ := step_sound allowed
      obtain ⟨count,valid⟩ := ih h live
      exact ⟨by simp [List.length_cons]; omega,valid⟩
    · contradiction

theorem winner_sound {s : Snapshot} {team : Nat} (valid : manifest s) (h : s.result = team+2) :
    present s = [team] ∧ s.winners = winners s := by
  simp only [manifest,Bool.and_eq_true] at valid
  have last := valid.2
  simp [h] at last
  exact ⟨(Contest.exclusive_winner _ _).mp last.1.2.symm,last.2⟩

def verify (r : Record) :=
  opening r && (run r.initial r.steps).any (·.result != 0)

end OpenSha.Laboratory
