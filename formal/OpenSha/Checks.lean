import OpenSha.Identity

namespace OpenSha.Checks
open Expr

-- hp, cap, life, ownership count, active status, in a rescue, outcome, role,
-- storage count, treasure equipped.
def person : Test :=
  .lt (arg 7) 4 ⋏ (.eq (arg 8) 0 ⋎ .eq (arg 9) 1) ⋏ .le (arg 0) (arg 1) ⋏
  ((.eq (arg 2) 0 ⋏ .lt 0 (arg 0)) ⋎
   (.eq (arg 2) 1 ⋏ .le (arg 0) 0 ⋏ .lt 0 (arg 1) ⋏ (.eq (arg 5) 1 ⋎ .lt 0 (arg 6))) ⋎
   (.eq (arg 2) 2 ⋏ .le (arg 0) 0 ⋏ .eq (arg 3) 0 ⋏ .eq (arg 4) 0))

def PersonOK (hp cap life cards flags pending result role stored treasure : Int) : Prop :=
  role < 4 ∧ (stored = 0 ∨ treasure = 1) ∧ hp ≤ cap ∧
  ((life = 0 ∧ 0 < hp) ∨
   (life = 1 ∧ hp ≤ 0 ∧ 0 < cap ∧ (pending = 1 ∨ 0 < result)) ∨
   (life = 2 ∧ hp ≤ 0 ∧ cards = 0 ∧ flags = 0))

theorem person_iff (hp cap life cards flags pending result role stored treasure : Int) :
    person.code.eval [hp,cap,life,cards,flags,pending,result,role,stored,treasure] = 1 ↔
    PersonOK hp cap life cards flags pending result role stored treasure := by
  rw [Test.correct]; rfl

theorem dead_empty {h c l n f p r a s t : Int}
    (ok : PersonOK h c l n f p r a s t) (dead : l = 2) : n = 0 ∧ f = 0 := by
  unfold PersonOK at ok; omega
theorem dying_has_rescue {h c l n f p r a s t : Int}
    (ok : PersonOK h c l n f p r a s t) (dying : l = 1) (playing : r = 0) :
    h ≤ 0 ∧ 0 < c ∧ p = 1 := by
  unfold PersonOK at ok; omega

-- phase, turn owner, turn number, seats, prompt, actor, actor life,
-- choice/discard count, actor's hand size, actor hp, stack depth,
-- processing count, outcome.
def boundary : Test :=
  .lt (arg 0) 6 ⋏ .lt (arg 1) (arg 3) ⋏
  ((.lt 0 (arg 12) ⋏ .eq (arg 4) 0 ⋏ .eq (arg 10) 0 ⋏ .eq (arg 11) 0) ⋎
   (.eq (arg 12) 0 ⋏ .lt (arg 5) (arg 3) ⋏ .lt (arg 6) 2 ⋏
    ((.eq (arg 4) 1 ⋏ .eq (arg 2) 0 ⋏ .lt 0 (arg 7)) ⋎
     (.lt 0 (arg 2) ⋏ .lt 0 (arg 10) ⋏
      ((.eq (arg 4) 2 ⋏ .lt 0 (arg 7)) ⋎ .eq (arg 4) 5 ⋎
       (.eq (arg 1) (arg 5) ⋏ .eq (arg 6) 0 ⋏ .eq (arg 11) 0 ⋏
        ((.eq (arg 4) 3 ⋏ .eq (arg 0) 3) ⋎
         (.eq (arg 4) 4 ⋏ .eq (arg 0) 4 ⋏ .lt 0 (arg 7) ⋏
          .eq (arg 7) (arg 8 - hi 0 (arg 9))))))))))

def BoundaryOK (phase owner turn n prompt actor life count hand hp depth table result : Int) : Prop :=
  phase < 6 ∧ owner < n ∧
  ((0 < result ∧ prompt = 0 ∧ depth = 0 ∧ table = 0) ∨
   (result = 0 ∧ actor < n ∧ life < 2 ∧
    ((prompt = 1 ∧ turn = 0 ∧ 0 < count) ∨
     (0 < turn ∧ 0 < depth ∧
      ((prompt = 2 ∧ 0 < count) ∨ prompt = 5 ∨
       (owner = actor ∧ life = 0 ∧ table = 0 ∧
        ((prompt = 3 ∧ phase = 3) ∨
         (prompt = 4 ∧ phase = 4 ∧ 0 < count ∧ count = hand - max 0 hp))))))))

theorem boundary_iff (phase owner turn n prompt actor life count hand hp depth table result : Int) :
    boundary.code.eval [phase,owner,turn,n,prompt,actor,life,count,hand,hp,depth,table,result] = 1 ↔
    BoundaryOK phase owner turn n prompt actor life count hand hp depth table result := by
  rw [Test.correct]; rfl

theorem discard_forced {phase owner turn n prompt actor life count hand hp depth table result : Int}
    (h : BoundaryOK phase owner turn n prompt actor life count hand hp depth table result)
    (q : prompt = 4) :
    owner = actor ∧ phase = 4 ∧ 0 < count ∧ count = hand - max 0 hp ∧ 0 < hand := by
  unfold BoundaryOK at h; omega

-- result, revision, expected actor, prompt, options, submitted revision,
-- submitted actor, command tag, choice index.
-- Prompt tags: terminal 0, draft 1, pick 2, play 3, discard 4, reply 5.
-- Command tags: choose 0, activate 1, play 2, recast 3, end 4,
-- discard 5, respond 6, pass 7.
def command : Test :=
  .eq (arg 0) 0 ⋏ .eq (arg 1) (arg 5) ⋏ .eq (arg 2) (arg 6) ⋏
  (((.eq (arg 3) 1 ⋎ .eq (arg 3) 2) ⋏ .eq (arg 7) 0 ⋏ .lt (arg 8) (arg 4)) ⋎
   (.eq (arg 3) 3 ⋏ .le 1 (arg 7) ⋏ .le (arg 7) 4) ⋎
   (.eq (arg 3) 4 ⋏ .eq (arg 7) 5) ⋎
   (.eq (arg 3) 5 ⋏ (.eq (arg 7) 1 ⋎ .eq (arg 7) 6 ⋎ .eq (arg 7) 7)))

def CommandOK (result rev expected prompt count stamp actor kind index : Int) : Prop :=
  result = 0 ∧ rev = stamp ∧ expected = actor ∧
  (((prompt = 1 ∨ prompt = 2) ∧ kind = 0 ∧ index < count) ∨
   (prompt = 3 ∧ 1 ≤ kind ∧ kind ≤ 4) ∨
   (prompt = 4 ∧ kind = 5) ∨
   (prompt = 5 ∧ (kind = 1 ∨ kind = 6 ∨ kind = 7)))

theorem command_iff (result rev expected prompt count stamp actor kind index : Int) :
    command.code.eval [result,rev,expected,prompt,count,stamp,actor,kind,index] = 1 ↔
    CommandOK result rev expected prompt count stamp actor kind index := by
  rw [Test.correct]; rfl

theorem only_discard {r v p q n t a k i : Int}
    (h : CommandOK r v p q n t a k i) (forced : q = 4) : k = 5 := by
  unfold CommandOK at h; omega
theorem no_play_in_reply {r v p q n t a k i : Int}
    (h : CommandOK r v p q n t a k i) (reply : q = 5) : k ≠ 2 ∧ k ≠ 4 := by
  unfold CommandOK at h; omega

-- Each revision changes once. Between decisions either the turn changes,
-- or the same owner stays in the current phase or advances to a later one.
def advance : Test :=
  .eq (arg 1) (arg 0 + 1) ⋏
  (.lt (arg 2) (arg 3) ⋎
   (.eq (arg 2) (arg 3) ⋏ .le (arg 4) (arg 5) ⋏ .eq (arg 6) (arg 7)))

def AdvanceOK (v w t u before after owner next : Int) : Prop :=
  w = v + 1 ∧ (t < u ∨ (t = u ∧ before ≤ after ∧ owner = next))

theorem advance_iff (v w t u before after owner next : Int) :
    advance.code.eval [v,w,t,u,before,after,owner,next] = 1 ↔
    AdvanceOK v w t u before after owner next := by
  rw [Test.correct]; rfl

end OpenSha.Checks
