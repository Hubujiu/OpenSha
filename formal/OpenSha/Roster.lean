import Lean.Data.Json
import Std

namespace OpenSha.Roster

structure Hero where
  name : String
  faction : String
  gender : String
  hp : Nat
  skills : List String
  deriving Lean.ToJson

def roster : List Hero := [
  ⟨"曹操","魏","男",4,["奸雄","护驾"]⟩,
  ⟨"司马懿","魏","男",3,["反馈","鬼才"]⟩,
  ⟨"夏侯惇","魏","男",4,["刚烈"]⟩,
  ⟨"张辽","魏","男",4,["突袭"]⟩,
  ⟨"许褚","魏","男",4,["裸衣"]⟩,
  ⟨"郭嘉","魏","男",3,["天妒","遗计"]⟩,
  ⟨"甄姬","魏","女",3,["倾国","洛神"]⟩,
  ⟨"刘备","蜀","男",4,["仁德","激将"]⟩,
  ⟨"关羽","蜀","男",4,["武圣"]⟩,
  ⟨"张飞","蜀","男",4,["咆哮"]⟩,
  ⟨"诸葛亮","蜀","男",3,["观星","空城"]⟩,
  ⟨"赵云","蜀","男",4,["龙胆"]⟩,
  ⟨"马超","蜀","男",4,["马术","铁骑"]⟩,
  ⟨"黄月英","蜀","女",3,["集智","奇才"]⟩,
  ⟨"孙权","吴","男",4,["制衡","救援"]⟩,
  ⟨"甘宁","吴","男",4,["奇袭"]⟩,
  ⟨"吕蒙","吴","男",4,["克己"]⟩,
  ⟨"黄盖","吴","男",4,["苦肉"]⟩,
  ⟨"周瑜","吴","男",3,["英姿","反间"]⟩,
  ⟨"大乔","吴","女",3,["国色","流离"]⟩,
  ⟨"陆逊","吴","男",3,["谦逊","连营"]⟩,
  ⟨"孙尚香","吴","女",3,["结姻","枭姬"]⟩,
  ⟨"华佗","群","男",3,["急救","青囊"]⟩,
  ⟨"吕布","群","男",4,["无双"]⟩,
  ⟨"貂蝉","群","女",3,["离间","闭月"]⟩]

def names := roster.map Hero.name
-- Kernel identifiers for opt-in identity pilots are version keys.
-- The historical roster and contest pool remain unchanged.
def pilot : List Hero := [
  ⟨"msgs-2889-classic","魏","女",3,["msgs-2889-classic/sk-2918","msgs-2889-classic/sk-2919"]⟩,
  ⟨"msgs-2494-classic","魏","男",3,["msgs-2494-classic/sk-2507","msgs-2494-classic/sk-2508"]⟩,
  ⟨"msgs-2752-classic","魏","女",3,["msgs-2752-classic/sk-2761","msgs-2752-classic/sk-2765"]⟩,
  ⟨"msgs-14304-classic","魏","男",3,["msgs-14304-classic/sk-14287","msgs-14304-classic/sk-14290"]⟩,
  ⟨"msgs-14393-classic","魏","男",3,["msgs-14393-classic/sk-14394","msgs-14393-classic/sk-14395"]⟩,
  ⟨"msgs-16130-classic","魏","男",4,["msgs-16130-classic/sk-16132","msgs-16130-classic/sk-16134","msgs-16130-classic/sk-16133"]⟩,
  ⟨"msgs-3300-classic","魏","男",3,["msgs-3300-classic/sk-3301","msgs-3300-classic/sk-3302"]⟩,
  ⟨"msgs-2846-classic","魏","男",4,["msgs-2846-classic/sk-2847"]⟩,
  ⟨"msgs-1642-classic","魏","男",4,["msgs-1642-classic/sk-1664"]⟩,
  ⟨"msgs-3338-classic","魏","男",3,["msgs-3338-classic/sk-3339","msgs-3338-classic/sk-3340"]⟩,
  ⟨"msgs-2731-classic","魏","男",4,["msgs-2731-classic/sk-2746","msgs-2731-classic/sk-2747"]⟩,
  ⟨"msgs-3170-classic","魏","男",4,["msgs-3170-classic/sk-3173","msgs-3170-classic/sk-3174"]⟩,
  ⟨"msgs-2325-classic","魏","男",3,["msgs-2325-classic/sk-2347","msgs-2325-classic/sk-2348","msgs-2325-classic/sk-2349"]⟩,
  ⟨"msgs-2593-classic","魏","男",3,["msgs-2593-classic/sk-2658","msgs-2593-classic/sk-2659"]⟩,
  ⟨"msgs-1532-classic","魏","男",3,["msgs-1532-classic/sk-1549","msgs-1532-classic/sk-1550"]⟩,
  ⟨"msgs-3990-classic","魏","男",4,["msgs-3990-classic/sk-3991"]⟩,
  ⟨"msgs-3998-classic","魏","男",3,["msgs-3998-classic/sk-3999", "msgs-3998-classic/sk-4000"]⟩,
  ⟨"msgs-3956-classic","魏","男",3,["msgs-3956-classic/sk-3962", "msgs-3956-classic/sk-3963", "msgs-3956-classic/sk-3964"]⟩,
  ⟨"msgs-4084-classic","魏","男",3,["msgs-4084-classic/sk-4085", "msgs-4084-classic/sk-4086"]⟩,
  ⟨"msgs-3776-classic","魏","男",3,["msgs-3776-classic/sk-3777", "msgs-3776-classic/sk-3778"]⟩,
  ⟨"msgs-263-classic","魏","男",4,["msgs-263-classic/sk-264", "msgs-263-classic/sk-265"]⟩,
  ⟨"msgs-3807-classic","魏","女",3,["msgs-3807-classic/sk-3808","msgs-3807-classic/sk-3809"]⟩,
  ⟨"msgs-3833-classic","魏","男",4,["msgs-3833-classic/sk-3845","msgs-3833-classic/sk-3848"]⟩,
  ⟨"msgs-2200-classic","魏","男",4,["msgs-2200-classic/sk-2201","msgs-2200-classic/sk-2202"]⟩,
  ⟨"msgs-3602-classic","魏","男",3,["msgs-3602-classic/sk-3609","msgs-3602-classic/sk-3610"]⟩,
  ⟨"msgs-4743-classic","群","男",4,
    ["msgs-4743-classic/sk-4744","msgs-4743-classic/sk-4745"]⟩,
  ⟨"msgs-4367-classic","群","男",3,
    ["msgs-4367-classic/sk-4369","msgs-4367-classic/sk-4368"]⟩,
  ⟨"msgs-13237-classic","蜀","男",4,
    ["msgs-13237-classic/sk-13244","msgs-13237-classic/sk-13241"]⟩,
  ⟨"msgs-3670-classic","群","男",4,
    ["msgs-3670-classic/sk-3674","msgs-3670-classic/sk-3676"]⟩,
  ⟨"msgs-2973-classic","蜀","男",4,["msgs-2973-classic/sk-4835"]⟩]

def identityNames := names ++ pilot.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ pilot).find? (fun h => h.name == name)
def base (name : String) := ((lookup name).map Hero.hp).getD 0
def has (name skill : String) : Bool := ((lookup name).map (·.skills.contains skill)).getD false

theorem roster_size : names.length = 25 := by decide
theorem roster_unique : names.Nodup := by decide
theorem no_empty : "" ∉ names := by decide
theorem base_range : ∀ n ∈ names, base n = 3 ∨ base n = 4 := by
  have valid : names.all (fun name => base name == 3 || base name == 4) = true := by decide
  simpa only [List.all_eq_true, Bool.or_eq_true, beq_iff_eq] using valid
theorem only_zhang_fei : names.filter (fun n => has n "咆哮") = ["张飞"] := by decide
theorem only_hua_tuo : names.filter (fun n => has n "急救") = ["华佗"] := by decide

end OpenSha.Roster
