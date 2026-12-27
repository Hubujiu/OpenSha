import OpenSha.Progress
import OpenSha.Deck

namespace OpenSha.Kernel

def opening (s : Frame) : Bool :=
  s.check && (s.revision == 0) && (s.prompt == 1) && (s.actor == s.first) &&
  (s.depth == 0) && (s.draw == List.range Deck.size) && (s.phase == 0) &&
  (s.turn == 0) && (s.result == 0) && (s.usage == Usage.fresh) && s.modes.isEmpty && (s.bonuses == 0) && s.transfers.isEmpty

/-- This is the function invoked by the independent native transcript reader. -/
def validate (s : Frame) (es : List Entry) : Option Frame :=
  if opening s then
    match replay s es with
    | some t => if t.result = 0 then none else some t
    | none => none
  else none

theorem opening_iff (s : Frame) : opening s = true ↔
    s.Safe ∧ s.revision = 0 ∧ s.prompt = 1 ∧ s.actor = s.first ∧ s.depth = 0 ∧
    s.draw = List.range 162 ∧ s.phase = 0 ∧ s.turn = 0 ∧ s.result = 0 ∧
    s.usage = Usage.fresh ∧ s.modes = [] ∧ s.bonuses = 0 ∧ s.transfers = [] := by
  simp only [opening, Frame.check_iff, Deck.pack_size, List.isEmpty_iff, Bool.and_eq_true, beq_iff_eq, and_assoc]

theorem validate_iff (s : Frame) (es : List Entry) (t : Frame) :
    validate s es = some t ↔ opening s = true ∧ replay s es = some t ∧ t.result ≠ 0 := by
  unfold validate
  cases h : opening s <;> cases hr : replay s es <;> simp
  rename_i last
  by_cases done : last.result = 0
  · simp [done]; intro ht; subst t; exact done
  · simp [done]; intro ht; subst t; exact done

theorem validated_match {s t : Frame} {es : List Entry} (ok : validate s es = some t) :
    t.Safe ∧ t.result ≠ 0 ∧ t.revision = es.length ∧ s.roles = t.roles ∧
    (∀ i < Deck.size, t.cards.count i = 1) ∧
    (∀ xs ys : List Entry, es = xs ++ ys →
      ∃ mid, replay s xs = some mid ∧ mid.Safe ∧ replay mid ys = some t) := by
  obtain ⟨init,replayed,ended⟩ := (validate_iff s es t).mp ok
  have start := (opening_iff s).mp init
  have h := replay_safe start.1 replayed
  refine ⟨h.safe,ended,by rw [h.revision,start.2.1,Nat.zero_add],h.roles,?_,?_⟩
  · rw [Deck.pack_size]; exact Cards.exactly_once h.safe.deck
  · intro xs ys he
    exact prefix_safe start.1 (he ▸ replayed)

-- Non-vacuity: exhibit real waiting positions in each supported layout.
def waiting (r : Nat) : Person :=
  ⟨r,4,4,0,[],[],[],[],[],false,Status.cleared,false,false,0,[],"",[],[],[],false⟩
def fresh (roles : List Nat) : Frame :=
  ⟨0,0,0,0,0,0,1,0,3,0,roles.map waiting,List.range 162,[],[],[],Usage.fresh,[],0,
    (List.range roles.length).map (fun i => (Roster.names.drop (i*3)).take 3),0,0,[],false,0,0,[],[],[],[],0,0,false,[],[],[],false,[],[],[],[],0,0,false,"",0,{}⟩
def modes := [[0,1,3,2],[0,1,3,2,2],[0,1,3,2,2,2],[0,1,3,1,2,2,2],
  [0,1,3,1,2,2,2,2],[0,1,3,1,3,2,2,2]]

theorem fresh_cards (rs : List Nat) : (fresh rs).cards = List.range 162 := by
  have f : (List.range 162).filter (fun i => decide (i < 162)) = List.range 162 :=
    List.filter_eq_self.mpr (fun _ hi => decide_eq_true (List.mem_range.mp hi))
  simp [fresh, Frame.cards, Frame.physical, Function.comp_def, waiting, Person.owned, Person.privateCards,f]

set_option maxRecDepth 4096 in
set_option maxHeartbeats 1200000 in
theorem openings_exist : ∀ rs ∈ modes, opening (fresh rs) = true := by
  have drafts : modes.all (fun rs => (fresh rs).validDraft) = true := by decide
  have facts : modes.all (fun rs =>
    let s := fresh rs
    s.validRoles && s.validResult && s.validBoundary && s.people.all (·.check s.result s.receipts) && s.windowsOK) = true := by decide
  intro rs hr
  have h := List.all_eq_true.mp facts rs hr
  simp only [Bool.and_eq_true] at h
  have check : (fresh rs).check = true := by
    rw [Frame.check, fresh_cards]
    have deck : Cards.check 162 (List.range 162) = true :=
      (Cards.check_iff _ _).mpr (.refl _)
    have total : Cards.check 164 (fresh rs).inventory = true := by
      have eq : (fresh rs).inventory = List.range 164 := by
        have raw : (fresh rs).physical = List.range 162 := by simp [fresh,Frame.physical,Function.comp_def,waiting,Person.owned,Person.privateCards]
        rw [Frame.inventory,raw,show (fresh rs).reserve = [162,163] by rfl]
        <;> decide
      rw [eq]; exact (Cards.check_iff _ _).mpr (.refl _)
    have draft := List.all_eq_true.mp drafts rs hr
    have context : (fresh rs).contextOK := by simp [Frame.contextOK,fresh,Usage.fresh]
    have demand : (fresh rs).validDemand = true := rfl
    simp only [context,decide_true,demand,draft, Bool.and_true, total, deck, h.1.1.1.1, h.1.1.1.2, h.1.1.2, h.1.2, h.2, Bool.true_and]
    simp [fresh,Frame.Registered,Ruleset.approved]
  exact (opening_iff _).mpr ⟨(Frame.check_iff _).mp check,rfl,rfl,rfl,rfl,rfl,rfl,rfl,rfl,rfl,rfl,rfl,rfl⟩

end OpenSha.Kernel
