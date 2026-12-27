import Std
namespace OpenSha.Msgs1532
def guizao (suits : List Nat) := 2 ≤ suits.length ∧ suits.Nodup
theorem single (s : Nat) : ¬ guizao [s] := by simp [guizao]
theorem repeated (s : Nat) (xs : List Nat) : ¬ guizao (s::s::xs) := by simp [guizao]
theorem two {s t : Nat} (h : s ≠ t) : guizao [s,t] := by simp [guizao,h]

def again (canUse : Bool) (seen : List Nat) (seat : Nat) := canUse = true ∧ seat ∉ seen
theorem no_hand (xs : List Nat) (t : Nat) : ¬ again false xs t := by simp [again]
theorem no_repeat (b : Bool) (xs : List Nat) (t : Nat) : ¬ again b (t::xs) t := by simp [again]
def penalty (spade down : Bool) (hp : Int) := if spade then (!down,hp-1) else (down,hp)
theorem spade (d : Bool) (h : Int) : penalty true d h = (!d,h-1) := rfl
theorem nonspade (d : Bool) (h : Int) : penalty false d h = (d,h) := rfl
end OpenSha.Msgs1532
