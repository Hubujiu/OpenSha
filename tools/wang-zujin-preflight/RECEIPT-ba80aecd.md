# Exact ba80aecd independent action anchor receipt

Candidate ba80aecd44b5e08589276bb148d16abfdb6cd4ca, verified CI
https://github.com/Hubujiu/OpenSha/actions/runs/52175917440
Windows Lean job https://github.com/Hubujiu/OpenSha/actions/runs/52175917440/job/161341786706
Host job https://github.com/Hubujiu/OpenSha/actions/runs/52175917440/job/161341786354
Both succeeded, all four prior host sub-scenarios re-ran.

Seed 0 108 moves, 主忠. Save SHA256
0b112bf33561b2621aec764652dd6a8966e4629054680e86988cd731ca6f6a5c.
Trace SHA256 8642d1ece7733bbd1b0a7c2beb86756210c04d64cb83a0bd0de9894be7618c27.
Seed 1 306 moves, 内奸. Save SHA256
cca3c3afcf8f02eab8c611aabb18c81db441d9d48c1986f6d6a066b2fb892878.
Trace SHA256 3b35a01454180230b9f39681d1df068497888d2edee3b12208dcfa7383128f8a.

414 genuine moves reconstructed; all six main branches and noReward.
14 local genuine rows accepted, 20 ordinary mutants rejected. The previously
known self-consistent source mutation (seed0 step36 seat4 -> seat0) remains
a local-only counterexample; an incorrect origin revision is another.
Independent lookup of genuine compact canonical action history rejected
both, 2/2. Trusted engine canonical stack reconstruction rejected 2/2.

Next stage pins BOTH exact known save digests BEFORE the archive is read.
The standalone digest validator emits the exact verified bytes to Lean,
which parses those bytes rather than reopening the unverified file. An
intentionally replaced action archive and matching forged claim are
tested: the old unpinned anchor can be made consistent, but digest binding
must reject the replacement. This does not prove the trusted engine's
whole effect semantics and is not an official registry or release.
