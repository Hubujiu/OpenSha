namespace OpenSha.Msgs2217

def key := "msgs-2217-classic"

structure Plan where
  rest : List Nat
  top : List Nat := []
  bottom : List Nat := []
  deriving DecidableEq

def choices (p : Plan) : List Plan :=
  p.rest.flatMap fun id =>
    let r := p.rest.erase id
    (if p.top.length < 2 then [⟨r,p.top ++ [id],p.bottom⟩] else []) ++
    (if p.bottom.length < 2 then [⟨r,p.top,p.bottom ++ [id]⟩] else [])

def order (seats owner actor other : Nat) :=
  if (actor + seats - owner) % seats < (other + seats - owner) % seats
    then [actor,other] else [other,actor]

theorem pair (n o a b : Nat) : order n o a b = [a,b] ∨ order n o a b = [b,a] := by
  unfold order
  split <;> simp

theorem full (p : Plan) (h : p.rest = []) : choices p = [] := by
  simp [choices,h]

example : order 5 4 2 0 = [0,2] := by decide
example : order 5 2 2 0 = [2,0] := by decide
example : (choices ⟨[1,2,3,4],[],[]⟩).length = 8 := by decide
example : (choices ⟨[3,4],[2,1],[]⟩)[0]? = some ⟨[4],[2,1],[3]⟩ := by decide

end OpenSha.Msgs2217
