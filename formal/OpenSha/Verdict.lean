import OpenSha.Inventory

namespace OpenSha.Verdict
open Schedule

def liveRoles (roles : List Nat) (alive : List Bool) :=
  ((roles.zip alive).filter Prod.snd).map Prod.fst

def score (first : Nat) (roles : List Nat) (alive : List Bool) :=
  let live := liveRoles roles alive
  Identity.result (bit (alive[first]?.getD false)) live.length (live.count 2) (live.count 3)

theorem liveRoles_eq (ps : List Person) :
    liveRoles (ps.map Person.role) (ps.map Person.alive) =
    (ps.filter Person.alive).map Person.role := by
  induction ps with
  | nil => rfl
  | cons p ps ih =>
    cases h : p.alive <;> simp [liveRoles,List.filter,h] at ih ⊢ <;> exact ih

theorem score_eq {s : Frame} (ok : s.Safe) :
    score s.first s.roles s.clock.alive = s.result := by
  have size : s.live.length = (s.live.map Person.role).length := by simp
  simp only [score,Frame.clock,Frame.roles,liveRoles_eq,List.getElem?_map]
  have win := ok.outcome
  unfold Frame.ResultOK Frame.lordAlive Frame.livingRole at win
  rw [size] at win
  exact win

def update (alive : List Bool) (e : Tick) :=
  if e.kind = 4 then alive.set e.value false else alive

theorem step_alive {s t : Clock} {f : Nat} {e : Tick} (ok : step f s e = some t) :
    t.alive = update s.alive e := by
  unfold step at ok
  dsimp only at ok
  repeat' first | contradiction | split at ok |
    (injection ok; subst t; simp_all [normal,inserted,update])

theorem run_alive {s t : Clock} {f : Nat} {xs : List Tick} (ok : run f s xs = some t) :
    t.alive = xs.foldl update s.alive := by
  induction xs generalizing s with
  | nil => simp [run] at ok; subst t; rfl
  | cons e xs ih =>
    rw [run] at ok
    cases h : step f s e with
    | none => simp [h] at ok
    | some u =>
      have rest := ih (s:=u) (by simpa [h] using ok)
      rw [rest,step_alive h,List.foldl_cons]

/-- Every tick, even inside a single atomic submission, must begin while
the identity game is undecided. The very last tick may decide the game. -/
def onTime (first : Nat) (roles : List Nat) : List Bool → List Tick → Bool
  | _, [] => true
  | live, e :: es =>
    decide (score first roles live = 0) && onTime first roles (update live e) es

def BeforeEnd (f : Nat) (rs : List Nat) (live : List Bool) (ts : List Tick) :=
  ∀ pre post : List Tick, ∀ e, ts = pre ++ e :: post → score f rs (pre.foldl update live) = 0

theorem onTime_iff (f : Nat) (rs : List Nat) (live : List Bool) (ts : List Tick) :
    onTime f rs live ts = true ↔ BeforeEnd f rs live ts := by
  induction ts generalizing live with
  | nil =>
    constructor
    · intro _ pre post e eq
      simp at eq
    · intro _; rfl
  | cons head tail ih =>
    rw [onTime,Bool.and_eq_true,decide_eq_true_eq,ih]
    constructor
    · rintro ⟨start,rest⟩ pre post e eq
      cases pre with
      | nil => exact start
      | cons a as =>
        simp only [List.cons_append,List.cons.injEq] at eq
        rw [List.foldl_cons,← eq.1]
        exact rest as post e eq.2
    · intro h
      refine ⟨h [] tail head rfl,?_⟩
      intro pre post e eq
      exact h (head::pre) post e (by rw [List.cons_append,eq])

/-- Result code, source role (4 means no living credited source), victim
role. Outcomes 0, 1, 2 mean no award, draw three, discard the lord's hand
and equipment respectively. -/
def reward : Expr :=
  open Expr in
  .ite (Expr.eq (arg 0) 0)
    (.ite (lt (arg 1) 4)
      (.ite (Expr.eq (arg 2) 2) 1
        (.ite (Expr.eq (arg 1) 0) (.ite (Expr.eq (arg 2) 1) 2 0) 0))
      0)
    0

theorem reward_formula (result killer victim : Int) :
    reward.eval [result,killer,victim] =
      if result = 0 ∧ killer < 4 ∧ victim = 2 then 1
      else if result = 0 ∧ killer = 0 ∧ victim = 1 then 2 else 0 := by
  change (if (if result = 0 then (1:Int) else 0) = 1 then
    if (if killer < 4 then (1:Int) else 0) = 1 then
      if (if victim = 2 then (1:Int) else 0) = 1 then (1:Int)
      else if (if killer = 0 then (1:Int) else 0) = 1 then
        if (if victim = 1 then (1:Int) else 0) = 1 then 2 else 0
      else 0
    else 0
    else 0) = _
  simp
  repeat' first | split | omega

def boardAt (s t : Frame) (r : Death) :=
  (t.transfers.take r.start).foldl (fun b m => b.setIfInBounds m.id m.dst) (Inventory.board s)

def slice (t : Frame) (r : Death) := (t.transfers.take r.stop).drop r.start
def available (b : Array Nat) := (b.toList.filter (fun z => z == 0 || z == 1)).length
def privateZone (i z : Nat) := z == 3+4*i || z == 4+4*i || z == 6+4*i

def privateIds (i : Nat) (b : Array Nat) :=
  (b.toList.zipIdx.filter (fun p => privateZone i p.1)).map Prod.snd

def Draws (i : Nat) (b : Array Nat) (ms : List Routing.Move) : Prop :=
  (∀ m ∈ ms, (m.src = 1 ∧ m.dst = 0) ∨ (m.src = 0 ∧ m.dst = 3+4*i)) ∧
  (ms.filter (fun m => m.src == 0)).length = min 3 (available b)

def Penalty (i : Nat) (b : Array Nat) (ms : List Routing.Move) : Prop :=
  (∀ m ∈ ms, privateZone i m.src = true ∧ m.dst = 1) ∧
  (ms.map Routing.Move.id).Perm (privateIds i b)

def Sweep (t : Frame) (r : Death) : Prop :=
  ∀ m ∈ t.transfers.drop r.start,
    m.dst = 1 ∧ (m.src = 2 ∨ m.src = 43+r.victim ∨ (3+4*r.victim ≤ m.src ∧ m.src ≤ 6+4*r.victim))

def resultAt (t : Frame) (i : Nat) := if i+1 = t.deaths.length then t.result else 0
def killer (s : Frame) (r : Death) := r.credit.getD s.people.length
def role (s : Frame) (i : Nat) := s.roles[i]?.getD 4
def award (s t : Frame) (r : Death) (i : Nat) :=
  reward.eval [resultAt t i,role s (killer s r),role s r.victim]

def Obligation (s t : Frame) (r : Death) (i : Nat) : Prop :=
  let k := killer s r
  let board := boardAt s t r
  let moves := slice t r
  if award s t r i = 1 then Draws k board moves
  else if award s t r i = 2 then Penalty k board moves
  else r.start = r.stop

def Row (s t : Frame) (r : Death) (i : Nat) : Prop :=
  r.victim < s.people.length ∧ r.start ≤ r.stop ∧ r.stop ≤ t.transfers.length ∧
  (∀ old ∈ t.deaths.take i, old.stop ≤ r.start) ∧
  (r.credit = none ∨ ((s.people[killer s r]?.map Person.alive) = some true ∧
    killer s r ∉ (t.deaths.take (i+1)).map Death.victim)) ∧
  (resultAt t i ≠ 0 → Sweep t r) ∧ Obligation s t r i

instance (s t : Frame) (r : Death) (i : Nat) : Decidable (Row s t r i) := by
  unfold Row Sweep Obligation Draws Penalty
  dsimp only
  infer_instance

def deaths (ts : List Tick) := (ts.filter (fun e => e.kind == 4)).map Tick.value

def Accounted (s t : Frame) : Prop :=
  t.deaths.map Death.victim = deaths t.ticks ∧
  ∀ p ∈ t.deaths.zipIdx, Row s t p.1 p.2

instance (s t : Frame) : Decidable (Accounted s t) := by
  unfold Accounted; infer_instance

def check (s t : Frame) := onTime s.first s.roles s.clock.alive t.ticks && decide (Accounted s t)

theorem check_iff (s t : Frame) : check s t = true ↔
    BeforeEnd s.first s.roles s.clock.alive t.ticks ∧ Accounted s t := by
  simp only [check,Bool.and_eq_true,onTime_iff,decide_eq_true_eq]

end OpenSha.Verdict
