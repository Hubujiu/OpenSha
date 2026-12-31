--------------------------- MODULE EffectSettlement -------------------------
EXTENDS Naturals, Sequences, FiniteSets

(***************************************************************************
 One candidate submission as in OpenSha.EffectSettlement. An older pending
 pair races one interrupt over a public card and a fee. A single external
 life change may occur before any pop. Jobs name cards, not reservations.
 Only the candidate mutates before successful publication. The saved state
 includes pending work and receipts, even if a rejected candidate ran many
 valid jobs. The audit reconstructs pre-pop positions from the receipts.
***************************************************************************)
CONSTANTS CheckSource, CheckDebit, CheckLife, CheckRequired, CheckRollback
VARIABLES initial, work, saved, phase, child, insertedAt, changedAt
vars == <<initial, work, saved, phase, child, insertedAt, changedAt>>

Seats == 0..1
Cards == 0..1
Hand(s) == 3 + 4*s
Discard == 1
Processing == 2
Zones == {Discard, Processing, Hand(0), Hand(1)}
UnchangedLife == 5
Job(id, op, seat, card, required) ==
    [id |-> id, op |-> op, seat |-> seat, card |-> card, required |-> required]
Acquire(id, seat, zone, required) ==
    Job(id, IF zone = Processing THEN "claim" ELSE "recover", seat, 0, required)
Debit(id) == Job(id, "discard", 0, 1, TRUE)
Base(zone, required, firstPay) ==
    LET take == Acquire(1, 0, zone, required)
    IN [life |-> [s \in Seats |-> "alive"],
        zones |-> [c \in Cards |-> IF c = 0 THEN zone ELSE Hand(0)],
        pending |-> IF firstPay THEN <<Debit(2), take>> ELSE <<take, Debit(2)>>,
        log |-> <<>>]
Initials == {Base(z, r, p) : z \in {Processing, Discard}, r,p \in BOOLEAN}

\* The list of push arguments is bottom-first. A recovery issued before
\* a debit in a single push can succeed only after that debit settles.
Children ==
    LET take == Acquire(3, 1, initial.zones[0], FALSE)
        pay == Debit(4)
        recover == Job(5, "recover", 1, 1, FALSE)
    IN {<<take>>, <<pay>>, <<recover>>, <<take, pay>>, <<pay, take>>,
        <<recover, pay>>, <<take, recover>>, <<recover, take>>}
Reverse(xs) == [i \in 1..Len(xs) |-> xs[Len(xs)+1-i]]
Source(j) == CASE j.op = "claim" -> Processing
               [] j.op = "recover" -> Discard
               [] OTHER -> Hand(j.seat)
Destination(j) == IF j.op = "discard" THEN Discard ELSE Hand(j.seat)
Active == phase = "working" /\ work.pending # <<>>

Init == /\ initial \in Initials /\ work = initial /\ saved = initial
        /\ phase = "working" /\ child = <<>> /\ insertedAt = 0
        /\ changedAt = UnchangedLife

Interrupt ==
    /\ Active /\ child = <<>>
    /\ child' \in Children /\ insertedAt' = Len(work.log)
    /\ work' = [work EXCEPT !.pending = Reverse(child') \o @]
    /\ UNCHANGED <<initial,saved,phase,changedAt>>

ChangeLife ==
    /\ Active /\ changedAt = UnchangedLife
    /\ \E seat \in Seats, state \in {"dying","dead"} :
        work' = [work EXCEPT !.life[seat] = state]
    /\ changedAt' = Len(work.log)
    /\ UNCHANGED <<initial,saved,phase,child,insertedAt>>

CanMove(j) ==
    /\ (~CheckLife \/ work.life[j.seat] # "dead")
    /\ (work.zones[j.card] = Source(j) \/
        (IF j.op = "discard" THEN ~CheckDebit ELSE ~CheckSource))
Pop ==
    /\ Active
    /\ UNCHANGED <<initial,child,insertedAt,changedAt>>
    /\ LET j == Head(work.pending)
           move == CanMove(j)
       IN IF ~move /\ (j.op = "discard" \/ (CheckRequired /\ j.required))
          THEN /\ phase' = "rejected"
               /\ saved' = IF CheckRollback THEN initial ELSE work
               /\ UNCHANGED work
          ELSE /\ work' = [work EXCEPT !.pending = Tail(@),
                      !.log = Append(@, [job |-> j, committed |-> move]),
                      !.zones[j.card] = IF move THEN Destination(j) ELSE @]
               /\ UNCHANGED <<phase,saved>>

Publish ==
    /\ phase = "working" /\ work.pending = <<>>
    /\ phase' = "accepted" /\ saved' = work
    /\ UNCHANGED <<initial,work,child,insertedAt,changedAt>>
Progress == Pop \/ Publish
Next == Interrupt \/ ChangeLife \/ Progress \/ (phase # "working" /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

JobType == [id : 1..5, op : {"claim","recover","discard"}, seat : Seats,
            card : Cards, required : BOOLEAN]
TypeOK ==
    /\ phase \in {"working","accepted","rejected"}
    /\ work.life \in [Seats -> {"alive","dying","dead"}]
    /\ work.zones \in [Cards -> Zones]
    /\ work.pending \in Seq(JobType)
    /\ work.log \in Seq([job : JobType, committed : BOOLEAN])
    /\ insertedAt \in 0..1 /\ changedAt \in (0..3) \cup {UnchangedLife}
    /\ Len(work.log) + Len(work.pending) <= 4
    /\ child \in Children \cup {<<>>}

Indices == 1..Len(work.log)
Request(i) == work.log[i].job
Moved(i) == work.log[i].committed
RECURSIVE Zone(_, _)
Zone(card, n) ==
    IF n = 0 THEN initial.zones[card]
    ELSE IF Moved(n) /\ Request(n).card = card THEN Destination(Request(n))
         ELSE Zone(card, n-1)
Before(i) == Zone(Request(i).card, i-1)
Died(i) == changedAt < i /\ work.life[Request(i).seat] = "dead"

FreshAcquisition == \A i \in Indices :
    Moved(i) /\ Request(i).op # "discard" => Before(i) = Source(Request(i))
OwnedDebit == \A i \in Indices :
    Moved(i) /\ Request(i).op = "discard" => Before(i) = Hand(Request(i).seat)
LiveCommit == \A i \in Indices : Moved(i) => ~Died(i)
OptionalExpiry == \A i \in Indices : ~Moved(i) =>
    /\ ~Request(i).required
    /\ Died(i) \/ Before(i) # Source(Request(i))
ExactRollback == phase = "rejected" => saved = initial
Publication ==
    /\ (phase = "working" => saved = initial)
    /\ (phase = "accepted" => work.pending = <<>> /\ saved = work)
RejectedCause == phase = "rejected" =>
    LET j == Head(work.pending)
    IN j.required /\ (work.life[j.seat] = "dead" \/ work.zones[j.card] # Source(j))
Ledger ==
    /\ \A c \in Cards : work.zones[c] = Zone(c, Len(work.log))
    /\ Cardinality({i \in Indices : Moved(i) /\ Request(i).card = 0}) <= 1
    /\ Cardinality({i \in Indices : Moved(i) /\ Request(i).op = "discard"}) <= 1
Order ==
    [i \in Indices |-> Request(i)] \o work.pending =
        SubSeq(initial.pending, 1, insertedAt) \o Reverse(child) \o
        SubSeq(initial.pending, insertedAt+1, Len(initial.pending))

Finished == <>(phase # "working")
ChildActive == Active /\ child # <<>> /\ Len(work.log) < insertedAt + Len(child)
ChildSettles == ChildActive ~> (~ChildActive)

\* Separate reachability checks under the full policy.
Seen(id, move) == \E i \in Indices : Request(i).id = id /\ Moved(i) = move
NoProcessingRace == ~(phase = "accepted" /\ initial.zones[0] = Processing /\
    Seen(3, TRUE) /\ Seen(1, FALSE) /\ work.life[1] = "dying" /\ changedAt = 0)
NoDiscardRace == ~(phase = "accepted" /\ initial.zones[0] = Discard /\
    Seen(3, TRUE) /\ Seen(1, FALSE) /\ Seen(5, TRUE) /\ Seen(2, TRUE))
NoSpentRollback == ~(phase = "rejected" /\ Head(work.pending).id = 2 /\
    Seen(4, TRUE) /\ Seen(5, TRUE) /\ Seen(1, TRUE) /\
    work.life # initial.life /\ work.zones[1] = Hand(1) /\ saved = initial)
=============================================================================
