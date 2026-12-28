import OpenSha.SkillKinds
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
  ⟨"msgs-3986-classic","蜀","男",4,["msgs-3986-classic/sk-3987"]⟩,
  ⟨"msgs-2762-classic","蜀","男",3,["msgs-2762-classic/sk-2772","msgs-2762-classic/sk-2773"]⟩,
  ⟨"msgs-2828-classic","魏","男",3,["msgs-2828-classic/sk-2829"]⟩,
  ⟨"msgs-3101-classic","魏","男",3,["msgs-3101-classic/sk-3102","msgs-3101-classic/sk-3103"]⟩,
  ⟨"msgs-2048-classic","魏","男",3,["msgs-2048-classic/sk-3570","msgs-2048-classic/sk-3572"]⟩,
  ⟨"msgs-1065-classic","魏","男",4,["msgs-1065-classic/sk-4656"]⟩,
  ⟨"msgs-2153-classic","魏","男",3,["msgs-2153-classic/sk-4658","msgs-2153-classic/sk-4660"]⟩,
  ⟨"msgs-2797-classic","蜀","男",3,["msgs-2797-classic/sk-2833","msgs-2797-classic/sk-2834"]⟩,
  ⟨"msgs-2468-classic","蜀","男",4,["msgs-2468-classic/sk-2469","msgs-2468-classic/sk-2470"]⟩,
  ⟨"msgs-3004-classic","蜀","女",3,["msgs-3004-classic/sk-3641","msgs-3004-classic/sk-3642"]⟩,
  ⟨"msgs-3990-classic","魏","男",4,["msgs-3990-classic/sk-3991"]⟩,
  ⟨"msgs-3998-classic","魏","男",3,["msgs-3998-classic/sk-3999", "msgs-3998-classic/sk-4000"]⟩,
  ⟨"msgs-3956-classic","魏","男",3,["msgs-3956-classic/sk-3962", "msgs-3956-classic/sk-3963", "msgs-3956-classic/sk-3964"]⟩,
  ⟨"msgs-4084-classic","魏","男",3,["msgs-4084-classic/sk-4085", "msgs-4084-classic/sk-4086"]⟩,
  ⟨"msgs-3776-classic","魏","男",3,["msgs-3776-classic/sk-3777", "msgs-3776-classic/sk-3778"]⟩,
  ⟨"msgs-263-classic","魏","男",4,["msgs-263-classic/sk-264", "msgs-263-classic/sk-265"]⟩,
  ⟨"msgs-4743-classic","群","男",4,
    ["msgs-4743-classic/sk-4744","msgs-4743-classic/sk-4745"]⟩,
  ⟨"msgs-4367-classic","群","男",3,
    ["msgs-4367-classic/sk-4369","msgs-4367-classic/sk-4368"]⟩,
  ⟨"msgs-13237-classic","蜀","男",4,
    ["msgs-13237-classic/sk-13244","msgs-13237-classic/sk-13241"]⟩,
  ⟨"msgs-3670-classic","群","男",4,
    ["msgs-3670-classic/sk-3674","msgs-3670-classic/sk-3676"]⟩,
  ⟨"msgs-12409-classic","蜀","男",4,["msgs-12409-classic/sk-12410"]⟩,
  ⟨"msgs-2973-classic","蜀","男",4,["msgs-2973-classic/sk-4835"]⟩,
  ⟨"msgs-3807-classic","魏","女",3,["msgs-3807-classic/sk-3808","msgs-3807-classic/sk-3809"]⟩,
  ⟨"msgs-3833-classic","魏","男",4,["msgs-3833-classic/sk-3845","msgs-3833-classic/sk-3848"]⟩,
  ⟨"msgs-3602-classic","魏","男",3,["msgs-3602-classic/sk-3609","msgs-3602-classic/sk-3610"]⟩,
  ⟨"msgs-2200-classic","魏","男",4,
    ["msgs-2200-classic/sk-2201","msgs-2200-classic/sk-2202"]⟩,
  ⟨"msgs-3521-classic","蜀","男",4,["msgs-3521-classic/sk-3522","msgs-3521-classic/sk-3523"]⟩,
  ⟨"msgs-3525-classic","蜀","男",4,["msgs-3525-classic/sk-3527"]⟩,
  ⟨"msgs-13406-classic","蜀","男",4,["msgs-13406-classic/sk-13408"]⟩,
  ⟨"msgs-17464-classic","蜀","男",3,["msgs-17464-classic/sk-17496","msgs-17464-classic/sk-17498"]⟩,
  ⟨"msgs-1541-classic","蜀","男",4,["msgs-1541-classic/sk-1539","msgs-1541-classic/sk-1540"]⟩,
  ⟨"msgs-3345-classic","蜀","男",4,["msgs-3345-classic/sk-3346"]⟩,
  ⟨"msgs-3439-classic","魏","男",4,["msgs-3439-classic/sk-3440"]⟩,
  ⟨"msgs-2938-classic","蜀","男",4,["msgs-2938-classic/sk-2971"]⟩,
  ⟨"msgs-13676-classic","魏","男",4,["msgs-13676-classic/sk-13702","msgs-13676-classic/sk-13704"]⟩,
  ⟨"msgs-4647-classic","魏","男",4,["msgs-4647-classic/sk-4644","msgs-4647-classic/sk-4645","msgs-4647-classic/sk-4646"]⟩,
  ⟨"msgs-1990-classic","魏","男",4,["msgs-1990-classic/sk-1991"]⟩,
  ⟨"msgs-12405-classic","魏","女",3,["msgs-12405-classic/sk-12406","msgs-12405-classic/sk-12407"]⟩,
  ⟨"msgs-2475-classic","魏","男",4,["msgs-2475-classic/sk-2476"]⟩,
  ⟨"msgs-2611-classic","魏","男",4,["msgs-2611-classic/sk-2649"]⟩,
  ⟨"msgs-14396-classic","魏","男",4,["msgs-14396-classic/sk-14402","msgs-14396-classic/sk-14401"]⟩,
  ⟨"msgs-2846-classic","魏","男",4,["msgs-2846-classic/sk-2847"]⟩,
  ⟨"msgs-1642-classic","魏","男",4,["msgs-1642-classic/sk-1664"]⟩,
  ⟨"msgs-3300-classic","魏","男",3,["msgs-3300-classic/sk-3301","msgs-3300-classic/sk-3302"]⟩,
  ⟨"msgs-3170-classic","魏","男",4,["msgs-3170-classic/sk-3173","msgs-3170-classic/sk-3174"]⟩,
  ⟨"msgs-14393-classic","魏","男",3,["msgs-14393-classic/sk-14394","msgs-14393-classic/sk-14395"]⟩,
  ⟨"msgs-2731-classic","魏","男",4,["msgs-2731-classic/sk-2746","msgs-2731-classic/sk-2747"]⟩,
  ⟨"msgs-1532-classic","魏","男",3,["msgs-1532-classic/sk-1549","msgs-1532-classic/sk-1550"]⟩,
  ⟨"msgs-3338-classic","魏","男",3,["msgs-3338-classic/sk-3339","msgs-3338-classic/sk-3340"]⟩,
  ⟨"msgs-3664-classic","魏","男",3,["msgs-3664-classic/sk-3667","msgs-3664-classic/sk-3668"]⟩,
  ⟨"msgs-12848-classic","魏","男",4,["msgs-12848-classic/sk-12853","msgs-12848-classic/sk-12854"]⟩,
  ⟨"msgs-1556-classic","蜀","男",4,["msgs-1556-classic/sk-4778","msgs-1556-classic/sk-4780"]⟩,
  ⟨"msgs-2224-classic","魏","男",4,["msgs-2224-classic/sk-2227"]⟩,
  ⟨"msgs-3120-classic","魏","男",4,["msgs-3120-classic/sk-3121","msgs-3120-classic/sk-3122"]⟩]

def identityNames := names ++ pilot.map Hero.name
theorem identity_unique : identityNames.Nodup := by decide
def lookup (name : String) := (roster ++ pilot).find? (fun h => h.name == name)
def base (name : String) := ((lookup name).map Hero.hp).getD 0
def has (name skill : String) : Bool := ((lookup name).map (·.skills.contains skill)).getD false

/-- Only a validated spent-skill receipt can change a printed loadout.
    The same data is exported to the executable host and frame decoder. -/
structure Progression where
  source : String
  grant : String
  revoke : String := ""
  deriving Lean.ToJson

def progressions : List Progression := [
  ⟨"msgs-3120-classic/sk-3122","msgs-3120-classic/sk-3123",""⟩,
  ⟨"msgs-3004-classic/sk-3642","msgs-3004-classic/sk-3007","msgs-3004-classic/sk-3641"⟩,
  ⟨"msgs-263-classic/sk-265","msgs-263-classic/sk-273",""⟩]

theorem compulsory_registered : compulsory.all (fun k =>
    (roster ++ pilot).any (fun h => h.skills.contains k)) = true := by decide

def evolve (skills : List String) (r : Progression) :=
  if skills.contains r.source then (skills.filter (· != r.revoke)) ++ [r.grant] else skills

def visible (skills : List String) (suppressed : Bool) :=
  if suppressed then skills.filter compulsory.contains else skills

def publicSkills (name : String) (changed suppressed : Bool) :=
  let original := ((lookup name).map (·.skills)).getD []
  visible (if changed then progressions.foldl evolve original else original) suppressed

theorem no_grant_without_source (xs : List String) (r : Progression) (h : r.source ∉ xs) :
    evolve xs r = xs := by simp [evolve,h]

theorem suppression_preserves_compulsory (xs : List String) (k : String) :
    k ∈ visible xs true ↔ k ∈ xs ∧ k ∈ compulsory := by simp [visible]

theorem progression_valid : progressions.all (fun r =>
    ((roster ++ pilot).filter (fun h => h.skills.contains r.source)).length == 1 &&
    !(roster ++ pilot).any (fun h => h.skills.contains r.grant) &&
    (r.revoke.isEmpty || (roster ++ pilot).any (fun h => h.skills.contains r.source &&
      h.skills.contains r.revoke))) = true := by decide

theorem roster_size : names.length = 25 := by decide
theorem roster_unique : names.Nodup := by decide
theorem no_empty : "" ∉ names := by decide
theorem base_range : ∀ n ∈ names, base n = 3 ∨ base n = 4 := by
  have valid : names.all (fun name => base name == 3 || base name == 4) = true := by decide
  simpa only [List.all_eq_true, Bool.or_eq_true, beq_iff_eq] using valid
theorem only_zhang_fei : names.filter (fun n => has n "咆哮") = ["张飞"] := by decide
theorem only_hua_tuo : names.filter (fun n => has n "急救") = ["华佗"] := by decide

end OpenSha.Roster
