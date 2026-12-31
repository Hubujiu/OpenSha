import OpenSha.Challenge
import OpenSha.Physical
import OpenSha.Routing

namespace OpenSha.Stock

structure Program where
  id : Nat
  version : String
  key : String
  kind : String
  groups : List Nat
  rate : Nat
  times : Nat
  cues : List String
  deriving Repr, DecidableEq

def closed (a : Program) :=
  2500001 ≤ a.id && a.id ≤ 2599999 && !a.key.isEmpty && !a.version.isEmpty &&
  decide a.cues.Nodup && !a.cues.contains "" && a.groups.all (fun n => [0,1,3].contains n) &&
  if a.kind == "exchange" then a.groups.length == 1 && 1 ≤ a.rate && a.rate ≤ 9 &&
    a.times == 1 && a.cues.length == 1
  else a.kind == "gather" && a.groups.length == 3 && decide a.groups.Nodup &&
    a.rate == 0 && 1 ≤ a.times && a.times ≤ 2 && a.cues.length == 2

def group (f : Nat) := if f == 2 then 1 else f
def family (id : Nat) := group (Deck.card id).family
def candidates (pile : List Nat) (kind : Nat) := pile.filter (fun id => family id == kind)
def other (a : Program) (f : Nat) := a.groups.filter (· != group f)
def mark (a : Program) := a.key ++ "/second"
def limitMark (a : Program) := "pileLimit/" ++ toString a.id

theorem no_paid_group (a : Program) (f : Nat) : group f ∉ other a f := by simp [other]
theorem delayed_trick (a : Program) : other a 2 = other a 1 := rfl
theorem single_group (a : Program) (f : Nat) (unique : a.groups.Nodup) :
    (other a f).Nodup := unique.filter _

def enough (spent : Bool) (owned supply : Nat) : Bool :=
  !spent && 0 < owned && owned ≤ supply
theorem limited (owned supply : Nat) : enough true owned supply = false := by simp [enough]
theorem exact_supply {n m : Nat} (h : m < n) : enough false n m = false := by simp [enough,h]
theorem not_empty {b : Bool} {n m : Nat} (h : enough b n m) : 0 < n := by
  simp [enough] at h
  exact h.1.2

def extra (rate : Nat) (names : List String) := rate * names.eraseDups.length
theorem shared_name (rate : Nat) (name : String) : extra rate [name,name] = rate := by
  simp [extra,List.eraseDups,List.eraseDups.loop]

def owed (a : Program) (again : Bool) (got : List Nat) : List Nat :=
  if a.times == 2 && !again then got else []
def keep (xs paid : List Nat) := xs.filter (fun i => !paid.contains i)
theorem extra_once (a : Program) (xs : List Nat) : owed a true xs = [] := by simp [owed]
theorem all_required {i : Nat} {xs paid : List Nat} (h : i ∈ xs) (missing : i ∉ paid) :
    i ∈ keep xs paid := by simp [keep,h,missing]
theorem complete (xs : List Nat) : keep xs xs = [] := by
  apply List.eq_nil_iff_forall_not_mem.mpr
  intro i
  simp [keep]
theorem consumed (xs paid : List Nat) (id : Nat) (h : id ∈ paid) : id ∉ keep xs paid := by
  simp [keep,h]

def sample (pile : List Nat) (rng kind : Nat) := Challenge.sample (candidates pile kind) rng
theorem from_pile {pile : List Nat} {rng k id next : Nat}
    (h : sample pile rng k = some (id,next)) : id ∈ pile ∧ family id = k := by
  have member := Challenge.sample_owned h
  simpa [candidates] using member

def lift (id : Nat) : Routing.Move := ⟨id,0,2,false⟩
def restore (id : Nat) : Routing.Move := ⟨id,2,0,false⟩
def above (pile : List Nat) (id : Nat) := pile.drop (pile.idxOf id + 1)
def extract (owner : Nat) (pile : List Nat) (id : Nat) : List Routing.Move :=
  let skip := above pile id
  skip.reverse.map lift ++ [lift id] ++ skip.map restore ++ [⟨id,2,3+4*owner,false⟩]

theorem delivered (o : Nat) (pile : List Nat) (id : Nat) :
    (extract o pile id).getLast? = some ⟨id,2,3+4*o,false⟩ := by unfold extract; exact List.getLast?_concat
theorem reversed_skips (pile : List Nat) (id : Nat) :
    ((above pile id).reverse.map lift).reverse.map Routing.Move.id =
      ((above pile id).map restore).map Routing.Move.id := by
  simp [lift,restore,Function.comp_def,← List.map_reverse]

structure Search where
  pile : List Nat
  rng : Nat
  got : List Nat := []
  moves : List Routing.Move := []
  deriving Repr, DecidableEq

def step (owner : Nat) (q : Search) (k : Nat) : Search :=
  match sample q.pile q.rng k with
  | none => q
  | some (id,next) =>
    ⟨q.pile.erase id, next, q.got ++ [id], q.moves ++ extract owner q.pile id⟩

theorem unchanged_on_miss (owner k : Nat) (q : Search) (empty : candidates q.pile k = []) :
    step owner q k = q := by simp [step,sample,empty,Challenge.empty_pool]

theorem removed_once {owner k id next : Nat} {q : Search}
    (hit : sample q.pile q.rng k = some (id,next)) :
    (step owner q k).pile = q.pile.erase id ∧
    (step owner q k).pile.length + 1 = q.pile.length ∧
    (step owner q k).got = q.got ++ [id] := by
  have mem := (from_pile hit).1
  have pos := List.length_pos_of_mem mem
  simp only [step,hit,List.length_erase_of_mem mem]
  exact ⟨trivial,by omega,trivial⟩

theorem stable (owner k : Nat) (q : Search) : (step owner q k).pile.Sublist q.pile := by
  unfold step
  split
  · exact List.Sublist.refl _
  · exact List.erase_sublist

def run (owner : Nat) (q : Search) (groups : List Nat) := groups.foldl (step owner) q
theorem order_preserved (owner : Nat) (q : Search) (groups : List Nat) :
    (run owner q groups).pile.Sublist q.pile := by
  induction groups generalizing q with
  | nil => exact List.Sublist.refl _
  | cons k ks ih => exact (ih (step owner q k)).trans (stable owner k q)

end OpenSha.Stock
