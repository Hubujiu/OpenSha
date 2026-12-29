import OpenSha.Intent

namespace OpenSha.Gift.Recovery

def restoring (s : Frame) := s.pilot.tag == "restoreDiscard"
def inMenu (s : Frame) := restoring s || following s
def watches (s : Frame) := s.people.any (fun p => mayReturn p.general)
def old (s : Frame) : ReturnWindow := s.pilot.recovery?.getD ⟨[],[],[],[]⟩

/-- Physical evidence sets an upper bound. In particular a recast or
    replacement cannot be reclassified as a qualifying discard. -/
def candidates (s t : Frame) (c : Command) : List Nat :=
  if c.kind == 3 then [] else
  let hand := 3+4*s.owner
  t.transfers.zipIdx.filterMap fun (m,i) =>
    let replacement := m.src == hand+1 && t.transfers[i+1]?.any (fun n =>
      n.src == 2 && n.dst == hand+1 && Deck.gear m.id == Deck.gear n.id)
    if m.dst == 1 && !m.bottom && (m.src == hand || m.src == hand+1) && !replacement then
      some m.id else none

theorem no_recast (s t : Frame) (c : Command) (recast : c.kind = 3) :
    candidates s t c = [] := by simp [candidates,recast]

def sources (s t : Frame) (c : Command) : List Nat × List Nat :=
  if s.turn != t.turn || !watches s then ([],[]) else
  ((old s).possible ++ candidates s t c,(old s).required ++ (if c.kind == 5 then c.costs else []))

theorem expires {s t : Frame} (c : Command) (h : s.turn ≠ t.turn) :
    sources s t c = ([],[]) := by simp [sources,h]

def eligible (w : ReturnWindow) (discard cards : List Nat) :=
  decide cards.Nodup && cards.isSublist w.possible && cards.all discard.contains &&
    w.required.all (fun i => !discard.contains i || cards.contains i)

theorem authorized {w discard cards i} (ok : eligible w discard cards) (chose : i ∈ cards) :
    i ∈ w.possible ∧ i ∈ discard := by
  simp only [eligible,Bool.and_eq_true,List.isSublist_iff_sublist,List.all_eq_true,
    List.contains_iff_mem] at ok
  exact ⟨ok.1.1.2.subset chose,ok.1.2 i chose⟩

theorem compulsory {w discard cards i} (ok : eligible w discard cards)
    (cost : i ∈ w.required) (held : i ∈ discard) : i ∈ cards := by
  simp only [eligible,Bool.and_eq_true,List.all_eq_true] at ok
  simpa [held] using ok.2 i cost

def holder (s : Frame) :=
  (s.people.zipIdx.find? fun (p,i) => p.life == 0 &&
    (byTrigger p.general "close").any fun a => Intent.has s i p a.key).map Prod.snd

def combinations (live : List Nat) (k : Nat) :=
  [] :: live.flatMap fun a =>
    [a] :: (if k == 8 then (live.filter (· != a)).map fun b => [a,b]
      else if k == 1 || k == 9 then
        (live.filter (· > a)).flatMap fun b =>
          [a,b] :: (if k == 1 then (live.filter (· > b)).map fun d => [a,b,d] else [])
      else [])

def play (s : Frame) : Frame := {s with prompt := 3, usage := {s.usage with attacks := 0}}
def useCard (s : Frame) (id : Nat) (targets : List Nat) : Command :=
  ⟨s.revision,s.actor,2,0,[id],targets,""⟩

/-- Retain the actual phase and all scope restrictions. Only the attack
    count is waived. A row contains the returned physical id and targets,
    so a no-target use is distinct from an empty decline. -/
def actions (s : Frame) (id : Nat) : List (List Nat) :=
  if id >= Deck.size || !(s.people[s.owner]?.any fun p => p.hand.contains id) then [] else
  let live := s.people.zipIdx.filterMap fun (p,i) => if p.life == 0 then some i else none
  let targets := combinations live (Targeting.tag (Deck.face id))
  (targets.filter fun ts => Intent.check (play s) (useCard s id ts)).map (id :: ·)

theorem physical_only {s id row} (h : row ∈ actions s id) :
    ∃ targets, row = id :: targets ∧ Intent.check (play s) (useCard s id targets) := by
  unfold actions at h
  split at h
  · contradiction
  simp only [List.mem_map,List.mem_filter] at h
  obtain ⟨ts,⟨_,ok⟩,eq⟩ := h
  exact ⟨ts,eq.symm,ok⟩

theorem restriction_held (s : Frame) :
    (play s).pilot.blocked = s.pilot.blocked ∧ (play s).phase = s.phase ∧ (play s).usage.attacks = 0 :=
  ⟨rfl,rfl,rfl⟩

def shape (s : Frame) : Bool := Id.run do
  let cards := s.pilot.returns
  if !inMenu s then return cards.isEmpty && (old s).menu.isEmpty
  let some w := s.pilot.recovery? | return false
  let some p := s.people[s.owner]? | return false
  if s.prompt != 2 || s.phase != 5 || p.life != 0 || cards.isEmpty then return false
  if restoring s then
    return holder s == some s.actor && s.count == cards.length+1 && w.menu.isEmpty &&
      s.followUps.isEmpty && eligible w s.discard cards
  let [id] := cards | return false
  return s.actor == s.owner && (holder s).isSome && p.hand.contains id &&
    s.count == w.menu.length+1 && w.menu == actions s id &&
    s.followUps == (if Targeting.tag (Deck.face id) == 1 then List.range w.menu.length else [])

def route (s t : Frame) :=
  restoring s && s.generals[s.actor]?.any mayReturn && s.prompt == 2 && s.phase == 5 &&
    s.pilot.returns.any (fun i => t.transfers == [⟨i,1,3+4*s.owner,false⟩])

def issued (s t : Frame) (c : Command) : Option ReturnWindow :=
  let (possible,required) := sources s t c
  let played := if following s then ((old s).menu[c.choice]?).getD [] else []
  let menu := if following t then actions t (t.pilot.returns.headD Deck.size) else []
  if possible.isEmpty && required.isEmpty && played.isEmpty && !inMenu t then none
  else some ⟨possible,required,menu,played⟩

def answer (s t : Frame) (c : Command) : Bool := Id.run do
  if !inMenu s then return !following t
  if c.kind != 0 || s.actor != c.actor || c.choice >= s.count then return false
  if restoring s then
    let some id := s.pilot.returns[c.choice]? |
      return !following t && t.transfers.all (fun m => m.src != 1 || m.dst != 3+4*s.owner)
    return following t && t.turn == s.turn && t.owner == s.owner && t.pilot.returns == [id] &&
      t.transfers == [⟨id,1,3+4*s.owner,false⟩]
  let moved := t.transfers.any fun m => s.pilot.returns == [m.id] && m.src == 3+4*s.owner &&
    m.dst == 2 && !m.bottom
  return !following t && moved == ((old s).menu[c.choice]?).isSome

def accepts (s t : Frame) (c : Command) :=
  shape s && shape t && t.pilot.recovery? == issued s t c && answer s t c

theorem exact_window {s t c} (h : accepts s t c) :
    shape s ∧ shape t ∧ t.pilot.recovery? = issued s t c := by
  simp only [accepts,Bool.and_eq_true,beq_iff_eq] at h
  exact ⟨h.1.1.1,h.1.1.2,h.1.2⟩

end OpenSha.Gift.Recovery
