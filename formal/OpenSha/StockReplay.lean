import OpenSha.Intent

namespace OpenSha.Stock

def window (s : Frame) := s.pilot.stockWindow
def inMenu (s : Frame) := (window s).program != 0
def owner (s : Frame) := s.people[s.owner]?
def collector (s : Frame) := (owner s).bind fun p => gather p.general
def count (s : Frame) (f : String) := (s.flags.filter (· == f)).length
def ids (xs : List Nat) := decide xs.Nodup && xs.all (· < Deck.size)
def marks (s : Frame) (a : Program) :=
  let own := (owner s).any (·.general == a.version)
  if a.kind == "exchange" then
    (!s.flags.contains (limitMark a) || ((window s).spent.contains a.id && own)) &&
    s.flags.contains a.key == (own && (window s).spent.contains a.id)
  else count s a.key ≤ 1 && count s (mark a) ≤ 1 &&
    (!(s.flags.contains a.key || s.flags.contains (mark a)) || collector s == some a)

def shape (s : Frame) : Bool :=
  let w := window s
  let watch := s.people.any fun p => book.any (·.version == p.general)
  w.rng < 4294967296 && ids w.pending && ids w.menu && decide w.spent.Nodup &&
    (w.spent.all fun id => (lookup id).any fun a =>
      a.kind == "exchange" && s.people.any (·.general == a.version)) &&
    (!w.response || (s.prompt == 5 && ([1,3,4].contains s.demand || s.borrowUse))) &&
    (watch || (w.rng == 0 && w.clock == 0 && !w.response)) &&
    (w.pending.isEmpty || (collector s).any (fun a =>
      a.times == 2 && s.flags.contains a.key && !s.flags.contains (mark a))) &&
    book.all (marks s) &&
    if !inMenu s then w.menu.isEmpty else
      (owner s).any fun p => (gather p.general).any fun a =>
        w.program == a.id && !w.menu.isEmpty && s.prompt == 2 && s.count == w.menu.length+1 &&
        Intent.stockReady s p a && w.menu == Intent.discardableHand s s.owner s.owner

def cost (src id : Nat) : Routing.Move := ⟨id,src,1,false⟩
def pay (h : Nat) (p : Person) (id : Nat) :=
  if p.hand.contains id then [cost (3+4*h) id]
  else
    let cargo := if Deck.gear id == "treasure" then p.storage.map (cost (6+4*h)) else []
    cargo ++ [cost (4+4*h) id]

theorem cargo_separate (h id : Nat) (p : Person) (offHand : id ∉ p.hand)
    (treasure : Deck.gear id = "treasure") :
    pay h p id = p.storage.map (cost (6+4*h)) ++ [cost (4+4*h) id] := by
  simp [pay,offHand,treasure]

def price (s : Frame) (p : Person) (a : Program) (choice : Nat) : List Nat :=
  if a.kind == "exchange" then p.hand ++ p.equipment else [((window s).menu[choice]?).getD Deck.size]

def requests (a : Program) (paid : List Nat) :=
  if a.kind == "exchange" then paid.map (fun _ => a.groups.headD 0)
  else other a (Deck.card (paid.headD Deck.size)).family

theorem equal_count (a : Program) (paid : List Nat) (e : a.kind = "exchange") :
    (requests a paid).length = paid.length := by simp [requests,e]

def evidence (s t : Frame) (a : Program) (choice : Nat) (p : Person) (n : StockReceipt) : Bool :=
  let w := window s
  let paid := price s p a choice
  let path := run s.owner {pile := s.draw, rng := w.rng} (requests a paid)
  let moves := paid.flatMap (pay s.owner p) ++ path.moves
  let got := (t.transfers.filter fun m => m.src == 2 && m.dst == 3+4*s.owner).map (·.id)
  n.program == a.id && n.owner == s.owner && n.turn == s.turn && n.seq == w.clock + 1 &&
    n.seq ≤ (window t).clock && n.before == w.rng && Intent.stockReady s p a &&
    ids paid && paid == n.paid && (a.kind != "exchange" || n.got.length == paid.length) &&
    got == n.got && (t.transfers.length != n.stop || ((window t).rng == n.after && t.draw == path.pile)) &&
    n.got == path.got && n.after == path.rng && n.stop == moves.length && t.transfers.take n.stop == moves

theorem exact_search {s t : Frame} {a : Program} {i : Nat} {p : Person} {n : StockReceipt}
    (h : evidence s t a i p n) :
    let paid := price s p a i
    let path := run s.owner {pile := s.draw, rng := (window s).rng} (requests a paid)
    n.got = path.got ∧ n.after = path.rng ∧
      t.transfers.take n.stop = paid.flatMap (pay s.owner p) ++ path.moves := by
  simp only [evidence,Bool.and_eq_true,beq_iff_eq] at h
  exact ⟨h.1.1.1.2,h.1.1.2,h.2⟩

theorem final_rng {s t : Frame} {a : Program} {i : Nat} {p : Person} {n : StockReceipt}
    (h : evidence s t a i p n) (last : t.transfers.length = n.stop) :
    (window t).rng = n.after ∧ n.seq = (window s).clock + 1 := by
  simp only [evidence,Bool.and_eq_true,beq_iff_eq] at h
  have ok := h.1.1.1.1.2
  simp [last] at ok
  exact ⟨ok.1,h.1.1.1.1.1.1.1.1.1.1.1.1.2⟩

def receipt (s t : Frame) (a : Program) (choice : Nat) (n : StockReceipt) :=
  (owner s).any fun p => evidence s t a choice p n

def carry (s t : Frame) (c : Command) : Bool :=
  let w := window s
  let q := window t
  if s.turn != t.turn then q.pending.isEmpty else
  match collector s, owner s with
  | some a, some p =>
    let usingCard := !w.pending.isEmpty && s.actor == s.owner && s.phase == 3 && p.life == 0 &&
      Intent.has s s.owner p a.key && (c.kind == 2 || (c.kind == 6 && w.response))
    let left := if usingCard then keep w.pending c.costs else w.pending
    let unlocked := usingCard && left.isEmpty
    left == q.pending && t.flags.contains a.key == (!unlocked && s.flags.contains a.key) &&
      t.flags.contains (mark a) == (unlocked || s.flags.contains (mark a))
  | _,_ => q.pending.isEmpty

def closing (s t : Frame) (c : Command) (a : Program) :=
  !inMenu s && !inMenu t && carry s t c &&
    (window t).note.any fun n => receipt s t a 0 n &&
      (s.turn != t.turn || count t (limitMark a) == extra a.rate (n.got.map Deck.face))

def answer (s t : Frame) (c : Command) :=
  let w := window s
  let q := window t
  s.turn == t.turn && s.owner == t.owner && c.actor == s.owner && c.kind == 0 &&
    c.choice ≤ w.menu.length &&
    if c.choice == w.menu.length then
      t.transfers.isEmpty && w.rng == q.rng && q.note.isNone && carry s t c
    else (collector s).any fun a => q.note.any fun n =>
      let again := s.flags.contains (mark a)
      receipt s t a c.choice n && t.flags.contains a.key &&
        t.flags.contains (mark a) == again && q.pending == owed a again n.got

def invoke (s t : Frame) (a : Program) :=
  !inMenu s && (window t).program == a.id && s.turn == t.turn && s.owner == t.owner &&
    t.transfers.isEmpty && (window t).rng == (window s).rng &&
    (window t).menu == Intent.discardableHand s s.owner s.owner

def selected (c : Command) := if c.kind == 1 then key c.name else none
def replacing (c : Command) := (selected c).filter (·.kind == "exchange")
def spent (s : Frame) (c : Command) :=
  match replacing c with
  | some a => ((window s).spent ++ [a.id]).mergeSort
  | none => (window s).spent

def accepts (s t : Frame) (c : Command) : Bool :=
  shape s && shape t && (window s).clock ≤ (window t).clock &&
    (window t).spent == spent s c && (s.turn == t.turn || (window t).pending.isEmpty) &&
    ((selected c).all fun a => s.prompt == 3 && c.actor == s.owner &&
      (owner s).any (fun p => Intent.stockReady s p a)) &&
    match replacing c with
    | some a => closing s t c a
    | none =>
      (s.turn != t.turn || book.all (fun a => a.kind != "exchange" ||
        count t (limitMark a) == count s (limitMark a))) &&
      (match selected c with
       | some a => invoke s t a
       | none => !inMenu t) &&
      if inMenu s then answer s t c else (window t).note.isNone && carry s t c

theorem lifetime {s t : Frame} {c : Command} (h : accepts s t c) :
    (window t).spent = spent s c := by
  simp only [accepts,Bool.and_eq_true,beq_iff_eq] at h
  exact h.1.1.1.2

theorem turn_end {s t : Frame} {c : Command} (h : accepts s t c) (b : s.turn ≠ t.turn) :
    (window t).pending = [] := by
  simp only [accepts,Bool.and_eq_true] at h
  simpa [b] using h.1.1.2

end OpenSha.Stock
