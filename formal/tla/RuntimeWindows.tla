------------------------- MODULE RuntimeWindows ----------------------------
EXTENDS DecisionWindows, Json, TLC

(***************************************************************************
 Data is emitted by tools/runtime-windows.mjs from actual trySubmit calls.
 Check every index, including rejected attempts and the last observation.
 The search cursor is separate from the game revision. No observation is a
 guard on Next, so a bad transition cannot prune the rest of its trace.
***************************************************************************)
CONSTANT TraceFile
Data == TLCEval(JsonDeserialize(TraceFile))
VARIABLES scope, id, index
vars == <<scope,id,index>>
Trace == IF scope THEN Data.windows[id] ELSE Data.games[id]
At(path,k) == IF k = 0 THEN path.initial ELSE path.rows[k].next
Last == index = Len(Trace.rows)

Init == /\ scope \in BOOLEAN
        /\ id \in 1..(IF scope THEN Len(Data.windows) ELSE Len(Data.games))
        /\ index = 0
Visit == /\ ~Last /\ index' = index + 1 /\ UNCHANGED <<scope,id>>
Next == Visit \/ (Last /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Visit)
Complete == <>Last

\* Full games, including decisions outside the seven focused windows.
\* One external action can cross several phases or even several turns.
Rank == [turn |-> 0, prepare |-> 1, judge |-> 2, draw |-> 3,
         play |-> 4, discard |-> 5, end |-> 6]
ClockStep(s,t) ==
    /\ t.seat \in Seats
    /\ IF t.phase = "turn" THEN t.turn = s.turn + 1
       ELSE t.seat = s.seat /\ t.turn = s.turn /\ Rank[t.phase] > Rank[s.phase]
GameStep(s,r) ==
    LET t == r.next
        clocks == <<s.clock>> \o r.clocks
    IN /\ ~s.ended /\ r.revision = s.revision /\ r.actor = s.actor
       /\ t.revision = s.revision + 1
       /\ t.clock = clocks[Len(clocks)]
       /\ \A i \in 2..Len(clocks) : ClockStep(clocks[i-1],clocks[i])
       /\ (s.blocked => t.blocked = (s.clock.turn = t.clock.turn))
       /\ r.results = (IF t.ended THEN 1 ELSE 0)
GameBoundary(m,last) ==
    /\ m.ended = last
    /\ IF last THEN m.actor = Nobody /\ m.seats = <<>> /\ m.depth = 0
       ELSE m.actor \in Seats /\ m.seats = <<m.actor>>
GameAgreement ==
    ~scope =>
        LET state == At(Trace,index)
        IN /\ GameBoundary(state,Last) /\ state.revision = index
           /\ (index > 0 => GameStep(At(Trace,index-1),Trace.rows[index]))

\* Bind the seat renaming, relative clocks and observed responses back to
\* the same match at the exact revision, including across repeated rejects.
BoundToGame(w,m) ==
    LET game == Data.games[w.game]
        frame == At(game,w.start + m.revision)
    IN /\ frame.actor = (IF m.actor = Nobody THEN Nobody ELSE w.seats[m.actor+1])
       /\ frame.clock.turn = At(game,w.start).clock.turn + m.turn
       /\ frame.clock.phase = m.phase /\ frame.blocked = m.blocked
       /\ frame.ended = m.ended
WindowAgreement ==
    scope =>
        LET m == At(Trace,index)
        IN /\ BoundToGame(Trace,m)
           /\ (index = 0 => m \in Initial)
           /\ (Last => Done(m) /\ m.revision = Trace.stop - Trace.start)
           /\ (index > 0 =>
                 LET r == Trace.rows[index]
                     before == At(Trace,index-1)
                 IN /\ Step(before,r.command,r.accepted,r.next)
                    /\ (r.retimed =>
                          /\ ~r.accepted /\ r.command.revision < before.revision
                          /\ Step(before,[r.command EXCEPT !.revision = before.revision],
                                  TRUE,r.retimedNext)))
RejectCorruptions ==
    index > 0 =>
        LET r == Trace.rows[index]
            before == At(Trace,index-1)
        IN \A i \in 1..Len(r.negative) :
            LET bad == r.negative[i]
            IN IF scope THEN ~Step(before,bad.command,bad.accepted,bad.next)
               ELSE ~(GameBoundary(bad.next,Last) /\ GameStep(before,bad))
===========================================================================
