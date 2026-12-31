import OpenSha.Training
import OpenSha.Traits
import OpenSha.Health

/-! Temporary borrowed abilities are distinct from irreversible
awakening rights and the lord's office. A suspended gain cannot be paid
twice, even across separate selection commands. -/
namespace OpenSha.Masks

structure Book where
  owner : Nat
  cards : List Nat
  owed : Nat
  window : Option String
  name : String
  skill : String
  gender : String
  faction : String
  deriving Lean.FromJson

def pool := Roster.roster ++ Traits.trials
def reserved := Training.reserved

def matchesHero (b : Book) (h : Roster.Hero) :=
  b.name == h.name && b.gender == h.gender && b.faction == h.faction &&
  h.skills.contains b.skill && !reserved.contains b.skill

def vacant (names : List String) (i : Nat) :=
  pool[i]?.any fun h => !names.contains h.name

def declared (b : Book) := b.cards.any fun i => pool[i]?.any (matchesHero b)

def permitted (names : List String) (speaker : Nat) (off : Bool) (b : Book) :=
  names[b.owner]?.any (fun name => Training.printed name "化身") && decide b.cards.Nodup && b.cards.all (vacant names) &&
  (b.window.isNone || (speaker == b.owner && b.window.any ["开局","回合开始","回合结束"].contains)) &&
  if off || b.window == some "开局" then
    b.name.isEmpty && b.skill.isEmpty && b.gender == "男" && b.faction == "群"
  else declared b

def initial (b : Book) := b.window == some "开局" && b.cards.length == 2 && b.owed == 0

def damage (changes : List Health.Delta) :=
  changes.foldl (fun amount d => if d.kind == 0 then amount + d.amount else amount) 0

def follows (a b : Book) (source : Nat) (off : Bool) (ds : List Health.Delta) :=
  a.owner == b.owner && a.cards.isPrefixOf b.cards &&
  b.cards.length + b.owed ≤ a.cards.length + a.owed + damage ds &&
  b.window != some "开局" &&
    (off || (a.name == b.name && a.skill == b.skill) || (a.window.isSome && source == a.owner))

theorem paid {a b : Book} {who : Nat} {off : Bool} {ds : List Health.Delta}
    (ok : follows a b who off ds) :
    a.owner = b.owner ∧ a.cards <+: b.cards ∧
      b.cards.length + b.owed ≤ a.cards.length + a.owed + damage ds := by
  simp only [follows,Bool.and_eq_true,beq_iff_eq,decide_eq_true_eq] at ok
  exact ⟨ok.1.1.1.1,by simpa using ok.1.1.1.2,ok.1.1.2⟩

theorem no_free_draw {a b : Book} {who : Nat} {off : Bool} {ds : List Health.Delta}
    (ok : follows a b who off ds) (empty : a.owed = 0) (safe : damage ds = 0) :
    a.cards = b.cards ∧ b.owed = 0 := by
  obtain ⟨_,sub,h⟩ := paid ok
  have := sub.length_le
  exact ⟨sub.eq_of_length (by omega),by omega⟩

theorem only_owner {a b : Book} {who : Nat} {ds : List Health.Delta}
    (ok : follows a b who false ds) (change : a.name ≠ b.name ∨ a.skill ≠ b.skill) :
    a.window.isSome = true ∧ who = a.owner := by
  have choice := ((Bool.and_eq_true _ _).mp ok).2
  simp only [Bool.false_or,Bool.or_eq_true,Bool.and_eq_true,beq_iff_eq] at choice
  exact choice.resolve_left (by rintro ⟨r,s⟩; simp [r,s] at change)

theorem ordinary {b : Book} (ok : declared b) :
    ∃ i ∈ b.cards, ∃ h, pool[i]? = some h ∧ b.name = h.name ∧ b.gender = h.gender ∧
      b.faction = h.faction ∧ b.skill ∈ h.skills ∧ b.skill ∉ reserved := by
  obtain ⟨i,mem,valid⟩ := List.any_eq_true.mp ok
  cases eq : pool[i]? with
  | none => simp [eq] at valid
  | some h =>
    exact ⟨i,mem,h,eq,by simpa [eq,matchesHero,and_assoc] using valid⟩

end OpenSha.Masks
