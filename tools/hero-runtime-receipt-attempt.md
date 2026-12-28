# Attempt-bound runtime index supplement (separate from #139)
 
Actual historical replay metadata: [run 52155807559](https://github.com/Hubujiu/OpenSha/actions/runs/52155807559) had two distinct jobs with identical checked-out merge SHA 62b8ef47a9ca1e03a6885a6473fc1947abe5cfc1:
 
* [first job 161277079681](https://github.com/Hubujiu/OpenSha/actions/runs/52155807559/job/161277079681): checked out that SHA; selected code/proof; install/proof workflow ended exit 1. No actual proof pass.
* [later job 161282853877](https://github.com/Hubujiu/OpenSha/actions/runs/52155807559/job/161282853877): exact same SHA; code/proof selected; actual PASS proof 325.5s; latest jobs API reports success with selected-check step success. The old logs did not have this supplemental manifest mechanism. No historical manifest, report or artifact is inferred from these jobs. The negative fixture uses the real run/job/checkout identifiers and synthetic report bytes, synthetic tree and synthetic proof receipt; not a re-run or reconstructed proof.

## New staged invocation
 
Before the actual proof driver writes any reports:
```sh
mkdir -p "$RUNNER_TEMP"
node "$helper" --candidate "$candidate" --receipt-dir "$fresh" --begin-attempt
# proof driver writes reportPilot JSON files directly into "$fresh".
# Do not copy old report files. The actual driver must not delete the marker.
```

Supply a non-existent attempt-local directory, preferably including GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT and GITHUB_JOB in its path. Creation is exclusive; directories cannot be reused even if empty; current environment identity and full checkout/tree match the marker; report files must not predate marker. These filesystem checks enforce normal trusted CI orchestration, not an adversarial ability to forge timestamps or copy arbitrary files. After the actual proof step succeeds:
 
```sh
node "$helper" --candidate "$candidate" --receipt-dir "$fresh" --write-manifest "$manifest"
# Retain manifest digest from exact successful job log. Upload only safe summaries.
node "$helper" --candidate "$candidate" --receipt-dir "$fresh" --manifest "$manifest" --manifest-sha "$manifestSha" > coverage.json
```

The manifest schema v2 records attempt and job key plus fresh marker digest. The manifest does **not** attest proof success. The upstream trusted coordinator independently observes the exact GitHub attempt and concrete numeric proof job ID, actual checkout/tree, proof step and job conclusion, and exact manifest digest in *that job's* log, then creates and independently pins an observed-proof-job/1 receipt:
 
```json
{"schema":"opensha-observed-proof-job/1","candidateCommit":"<full>","candidateTree":"<full>","executionCommit":"<full>","executionTree":"<full>","runId":"<actual>","runAttempt":"<actual>","jobKey":"<GITHUB_JOB>","jobId":"<provider-confirmed concrete job>","proofLogSha256":"<actual job log digest>","manifestSha256":"<logged digest>","conclusion":"success","proofStep":"success"}
```

Invoke index again with `--proof-receipt "$observed" --proof-receipt-sha "$observedSha" --require-proof-attempt`. Receipt identity mismatches are errors; v1 manifests can still index structural coverage but never receive proof-attempt credit. A v2 manifest without separately pinned evidence is attempt-unverified. This matches a trusted coordinator's receipt, not authenticity of a self-created one or a formal acceptance gate. No actual audio or formal hero approvals come from this index. No raw report or private content is exported.
