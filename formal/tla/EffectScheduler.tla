-------------------------- MODULE EffectScheduler --------------------------
EXTENDS EffectStack

CONSTANTS CheckAdmit, CheckDepth, CheckOrder, CheckRemoval, CheckRollback, CheckRestore
Guards == [admit |-> CheckAdmit, depth |-> CheckDepth, order |-> CheckOrder,
           remove |-> CheckRemoval]

(***************************************************************************
 One transaction, then a drain. The input stack is parked at depth 2.
 Reactions 3 and 4 are already above the insertion point when a batch of
 two continuations arrives. The host can rewrite one job, erase one job,
 or cancel any subset. It can pop any prefix before committing or receiving
 an invalid batch. A crash discards the candidate, never a committed prefix.

 'plan' is an independent, top-first ordering of tickets. It is updated by
 ticket identity, without using the queue implementation or its indices.
***************************************************************************)
Initial == Stack(<<1,2>>)
InitialOrder == <<2,1>>
InFlight == {"start","reactions","inserted","preview"}
VARIABLES phase, candidate, saved, plan, outage, online, late
vars == <<phase,candidate,saved,plan,outage,online,late>>

Init == /\ phase = "start" /\ candidate = Initial /\ saved = Initial
        /\ plan = InitialOrder /\ online = TRUE /\ outage = "none" /\ late = FALSE

Advance(e,order,next) ==
    /\ online /\ Allowed(candidate.pending,e,Guards)
    /\ candidate' = ApplyEdit(candidate,e,Guards)
    /\ plan' = order /\ phase' = next
    /\ UNCHANGED <<saved,outage,online,late>>

Nest == /\ phase = "start"
        /\ Advance(Push(<<3,4>>),<<4,3,2,1>>,"reactions")
ResumeBelow == /\ phase = "reactions"
               /\ Advance(Insert(2,<<5,6>>),<<4,3,6,5,2,1>>,"inserted")
Revise ==
    /\ phase = "inserted"
    /\ LET p == candidate.pending
       IN \/ \E i \in 1..Len(p) :
                \/ Advance(Replace(i-1,7),[j \in 1..Len(plan) |->
                        IF plan[j] = p[i] THEN 7 ELSE plan[j]],"preview")
                \/ Advance(Erase(i-1),SelectSeq(plan,LAMBDA x : x # p[i]),"preview")
          \/ \E kept \in SUBSET (1..6) :
                Advance(Retain([i \in 1..Len(p) |-> p[i] \in kept]),
                        SelectSeq(plan,LAMBDA x : x \in kept),"preview")
Preview == /\ phase = "preview" /\ Len(candidate.pending) > 0
           /\ Advance(Pop,plan,"preview")

Publish ==
    /\ online /\ phase = "preview" /\ phase' = "drain"
    /\ saved' = candidate
    /\ UNCHANGED <<candidate,plan,online,outage,late>>

Reject ==
    /\ online /\ phase = "preview"
    /\ LET bad == Push(<<8,0>>)
           admitted == Allowed(candidate.pending,bad,Guards)
           after == IF admitted THEN ApplyEdit(candidate,bad,Guards)
                    ELSE IF CheckRollback THEN saved ELSE candidate
       IN /\ candidate' = after /\ saved' = after /\ phase' = "aborted"
          /\ late' = (Len(candidate.delivered) > 0)
    /\ UNCHANGED <<plan,online,outage>>

Drain ==
    /\ online /\ phase = "drain" /\ Allowed(saved.pending,Pop,Guards)
    /\ saved' = ApplyEdit(saved,Pop,Guards) /\ candidate' = saved'
    /\ UNCHANGED <<phase,plan,outage,online,late>>
Done == online /\ (phase = "aborted" \/ (phase = "drain" /\ saved.pending = <<>>))

Crash ==
    /\ online /\ outage = "none" /\ ~Done
    /\ online' = FALSE /\ candidate' = Initial
    /\ outage' = IF phase = "drain"
                  THEN IF Len(saved.delivered) > 0 THEN "midDrain" ELSE "committed"
                  ELSE IF Len(candidate.delivered) > 0 THEN "midPreview" ELSE "candidate"
    /\ UNCHANGED <<phase,saved,plan,late>>
Recover ==
    /\ ~online /\ online' = TRUE
    /\ candidate' = IF CheckRestore THEN saved ELSE Initial
    /\ phase' = IF outage \in {"candidate","midPreview"} THEN "start" ELSE phase
    /\ plan' = IF outage \in {"candidate","midPreview"} THEN InitialOrder ELSE plan
    /\ UNCHANGED <<saved,outage,late>>
Progress == Nest \/ ResumeBelow \/ Revise \/ Preview \/ Publish \/ Reject \/ Drain \/ Recover
Next == Progress \/ Crash \/ (Done /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Progress)

ValidQueue(q) == /\ q.pending \in Seq(0..8) /\ q.delivered \in Seq(0..8)
TypeOK == /\ phase \in InFlight \cup {"aborted","drain"}
          /\ online \in BOOLEAN /\ outage \in {"none","candidate","committed","midPreview","midDrain"}
          /\ late \in BOOLEAN /\ plan \in Seq(1..7)
          /\ ValidQueue(candidate) /\ ValidQueue(saved)
Admitted == 0 \notin Members(candidate.pending \o candidate.delivered)
NoMint == /\ Distinct(candidate.pending \o candidate.delivered)
          /\ Distinct(saved.pending \o saved.delivered)
Unpublished == phase \in InFlight => saved = Initial
ExactRollback == phase = "aborted" => saved = Initial /\ candidate = Initial
Restored == online /\ phase = "drain" => candidate = saved
DispatchOrder == online /\ phase # "aborted" =>
                  candidate.delivered \o Reverse(candidate.pending) = plan
Terminated == <>Done
Recovered == (~online) ~> online
Consumed == (phase = "drain") ~> (Done /\ saved.delivered = plan)

\* Negated reachability targets are checked in separate TLC runs.
NoLateAbort == ~(phase = "aborted" /\ late)
NoRecoveredCommit == ~(Done /\ phase = "drain" /\ outage = "midDrain" /\ 7 \in Members(plan))
NoRetry == ~(Done /\ phase = "drain" /\ outage = "midPreview" /\ Len(plan) = 6)
=============================================================================
