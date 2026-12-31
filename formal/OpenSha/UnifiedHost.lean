import OpenSha.Unified
import OpenSha.UnifiedLowering
import OpenSha.Ruleset.Canonical

/-!
Interpret the *resolved* plan, with no access to any authored operation,
selector or continuation. Compare both effects and the ordered callbacks to
the concrete Arena interpreter. Arena is a local resource machine. Identity
game rescue, reshuffles and equipment are checked by the full replay kernel.
-/
namespace OpenSha.UnifiedHost
open Ruleset Ruleset.Arena UnifiedLowering

abbrev Result := Board × List Signal

def live (s : Board) (i : Nat) (f : Pawn → Result) : Result :=
  match s.people[i]? with
  | none => (s,[])
  | some p => if s.stopped || p.cap == 0 then (s,[]) else f p

def primitive (b : Library) (s : Board) : Native → Result
  | .logSkill .. => (s,[])
  | .draw i n => live s i fun _ => ({s with slots := take i n s.slots},[])
  | .heal i n => live s i fun p => ({s with people := s.people.set i (change p 2 n)},[])
  | .loseHp i n => live s i fun p =>
    let notices := if 0 < p.hp ∧ p.hp ≤ n then [Signal.mk "濒死" i none "" "" 0 none] else []
    ({s with people := s.people.set i (change p 1 n)},notices)
  | .loseMaxHp i n => live s i fun p => ({s with people := s.people.set i (change p 3 n)},[])
  | .damage src i n _ => live s i fun p =>
    let query := Signal.mk "@damage" src (some i) "" "" n none
    let amount := (Modifiers.query b (pool b s.people.length) s.view query ⟨0,255⟩ n).toNat
    let hit := Signal.mk "扣减体力后" i (some src) "" "" amount none
    let dying := Signal.mk "濒死" i none "" "" 0 none
    let notices := if 0 < p.hp ∧ 0 < amount then
      [hit] ++ (if p.hp ≤ amount then [dying] else []) ++ [{hit with point := "伤害后"}]
      else []
    (if 0 < p.hp then {s with people := s.people.set i (change p 0 amount)} else s,notices)
  | .extraTurn i => live s i fun _ =>
    (if s.extra then s else {s with extras := i :: s.extras},[])
  | .gain i id => live s i fun _ =>
    (if s.slots[id]? = some Place.judgement then {s with slots := s.slots.set id (.hand i)} else s,[])

def effects (b : Library) (s : Board) : List Native → Result
  | [] => (s,[])
  | x :: xs =>
    let (t,a) := primitive b s x
    let (u,c) := effects b t xs
    (u,a++c)

def interpret (b : Library) (s : Board) : Plan → Result
  | .signal e => (s,[e])
  | .mark k => live s k.owner fun _ =>
    (if s.marks.contains k then s else {s with marks := k :: s.marks},[])
  | .effects xs => effects b s xs

theorem alive_lookup (s : Board) (i : Nat) :
    s.view.atSeat (some i) PublicSeat.alive =
      ((s.people[i]?).map fun p => decide (0 < p.cap)).getD false := by
  simp [Board.view, View.atSeat,List.getElem?_zipIdx,Function.comp_def]

theorem processing_lookup (s : Board) (id : Nat) :
    id ∈ s.view.processing ↔ s.slots[id]? = some Place.judgement := by
  simp only [Board.view,List.mem_filterMap]
  constructor
  · rintro ⟨⟨p,i⟩,h,eq⟩
    split at eq <;> simp_all
    exact List.mem_zipIdx_iff_getElem?.mp h
  · intro h
    exact ⟨(.judgement,id),List.mem_zipIdx_iff_getElem?.mpr h,by simp⟩

theorem single (b : Library) (s : Board) (x : Native) :
    interpret b s (.effects [x]) = primitive b s x := by
  simp [interpret,effects]

theorem compatible (b : Library) (s : Board) (e : Signal) (k : Key) (title : String)
    (op : Operation) :
    interpret b s (lower s.view e k title op) = (Arena.host b).perform s e k op := by
  cases op with
  | signal => rfl
  | announce =>
    simp only [lower,single,primitive,Host.perform,Arena.host,execute,recipient,Who.resolve]
    cases s.people[k.owner]? <;> simp [adjusted,assign,reactions]
  | mark => rfl
  | draw w n | heal w n | loseHp w n | loseMaxHp w n | damage w n el | extraTurn w | takeJudgement w =>
    simp only [lower,subject,Option.some_bind,Host.perform,Arena.host,execute,recipient]
    cases w.resolve s.view e k with
    | none => rfl
    | some i =>
      simp only [alive_lookup]
      cases h : s.people[i]? with
      | none => rfl
      | some p =>
        by_cases dead : p.cap = 0
        · simp [dead,interpret,effects]
        have pos : 0 < p.cap := Nat.pos_of_ne_zero dead
        simp only [Option.map_some,Option.getD_some,pos,decide_true,Bool.not_true,Bool.false_eq_true,
          if_false,single,primitive,live,h,adjusted,assign,reactions]
        all_goals try rfl
        all_goals try (cases extra : s.extra <;>
          simp [show s.view.extra = s.extra from rfl,extra,interpret,effects,primitive,live,h,dead] <;> done)
        all_goals
          cases card : e.card with
          | none => simp [dead,interpret,effects,giveJudgement,card]
          | some id =>
            by_cases valid : e.point = "判定牌生效后" ∧ s.slots[id]? = some Place.judgement
            · simp [processing_lookup,valid.2,interpret,effects,primitive,live,h,dead,giveJudgement,card,valid.1]
            · simp [processing_lookup,valid,dead,interpret,effects,giveJudgement,card]

def host (b : Library) (title : Nat → String) : Host Board :=
  ⟨Board.view,fun s e k op => interpret b s (lower s.view e k (title k.id) op)⟩

theorem perform (b : Library) (title : Nat → String) (s : Board) (e : Signal) (k : Key) (op : Operation) :
    (host b title).perform s e k op = (Arena.host b).perform s e k op := by
  have h := compatible b s e k (title k.id) op
  cases op <;> first | rfl | exact h

theorem same_view (b : Library) (title : Nat → String) :
    (host b title).view = (Arena.host b).view := rfl

theorem eval_compatible (b : Library) (title : Nat → String) (e : Signal) (k : Key)
    (child : Signal → Board → Process Board) (program : Program) (s : Board) :
    eval (host b title) child e k program s = eval (Arena.host b) child e k program s := by
  induction program generalizing s <;> simp only [eval,same_view,perform, *]
  case seq first rest left right => rw [funext right]

theorem dispatch_compatible (b : Library) (title : Nat → String) (available : List Key)
    (e : Signal) (s : Board) :
    dispatch (host b title) b available e s = dispatch (Arena.host b) b available e s := by
  conv => lhs; rw [dispatch]
  conv => rhs; rw [dispatch]
  congr 1
  funext u
  apply congrArg (fun p : Process Board => p.bind (fun t => .tick t (.closed e) fun _ => .done t))
  apply serial_eq rfl
  intro k m _
  have nested : dispatch (host b title) b (available.erase k) =
      dispatch (Arena.host b) b (available.erase k) :=
    funext fun event => funext fun board =>
      dispatch_compatible b title (available.erase k) event board
  funext board
  simp only [handler,nested,same_view,eval_compatible]
termination_by available.length
decreasing_by exact smaller_pool m

theorem all_windows (b : Library) (title : Nat → String) (e : Signal) (s : Board) :
    start (host b title) b e s = start (Arena.host b) b e s :=
  dispatch_compatible b title _ _ _

theorem primitives_safe (b : Library) (title : Nat → String) (n m : Nat) :
    (host b title).Preserves (Safe n m) := by
  intro s safe e k op
  change Safe n m (interpret b s (lower s.view e k (title k.id) op)).1
  rw [compatible]
  have ok := Arena.primitives_safe b n m s safe e k op
  cases op <;> first | exact safe | exact ok

theorem program_safe (b : Library) (title : Nat → String) (e : Signal)
    {n m : Nat} (s : Board) (safe : Safe n m s) :
    (start (host b title) b e s).Throughout (Safe n m) :=
  Unified.compiled_program_preserves (primitives_safe b title n m) b e s safe

theorem replies_safe (b : Library) (title : Nat → String) (e : Signal)
    {n m : Nat} (s : Board) (safe : Safe n m s) (inputs : List Input) :
    let process := start (host b title) b e s
    let result := inputs.foldl Cursor.commit (⟨0,process⟩ : Cursor Board)
    Safe n m result.work.state ∧ result.serial + result.work.height ≤ process.height :=
  Unified.all_replies_preserve (primitives_safe b title n m) b e s safe inputs

end OpenSha.UnifiedHost
