# Runtime receipt coverage index (read-only, optional after normal proof)

Why: exact candidate a566da41e10ad60bc79214d95f7bac5d953d363f (#113) really passed standard code/proof; run 52165285975 exposes 869/869 and proof pass, but artifacts endpoint returned an empty list. Existing `tools/hero-evidence.mjs` already writes detailed `reportPilot` files under `.nsh/ci/reports/hero-pilots` during actual drivers, and #41 hero-matrix already inventories declarations. This index does not duplicate either driver or formal acceptance gate. It makes the retained-vs-missing evidence explicit for the exact registered scope, checks existing report shape/digests and emits a safe compact address index without writing to the repository or rerunning games/proof.

## Current historical 49 scan

Actual helper candidate `16e2ce128baab74418fad9f3b51a30802176f345`, [CI 52186923813](https://github.com/Hubujiu/OpenSha/actions/runs/52186923813) job 161377349469 success, 4/4 tests. Exact registered scope at a566, not the later 50 candidate: 49 versions, 6 exact delivery JSON present in the fixed candidate tree, 35 integration JSON, 30 declaration-structure valid, 14 missing candidate integration records, 5 invalid/incomplete declarations. No actual runtime report directory/manifest was retained from the prior run: 49 missing, 0 digest-bound. This is **missing retained evidence only**, not zero development, not zero native rule tests, and not a claim no external H1/H2/H3 delivery exists. Actual #131 route-only evidence from ad8bb73 is an explicitly different candidate, 6 public branch address matches in two existing declarations, not an exact a566 run or device audio. Formal accepted=0; strict runtime-complete mode actual exit 1. Safe JSON-only artifact [18007350503](https://github.com/Hubujiu/OpenSha/actions/runs/52186923813/artifacts/18007350503) (7,104-byte ZIP; SHA256 a833e835cb5747b03f52271a1aa9c762ad719feeae8161bd9c86060a3913bff7), no raw report/audio/media/handcards/subtitle text. This historic scan must not be treated as current 50 inventory.

## Optional next successful standard CI run (no additional proof)

After the usual success path of `node tools/ci.mjs --plan` where proof actually ran, invoke this independent tool from the tested candidate checkout. To avoid changing the tested candidate tree, copy only the reviewed script from its fixed helper commit into the CI temp directory with a blobless Git fetch. The script imports the exact checkout's engine and pilot registry using the current working directory. Use the real candidate source commit; actual checkout HEAD may be GitHub’s merge commit only if its full Git tree equals candidate tree.

Example PowerShell post-proof step, where `INDEX_TOOL_SHA` is an independently reviewed exact helper commit, `CANDIDATE_SHA` is exact intended candidate commit and `GITHUB_RUN_ID` is provided by CI:

```powershell
git fetch --depth=1 --filter=blob:none --no-tags origin $env:INDEX_TOOL_SHA $env:CANDIDATE_SHA
$tool = "$env:RUNNER_TEMP/hero-runtime-receipt-index.mjs"
git cat-file blob "$($env:INDEX_TOOL_SHA):tools/hero-runtime-receipt-index.mjs" > $tool
$dir = ".nsh/ci/reports/hero-pilots"
$manifest = "$env:RUNNER_TEMP/runtime-report-manifest.json"
$index = "$env:RUNNER_TEMP/runtime-coverage-index.json"
$meta = node $tool --candidate $env:CANDIDATE_SHA --receipt-dir $dir --write-manifest $manifest
$meta = $meta | ConvertFrom-Json
node $tool --candidate $env:CANDIDATE_SHA --receipt-dir $dir --manifest $manifest --manifest-sha $meta.manifestSha256 > $index
```

Upload **only** these two JSON summaries (not the input directory or raw traces). The manifest contains exact candidate/source tree, actual execution HEAD/tree, CI run ID, report-present flag and per-version byte SHA, not report filenames or contents. The manifest writer rejects a different actual tree and does not overwrite an existing file. A manifest is a snapshot of the retained bytes, not independent evidence of proof success; coordinator must tie it to the actual successful proof job. Index revalidates actual execution commit tree against Git, exact report commit against actual execution HEAD, manifest digest, strictly increasing unique event sequences within each game (gaps allowed), source/branch/cue match, game/receipt shape and hashes, duplicate trace/run, exact declared source metadata, catalog absence, unobserved branches. If report files are absent, stale, unpinned or malformed, output explicitly holds; `--require-runtime-complete` rejects missing or unobserved scope and never approves a hero. Newer custom drivers that do not emit the `reportPilot` schema stay missing/invalid until they produce independently reviewable equivalent reports. Do not infer branch completion from aggregate CI or copy older files.

This tool does not verify actual media, independent rights, listening, or formal approval. Its `digest-bound-report` means bytes structurally match the pinned run/candidate identity, not that a human reviewed all semantics. Actual public cue routes remain separate from playback; no subtitle text, private handcards, media paths, raw save or trace contents are exported. No heavy proof rerun requested for this tool.
