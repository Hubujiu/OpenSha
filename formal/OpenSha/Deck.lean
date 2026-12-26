import Std

/-! Physical deck used by the identity runtime. Each row stores the ranks
in suit order ♠ ♥ ♣ ♦. Family ids are basic, trick, delay, equipment.
The program generator exports this list directly, without a second TS table.
Reference: https://gltjk.com/sanguosha/rules/info/role.html -/
namespace OpenSha.Deck

structure Row where
  name : String
  family : Nat
  suits : List (List Nat)

def rows : List Row := [
  ⟨"杀",0,[[7,8,8,9,9,10,10],[10,10,11],[2,3,4,5,6,7,8,8,9,9,10,10,11,11],[6,7,8,9,10,13]]⟩,
  ⟨"火杀",0,[[],[4,7,10],[],[4,5]]⟩,
  ⟨"雷杀",0,[[4,5,6,7,8],[],[5,6,7,8],[]]⟩,
  ⟨"闪",0,[[],[2,2,8,9,11,12,13],[],[2,2,3,4,5,6,6,7,7,8,8,9,10,10,11,11,11]]⟩,
  ⟨"桃",0,[[],[3,4,5,6,6,7,8,9,12],[],[2,3,12]]⟩,
  ⟨"酒",0,[[3,9],[],[3,9],[9]]⟩,
  ⟨"过河拆桥",1,[[3,4,12],[12],[3,4],[]]⟩,
  ⟨"顺手牵羊",1,[[3,4,11],[],[],[3,4]]⟩,
  ⟨"决斗",1,[[1],[],[1],[1]]⟩,
  ⟨"借刀杀人",1,[[],[],[12,13],[]]⟩,
  ⟨"无中生有",1,[[],[7,8,9,11],[],[]]⟩,
  ⟨"无懈可击",1,[[11,13],[1,13],[12,13],[12]]⟩,
  ⟨"铁索连环",1,[[11,12],[],[10,11,12,13],[]]⟩,
  ⟨"火攻",1,[[],[2,3],[],[12]]⟩,
  ⟨"万箭齐发",1,[[],[1],[],[]]⟩,
  ⟨"南蛮入侵",1,[[7,13],[],[7],[]]⟩,
  ⟨"桃园结义",1,[[],[1],[],[]]⟩,
  ⟨"五谷丰登",1,[[],[3,4],[],[]]⟩,
  ⟨"闪电",2,[[1],[12],[],[]]⟩,
  ⟨"乐不思蜀",2,[[6],[6],[6],[]]⟩,
  ⟨"兵粮寸断",2,[[10],[],[4],[]]⟩,
  ⟨"诸葛连弩",3,[[],[],[1],[1]]⟩,
  ⟨"青釭剑",3,[[6],[],[],[]]⟩,
  ⟨"雌雄双股剑",3,[[2],[],[],[]]⟩,
  ⟨"寒冰剑",3,[[2],[],[],[]]⟩,
  ⟨"古锭刀",3,[[1],[],[],[]]⟩,
  ⟨"贯石斧",3,[[],[],[],[5]]⟩,
  ⟨"青龙偃月刀",3,[[5],[],[],[]]⟩,
  ⟨"丈八蛇矛",3,[[12],[],[],[]]⟩,
  ⟨"方天画戟",3,[[],[],[],[12]]⟩,
  ⟨"朱雀羽扇",3,[[],[],[],[1]]⟩,
  ⟨"麒麟弓",3,[[],[5],[],[]]⟩,
  ⟨"银月枪",3,[[],[],[],[12]]⟩,
  ⟨"八卦阵",3,[[2],[],[2],[]]⟩,
  ⟨"仁王盾",3,[[],[],[2],[]]⟩,
  ⟨"藤甲",3,[[2],[],[2],[]]⟩,
  ⟨"白银狮子",3,[[],[],[1],[]]⟩,
  ⟨"绝影",3,[[5],[],[],[]]⟩,
  ⟨"爪黄飞电",3,[[],[13],[],[]]⟩,
  ⟨"骅骝",3,[[],[],[],[13]]⟩,
  ⟨"的卢",3,[[],[],[5],[]]⟩,
  ⟨"大宛",3,[[13],[],[],[]]⟩,
  ⟨"赤兔",3,[[],[5],[],[]]⟩,
  ⟨"紫骍",3,[[],[],[],[13]]⟩,
  ⟨"木牛流马",3,[[],[],[],[5]]⟩]

def Row.size (r : Row) := r.suits.flatten.length
def counts (rs : List Row) := (rs.map Row.size).sum
def family (k : Nat) := counts (rows.filter (·.family == k))
def size := counts rows
def wellFormed (r : Row) := r.family < 4 ∧ r.suits.length = 4 ∧
  ∀ ranks ∈ r.suits, ∀ pip ∈ ranks, 1 ≤ pip ∧ pip ≤ 13

theorem pack_size : size = 162 := by decide
theorem composition : [family 0, family 1, family 2, family 3] = [85,43,7,27] := by decide
theorem basics : ((rows.take 6).map Row.size) = [30,5,9,24,12,5] := by decide
theorem named_once : (rows.map Row.name).Nodup := by decide
def rowCheck (r : Row) : Bool := decide (r.family < 4) && r.suits.length == 4 &&
  r.suits.all fun ranks => ranks.all (fun pip => decide (1 ≤ pip ∧ pip ≤ 13))
theorem all_faces : ∀ r ∈ rows, wellFormed r := by
  have h : rows.all rowCheck = true := by decide
  intro r hr
  have t := List.all_eq_true.mp h r hr
  simp only [rowCheck, Bool.and_eq_true, decide_eq_true_eq, beq_iff_eq, List.all_eq_true, and_assoc] at t
  exact t

end OpenSha.Deck
