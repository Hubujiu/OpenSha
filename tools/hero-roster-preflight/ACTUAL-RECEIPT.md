# Actual exact roster preflight validation

Independent pure Node source fixed 860c52a8c0b40bbab90120a3f0c213d5218da979. Actual light push-only runner head 4278fdab369895c91e8f583259e009464272c5f8 differs from this source by the single workflow file; all three source/document file Git blobs exactly identical. [Actual run/job](https://github.com/Hubujiu/OpenSha/actions/runs/52141869283/job/161232470739) passed **6/6**, test process430.436609ms, no NSH or Lean installation. No full gameplay or media verdict inferred.

| Exact real input | Actual result | Measured Git text check |
|---|---|---:|
| original35 fixed 803e829 (self checkout, original tree) | accepted structure | 35.255 ms |
| original #81 f299dfd + actual CI checkout da125546, same tree 0716629d | rejected, exit2 | 26.463 ms test / 29.892 ms standalone CLI |
| repaired #87 340148 + actual CI checkout e61971b2, same tree b8c5382f | accepted structure, exit0 | 28.816 ms head self-check test / 31.754 ms actual checkout CLI |

All three fixed input reports and both actual CLI reports are in the JSON receipt (only error path/code, no local paths). Negative #81 identified stale historical totals/last-element assumption plus the actual early insertion in both registry and active order; malformed/duplicate/reordered/wrong-scope/wrong binding/mismatched checkout synthetic controls were exercised by the same six tests. Git equality and ancestry are part of the actual checkout claims, not guessed from candidate IDs.

Observed #81 log intervals: Lean install command start to verify command start8.383s; verify command start to failed test70.855s. That historical runner performed both because preflight was absent. A ~30ms narrow structural check would reject this exact input first, but is neither a promise of all failure detection nor an end-to-end 100x speedup. Different platforms/caches prevent timing ratio claims; complete code+proof and every per-version real gameplay/restore/negative/approval gate remain required. See separate #87 actual full-code proof receipt; this check does not replace it.

Future known-scope use must bind the new approved baseline and explicit exact allowed additions, add real positive and negative controls, use actual PR checkout tree evidence, and run before tool installations. Do not loosen equality or silently extend declared scopes; fail closed on unsupported shape for review. Do not reuse old #87 structural success to authorize a newer candidate. No formal hero signoff, rights, portrait quality, audio playback, actual dispatch, roster writes, main merge or deployment.
