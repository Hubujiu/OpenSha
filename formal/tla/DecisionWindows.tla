------------------------- MODULE DecisionWindows ---------------------------
EXTENDS Naturals, Sequences, FiniteSets

(***************************************************************************
 Shared decision-boundary relation. A reduction runs until its next prompt
 or the end of the game. Seat 0 is the initiator of this scope. Seats 1..4
 denote distinct other players. Numbers for revisions and turns are offsets
 from the start of the scope. A handoff to normal play, or to judgement
 after declining the opening, ends the scope without ending the game.
***************************************************************************)
Seats == 0..4
Nobody == 5
Strict == [owner |-> TRUE, serial |-> TRUE, quota |-> TRUE, top |-> TRUE,
           lifetime |-> TRUE, expire |-> TRUE]

New(phase, ask) ==
    [revision |-> 0, turn |-> 0, phase |-> phase, ask |-> ask, actor |-> 0,
     blocked |-> FALSE, used |-> 0, paid |-> 0, settled |-> 0,
     receipt |-> "none", hits |-> 0, reward |-> 0, returns |-> 0,
     pending |-> <<>>, parked |-> <<>>, offered |-> 0, cancel |-> FALSE,
     ended |-> FALSE]
Initial ==
    {New("judge","clear"), [New("play","play") EXCEPT !.blocked = TRUE]}
    \cup {[New("play",ask) EXCEPT !.pending = <<ref>>, !.parked = <<ref>>]
           : ask \in {"counter","rescue"}, ref \in 1..2}

Done(m) == m.ended \/ (m.ask = "play" /\ ~m.blocked)
           \/ (m.ask = "counter" /\ m.pending = <<>>)
Ask(m,kind,seat) == [m EXCEPT !.ask = kind, !.actor = seat]
Reply(m,op) == [revision |-> m.revision, actor |-> m.actor, op |-> op]

(***************************************************************************
 An optional debit opens during judgement. A miss settles immediately.
 A hit can suspend the parent across a damage trigger, replacement judgement
 and payment, or across a dying window. A terminal interruption expires the
 receipt. The payment is never refunded or awarded a post-game reward.
***************************************************************************)
Settle(m) ==
    [Ask(m,"play",1) EXCEPT !.phase = "play", !.returns = 0, !.receipt = "settled",
                             !.settled = @ + 1, !.reward = IF m.hits = 0 THEN 1 ELSE 0]
Terminal(m,g) ==
    [Ask(m,"closed",Nobody) EXCEPT !.ended = TRUE, !.returns = 0,
        !.receipt = IF g.expire THEN "expired" ELSE @]
Debit(m) ==
    LET paid == [m EXCEPT !.used = @ + 1, !.paid = @ + 1]
        hit == [paid EXCEPT !.receipt = "pending", !.hits = 1, !.returns = 1]
    IN {Settle(paid), Ask(hit,"interrupt",1), Ask(hit,"rescue",0)}

(***************************************************************************
 A response to a counter or rescue can itself produce a fresh offer before
 an older offer runs. Keep the serial of every parked continuation. A counter
 may still have market recipients to visit before resuming the original use.
***************************************************************************)
Nest(m) ==
    LET ref == m.pending[1] + 1
    IN [Ask(m,"resolve",0) EXCEPT !.pending = Append(@,ref), !.offered = ref,
                                  !.cancel = m.ask = "counter"]
Resume(m) ==
    [Ask(m,"resolve",0) EXCEPT !.offered = m.pending[1], !.parked = <<>>]
Pop(m,i) ==
    LET rest == SubSeq(m.pending,1,i-1) \o SubSeq(m.pending,i+1,Len(m.pending))
        next == [m EXCEPT !.pending = rest, !.offered = 0, !.cancel = FALSE]
    IN IF rest = <<>> THEN Ask(next,"play",0)
       ELSE IF m.cancel THEN Ask(next,"market",1)
       ELSE Resume(next)
Resolve(m,g) ==
    {Pop(m,i) : i \in {j \in 1..Len(m.pending) : ~g.top \/ m.pending[j] = m.offered}}

(***************************************************************************
 The closing hook can transfer priority, then return it and offer another
 choice. Entering the end phase does not advance the turn clock.
***************************************************************************)
Close(m,g) ==
    [Ask(m,"return",1) EXCEPT !.phase = "end",
                               !.blocked = IF g.lifetime THEN @ ELSE FALSE]
Turn(m) ==
    [Ask(m,"play",2) EXCEPT !.phase = "play", !.turn = @ + 1, !.blocked = FALSE]

Operations(m) ==
    CASE Done(m) -> {}
      [] m.ask \in {"clear","interrupt"} -> {"accept","decline"}
      [] m.ask = "rescue" /\ m.receipt = "pending" -> {"pass","respond"}
      [] m.ask \in {"rescue","counter"} -> {"respond"}
      [] m.ask = "play" -> {"end"}
      [] m.ask = "replace" -> {"replace","decline"}
      [] m.ask = "price" -> {"pay"}
      [] OTHER -> {"choose"}
Allowed(m,c,g) ==
    /\ (~g.serial \/ c.revision = m.revision)
    /\ (~g.owner \/ c.actor = m.actor)
    /\ c.op \in Operations(m)

Dispatch(m,op,g) ==
    CASE m.ask = "clear" -> IF op = "decline" THEN {Ask(m,"counter",2)} ELSE Debit(m)
      [] m.ask = "interrupt" -> IF op = "decline" THEN {Settle(m)} ELSE {Ask(m,"replace",2)}
      [] m.ask = "replace" -> {Ask(m,"price",0), Settle(m)}
      [] m.ask = "price" -> {Settle(m)}
      [] m.ask = "rescue" /\ m.receipt = "pending" ->
           IF op = "pass" THEN {Terminal(m,g)} ELSE {Settle(m)}
      [] m.ask \in {"rescue","counter"} -> {Nest(m)}
      [] m.ask = "resolve" -> Resolve(m,g)
      [] m.ask = "market" ->
           IF m.actor = 1 THEN {Ask(m,"market",2), Resume(m)} ELSE {Resume(m)}
      [] m.ask = "play" -> {Close(m,g)}
      [] m.ask = "return" -> {Ask(m,"use",0), Ask(m,"show",0)}
      [] m.ask = "use" -> {Ask(m,"show",0)}
      [] m.ask = "show" -> {Turn(m)}

\* Rechecking the same judgement hook after an interruption must not issue
\* a second optional debit while the turn mark is already consumed.
Reopen(m,g) ==
    IF m.phase = "judge" /\ ~m.ended /\ m.receipt = "pending" /\ (~g.quota \/ m.used = 0)
    THEN {Ask(m,"clear",0)} ELSE {}
Advance(m,c,g) ==
    LET next == [m EXCEPT !.revision = @ + 1]
    IN UNION { {t} \cup Reopen(t,g) : t \in Dispatch(next,c.op,g) }

\* The runtime trace checker uses these same constructors with every guard
\* enabled. Rejection is an observable no-op, even after terminal expiry.
Step(m,c,accepted,t) ==
    IF Allowed(m,c,Strict) THEN accepted /\ t \in Advance(m,c,Strict)
    ELSE ~accepted /\ t = m
===========================================================================
