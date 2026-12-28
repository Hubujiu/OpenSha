namespace OpenSha.Msgs2161

def key := "msgs-2161-classic"
def qi := key ++ "/sk-2162"
def names := ["过河拆桥","顺手牵羊","决斗","借刀杀人","无中生有","铁索连环","火攻","万箭齐发","南蛮入侵","桃园结义","五谷丰登"]
def window (v : String) (phase actor owner cards : Nat) (spent : Bool) :=
  v == key && phase == 3 && actor == owner && cards > 0 && !spent

theorem once (v p a o n) : window v p a o n true = false := by simp [window]
theorem nonempty (v p a o used) : window v p a o 0 used = false := by simp [window]
def oneColor (colors : List Nat) :=
  match colors with
  | [] => false
  | c :: cs => cs.all fun d => d % 2 == c % 2
example : oneColor [0,2,0] = true := by decide
example : oneColor [1,3] = true := by decide
example : oneColor [1,2] = false := by decide
example : names.contains "无懈可击" = false := by decide
end OpenSha.Msgs2161
