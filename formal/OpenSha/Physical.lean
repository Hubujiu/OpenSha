import OpenSha.Deck

namespace OpenSha.Deck

structure Card where
  name : String
  family : Nat
  suit : Nat
  rank : Nat
  deriving Inhabited, DecidableEq

def physical : List Card := rows.flatMap fun r => r.suits.zipIdx.flatMap fun group =>
  group.1.map fun rank => ⟨r.name,r.family,group.2,rank⟩
def table := physical.toArray
def card (i : Nat) : Card := table[i]?.getD default
def face (i : Nat) := (card i).name
def red (i : Nat) : Bool := (card i).suit == 1 || (card i).suit == 3
def diamond (i : Nat) : Bool := (card i).suit == 3

def weapon : String → Nat
  | "诸葛连弩" => 1
  | "青釭剑" | "雌雄双股剑" | "寒冰剑" | "古锭刀" => 2
  | "贯石斧" | "青龙偃月刀" | "丈八蛇矛" | "银月枪" => 3
  | "方天画戟" | "朱雀羽扇" => 4
  | "麒麟弓" => 5
  | _ => 0

def slot : String → String
  | "八卦阵" | "仁王盾" | "藤甲" | "白银狮子" => "armor"
  | "绝影" | "爪黄飞电" | "骅骝" | "的卢" => "defensive"
  | "大宛" | "赤兔" | "紫骍" => "offensive"
  | "木牛流马" => "treasure"
  | name => if weapon name > 0 then "weapon" else ""

def gear (i : Nat) := slot (face i)
def properDelay (id kind : Nat) : Bool :=
  (kind == 0 && (face id == "乐不思蜀" || diamond id)) ||
  (kind == 1 && face id == "兵粮寸断") || (kind == 2 && face id == "闪电")

theorem delay_iff (i k : Nat) : properDelay i k = true ↔
    (k = 0 ∧ (face i = "乐不思蜀" ∨ diamond i = true)) ∨
    (k = 1 ∧ face i = "兵粮寸断") ∨ (k = 2 ∧ face i = "闪电") := by
  simp [properDelay,or_assoc]

theorem valid_delay {i k : Nat} (ok : properDelay i k) : k < 3 := by
  rw [delay_iff] at ok; omega

set_option maxRecDepth 4096 in
theorem physical_count : physical.length = 162 := by decide
/-- Physical identifiers remain stable in archived matches. The published
    pack contains exactly the standard and extra sets, without the SP card. -/
def excluded : List Nat := [147]
def standardExtra := (List.range 162).filter fun i => !excluded.contains i

set_option maxRecDepth 4096 in
set_option maxHeartbeats 800000 in
theorem standard_extra_manifest :
    excluded.map card = [⟨"银月枪",3,3,12⟩] ∧ standardExtra.length = 161 ∧
    (standardExtra ++ excluded).Nodup := by decide

theorem row_has_slot : ∀ r ∈ rows, r.family = 3 ↔ slot r.name ≠ "" := by
  have valid : rows.all (fun r => (r.family == 3) == (slot r.name != "")) = true := by decide
  intro r h
  have eq := List.all_eq_true.mp valid r h
  rw [beq_iff_eq] at eq
  have := Bool.eq_iff_iff.mp eq
  simpa using this

theorem weapon_range (name : String) (h : slot name = "weapon") :
    1 ≤ weapon name ∧ weapon name ≤ 5 := by
  unfold slot at h
  split at h <;> try contradiction
  split at h
  · constructor
    · omega
    · unfold weapon; split <;> decide
  · contradiction

end OpenSha.Deck
