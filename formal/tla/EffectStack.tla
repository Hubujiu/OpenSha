---------------------------- MODULE EffectStack ----------------------------
EXTENDS Naturals, Sequences, FiniteSets

(***************************************************************************
 One-based sequences with zero-based offsets, just like the JS edit API.
 A positive occurrence number denotes a job with a valid stable projection.
 Zero is reserved for a deliberately rejected job. Authorization itself is
 decided independently by OpenSha.EffectAuthority, before queue publication.
 The same edit relation serves the bounded scheduler and trace replay.
***************************************************************************)
Stack(p) == [pending |-> p, delivered |-> <<>>]
Edit(op, index, jobs, keep) == [op |-> op, index |-> index, jobs |-> jobs, keep |-> keep]
Push(jobs) == Edit("push",0,jobs,<<>>)
Insert(i,jobs) == Edit("insert",i,jobs,<<>>)
Replace(i,k) == Edit("replace",i,<<k>>,<<>>)
Erase(i) == Edit("erase",i,<<>>,<<>>)
Retain(mask) == Edit("retain",0,<<>>,mask)
Pop == Edit("pop",0,<<>>,<<>>)
Reverse(xs) == [i \in 1..Len(xs) |-> xs[Len(xs)+1-i]]
Members(xs) == {xs[i] : i \in 1..Len(xs)}
Distinct(xs) == Cardinality(Members(xs)) = Len(xs)
GuardsOn == [admit |-> TRUE, depth |-> TRUE, order |-> TRUE, remove |-> TRUE]

\* The typed operations share one record in the JSON trace. A spare slot
\* must have its unique empty representation. Otherwise a job attached to
\* a pop (or a mask attached to an insert) would be silently discarded.
Canonical(e) ==
    /\ DOMAIN e = {"op", "index", "jobs", "keep"}
    /\ e.index \in Nat
    /\ e.jobs \in Seq(Nat)
    /\ e.keep \in Seq(BOOLEAN)
    /\ (e.op \notin {"insert","replace","erase"} => e.index = 0)
    /\ (e.op \notin {"push","insert","replace"} => e.jobs = <<>>)
    /\ (e.op # "retain" => e.keep = <<>>)

Fits(p,e) ==
    /\ Canonical(e)
    /\ CASE e.op = "push" -> TRUE
         [] e.op = "insert" -> e.index <= Len(p)
         [] e.op = "replace" -> Len(e.jobs) = 1 /\ e.index < Len(p)
         [] e.op = "erase" -> e.index < Len(p)
         [] e.op = "retain" -> Len(e.keep) = Len(p)
         [] e.op = "pop" -> Len(p) > 0
         [] OTHER -> FALSE

Allowed(p,e,g) ==
    /\ Fits(p,e)
    /\ (~g.admit \/ (\A k \in 1..Len(e.jobs) : e.jobs[k] > 0))
    /\ (e.op = "pop" => p[Len(p)] > 0)

Splice(p,i,n,jobs) == SubSeq(p,1,i) \o jobs \o SubSeq(p,i+n+1,Len(p))
Survivors(p,mask) ==
    LET kept == SelectSeq([i \in 1..Len(p) |-> i], LAMBDA i : mask[i])
    IN [j \in 1..Len(kept) |-> p[kept[j]]]

ApplyEdit(q,e,g) ==
    LET p == q.pending
        a == e.jobs
    IN CASE e.op = "push" -> [q EXCEPT !.pending = p \o a]
         [] e.op = "insert" -> [q EXCEPT !.pending =
              IF g.depth THEN Splice(p,e.index,0,a) ELSE p \o a]
         [] e.op \in {"replace","erase"} -> [q EXCEPT !.pending = Splice(p,e.index,1,a)]
         [] e.op = "retain" -> [q EXCEPT !.pending =
              IF g.order THEN Survivors(p,e.keep) ELSE Reverse(Survivors(p,e.keep))]
         [] e.op = "pop" -> [q EXCEPT !.pending = IF g.remove THEN SubSeq(p,1,Len(p)-1) ELSE p,
                                       !.delivered = Append(@,p[Len(p)])]
=============================================================================
