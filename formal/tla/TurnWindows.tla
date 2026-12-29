--------------------------- MODULE TurnWindows ----------------------------
EXTENDS DecisionWindows
CONSTANTS CheckOwner, CheckQuota, CheckTop, CheckLifetime, CheckExpiry
Guards == [owner |-> CheckOwner, quota |-> CheckQuota, top |-> CheckTop,
           lifetime |-> CheckLifetime, expire |-> CheckExpiry]

VARIABLES window, answeredBy, requestedBy, popped, active
vars == <<window, answeredBy, requestedBy, popped, active>>
Init == /\ window \in Initial
        /\ answeredBy = Nobody /\ requestedBy = Nobody
        /\ popped = 0 /\ active = 0

Answer(c) ==
    /\ Allowed(window,c,Guards)
    /\ window' \in Advance(window,c,Guards)
    /\ answeredBy' = c.actor
    /\ requestedBy' = window.actor
    /\ active' = window.offered
    /\ popped' = IF window.ask = "resolve"
                 THEN CHOOSE r \in {window.pending[i] : i \in 1..Len(window.pending)} :
                          r \notin {window'.pending[j] : j \in 1..Len(window'.pending)}
                 ELSE 0
Progress ==
    \E op \in Operations(window), seat \in Seats :
        Answer([Reply(window,op) EXCEPT !.actor = seat])
Next == Progress \/ (Done(window) /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

TypeOK == /\ window.revision \in Nat /\ window.turn \in 0..1
          /\ window.phase \in {"judge","play","end"}
          /\ window.actor \in Seats \cup {Nobody}
          /\ window.ask \in {"clear","counter","rescue","interrupt","replace","price",
                               "market","resolve","play","return","use","show","closed"}
          /\ window.pending \in Seq(1..3) /\ window.parked \in Seq(1..3)
          /\ window.receipt \in {"none","pending","settled","expired"}
          /\ window.hits \in 0..1 /\ window.reward \in 0..1
OwnerOnly == answeredBy = requestedBy
Quota == /\ window.used = window.paid /\ window.used \in 0..1
         /\ (window.ask = "clear" => window.used = 0)
Lifo == popped = active
TurnLifetime == /\ (window.phase = "end" => window.blocked)
                /\ (window.turn = 1 => ~window.blocked)
TerminalExpiry == window.ended =>
    /\ window.ask = "closed" /\ window.actor = Nobody /\ window.receipt = "expired"
    /\ window.reward = 0 /\ window.settled = 0 /\ window.returns = 0
HeldExactly == /\ window.pending = window.parked \o
                     (IF window.offered = 0 THEN <<>> ELSE <<window.offered>>)
               /\ window.returns = (IF window.receipt = "pending" THEN 1 ELSE 0)
               /\ window.settled = (IF window.receipt = "settled" THEN 1 ELSE 0)
               /\ window.reward = (IF window.settled = 1 /\ window.hits = 0 THEN 1 ELSE 0)
               /\ (Done(window) => window.pending = <<>> /\ window.returns = 0)
EventuallyDone == <>Done(window)
EveryParentResumesOrExpires == (window.receipt = "pending") ~> (window.receipt \in {"settled","expired"})
EveryChildReturns == (Len(window.pending) = 2) ~> (window.pending = <<>>)
===========================================================================
