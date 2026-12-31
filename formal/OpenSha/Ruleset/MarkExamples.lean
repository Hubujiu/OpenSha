import OpenSha.Ruleset.MarkLedger

/-! Small executable witnesses for pack admission, two seats sharing a
    mission and replay through a new turn. -/
namespace OpenSha.Ruleset.MarkExamples
open MarkLedger Lean

/-- Every legacy rule has precisely the original seven fields. In particular,
    old save identities do not acquire an explicit default. -/
theorem legacy_encoding (r : Rule) (old : r.markScope? = none) :
    toJson r = Json.mkObj [("id", toJson r.id), ("point", toJson r.point),
      ("bindTo", toJson r.bindTo), ("order", toJson r.order), ("requireAll", toJson r.requireAll),
      ("replace", toJson r.replace), ("body", toJson r.body)] := by
  cases r with
  | mk _ _ _ _ _ _ _ scope =>
    change scope = none at old
    subst scope
    rfl

theorem scope_encoding (r : Rule) :
    ((toJson r).getObjVal? "markScope").toOption = r.markScope?.map (fun _ => Json.str "match") := by
  cases r with
  | mk _ _ _ _ _ _ _ scope =>
    cases scope with
    | none => rfl
    | some x => cases x; rfl

theorem invalid_scope (j value : Json) (present : j.getObjVal? "markScope" = .ok value)
    (bad : value ≠ .str "match") : (fromJson? (α := Rule) j).toOption = none := by
  simp only [FromJson.fromJson?, instFromJsonRule, present, bad]
  rfl

private def terminal (id : Nat) : Rule :=
  {id, point := "prepare", bindTo := .skill "mission", order := ⟨0,0,false⟩,
   requireAll := [.unmarked 11,.unmarked 12], replace := none,
   body := .branch .plainTurn (.seq (.act (.mark id)) (.act .announce)) .skip,
   markScope? := some .«match»}

private def ordinary : Rule := {terminal 10 with markScope? := none}
private def book : Library := [ordinary, terminal 11, terminal 12]
private def me : Key := ⟨0,11⟩
private def other : Key := ⟨1,11⟩
private def transient : Key := ⟨0,10⟩
private def event : Signal := ⟨"prepare",0,none,"","",0,none⟩
private def view (turn : Nat) (marks : List Key) : View :=
  let person : PublicSeat :=
    {alive := true, hp := 3, cap := 3, hand := 0, general := "", equipment := [],
     linked := false, faceDown := false, skills := ["mission"]}
  ⟨[person,person],0,turn,false,marks,false,10,[],[]⟩

theorem admission :
    approved book = true ∧
    ({terminal 11 with body := .act .announce} : Rule).ok = false ∧
    ({terminal 11 with body := .act (.mark 12)} : Rule).ok = false ∧
    ({terminal 11 with point := "@drawCount", replace := some (.add 1), body := .skip} : Rule).ok = false := by
  decide

theorem exclusive_for_owner :
    enabled book (view 1 []) event false me = true ∧
    enabled book (view 1 []) event false ⟨0,12⟩ = true ∧
    enabled book (view 2 [me]) event false me = false ∧
    enabled book (view 2 [me]) event false ⟨0,12⟩ = false ∧
    enabled book (view 2 [me]) event false ⟨1,12⟩ = true := by
  decide

theorem mixed_lifetimes :
    retained book [me,transient] = [me] ∧
    check book 2 [me,transient] [other,me]
      [.begin (view 2 [me]) event, issued other, .output (view 2 [other,me]), .finish] = true ∧
    check book 2 [me] [] [] = false ∧
    check book 2 [] [me] [issued other] = false ∧
    check book 2 [] [me] [issued me, issued me] = true ∧
    check book 2 [] [other,me] [issued other, issued me] = false := by
  decide

theorem no_forged_evidence :
    check book 2 [] [] [.step (.automatic (.execute me (.mark 12)))] = false ∧
    check book 2 [] [] [issued ⟨0,99⟩] = false ∧
    check book 2 [] [⟨2,11⟩] [issued ⟨2,11⟩] = false ∧
    check book 2 [] [] [.begin (view 1 [me]) event, .finish] = false ∧
    check book 2 [me] [me] [.output (view 2 [])] = false := by
  decide

end OpenSha.Ruleset.MarkExamples
