--------------------------- MODULE TurnWindows ----------------------------
EXTENDS DecisionWindows
CONSTANTS CheckOwner, CheckSerial, CheckQuota, CheckTop, CheckLifetime, CheckExpiry
Guards == [owner |-> CheckOwner, serial |-> CheckSerial, quota |-> CheckQuota,
           top |-> CheckTop,
           lifetime |-> CheckLifetime, expire |-> CheckExpiry]

VARIABLES window, answeredBy, requestedBy, serial, popped, active, packet, delivery
core == <<window, answeredBy, requestedBy, serial, popped, active>>
vars == <<core, packet, delivery>>
Empty == [actor |-> Nobody, revision |-> 0, op |-> "none"]
Init == /\ window \in Initial
        /\ answeredBy = Nobody /\ requestedBy = Nobody
        /\ serial = 0 /\ popped = 0 /\ active = 0
        /\ packet = Empty /\ delivery = "idle"

Answer(c) ==
    /\ Allowed(window,c,Guards)
    /\ window' \in Advance(window,c,Guards)
    /\ answeredBy' = c.actor
    /\ requestedBy' = window.actor
    /\ serial' = c.revision
    /\ active' = window.offered
    /\ popped' = IF window.ask = "resolve"
                 THEN CHOOSE r \in {window.pending[i] : i \in 1..Len(window.pending)} :
                          r \notin {window'.pending[j] : j \in 1..Len(window'.pending)}
                 ELSE 0

\* One other client can capture a legal alternative at any decision. It may
\* win, arrive during a child, after a return to the same actor and command
\* shape, or after terminal expiry. Keep its original revision throughout.
Queue ==
    /\ delivery = "idle"
    /\ \E op \in Operations(window) : packet' = Reply(window,op)
    /\ delivery' = "queued"
    /\ UNCHANGED core
Immediate ==
    /\ \E op \in Operations(window), seat \in Seats :
        Answer([Reply(window,op) EXCEPT !.actor = seat])
    /\ UNCHANGED <<packet, delivery>>
Deliver ==
    /\ delivery = "queued"
    /\ packet' = Empty
    /\ IF Allowed(window,packet,Guards)
       THEN /\ Answer(packet) /\ delivery' = "won"
       ELSE /\ UNCHANGED core
            /\ delivery' = IF window.ended THEN "expired"
                           ELSE IF packet.actor = window.actor /\ packet.op \in Operations(window)
                                THEN "stale" ELSE "displaced"
Finished == Done(window) /\ packet = Empty
Progress == Immediate \/ Deliver
Next == Progress \/ Queue \/ (Finished /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

TypeOK == /\ window.revision \in Nat /\ window.turn \in 0..1
          /\ window.phase \in {"judge","play","end"}
          /\ window.actor \in Seats \cup {Nobody}
          /\ window.ask \in {"clear","counter","rescue","interrupt","replace","price",
                               "market","resolve","play","return","use","show","closed"}
          /\ window.pending \in Seq(1..3) /\ window.parked \in Seq(1..3)
          /\ window.receipt \in {"none","pending","settled","expired"}
          /\ window.hits \in 0..1 /\ window.reward \in 0..1
          /\ (delivery = "queued" <=> packet # Empty)
          /\ packet.revision <= window.revision
OwnerOnly == answeredBy = requestedBy
CurrentAnswer == window.revision = 0 \/ serial + 1 = window.revision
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
EventuallyDone == <>Finished
EveryPacketDelivered == (packet # Empty) ~> (packet = Empty)
\* Reachability checks require a genuine same-owner collision and a packet
\* delivered after a fatal interruption. Neither guard is weakened.
NoStaleCollision == delivery # "stale"
NoLateDelivery == delivery # "expired"
EveryParentResumesOrExpires == (window.receipt = "pending") ~> (window.receipt \in {"settled","expired"})
EveryChildReturns == (Len(window.pending) = 2) ~> (window.pending = <<>>)
===========================================================================
