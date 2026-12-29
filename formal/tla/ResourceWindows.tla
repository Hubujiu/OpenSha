------------------------ MODULE ResourceWindows ----------------------------
EXTENDS Naturals, FiniteSets, Sequences

(***************************************************************************
 A private two-card choice, a competing debit, and a nested response during
 settlement. Every durable transition corresponds to a decision boundary.
 Private material IDs become public only after an atomic, revalidated pay.
 The competing debit models a card leaving the owner's hand before pay.
***************************************************************************)
CONSTANTS CheckAvailable, CheckBarrier, CheckVisibility, CheckCommit, CheckRecovery, MaxCrashes
VARIABLES live, saved, online, crashes, recoveredPending
vars == <<live, saved, online, crashes, recoveredPending>>
Cards == 0..2
Pairs == {<<a,b>> : a,b \in Cards} \ {<<a,a>> : a \in Cards}
Stages == {"select", "review", "pay", "respond", "resume", "done", "cancel"}
Ids(q) == {q[i] : i \in 1..Len(q)}
Initial == [stage |-> "select", hand |-> Cards, spent |-> {}, chosen |-> <<>>,
            public |-> <<>>, paid |-> <<>>, held |-> <<>>, placed |-> <<>>,
            pending |-> FALSE, early |-> FALSE, answered |-> 0, turn |-> 1]
Init == /\ live = Initial /\ saved = Initial /\ online = TRUE /\ crashes = 0 /\ recoveredPending = FALSE
Commit(m) == /\ live' = m
             /\ saved' = IF CheckCommit THEN m ELSE live
             /\ UNCHANGED <<online, crashes, recoveredPending>>
Choose(pair) ==
    /\ online /\ live.stage = "select"
    /\ Commit([live EXCEPT !.chosen = pair, !.stage = "review",
                      !.public = IF CheckVisibility THEN <<>> ELSE pair])
Compete(set) ==
    /\ online /\ live.stage = "review"
    /\ set \subseteq live.hand /\ Cardinality(set) <= 1
    /\ Commit([live EXCEPT !.hand = @ \ set, !.spent = set, !.stage = "pay"])
Cancel ==
    /\ online /\ live.stage \in {"review","pay"}
    /\ Commit([live EXCEPT !.stage = "cancel", !.chosen = <<>>, !.public = <<>>])
Pay ==
    /\ online /\ live.stage = "pay"
    /\ (~CheckAvailable \/ Ids(live.chosen) \subseteq live.hand)
    /\ Commit([live EXCEPT !.stage = "respond", !.hand = @ \ Ids(live.chosen),
               !.public = live.chosen, !.paid = live.chosen, !.held = live.chosen, !.pending = TRUE])
Answer ==
    /\ online /\ live.stage = "respond" /\ live.pending
    /\ Commit([live EXCEPT !.stage = "resume", !.pending = FALSE, !.answered = @ + 1])
Settle ==
    /\ online /\ live.stage \in {"respond","resume"}
    /\ (~CheckBarrier \/ ~live.pending)
    /\ LET last == Len(live.held) = 1
       IN Commit([live EXCEPT !.placed = Append(@, Head(live.held)), !.held = Tail(@),
                  !.early = @ \/ live.pending, !.pending = ~last,
                  !.stage = IF last THEN "done" ELSE "respond"])
Finish == online /\ live.stage \in {"done", "cancel"}
Turn ==
    /\ Finish /\ live.turn = 1
    /\ Commit([live EXCEPT !.turn = 2])
Crash ==
    /\ online /\ live.turn = 1 /\ crashes < MaxCrashes
    /\ online' = FALSE /\ crashes' = crashes + 1 /\ live' = Initial
    /\ UNCHANGED <<saved, recoveredPending>>
Recover ==
    /\ ~online /\ online' = TRUE
    /\ live' = (IF CheckRecovery \/ ~saved.pending THEN saved ELSE Initial)
    /\ saved' = live'
    /\ recoveredPending' = (recoveredPending \/ saved.pending)
    /\ UNCHANGED crashes
Progress == (\E pair \in Pairs : Choose(pair)) \/ (\E set \in SUBSET Cards : Compete(set))
            \/ Cancel \/ Pay \/ Answer \/ Settle \/ Turn \/ Recover
Next == Progress \/ Crash \/ (Finish /\ live.turn = 2 /\ UNCHANGED vars)
Unfair == Init /\ [][Next]_vars
Spec == Unfair /\ WF_vars(Progress)

TypeOK == /\ saved.stage \in Stages
          /\ saved.chosen \in Pairs \cup {<<>>}
          /\ saved.hand \subseteq Cards /\ saved.spent \subseteq Cards
          /\ saved.pending \in BOOLEAN /\ saved.early \in BOOLEAN
          /\ saved.turn \in 1..2 /\ saved.answered \in 0..2
          /\ saved.paid \in Pairs \cup {<<>>}
          /\ saved.held \in Seq(Cards) /\ saved.placed \in Seq(Cards)
          /\ crashes \in 0..MaxCrashes /\ online \in BOOLEAN
SavedExactly == online => live = saved
PrivateChoice == saved.public = saved.paid
ExclusiveDebit == Ids(saved.paid) \cap saved.spent = {}
AllOrNothing == /\ saved.paid = saved.placed \o saved.held
                /\ (saved.stage \in {"done","respond","resume"} => saved.paid = saved.chosen)
                /\ (saved.stage \in {"select","review","pay","cancel"} => saved.paid = <<>>)
PhysicalConservation ==
    /\ saved.hand \cup saved.spent \cup Ids(saved.held) \cup Ids(saved.placed) = Cards
    /\ Cardinality(saved.hand) + Cardinality(saved.spent) + Len(saved.held) + Len(saved.placed)
        = Cardinality(Cards)
NestedBarrier == /\ ~saved.early
                 /\ (saved.stage = "respond" <=> saved.pending)
                 /\ saved.answered = Len(saved.placed) + IF saved.stage = "resume" THEN 1 ELSE 0
TurnBoundary == saved.turn = 2 => (~saved.pending /\ saved.held = <<>> /\ saved.stage \in {"done","cancel"})
\* A new transaction after a reset must not count as a restored payment.
RecoverExact == [][(~online /\ online') => (live' = saved /\ saved' = saved)]_vars
Finished == <>(online /\ live.turn = 2)
ResponseProgress == (online /\ live.pending) ~> (online /\ ~live.pending)
\* Reachability targets checked in dedicated runs, to rule out vacuity.
NoRecoveredSettlement == ~(recoveredPending /\ saved.stage = "done" /\ saved.answered = 2)
NoConflictingChoice == ~(saved.stage = "pay" /\ Ids(saved.chosen) \cap saved.spent # {})
=============================================================================
