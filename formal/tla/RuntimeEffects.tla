-------------------------- MODULE RuntimeEffects --------------------------
EXTENDS EffectStack, Json, TLC
CONSTANTS TraceFile, CheckAdmission, CheckDepth, CheckOrder, CheckRemoval

(***************************************************************************
 Each segment starts at a checkpoint from the running production reducer.
 Advance never uses an observation as a guard. Thus a single bad checkpoint
 cannot shorten an otherwise passing trace. A ticket is a positive label
 allocated to an occurrence *after* host authorization. The corresponding
 scope, program, card and seat projections are independently replayed by
 OpenSha.EffectTrace. Here we check editing and delivery order, not payloads.
***************************************************************************)
Data == TLCEval(JsonDeserialize(TraceFile))
G == [admit |-> CheckAdmission, depth |-> CheckDepth,
      order |-> CheckOrder, remove |-> CheckRemoval]

VARIABLES path, cursor
vars == <<path, cursor>>
Sample == Data.paths[path]
Done == cursor = Len(Sample.steps)
Initial == /\ path \in 1..Len(Data.paths)
           /\ cursor = 0

Before(i) == IF i = 1 THEN Sample.initial ELSE Sample.steps[i-1].after.pending
Current == Before(cursor+1)
Step == Sample.steps[cursor]
NextRow == /\ ~Done /\ cursor' = cursor+1 /\ UNCHANGED path
Next == NextRow \/ (Done /\ UNCHANGED vars)
Spec == Initial /\ [][Next]_vars /\ WF_vars(NextRow)

\* Clear the per-edit output list. The full ordered delivery list is
\* exactly the concatenation of these observations, including empty ones.
Predicts(p,e,out) ==
    IF Allowed(p,e,G) THEN ApplyEdit(Stack(p),e,G) = out ELSE FALSE

Tickets == /\ Distinct(Current)
           /\ \A i \in 1..Len(Current) : Current[i] > 0
ExactEdit == cursor > 0 => Predicts(Before(cursor),Step.edit,Step.after)
RejectBadEdit == cursor > 0 => ~Allowed(Before(cursor),Step.bad,G)
\* Keep the opcode unchanged in every malformed-input test. Even a
\* positive, otherwise authorized ticket may not occupy an unused slot.
RejectExtraArguments ==
    cursor > 0 =>
      LET p == Before(cursor)
          e == Step.edit
      IN /\ Step.bad.op = e.op
         /\ (e.op \notin {"insert","replace","erase"} =>
               ~Allowed(p,[e EXCEPT !.index = 1],G))
         /\ (e.op \notin {"push","insert","replace"} =>
               ~Allowed(p,[e EXCEPT !.jobs = <<1>>],G))
         /\ (e.op # "retain" => ~Allowed(p,[e EXCEPT !.keep = <<TRUE>>],G))
RejectFalseOutput == cursor > 0 => ~Predicts(Before(cursor),Step.edit,Step.tamper)
TraceDrained == <>Done
=============================================================================
