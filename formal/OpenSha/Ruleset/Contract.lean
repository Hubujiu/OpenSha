import OpenSha.Ruleset.Modifiers
import OpenSha.Flow

namespace OpenSha.Ruleset
open Lean

/-- This list is also exported to the offline client. Strings beginning
with signal/ are a separate namespace, inaccessible as engine timings. -/
def timings : List String := Flow.phases ++ Flow.timings ++
  ["判定牌生效前","判定牌生效后","伤害前","扣减体力后","伤害后","濒死","死亡",
   "离开装备区后","失去最后手牌后","卡牌效果","主动发动",
   "登场","轮次开始时","回合开始时","回合结束时","准备阶段结束时","判定阶段结束时",
   "摸牌阶段结束时","出牌阶段结束时","弃牌阶段结束时","获得牌后","失去牌后","装备后",
   "置入判定区后","打出时","打出后","回复体力后","翻面后","横置变化后","体力流失后","activationBegin","activationEnd"]

def gates : List String := ["@target","@canUse","@canPay","@canRespond","@canSave","@canRecast",
  "@canCounter","@canReplace","@canGift","@counterable","@counterableJudge","@cardUsableTarget",
  "@inRange","@targetInRange","@canGain","@canDiscard","@ignoredHand","@discardable"]
def queries : List String := gates ++ ["@distance","@damage","@drawCount","@handLimit","@reach",
  "@attackDistance","@maxCharge","@cardUsable","@selectTarget","@suit","@rank","@cardName","@nature","@aiOrder","@aiValue","@aiUseful"]

def validName (s : String) := 0 < s.length && s.length ≤ 80

def Who.ok : Who → Bool
  | .seat i => i < 65536
  | _ => true

def Binding.ok (layer : Nat) : Binding → Bool
  | .seat i => i < 65536
  | .general s | .skill s => layer == 0 && validName s
  | .equipment s => layer == 1 && validName s
  | .card s => layer == 2 && validName s
  | _ => true

def Guard.ok : Guard → Bool
  | .isActor w | .isTarget w | .takesPart w | .isTurn w | .living w | .injured w | .linked w | .faceDown w => w.ok
  | .hpAtMost w n => w.ok && -65535 ≤ n && n ≤ 65535
  | .handAtLeast w n => w.ok && n ≤ 65535
  | .hasSkill w n | .equipped w n => w.ok && validName n
  | .isCard s | .family s => validName s
  | .turnIs n | .amountAtLeast n | .marked n | .unmarked n => n ≤ 2147483647
  | .plainTurn => true

def interactive (point : String) : Bool :=
  point != "discard" && point != "出牌阶段结束时"

def Operation.ok (point : String) : Operation → Bool
  | .announce => true
  | .mark n => n ≤ 2147483647
  | .draw w n | .heal w n | .loseHp w n | .loseMaxHp w n | .damage w n _ =>
    interactive point && w.ok && 0 < n && n ≤ 255
  | .signal s => interactive point && validName s
  | .activationStage _ skill who => interactive point && validName skill && (who == .actor || who == .owner)
  | .extraTurn w => interactive point && w.ok
  | .takeJudgement w => point == "判定牌生效后" && w.ok

def Program.ok (point : String) : Program → Bool
  | .skip => true
  | .act o => o.ok point
  | .seq x y => x.ok point && y.ok point
  | .branch g y n => g.ok && y.ok point && n.ok point
  | .ask y n => interactive point && y.ok point && n.ok point

/-- Markers are namespaced by (owner, rule id). An extension can read an
explicitly named marker, but cannot forge another rule's use. -/
def Program.ownsMarks (id : Nat) : Program → Bool
  | .act (.mark n) => n == id
  | .seq x y | .branch _ x y | .ask x y => x.ownsMarks id && y.ownsMarks id
  | _ => true

def Program.depth : Program → Nat
  | .skip | .act _ => 1
  | .seq x y | .branch _ x y | .ask x y => 1 + max x.depth y.depth

def Program.nodes : Program → Nat
  | .skip | .act _ => 1
  | .seq x y | .branch _ x y | .ask x y => 1 + x.nodes + y.nodes

def Edit.ok (point : String) : Edit → Bool
  | .set n | .fix n => if gates.contains point then n == 0 || n == 1
    else if point == "@cardName" then 0 ≤ n && n ≤ 21 else -65535 ≤ n && n ≤ 65535
  | .add n | .floor n | .ceiling n => !gates.contains point && point != "@cardName" && -65535 ≤ n && n ≤ 65535

def Program.hasActivation : Program → Bool
  | .act (.activationStage ..) => true
  | .seq x y | .branch _ x y | .ask x y => x.hasActivation || y.hasActivation
  | _ => false

/-- The closed optional-once source activation sequence. A general rule
    cannot write a skill activation or consume another rule's usage. -/
def Rule.activationOk (r : Rule) : Bool :=
  if !r.body.hasActivation then true else
    match r.body with
    | .ask (.seq (.act (.activationStage .log skill who)) (.seq (.act (.mark id))
        (.seq (.act (.activationStage .enter skill2 who2))
          (.seq body (.act (.activationStage .finish skill3 who3)))))) .skip =>
      r.bindTo == .skill skill && id == r.id && r.requireAll.contains (.unmarked r.id) &&
      !["主动发动","登场","回合开始时","轮次开始时","回合结束时"].contains r.point &&
      skill == skill2 && skill == skill3 && who == who2 && who == who3 && !body.hasActivation
    | _ => false

/-- The mandatory discard countdown cannot feed its own hand changes
or new discard-window marks back into the limit. -/
def stableLimit : Guard → Bool
  | .handAtLeast .. | .marked _ | .unmarked _ => false
  | _ => true

def Rule.ok (r : Rule) : Bool :=
  0 < r.id && r.id ≤ 2147483647 && r.order.layer ≤ 3 &&
  -65535 ≤ r.order.priority && r.order.priority ≤ 65535 &&
  r.bindTo.ok r.order.layer && r.requireAll.length ≤ 32 && r.requireAll.all Guard.ok &&
  (!["@handLimit","@ignoredHand","@discardable"].contains r.point || r.requireAll.all stableLimit) &&
  match r.replace with
  | some edit => queries.contains r.point && !r.order.later && edit.ok r.point && decide (r.body = .skip)
  | none =>
    (timings.contains r.point || (r.point.startsWith "signal/" && validName (r.point.drop 7))) &&
    r.body.ok r.point && r.body.ownsMarks r.id && r.body.depth ≤ 48 && r.body.nodes ≤ 256 && r.activationOk

def approved (book : Library) :=
  book.length ≤ 1024 && decide (book.map Rule.id).Nodup && book.all Rule.ok

theorem approved_unique {b : Library} (ok : approved b) : Unique b := by
  simp only [approved,Bool.and_eq_true,decide_eq_true_eq] at ok
  exact ok.1.2

theorem modifier_pure {b : Library} (ok : approved b) {r : Rule} (hr : r ∈ b)
    {edit : Edit} (modifier : r.replace = some edit) :
    r.point ∈ queries ∧ r.order.later = false ∧ r.body = .skip := by
  have all : b.all Rule.ok := (Bool.and_eq_true _ _).mp ok |>.2
  have rule := List.all_eq_true.mp all _ hr
  simp only [Rule.ok,modifier,Bool.and_eq_true,Bool.not_eq_true',
    decide_eq_true_eq,List.contains_iff] at rule
  exact ⟨rule.2.1.1.1,rule.2.1.1.2,rule.2.2⟩

structure Caption where
  id : Nat
  title : String
  description : String
  deriving Repr, DecidableEq, FromJson, ToJson

structure Pack where
  version : Nat
  rules : Library
  labels : List Caption
  deriving Repr, DecidableEq, FromJson, ToJson

def Pack.ok (pack : Pack) : Bool :=
  pack.version == 1 && approved pack.rules && decide (pack.labels.map Caption.id).Nodup &&
    pack.labels.all fun l =>
      (pack.rules.map Rule.id).contains l.id && validName l.title && l.description.length ≤ 4096

def Pack.load (pack : Pack) := if pack.ok then some pack.rules else none

theorem read_only_text {a b : Pack} (ra : a.ok) (rb : b.ok) (program : a.rules = b.rules) :
    a.load = b.load := by simp [Pack.load,ra,rb,program]

def drawOptional (n : Nat) : Program :=
  .ask (.seq (.act .announce) (.act (.draw .owner n))) .skip

/-- Standard rules use exactly the same public language as added content. -/
def standard : Pack := ⟨1,[
  ⟨1,"end",.general "貂蝉",⟨0,0,false⟩,[.isActor .owner],none,drawOptional 1⟩,
  ⟨2,"使用时",.general "黄月英",⟨0,0,false⟩,[.isActor .owner,.family "锦囊"],none,drawOptional 1⟩,
  ⟨3,"失去最后手牌后",.general "陆逊",⟨0,0,false⟩,[.isActor .owner],none,drawOptional 1⟩,
  ⟨4,"离开装备区后",.general "孙尚香",⟨0,0,false⟩,[.isActor .owner],none,drawOptional 2⟩,
  ⟨5,"卡牌效果",.card "无中生有",⟨2,0,false⟩,[],none,.act (.draw .owner 2)⟩,
  ⟨6,"draw",.general "周瑜",⟨0,0,false⟩,[.isActor .owner],none,
    .ask (.seq (.act .announce) (.act (.mark 6))) .skip⟩,
  ⟨7,"@drawCount",.general "周瑜",⟨0,0,false⟩,[.isActor .owner,.marked 6],some (.add 1),.skip⟩,
  ⟨8,"@distance",.general "马超",⟨0,0,false⟩,[.isActor .owner],some (.add (-1)),.skip⟩],
  [⟨1,"闭月","结束阶段可以摸一张牌。"⟩,⟨2,"集智","使用普通锦囊时可以摸一张牌。"⟩,
   ⟨3,"连营","失去最后的手牌后可以摸一张牌。"⟩,⟨4,"枭姬","失去装备区的牌后可以摸两张牌。"⟩,
   ⟨5,"无中生有","摸两张牌。"⟩,⟨6,"英姿","摸牌阶段可以多摸一张牌。"⟩,
   ⟨8,"马术","计算你与其他角色的距离时减一。"⟩]⟩

set_option maxRecDepth 4096 in
set_option maxHeartbeats 2000000 in
theorem standard_valid : standard.ok = true := by decide

end OpenSha.Ruleset
