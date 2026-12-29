import OpenSha.AtomicCommands

/- Physical projection of one candidate transition. Jobs are bound by the
   host, with the top of the stack first. A push takes the JS argument
   order (last argument runs first). An interrupt may supply the current
   life of a seat, but cannot write the card ledger. This models direct
   debits and acquisitions; collateral, ownership of escrow, program grants
   and health transitions are separate contracts. -/
namespace OpenSha.EffectSettlement

open AtomicCommands

structure Job where
  request : Request
  /-- Losing a claim race may be harmless. Required material must arrive. -/
  required : Bool
  deriving Repr, Lean.FromJson

structure State where
  board : Board
  pending : List Job
  deriving Repr

inductive Event where
  | push (jobs : List Job)
  | pop
  | life (seat : Nat) (value : Life)
  deriving Repr, Lean.FromJson

structure Receipt where
  job : Job
  verdict : Verdict
  deriving Repr

def moves (log : List Receipt) : List Routing.Move :=
  log.filterMap fun r => match r.verdict with
    | .commit m => m
    | _ => none

/-- Binding checks stable addresses. It never reserves current ownership. -/
def addressed (b : Board) (j : Job) : Bool :=
  j.request.seat < b.life.size && match j.request.op with
    | .address | .recipient => true
    | _ => j.request.card < b.zones.size

def live (b : Board) (j : Job) : Verdict :=
  authorize b j.request.op j.request.seat j.request.card

def accepted (j : Job) : Verdict → Bool
  | .invalid => false
  | .expired => !j.required
  | .commit _ => true

def update (b : Board) (i : Nat) (v : Life) : Board :=
  { b with life := b.life.setIfInBounds i v }

abbrev Outcome := State × List Receipt

def advance (s : State) : Event → Option Outcome
  | .push jobs =>
    if jobs.all (addressed s.board)
    then some (⟨s.board, jobs.reverse ++ s.pending⟩, []) else none
  | .life seat value =>
    if seat < s.board.life.size
    then some (⟨update s.board seat value, s.pending⟩, []) else none
  | .pop =>
    match s.pending with
    | [] => none
    | j :: rest =>
      let v := live s.board j
      if accepted j v then some (⟨AtomicCommands.apply s.board v, rest⟩, [⟨j,v⟩])
      else none

def run (s : State) : List Event → Option Outcome
  | [] => some (s,[])
  | e :: es => do
    let (t,first) ← advance s e
    let (u,last) ← run t es
    pure (u,first ++ last)

/-- Expose neither tentative moves nor any pending-stack edit on rejection. -/
def submit (s : State) (events : List Event) : Bool × Outcome :=
  if s.board.life.size ≤ 10 ∧ s.pending.all (addressed s.board) then
    match run s events with
    | some result => (true,result)
    | none => (false,s,[])
  else (false,s,[])

theorem push_iff (s : State) (jobs : List Job) (out : Outcome) :
    advance s (.push jobs) = some out ↔
    (∀ j ∈ jobs, addressed s.board j = true) ∧
    out = (⟨s.board,jobs.reverse ++ s.pending⟩,[]) := by
  simp [advance, List.all_eq_true]
  exact fun _ => eq_comm

theorem pop_iff (b : Board) (j : Job) (rest : List Job) (out : Outcome) :
    advance ⟨b,j::rest⟩ .pop = some out ↔
    (∃ m, live b j = .commit m ∧
      out = (⟨AtomicCommands.apply b (.commit m),rest⟩,[⟨j,.commit m⟩])) ∨
    (live b j = .expired ∧ j.required = false ∧ out = (⟨b,rest⟩,[⟨j,.expired⟩])) := by
  cases h : live b j <;> simp [advance, h, accepted, AtomicCommands.apply]
  · exact fun _ => eq_comm
  · exact eq_comm

private theorem run_cons {s u : State} {e : Event} {es : List Event} {log : List Receipt} :
    run s (e::es) = some (u,log) ↔ ∃ t first last,
      advance s e = some (t,first) ∧ run t es = some (u,last) ∧ log = first ++ last := by
  simp [run, Option.bind_eq_some, and_assoc]
  constructor
  · rintro ⟨t,first,one,_,last,rest,rfl,rfl⟩
    exact ⟨t,first,one,last,rest,rfl⟩
  · rintro ⟨t,first,one,last,rest,rfl⟩
    exact ⟨t,first,one,u,last,rest,rfl,rfl⟩

theorem run_append {s t : State} {before : List Event} {log : List Receipt}
    (ran : run s before = some (t,log)) (after : List Event) :
    run s (before ++ after) =
      (run t after).map (fun out => (out.1,log ++ out.2)) := by
  induction before generalizing s log with
  | nil =>
    simp [run] at ran
    obtain ⟨rfl,rfl⟩ := ran
    simp
  | cons e es ih =>
    obtain ⟨u,first,last,one,rest,rfl⟩ := run_cons.mp ran
    simp only [List.cons_append, run, one, Option.bind_eq_bind, Option.some_bind, ih rest]
    cases run t after <;> simp

theorem rejected (s : State) (events : List Event) (bad : (submit s events).1 = false) :
    (submit s events).2 = (s,[]) := by
  unfold submit at *
  split at bad
  · rename_i bound
    rw [if_pos bound]
    split at bad <;> simp_all
  · rename_i bound
    rw [if_neg bound]

theorem rejected_suffix {s t : State} {before after : List Event} {log : List Receipt}
    (ran : run s before = some (t,log)) (bad : run t after = none) :
    submit s (before ++ after) = (false,s,[]) := by
  simp [submit, run_append ran, bad]

/-- Independent chronological authorization evidence. It cannot omit a
    successful debit, manufacture a move on expiry, or change a card during
    an external change of life. -/
inductive Trace : Board → List Receipt → Board → Prop where
  | done (b : Board) : Trace b [] b
  | change {b t : Board} {seat : Nat} {v : Life} {log : List Receipt} :
      seat < b.life.size → Trace (update b seat v) log t → Trace b log t
  | commit {b t : Board} {j : Job} {m : Option Routing.Move} {log : List Receipt} :
      live b j = .commit m → Trace (AtomicCommands.apply b (.commit m)) log t →
      Trace b (⟨j,.commit m⟩::log) t
  | expired {b t : Board} {j : Job} {log : List Receipt} :
      live b j = .expired → j.required = false → Trace b log t →
      Trace b (⟨j,.expired⟩::log) t

private theorem trace_step {s t : State} {b : Board} {e : Event} {first last : List Receipt}
    (ok : advance s e = some (t,first)) (later : Trace t.board last b) :
    Trace s.board (first ++ last) b := by
  cases e with
  | push jobs =>
    obtain ⟨_,eq⟩ := (push_iff ..).mp ok
    cases eq
    exact later
  | life i v =>
    simp only [advance] at ok
    split at ok
    · rename_i bound
      cases Option.some.inj ok
      exact .change (v := v) bound later
    contradiction
  | pop =>
    rcases s with ⟨board,_|⟨j,rest⟩⟩
    · contradiction
    rcases (pop_iff ..).mp ok with ⟨m,yes,eq⟩ | ⟨lost,race,eq⟩
    · cases eq
      exact .commit yes later
    · cases eq
      exact .expired lost race later

theorem run_trace {s t : State} {events : List Event} {log : List Receipt}
    (ok : run s events = some (t,log)) : Trace s.board log t.board := by
  induction events generalizing s log with
  | nil =>
    cases Option.some.inj ok
    exact .done _
  | cons e es ih =>
    obtain ⟨u,first,last,one,rest,rfl⟩ := run_cons.mp ok
    exact trace_step one (ih rest)

theorem certified {b t : Board} {log : List Receipt}
    (trace : Trace b log t) (small : b.life.size ≤ 10) :
    t.life.size = b.life.size ∧ t.zones.size = b.zones.size ∧
    Routing.Transfers b.life.size b.zones (moves log) t.zones := by
  induction trace with
  | done => exact ⟨rfl,rfl,.nil _⟩
  | change _ _ ih => simpa [update] using ih (by simpa [update] using small)
  | expired _ _ _ ih => exact ih small
  | @commit b _ j m log current _ ih =>
    cases m with
    | none => exact ih small
    | some m =>
      obtain ⟨seats,cards,tail⟩ := ih small
      exact ⟨seats,cards.trans (preserves_count b (.commit (some m))),.cons (legal small current) tail⟩

theorem submit_refines (s : State) (events : List Event) :
    let t := (submit s events).2.1
    let log := (submit s events).2.2
    Trace s.board log t.board ∧ t.board.life.size = s.board.life.size ∧
    t.board.zones.size = s.board.zones.size ∧
    Routing.run s.board.life.size s.board.zones (moves log) = some t.board.zones := by
  unfold submit
  split
  · rename_i valid
    cases h : run s events with
    | none => exact ⟨.done _,rfl,rfl,rfl⟩
    | some pair =>
      obtain ⟨t,log⟩ := pair
      have tr := run_trace h
      obtain ⟨seats,cards,ledger⟩ := certified tr valid.1
      exact ⟨tr,seats,cards,Routing.run_iff.mpr ledger⟩
  · exact ⟨.done _,rfl,rfl,rfl⟩

/-- A late failure rolls back the successful prefix, including all its
    physical transfers, receipt records and changes to the suspended tail. -/
theorem denied_pop {s : State} {before : List Event} {b : Board} {j : Job} {rest : List Job}
    {log : List Receipt} (ran : run s before = some (⟨b,j::rest⟩,log))
    (denied : accepted j (live b j) = false) (later : List Event) :
    submit s (before ++ .pop::later) = (false,s,[]) := by
  apply rejected_suffix ran
  simp [run,advance,denied]

private theorem drain {batch rest : List Job} {b : Board} {t : State} {log : List Receipt}
    (ok : run ⟨b,batch ++ rest⟩ (List.replicate batch.length .pop) = some (t,log)) :
    t.pending = rest ∧ log.map Receipt.job = batch := by
  induction batch generalizing b log with
  | nil =>
    simp [run] at ok
    obtain ⟨rfl,rfl⟩ := ok
    exact ⟨rfl,rfl⟩
  | cons j batch ih =>
    simp only [List.length_cons, List.replicate_succ, List.cons_append] at ok
    obtain ⟨_,_,last,one,tail,rfl⟩ := run_cons.mp ok
    rcases (pop_iff ..).mp one with ⟨_,_,eq⟩ | ⟨_,_,eq⟩ <;>
      cases eq <;> simpa using ih tail

/-- In particular expiry consumes exactly one position, not the next
    sibling. The older suspended tail is restored in its original order. -/
theorem batch_order {s t : State} {jobs : List Job} {log : List Receipt}
    (ok : run s (.push jobs :: List.replicate jobs.length .pop) = some (t,log)) :
    t.pending = s.pending ∧ log.map Receipt.job = jobs.reverse := by
  obtain ⟨_,_,last,one,tail,rfl⟩ := run_cons.mp ok
  obtain ⟨_,eq⟩ := (push_iff ..).mp one
  cases eq
  exact drain (batch := jobs.reverse) (by simpa using tail)

def below (s : State) (saved : List Job) : State := {s with pending := s.pending ++ saved}

private theorem step_below {s t : State} {e : Event} {log : List Receipt}
    (ok : advance s e = some (t,log)) (saved : List Job) :
    advance (below s saved) e = some (below t saved,log) := by
  cases e with
  | push jobs =>
    obtain ⟨allowed,eq⟩ := (push_iff ..).mp ok
    cases eq
    exact (push_iff ..).mpr ⟨allowed,by simp [below]⟩
  | life i v =>
    simp only [advance] at ok
    split at ok
    · rename_i valid
      cases Option.some.inj ok
      simp [advance,below,valid]
    contradiction
  | pop =>
    rcases s with ⟨b,_|⟨j,rest⟩⟩
    · contradiction
    simp only [advance] at ok
    split at ok
    · rename_i allowed
      cases Option.some.inj ok
      simp [advance,below,allowed]
    contradiction

/-- Anything executable without inspecting the parent's stack can be
    nested over that stack with identical receipts and final board. -/
theorem run_below {s t : State} {events : List Event} {log : List Receipt}
    (ok : run s events = some (t,log)) (saved : List Job) :
    run (below s saved) events = some (below t saved,log) := by
  induction events generalizing s log with
  | nil =>
    cases Option.some.inj ok
    rfl
  | cons e es ih =>
    obtain ⟨u,first,last,one,rest,rfl⟩ := run_cons.mp ok
    exact run_cons.mpr ⟨below u saved,first,last,step_below one saved,ih rest,rfl⟩

/-- A child may have debited cards or killed a recipient. The parent is
    authorized against the resulting live board, never a pre-child ticket. -/
theorem resume {b t : Board} {child : List Event} {log : List Receipt}
    (ok : run ⟨b,[]⟩ child = some (⟨t,[]⟩,log)) (j : Job) (rest : List Job) :
    run ⟨b,j::rest⟩ (child ++ [.pop]) =
    if accepted j (live t j) then
      some (⟨AtomicCommands.apply t (live t j),rest⟩, log ++ [⟨j,live t j⟩])
    else none := by
  have nested : run ⟨b,j::rest⟩ child = some (⟨t,j::rest⟩,log) := run_below ok (j::rest)
  rw [run_append nested]
  cases h : accepted j (live t j) <;> simp [run,advance,h]

private theorem off_table {b : Board} {j : Job} {m : Routing.Move}
    (ok : live b j = .commit (some m)) : m.dst ≠ 2 := by
  unfold live at ok
  cases op : j.request.op with
  | discard =>
    rw [op] at ok
    obtain ⟨_,_,_,_,rfl⟩ := (discard_iff ..).mp ok
    simp
  | claim =>
    rw [op] at ok
    obtain ⟨_,_,rfl⟩ := (claim_iff ..).mp ok
    simp [hand]; omega
  | recover =>
    rw [op] at ok
    obtain ⟨_,_,rfl⟩ := (recover_iff ..).mp ok
    simp [hand]; omega
  | address =>
    rw [op] at ok
    cases h : b.life[j.request.seat]? <;> simp [authorize,h] at ok
  | recipient =>
    rw [op] at ok
    cases h : b.life[j.request.seat]? <;> simp [authorize,h] at ok
    split at ok <;> simp at ok

/-- This projection has no operation issuing a fresh processing card.
    Even a later debit and recovery cannot reissue a spent claim. -/
theorem no_reissue {b t : Board} {log : List Receipt} {card : Nat}
    (tr : Trace b log t) (absent : b.zones[card]? ≠ some 2) :
    t.zones[card]? ≠ some 2 := by
  induction tr with
  | done => exact absent
  | change _ _ ih => exact ih absent
  | expired _ _ _ ih => exact ih absent
  | @commit b _ j m _ ok _ ih =>
    apply ih
    cases m with
    | none => exact absent
    | some m =>
      simp only [AtomicCommands.apply,Array.getElem?_setIfInBounds]
      split
      · simp [off_table ok]
      · exact absent

theorem late_claim {b t : Board} {winner card : Nat} {move : Routing.Move} {log : List Receipt}
    (small : b.life.size ≤ 10) (won : authorize b .claim winner card = .commit (some move))
    (later : Trace (AtomicCommands.apply b (.commit (some move))) log t)
    (other : Nat) (seat : other < b.life.size) :
    authorize t .claim other card = .expired := by
  have placed := (frame small won).1
  obtain ⟨_,found,rfl⟩ := (claim_iff ..).mp won
  have absent := no_reissue (card := card) later (by rw [placed]; simp [hand]; omega)
  obtain ⟨seats,cards,_⟩ := certified later small
  have valid : other < t.life.size := by rw [seats]; exact seat
  have existsCard : card < t.zones.size := by
    rw [cards,preserves_count]
    exact (Array.getElem?_eq_some_iff.mp found).choose
  simp [existsCard] at absent
  simp [authorize,valid,existsCard,absent]

/-- A debit may become valid again after a genuine recovery. In the absence
    of another move of this card, every delayed duplicate must fail. -/
theorem late_debit {b t : Board} {owner card : Nat} {move : Routing.Move} {log : List Receipt}
    (small : b.life.size ≤ 10) (spent : authorize b .discard owner card = .commit (some move))
    (later : Trace (AtomicCommands.apply b (.commit (some move))) log t)
    (untouched : card ∉ (moves log).map Routing.Move.id) (other : Nat) :
    authorize t .discard other card = .invalid := by
  have placed := (frame small spent).1
  have same := Routing.untouched (certified later small).2.2 untouched
  obtain ⟨_,_,_,_,rfl⟩ := (discard_iff ..).mp spent
  have waste : t.zones[card]? = some 1 := same.trans placed
  have notOwned : ¬ Owns other 1 := by unfold Owns hand; omega
  cases h : t.life[other]? <;> simp [authorize,h,waste,notOwned]

theorem late_recover {b t : Board} {winner card : Nat} {move : Routing.Move} {log : List Receipt}
    (small : b.life.size ≤ 10) (won : authorize b .recover winner card = .commit (some move))
    (later : Trace (AtomicCommands.apply b (.commit (some move))) log t)
    (untouched : card ∉ (moves log).map Routing.Move.id)
    (other : Nat) (seat : other < b.life.size) :
    authorize t .recover other card = .expired := by
  have placed := (frame small won).1
  obtain ⟨seats,_,transfers⟩ := certified later small
  have valid : other < t.life.size := by rw [seats]; exact seat
  have same := Routing.untouched transfers untouched
  obtain ⟨_,_,rfl⟩ := (recover_iff ..).mp won
  have taken : t.zones[card]? = some (hand winner) := same.trans placed
  have away : hand winner ≠ 1 := by unfold hand; omega
  simp [authorize,valid,taken,away]

/-- Shared observation format for differential checks. Both initial and
    returned pending lists put the next job first, regardless of push order. -/
structure Input where
  board : Board
  pending : List Job
  events : List Event
  deriving Repr, Lean.FromJson

private def demandName : Demand → String
  | .address => "address"
  | .recipient => "recipient"
  | .discard => "discard"
  | .claim => "claim"
  | .recover => "recover"

instance : Lean.ToJson Job where
  toJson j := Lean.Json.mkObj [
    ("request", Lean.Json.mkObj [("op",Lean.toJson (demandName j.request.op)),
      ("seat",Lean.toJson j.request.seat), ("card",Lean.toJson j.request.card)]),
    ("required", Lean.toJson j.required)]

structure Report where
  accepted : Bool
  life : Array String
  zones : Array Nat
  pending : List Job
  popped : List Job
  verdicts : List String
  moves : List Routing.Move
  deriving Repr, Lean.ToJson

def lives (b : Board) : Array String :=
  b.life.map fun l => match l with
    | .alive => "alive" | .dying => "dying" | .dead => "dead"

def status (r : Receipt) : String :=
  match r.verdict with
  | .invalid => "invalid" | .expired => "expired" | .commit _ => "commit"

def check (i : Input) : Report :=
  let result := submit ⟨i.board,i.pending⟩ i.events
  let t := result.2.1
  let log := result.2.2
  ⟨result.1,lives t.board,t.board.zones,t.pending,log.map Receipt.job,log.map status,moves log⟩

private theorem no_invalid {b t : Board} {log : List Receipt} (tr : Trace b log t) :
    "invalid" ∉ log.map status := by
  induction tr with
  | done => simp
  | change _ _ ih => exact ih
  | commit _ _ ih | expired _ _ _ ih => simp [status] at ih ⊢; exact ih

theorem check_refines (i : Input) :
    (check i).life.size = i.board.life.size ∧ (check i).zones.size = i.board.zones.size ∧
    Routing.run i.board.life.size i.board.zones (check i).moves = some (check i).zones ∧
    (check i).popped.length = (check i).verdicts.length ∧ "invalid" ∉ (check i).verdicts := by
  obtain ⟨tr,seats,count,cert⟩ := submit_refines ⟨i.board,i.pending⟩ i.events
  exact ⟨by simpa [check,lives] using seats,count,cert,by simp [check],no_invalid tr⟩

theorem check_rollback (i : Input) (bad : (check i).accepted = false) :
    check i = ⟨false,lives i.board,i.board.zones,i.pending,[],[],[]⟩ := by
  have same := rejected ⟨i.board,i.pending⟩ i.events bad
  unfold check at *
  simp only at bad
  simp [bad,same,moves]

-- The same child wins both races. In the second transaction a required
-- parent is missing its material, so neither the win nor the life change
-- becomes observable outside this submission.
private def race (required : Bool) : Input :=
  ⟨⟨#[.alive,.dying],#[2]⟩,[⟨⟨.claim,1,0⟩,required⟩],
   [.push [⟨⟨.claim,0,0⟩,false⟩],.pop,.life 0 .dead,.pop]⟩

example : (check (race false)).verdicts = ["commit","expired"] ∧
    (check (race false)).zones = #[3] ∧ (check (race false)).life = #["dead","dying"] := by decide

example : (check (race true)).accepted = false ∧ (check (race true)).zones = #[2] ∧
    (check (race true)).life = #["alive","dying"] ∧ (check (race true)).moves = [] := by decide

end OpenSha.EffectSettlement
