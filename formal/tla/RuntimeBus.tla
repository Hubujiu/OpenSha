-------------------------- MODULE RuntimeBus ------------------------------
EXTENDS UnifiedScheduler, Json
CONSTANT TraceFile

(***************************************************************************
 Replay actual ruleset labels through UnifiedScheduler's unmodified actions.
 Its revision counts automatic steps as well as replies. A host stamp is
 the number of accepted external replies, so Issue binds the two clocks.
 A held client's packet keeps the serial assigned at that original Issue.
***************************************************************************)
Paths == TLCEval(JsonDeserialize(TraceFile))
VARIABLES path, cursor
replayVars == <<vars, path, cursor>>
Steps == Paths[path].steps
Complete == cursor > Len(Steps)
Start == /\ Init /\ path \in 1..Len(Paths) /\ cursor = 1

\* The same client can answer the same key twice with the same value.
\* Match a delivery to its outstanding issue, never an older consumed one.
Outstanding(t,i) ==
    \A j \in (i+1)..(cursor-1) :
        LET next == Steps[j]
        IN next.op \in {"issue","reply","reject"} =>
           next.client # t.client \/ next.key # t.key
Issued(t) ==
    \E i \in 1..(cursor-1) :
        LET earlier == Steps[i]
        IN IF earlier.op = "issue"
           THEN /\ earlier.stamp = t.stamp /\ earlier.client = t.client
                /\ Outstanding(t,i)
                /\ earlier.seat = t.seat /\ earlier.key = t.key /\ earlier.answer = t.answer
           ELSE FALSE
Deliver(t) ==
    /\ Issued(t)
    /\ \E r \in requests :
         /\ r.client = t.client /\ r.seat = t.seat /\ r.answer = t.answer /\ r.key = t.key
         /\ IF t.op = "reply" THEN Reply(r) ELSE Reject(r)
Observe(t) ==
    /\ online /\ t.done = Finished /\ t.stamp = Len(machine.answers)
    /\ t.stack = machine.stack /\ t.payments = machine.payments
    /\ IF t.done THEN t.actor = 0 ELSE Waiting /\ t.actor = Owner(Top.key)
    /\ UNCHANGED vars
Signal(t) ==
    /\ t.key = Top.key
    /\ IF t.child = 0
       THEN /\ (Top.key = 2 \/ ~Paths[path].nested)
            /\ NoChild
       ELSE /\ Paths[path].nested /\ t.child = 2
            /\ Nest(t.child)
\* TLC cannot compare values of different base types. Reject non-Booleans
\* on the JSON boundary before invoking the typed Issue relation.
Action(t) ==
    CASE t.op = "observe" -> Observe(t)
      [] t.op = "issue" -> /\ ToJson(t.answer) \in {"true","false"}
                           /\ Waiting /\ t.key = Top.key /\ t.stamp = Len(machine.answers)
                           /\ Issue(t.client,t.seat,t.answer)
      [] t.op \in {"reply","reject"} -> Deliver(t)
      [] t.op = "pay" -> t.key = Top.key /\ Pay
      [] t.op = "signal" -> Signal(t)
      [] t.op = "return" -> t.key = Top.key /\ Return
      [] t.op = "crash" -> Crash
      [] t.op = "recover" -> Recover
      [] OTHER -> FALSE

Consume == /\ ~Complete /\ Action(Steps[cursor])
           /\ cursor' = cursor + 1 /\ UNCHANGED path
ReplayNext == Consume \/ (Complete /\ UNCHANGED replayVars)
Replay == Start /\ [][ReplayNext]_replayVars /\ WF_replayVars(Consume)
CanConsume ==
    IF Complete THEN Finished /\ requests = {} /\ crashes = 1
    ELSE ENABLED Action(Steps[cursor])
\* The CheckActive mutation must fail on the injected recursive signal.
\* A different admissible corruption cannot satisfy that negative control.
RejectInjected(reentry) ==
    ~Complete =>
        LET bad == Steps[cursor].negative
        IN \A i \in 1..Len(bad) :
            ((bad[i].name = "active-reentry") = reentry) => ~ENABLED Action(bad[i])
RejectActiveReentry == RejectInjected(TRUE)
RejectCorruptions == RejectInjected(FALSE)
EveryLabelConsumed == <>Complete
===========================================================================
