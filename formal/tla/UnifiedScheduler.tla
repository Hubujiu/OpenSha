------------------------- MODULE UnifiedScheduler -------------------------
EXTENDS Naturals, Sequences, FiniteSets, TLC

CONSTANTS MaxCrashes, CheckSerial, CheckActive, CheckReject

Keys == {1, 2}
Seats == {0, 1}
Clients == {0, 1}
Cards == {0, 1}
Owner(key) == key - 1
Frame(key) == [key |-> key, pc |-> 0]
Active(stack) == {stack[i].key : i \in 1..Len(stack)}
Unique(sequence) == Cardinality({sequence[i] : i \in 1..Len(sequence)}) = Len(sequence)

Initial == [revision |-> 0,
            stack |-> <<Frame(1)>>,
            completed |-> {},
            position |-> [card \in Cards |-> 0],
            payments |-> <<>>,
            answers |-> <<>>]

VARIABLES machine, durable, online, crashes, requests, issued
vars == <<machine, durable, online, crashes, requests, issued>>

Top == machine.stack[Len(machine.stack)]
Waiting == online /\ Len(machine.stack) > 0 /\ Top.pc \in {0, 3}
Finished == online /\ machine.stack = <<>>

Init == /\ machine = Initial
        /\ durable = Initial
        /\ online = TRUE
        /\ crashes = 0
        /\ requests = {}
        /\ issued = {}

Commit(next) == /\ machine' = next
                /\ durable' = next
                /\ UNCHANGED <<online, crashes>>

SetTop(pc) == [machine.stack EXCEPT ![Len(machine.stack)].pc = pc]

\* RuntimeBus can supply a label directly, outside ClientStep's enumeration.
Issue(client, seat, answer) ==
    /\ client \in Clients /\ seat \in Seats /\ answer \in BOOLEAN
    /\ Waiting
    /\ <<Top.key, Top.pc, client>> \notin issued
    /\ (client = 0 => seat = Owner(Top.key))
    /\ requests' = requests \cup {[key |-> Top.key, serial |-> machine.revision,
                                  seat |-> seat, answer |-> answer, client |-> client]}
    /\ issued' = issued \cup {<<Top.key, Top.pc, client>>}
    /\ UNCHANGED <<machine, durable, online, crashes>>

Valid(request) == Waiting /\ request.key = Top.key
    /\ request.seat = Owner(Top.key)
    /\ (~CheckSerial \/ request.serial = machine.revision)

Reply(request) ==
    /\ request \in requests
    /\ Valid(request)
    /\ LET receipt == [key |-> request.key, top |-> Top.key,
                       serial |-> request.serial, revision |-> machine.revision,
                       seat |-> request.seat]
           next == [machine EXCEPT !.revision = @ + 1,
                     !.stack = SetTop(IF Top.pc = 3 THEN 4 ELSE IF request.answer THEN 1 ELSE 2),
                     !.answers = Append(@, receipt)]
       IN Commit(next)
    /\ requests' = requests \ {request}
    /\ UNCHANGED issued

\* Keep stale requests deliverable even after the last frame has returned.
\* The negative control drops only that final cleanup.
Reject(request) ==
    /\ online
    /\ (CheckReject \/ ~Finished)
    /\ request \in requests
    /\ ~Valid(request)
    /\ requests' = requests \ {request}
    /\ UNCHANGED <<machine, durable, online, crashes, issued>>

Pay ==
    /\ online /\ Len(machine.stack) > 0 /\ Top.pc = 1
    /\ Top.key \notin {machine.payments[i] : i \in 1..Len(machine.payments)}
    /\ LET next == [machine EXCEPT !.revision = @ + 1,
                      !.position[0] = 1 - @,
                      !.payments = Append(@, Top.key), !.stack = SetTop(2)]
       IN Commit(next)
    /\ UNCHANGED <<requests, issued>>

Nest(key) ==
    /\ online /\ Len(machine.stack) > 0 /\ Top.pc = 2
    /\ key \notin machine.completed
    /\ (~CheckActive \/ key \notin Active(machine.stack))
    /\ Len(machine.stack) < 3
    /\ LET next == [machine EXCEPT !.revision = @ + 1,
                      !.stack = Append(SetTop(3), Frame(key))]
       IN Commit(next)
    /\ UNCHANGED <<requests, issued>>

NoChild ==
    /\ online /\ Len(machine.stack) > 0 /\ Top.pc = 2
    /\ LET next == [machine EXCEPT !.revision = @ + 1, !.stack = SetTop(3)]
       IN Commit(next)
    /\ UNCHANGED <<requests, issued>>

Return ==
    /\ online /\ Len(machine.stack) > 0 /\ Top.pc = 4
    /\ LET next == [machine EXCEPT !.revision = @ + 1,
                      !.completed = @ \cup {Top.key},
                      !.stack = SubSeq(@, 1, Len(@)-1)]
       IN Commit(next)
    /\ UNCHANGED <<requests, issued>>

Crash ==
    /\ online /\ ~Finished /\ crashes < MaxCrashes
    /\ online' = FALSE
    /\ machine' = Initial
    /\ crashes' = crashes + 1
    /\ UNCHANGED <<durable, requests, issued>>

Recover ==
    /\ ~online
    /\ online' = TRUE
    /\ machine' = durable
    /\ UNCHANGED <<durable, crashes, requests, issued>>

ClientStep == Waiting /\ \E c \in Clients, s \in Seats, a \in BOOLEAN : Issue(c, s, a)
AnswerStep == Waiting /\ \E request \in requests : Reply(request)
RejectStep == \E request \in requests : Reject(request)
Automatic == online /\ ~Waiting /\ (Pay \/ (\E key \in Keys : Nest(key)) \/ NoChild \/ Return)
Progress == ClientStep \/ AnswerStep \/ RejectStep \/ Automatic \/ Recover
Next == Progress \/ Crash \/ (Finished /\ UNCHANGED vars)

Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

MachineType(m) ==
    /\ m.revision \in Nat
    /\ m.stack \in Seq([key : Keys, pc : 0..4])
    /\ m.completed \subseteq Keys
    /\ m.position \in [Cards -> Seats]
    /\ m.payments \in Seq(Keys)
    /\ m.answers \in Seq([key : Keys, top : Keys, serial : Nat, revision : Nat, seat : Seats])

TypeOK == /\ MachineType(durable)
          /\ online \in BOOLEAN
          /\ crashes \in 0..MaxCrashes
          /\ (online => MachineType(machine))

LiveMatchesSaved == online => machine = durable
NoReentry == Unique([i \in 1..Len(durable.stack) |-> durable.stack[i].key])
SinglePayment == Unique(durable.payments)
CardConservation == DOMAIN durable.position = Cards
OwnerOnly == \A i \in 1..Len(durable.answers) :
    durable.answers[i].seat = Owner(durable.answers[i].key)
ExactContinuation == \A i \in 1..Len(durable.answers) :
    durable.answers[i].key = durable.answers[i].top
CurrentRevision == \A i \in 1..Len(durable.answers) :
    durable.answers[i].serial = durable.answers[i].revision
NoReplyReplay == \A i,j \in 1..Len(durable.answers) :
    i < j => durable.answers[i].revision < durable.answers[j].revision
CompletedNotActive == durable.completed \cap Active(durable.stack) = {}
EventuallyFinished == <>Finished
EventuallyDrained == <>(Finished /\ requests = {})
=============================================================================
