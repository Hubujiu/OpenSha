import Std
namespace OpenSha.H4Batch3
def exact (version expected : String) (active : Bool) := version == expected && active
def nullifies (holder actor : Nat) (contains : Bool) := holder == actor && contains
def recover (marked nonUse atEnd sameOwner : Bool) := marked && (nonUse || atEnd && sameOwner)
def awaken (count : Nat) (swapped already : Bool) := decide (count ≥ 2) && swapped && !already
def qingjian (count : Nat) (discard used present : Bool) := count == 1 && discard && !used && present
def upgrade (name : String) := name == "诸葛连弩" || name == "八卦阵" || name == "仁王盾" || name == "白银狮子" || name == "藤甲"
def swap (xs : List Nat) (a b : Nat) := xs.map (fun x => if x == a then b else if x == b then a else x)

theorem wrongVersion (s t : String) (different : s ≠ t) (active : Bool) : exact s t active = false := by simp [exact,different]
theorem noPhysicalNoNullify (h a : Nat) : nullifies h a false = false := by simp [nullifies]
theorem noUseRecovery : recover true false false true = false := by decide
theorem noSwapAwake (n : Nat) (spent : Bool) : awaken n false spent = false := by simp [awaken]
theorem twoRequired : awaken 1 true false = false := by decide
theorem batchDenied (discard used present : Bool) : qingjian 2 discard used present = false := by simp [qingjian]
theorem usedDenied (n : Nat) (discard present : Bool) : qingjian n discard true present = false := by simp [qingjian]
theorem noUpgradeNonEquipment : upgrade "桃" = false := by decide
theorem swapLength (xs : List Nat) (a b : Nat) : (swap xs a b).length = xs.length := by simp [swap]
end OpenSha.H4Batch3
