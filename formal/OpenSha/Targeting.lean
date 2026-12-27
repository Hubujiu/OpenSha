import OpenSha.Physical
import OpenSha.Logic

namespace OpenSha.Targeting
open Expr

/-- Shared meanings, including the actual and transformed cards. Tag 0 is
reserved for an unknown face. Each tag has one target/response policy. -/
def tag : String → Nat
  | "杀" | "火杀" | "雷杀" => 1
  | "桃" => 2
  | "酒" => 3
  | "无中生有" | "南蛮入侵" | "万箭齐发" | "桃园结义" | "五谷丰登" => 4
  | "过河拆桥" => 5
  | "顺手牵羊" => 6
  | "决斗" => 7
  | "借刀杀人" => 8
  | "铁索连环" | "瞒天过海" => 9
  | "火攻" => 10
  | "闪电" => 11
  | "乐不思蜀" => 12
  | "兵粮寸断" => 13
  | "闪" => 14
  | "无懈可击" => 15
  | n => if Deck.slot n = "" then 0 else 4

set_option maxRecDepth 2048 in
theorem catalog_complete : ∀ r ∈ Deck.rows, 1 ≤ tag r.name ∧ tag r.name ≤ 15 := by
  have all : Deck.rows.all (fun r => decide (1 ≤ tag r.name ∧ tag r.name ≤ 15)) = true := by decide
  simpa only [List.all_eq_true,decide_eq_true_eq] using all

-- Demand (1 evade, 2 slash, 3 nullify, 4 rescue), effective tag, responder, patient.
def reply : Test :=
  (.eq (arg 0) 1 ⋏ .eq (arg 1) 14) ⋎ (.eq (arg 0) 2 ⋏ .eq (arg 1) 1) ⋎
  (.eq (arg 0) 3 ⋏ .eq (arg 1) 15) ⋎
  (.eq (arg 0) 4 ⋏ (.eq (arg 1) 2 ⋎ (.eq (arg 1) 3 ⋏ .eq (arg 2) (arg 3))))

theorem reply_iff (d tag actor patient : Int) :
    reply.code.eval [d,tag,actor,patient] = 1 ↔
    (d = 1 ∧ tag = 14) ∨ (d = 2 ∧ tag = 1) ∨ (d = 3 ∧ tag = 15) ∨
    (d = 4 ∧ (tag = 2 ∨ (tag = 3 ∧ actor = patient))) := by
  rw [Test.correct]; rfl

theorem rescue_iff (k a t : Int) : reply.code.eval [4,k,a,t] = 1 ↔
    k = 2 ∨ (k = 3 ∧ a = t) := by rw [reply_iff]; omega

theorem wine_self_only (d a t : Int) (h : reply.code.eval [d,3,a,t] = 1) :
    d = 4 ∧ a = t := by rw [reply_iff] at h; omega

-- Tag, number of explicit targets, hp, cap, drank, slashes used,
-- limit waived, halberd with the last hand card.
def shape : Test :=
  (.eq (arg 0) 1 ⋏ .le 1 (arg 1) ⋏
    (.eq (arg 1) 1 ⋎ (.eq (arg 7) 1 ⋏ .le (arg 1) 3)) ⋏
    (.lt (arg 5) 1 ⋎ .eq (arg 6) 1)) ⋎
  (.eq (arg 0) 2 ⋏ .eq (arg 1) 0 ⋏ .lt (arg 2) (arg 3)) ⋎
  (.eq (arg 0) 3 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 4) 0) ⋎
  (.eq (arg 0) 4 ⋏ .eq (arg 1) 0) ⋎
  (.le 5 (arg 0) ⋏ .le (arg 0) 7 ⋏ .eq (arg 1) 1) ⋎
  (.eq (arg 0) 8 ⋏ .eq (arg 1) 2) ⋎
  (.eq (arg 0) 9 ⋏ .le 1 (arg 1) ⋏ .le (arg 1) 2) ⋎
  (.le 10 (arg 0) ⋏ .le (arg 0) 13 ⋏ .eq (arg 1) 1)

def Shape (k n hp cap drank used unlim halberd : Int) :=
  (k = 1 ∧ 1 ≤ n ∧ (n = 1 ∨ (halberd = 1 ∧ n ≤ 3)) ∧ (used < 1 ∨ unlim = 1)) ∨
  (k = 2 ∧ n = 0 ∧ hp < cap) ∨ (k = 3 ∧ n = 0 ∧ drank = 0) ∨ (k = 4 ∧ n = 0) ∨
  (5 ≤ k ∧ k ≤ 7 ∧ n = 1) ∨ (k = 8 ∧ n = 2) ∨ (k = 9 ∧ 1 ≤ n ∧ n ≤ 2) ∨
  (10 ≤ k ∧ k ≤ 13 ∧ n = 1)

theorem shape_iff (k n hp cap drank used u h : Int) :
    shape.code.eval [k,n,hp,cap,drank,used,u,h] = 1 ↔ Shape k n hp cap drank used u h := by
  rw [Test.correct]; rfl

theorem slash_iff (n hp cap drank used u h : Int) :
    shape.code.eval [1,n,hp,cap,drank,used,u,h] = 1 ↔
      1 ≤ n ∧ (n = 1 ∨ (h = 1 ∧ n ≤ 3)) ∧ (used < 1 ∨ u = 1) := by
  rw [shape_iff]; simp [Shape]
theorem heal_iff (n hp cap drank used u h : Int) :
    shape.code.eval [2,n,hp,cap,drank,used,u,h] = 1 ↔ n = 0 ∧ hp < cap := by
  rw [shape_iff]; simp [Shape]
theorem never_play_reply {k n hp cap drank used u h : Int}
    (ok : shape.code.eval [k,n,hp,cap,drank,used,u,h] = 1) : k ≠ 14 ∧ k ≠ 15 := by
  rw [shape_iff] at ok
  rcases ok with h|h|h|h|h|h|h|h <;> omega

-- Tag, self, remaining hand count, cards available to take, armed,
-- empty fortress, modesty, genius, modified distance, weapon range, duplicate delay.
def target : Test :=
  (.eq (arg 0) 1 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 5) 0 ⋏ .le (arg 8) (arg 9)) ⋎
  (.eq (arg 0) 5 ⋏ .eq (arg 1) 0 ⋏ .lt 0 (arg 3)) ⋎
  (.eq (arg 0) 6 ⋏ .eq (arg 1) 0 ⋏ .lt 0 (arg 3) ⋏ .eq (arg 6) 0 ⋏
    (.eq (arg 7) 1 ⋎ .le (arg 8) 1)) ⋎
  (.eq (arg 0) 7 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 5) 0) ⋎
  (.eq (arg 0) 8 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 4) 1) ⋎
  .eq (arg 0) 9 ⋎ (.eq (arg 0) 10 ⋏ .lt 0 (arg 2)) ⋎
  (.eq (arg 0) 11 ⋏ .eq (arg 1) 1 ⋏ .eq (arg 10) 0) ⋎
  (.eq (arg 0) 12 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 6) 0 ⋏ .eq (arg 10) 0) ⋎
  (.eq (arg 0) 13 ⋏ .eq (arg 1) 0 ⋏ .eq (arg 10) 0 ⋏ (.eq (arg 7) 1 ⋎ .le (arg 8) 1))

def Target (k self hand count armed fort modest genius d r dup : Int) :=
  (k = 1 ∧ self = 0 ∧ fort = 0 ∧ d ≤ r) ∨ (k = 5 ∧ self = 0 ∧ 0 < count) ∨
  (k = 6 ∧ self = 0 ∧ 0 < count ∧ modest = 0 ∧ (genius = 1 ∨ d ≤ 1)) ∨
  (k = 7 ∧ self = 0 ∧ fort = 0) ∨ (k = 8 ∧ self = 0 ∧ armed = 1) ∨
  k = 9 ∨ (k = 10 ∧ 0 < hand) ∨ (k = 11 ∧ self = 1 ∧ dup = 0) ∨
  (k = 12 ∧ self = 0 ∧ modest = 0 ∧ dup = 0) ∨
  (k = 13 ∧ self = 0 ∧ dup = 0 ∧ (genius = 1 ∨ d ≤ 1))

theorem target_iff (k self hand count armed fort modest genius d r dup : Int) :
    target.code.eval [k,self,hand,count,armed,fort,modest,genius,d,r,dup] = 1 ↔
    Target k self hand count armed fort modest genius d r dup := by
  rw [Test.correct]; rfl

theorem slash_target_iff (self hand count armed fort modest genius d r dup : Int) :
    target.code.eval [1,self,hand,count,armed,fort,modest,genius,d,r,dup] = 1 ↔
      self = 0 ∧ fort = 0 ∧ d ≤ r := by
  rw [target_iff]; simp [Target]

theorem no_duplicate_delay {k self hand count armed fort modest genius d r dup : Int}
    (h : target.code.eval [k,self,hand,count,armed,fort,modest,genius,d,r,dup] = 1)
    (delay : 11 ≤ k ∧ k ≤ 13) : dup = 0 := by
  rw [target_iff] at h
  rcases h with h|h|h|h|h|h|h|h|h|h <;> omega
theorem short_range {k self hand count armed fort modest genius d r dup : Int}
    (h : target.code.eval [k,self,hand,count,armed,fort,modest,genius,d,r,dup] = 1)
    (limited : k = 6 ∨ k = 13) (ordinary : genius = 0) : d ≤ 1 := by
  rw [target_iff] at h
  rcases h with h|h|h|h|h|h|h|h|h|h <;> omega

end OpenSha.Targeting
