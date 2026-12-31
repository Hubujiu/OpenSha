import OpenSha.AtomicCommands
import OpenSha.Challenge

/- Selected hand and equipment payments, public board picks, and private
   sampling. The input ledger and hand order precede every side effect.
   Rule and skill permission checks remain separate from physical access. -/
namespace OpenSha.AtomicTransfers

open AtomicCommands

inductive Status where
  | invalid | expired | blocked | commit
  deriving Repr, DecidableEq, Lean.ToJson

structure Receipt where
  verdict : Status
  moves : List Routing.Move
  rng : Nat
  published : Option Nat
  deriving Repr, DecidableEq, Lean.ToJson

def reject (status : Status) (rng : Nat) : Receipt := ⟨status, [], rng, none⟩

def gear (seat : Nat) := 4 + 4 * seat
def delay (seat : Nat) := 5 + 4 * seat
def source (b : Board) (card : Nat) := b.zones[card]?.getD 0
def giftMove (b : Board) (recipient id : Nat) : Routing.Move :=
  ⟨id, source b id, hand recipient, false⟩

def Price (b : Board) (actor : Nat) (cards : List Nat) : Prop :=
  ∀ id ∈ cards, source b id = hand actor ∨ source b id = gear actor

instance (b : Board) (actor : Nat) (cards : List Nat) : Decidable (Price b actor cards) := by
  unfold Price
  infer_instance

def gift (b : Board) (actor target rng : Nat) (cards : List Nat) : Receipt :=
  if ¬(actor < b.life.size ∧ target < b.life.size ∧ actor ≠ target ∧ cards ≠ [] ∧ cards.Nodup ∧
      ∀ c ∈ cards, c < b.zones.size) then reject .invalid rng
  else if b.life[actor]? = some .dead ∨ b.life[target]? = some .dead then reject .expired rng
  else if Price b actor cards then ⟨.commit, cards.map (giftMove b target), rng, none⟩
  else reject .invalid rng

theorem gift_preflight (b : Board) (actor target rng : Nat) (cards : List Nat) :
    (gift b actor target rng cards).verdict = .commit ↔
    (actor < b.life.size ∧ target < b.life.size ∧ actor ≠ target ∧ cards ≠ [] ∧ cards.Nodup ∧
      ∀ c ∈ cards, c < b.zones.size) ∧
    ¬(b.life[actor]? = some .dead ∨ b.life[target]? = some .dead) ∧ Price b actor cards := by
  unfold gift
  split
  · rename_i bad; simp [reject,bad]
  · rename_i good
    have valid := Classical.not_not.mp good
    split
    · rename_i dead; simp [reject,dead]
    · rename_i live
      split <;> simp_all [reject]

theorem gift_all_or_none (b : Board) (actor target rng : Nat) (cards : List Nat) :
    (gift b actor target rng cards).moves =
      if (gift b actor target rng cards).verdict = .commit then cards.map (giftMove b target) else [] := by
  unfold gift
  split
  · rfl
  split
  · rfl
  split <;> rfl

theorem gift_order (b : Board) (actor target rng : Nat) (cards : List Nat)
    (ok : (gift b actor target rng cards).verdict = .commit) :
    (gift b actor target rng cards).moves.map Routing.Move.id = cards := by
  rw [gift_all_or_none, if_pos ok]
  simp [List.map_map, Function.comp_def, giftMove]

/-- A list of independently funded moves can run in its original order
    if every physical card is charged at most once. -/
theorem funded {n : Nat} (zones : Array Nat) (moves : List Routing.Move)
    (unique : (moves.map Routing.Move.id).Nodup)
    (each : ∀ m ∈ moves, Routing.Legal n zones m) :
    ∃ after, Routing.Transfers n zones moves after := by
  induction moves generalizing zones with
  | nil => exact ⟨zones, .nil _⟩
  | cons m rest ih =>
    have one := each m (by simp)
    simp only [List.map_cons, List.nodup_cons] at unique
    have more : ∀ t ∈ rest, Routing.Legal n (zones.setIfInBounds m.id m.dst) t := by
      intro t mem
      have before := each t (by simp [mem])
      have ne : t.id ≠ m.id := fun eq => unique.1 (List.mem_map.mpr ⟨t,mem,eq⟩)
      exact ⟨((Routing.first_move one).2 t.id ne).trans before.1,before.2⟩
    obtain ⟨after, done⟩ := ih _ unique.2 more
    exact ⟨after, .cons one done⟩

private theorem hand_kind {seat : Nat} (h : seat < 10) : Routing.kind (hand seat) = 3 := by
  have low : 3 ≤ hand seat := by unfold hand; omega
  have high : hand seat < 43 := by unfold hand; omega
  simp [Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  unfold hand
  omega

private theorem gear_kind {seat : Nat} (h : seat < 10) : Routing.kind (gear seat) = 4 := by
  have low : 3 ≤ gear seat := by unfold gear; omega
  have high : gear seat < 43 := by unfold gear; omega
  simp [Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  unfold gear
  omega

private theorem delay_kind {seat : Nat} (h : seat < 10) : Routing.kind (delay seat) = 5 := by
  have low : 3 ≤ delay seat := by unfold delay; omega
  have high : delay seat < 43 := by unfold delay; omega
  simp [Routing.kind, Nat.not_lt.mpr low, Nat.not_le.mpr high]
  unfold delay
  omega

theorem gift_refines (b : Board) (actor target rng : Nat) (cards : List Nat)
    (small : b.life.size ≤ 10) :
    ∃ after, Routing.run b.life.size b.zones (gift b actor target rng cards).moves = some after := by
  rw [gift_all_or_none]
  split
  · rename_i ok
    obtain ⟨⟨a,t,ne,_,unique,valid⟩,_,price⟩ := (gift_preflight ..).mp ok
    have enough : ∀ m ∈ cards.map (giftMove b target), Routing.Legal b.life.size b.zones m := by
      intro m mem
      obtain ⟨card,member,rfl⟩ := List.mem_map.mp mem
      have fundedCard := price card member
      have live := valid card member
      refine ⟨by simp [giftMove, source, live], ?_, Or.inl ⟨?_, ?_, Or.inl ?_⟩⟩
      · simp only [giftMove]; unfold hand gear at *; omega
      · simp only [giftMove]; unfold hand gear at *; omega
      · simp only [giftMove, hand]; omega
      · have ha : actor < 10 := by omega
        have ht : target < 10 := by omega
        rcases fundedCard with h|h <;>
          simp [giftMove, h, Routing.Path, hand_kind ha, hand_kind ht, gear_kind ha]
    have ids : ((cards.map (giftMove b target)).map Routing.Move.id).Nodup := by
      simpa [List.map_map, Function.comp_def, giftMove] using unique
    obtain ⟨after,cert⟩ := funded _ _ ids enough
    exact ⟨after, Routing.run_iff.mpr cert⟩
  · exact ⟨_, rfl⟩

/-- A blind request contains no physical id. Explicit choices are limited
    to the target's public equipment and delayed tricks. -/
structure Pick where
  actor : Nat
  target : Nat
  card : Option Nat
  obtain : Bool
  allowed : Bool
  pool : List Nat
  rng : Nat
  deriving Repr, Lean.FromJson

def select (p : Pick) : Option (Nat × Nat) :=
  match p.card with
  | some card => some (card,p.rng)
  | none => Challenge.sample p.pool p.rng

def Visible (p : Pick) (src : Nat) : Prop :=
  if p.card.isSome then src = gear p.target ∨ src = delay p.target else src = hand p.target

instance (p : Pick) (src : Nat) : Decidable (Visible p src) := by unfold Visible; infer_instance

def recipient (b : Board) (p : Pick) : Nat :=
  if p.obtain ∧ b.life[p.actor]? ≠ some .dead then hand p.actor else 1

def take (b : Board) (p : Pick) : Receipt :=
  if ¬(p.actor < b.life.size ∧ p.target < b.life.size ∧
      ¬(p.obtain ∧ p.actor = p.target ∧ p.card = none) ∧
      ∀ c ∈ p.card, c < b.zones.size) then reject .invalid p.rng
  else if b.life[p.target]? = some .dead then reject .expired p.rng
  else match select p with
    | none => reject .expired p.rng
    | some (id,next) =>
      if ¬Visible p (source b id) then reject .expired p.rng
      else if !p.allowed then reject .blocked p.rng
      else ⟨.commit,[⟨id,source b id,recipient b p,false⟩],next,
        if p.obtain then p.card else some id⟩

theorem denied_stable (b : Board) (p : Pick) (denied : (take b p).verdict ≠ .commit) :
    (take b p).moves = [] ∧ (take b p).rng = p.rng ∧ (take b p).published = none := by
  unfold take at *
  split
  · exact ⟨rfl,rfl,rfl⟩
  rename_i shape
  split
  · exact ⟨rfl,rfl,rfl⟩
  rename_i live
  split
  · exact ⟨rfl,rfl,rfl⟩
  rename_i _ id next chosen
  split
  · exact ⟨rfl,rfl,rfl⟩
  rename_i visible
  split
  · exact ⟨rfl,rfl,rfl⟩
  rename_i allowed
  apply False.elim
  apply denied
  simp only [if_neg shape,if_neg live,chosen,if_neg visible,if_neg allowed]

theorem private_opaque (b : Board) (p : Pick) (blind : p.card = none) (obtain : p.obtain = true) :
    (take b p).published = none := by
  unfold take
  repeat' first | split | rfl | simp [blind,obtain]

theorem selected_exact (b : Board) (p : Pick) (ok : (take b p).verdict = .commit) :
    ∃ id next, select p = some (id,next) ∧ Visible p (source b id) ∧
      (take b p).moves = [⟨id,source b id,recipient b p,false⟩] ∧ (take b p).rng = next ∧
      (take b p).published = (if p.obtain then p.card else some id) := by
  unfold take at *
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  rename_i id next chosen
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  rename_i shape live _ visible allowed
  refine ⟨id,next,chosen,Classical.not_not.mp visible,?_⟩
  simp only [if_neg shape,if_neg live,chosen,if_neg visible,if_neg allowed,and_self]

theorem private_owned (b : Board) (p : Pick) (ok : (take b p).verdict = .commit)
    (blind : p.card = none) :
    ∃ id ∈ p.pool, (take b p).moves = [⟨id,hand p.target,recipient b p,false⟩] := by
  obtain ⟨id,next,chosen,vis,moves,_⟩ := selected_exact b p ok
  simp [Visible,blind] at vis
  rw [vis] at moves
  exact ⟨id,Challenge.sample_owned (by simpa [select,blind] using chosen),moves⟩

theorem public_deterministic (b : Board) (p : Pick) (card : Nat) (public : p.card = some card)
    (ok : (take b p).verdict = .commit) :
    (take b p).moves = [⟨card,source b card,recipient b p,false⟩] ∧ (take b p).rng = p.rng ∧
      (take b p).published = some card := by
  obtain ⟨id,next,chosen,_,moves,rng,shown⟩ := selected_exact b p ok
  simp [select,public] at chosen
  obtain ⟨rfl,rfl⟩ := chosen
  exact ⟨moves,rng,by simpa [public] using shown⟩

theorem take_authority (b : Board) (p : Pick) (ok : (take b p).verdict = .commit) :
    p.actor < b.life.size ∧ p.target < b.life.size ∧
    ¬(p.obtain ∧ p.actor = p.target ∧ p.card = none) ∧
    b.life[p.target]? ≠ some .dead ∧ p.allowed = true := by
  unfold take at ok
  split at ok <;> try contradiction
  rename_i shape
  split at ok <;> try contradiction
  rename_i live
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  split at ok <;> try contradiction
  rename_i allowed
  obtain ⟨a,t,ne,_⟩ := Classical.not_not.mp shape
  exact ⟨a,t,ne,live,by simpa using allowed⟩

theorem take_refines (b : Board) (p : Pick) (small : b.life.size ≤ 10) :
    ∃ after, Routing.run b.life.size b.zones (take b p).moves = some after := by
  by_cases ok : (take b p).verdict = .commit
  · obtain ⟨a,t,ne,_,_⟩ := take_authority b p ok
    obtain ⟨id,next,_,vis,moves,_⟩ := selected_exact b p ok
    have src : (source b id = hand p.target ∧ p.card = none) ∨
        source b id = gear p.target ∨ source b id = delay p.target := by
      cases e : p.card with
      | none => exact Or.inl ⟨by simpa [Visible,e] using vis,rfl⟩
      | some c => exact Or.inr (by simpa [Visible,e] using vis)
    have fundedCard : b.zones[id]? = some (source b id) := by
      cases h : b.zones[id]? with
      | none => simp [source,h,gear,delay,hand] at src; omega
      | some c => simp [source,h]
    have legal : Routing.Legal b.life.size b.zones ⟨id,source b id,recipient b p,false⟩ := by
      refine ⟨fundedCard,?_,Or.inl ⟨?_,?_,Or.inl ?_⟩⟩
      · simp only [recipient]
        split
        · rename_i alive
          have diff : p.card = none → p.actor ≠ p.target := fun blind eq => ne ⟨alive.1,eq,blind⟩
          rcases src with ⟨h,m⟩ | h | h
          · have other := diff m
            unfold hand at *; omega
          · unfold hand gear at *; omega
          · unfold hand delay at *; omega
        · unfold hand gear delay at *; omega
      · simp only; unfold hand gear delay at *; omega
      · simp only [recipient]; split <;> unfold hand at * <;> omega
      · have ha : p.actor < 10 := by omega
        have ht : p.target < 10 := by omega
        have one : Routing.kind 1 = 1 := rfl
        simp only [recipient]
        split <;> rcases src with ⟨h,_⟩|h|h <;>
          simp [h,Routing.Path,one,hand_kind ha,hand_kind ht,gear_kind ht,delay_kind ht]
    rw [moves]
    exact ⟨_,Routing.run_iff.mpr (.cons legal (.nil _))⟩
  · rw [(denied_stable b p ok).1]
    exact ⟨_,rfl⟩

end OpenSha.AtomicTransfers
