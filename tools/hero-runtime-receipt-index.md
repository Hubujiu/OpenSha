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

## Tree-bound helper and historical schema recheck

Actual `8b89f96977c4788d57c5e203eb504621f0e228a4` [CI 52187493707](https://github.com/Hubujiu/OpenSha/actions/runs/52187493707) job 161379185096, 5/5 passing. Manifest creation attempted in helper checkout whose tree differed from tested a566 tree, rejected with exit 2 and no file written. Exact historical candidate tree 091d385e8ac519a98a0281a40550738ee3f826d2 scanned again. Safe artifact [18005753829](https://github.com/Hubujiu/OpenSha/actions/runs/52187493707/artifacts/18005753829), 7,144-byte ZIP.

```json
{
  "candidate": "a566da41e10ad60bc79214d95f7bac5d953d363f",
  "summary": {
    "versions": 49,
    "deliveryFiles": 6,
    "integrationFiles": 35,
    "declaredIntegrationValid": 30,
    "runtimeDigestBound": 0,
    "runtimeMissing": 49,
    "runtimeStale": 0,
    "runtimeInvalid": 0,
    "runtimeUnpinned": 0,
    "routeOnlyVersions": 2,
    "routeOnlyAnchors": 6,
    "formalAccepted": 0
  },
  "actualProofReRun": false,
  "missingMeansNotRetained": true,
  "candidateTree": "091d385e8ac519a98a0281a40550738ee3f826d2",
  "invalidDeclarations": [
    {
      "versionKey": "msgs-1541-classic",
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-1539",
        "missing-or-invalid-branch-declaration:sk-1540"
      ]
    },
    {
      "versionKey": "msgs-3345-classic",
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-3346"
      ]
    },
    {
      "versionKey": "msgs-3439-classic",
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-3440"
      ]
    },
    {
      "versionKey": "msgs-2938-classic",
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-2971"
      ]
    },
    {
      "versionKey": "msgs-13676-classic",
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-13702",
        "missing-or-invalid-branch-declaration:sk-13704"
      ]
    }
  ],
  "missingIntegration": [
    "msgs-4647-classic",
    "msgs-1990-classic",
    "msgs-12405-classic",
    "msgs-2475-classic",
    "msgs-2611-classic",
    "msgs-14396-classic",
    "msgs-2846-classic",
    "msgs-1642-classic",
    "msgs-3300-classic",
    "msgs-3170-classic",
    "msgs-14393-classic",
    "msgs-2731-classic",
    "msgs-1532-classic",
    "msgs-3338-classic"
  ],
  "routeOnly": [
    {
      "versionKey": "msgs-2828-classic",
      "anchors": 3
    },
    {
      "versionKey": "msgs-4367-classic",
      "anchors": 3
    }
  ]
}
```

The five declaration gaps are not a claim of five broken rules. They are exact-version historical integrations with a different receipt schema: `acceptance.voice/status` but no `acceptance.skills/subtitles` source/branch-address inventory. The fixed current candidate contains those JSONs, but their referenced independent historical delivery sources live at other commits. Read-only exact source check (only commit/file metadata and skill IDs/revisions, no original media; no raw dialogue copied):

| Version | Historical delivery commit, blob | Hero rev | Skill ID/revision from that file | Historical executed commit |
|---|---|---:|---|---|
| msgs-1541-classic | da3b046c93cbdc9184cf29f2a3b518b047e21cf1 / 34e6a8eb661857752cefd1af8bde91e3ab3c0b86 | 35819 | sk-1539/10650, sk-1540/38984 | a9fe8afc5cae67ba65f623a29e730dc37ed2b4ce |
| msgs-3345-classic | da3b046c93cbdc9184cf29f2a3b518b047e21cf1 / 0026bea66cacf02a87160324d637fe74213a8c01 | 41572 | sk-3346/38822 | a9fe8afc5cae67ba65f623a29e730dc37ed2b4ce |
| msgs-3439-classic | 196384e1c0861a3f55653dcc8fce0f68de568247 / 9e2f21ffa0033c4441dbc8ed358360369e3987bb | 38931 | sk-3440/38859 | 0dec66c5e1fc78a6a3c0b5a7c06c63161336ac4b |
| msgs-2938-classic | 48b4150c59f477413d03c3cdfea2c1c3977abf35 / e6cf7e33dcaae3ee30e7c795ac64dad2d80b90c2 | 41579 | sk-2971/38852 (historic delivery states, separate native receipt noted inaccessible frozen skill page) | 5ef88e2beca6aa18fc5aafda52b66f092a15cf87 |
| msgs-13676-classic | PR #63 0b79247de82b748f8d1d3d3a0a394b8edc66ec97 / 93e5cd0d444edda912948f5891ddb8c6c66e6d97 | 39231 | sk-13702/null, sk-13704/null in exact historical source | 8f5aaa04243b0adf2a0984d76c307d5eb45b95cb |

The exact Qingjian source document at 8f5aaa0 blob 7791a27726982c46f2edb353873419aa22adbc04 specifies hero revision and the Qingjian scope, not both independent frozen skill-page revisions. No substitute revision inferred. The index now labels only matching historical schema records as historical-summary-only, retains the missing field diagnostics and current-runtime hold, and does not fetch cross-candidate sources automatically or infer their branch/cue map. Previous real historic declaration counts remain 30 full, five summary-only, fourteen candidate-tree missing; not a discrepancy in registered code.

The normal proof run for the later exact 50 cumulative candidate has completed separately. This tool does not re-run or relabel it. The optional step above is for the next naturally scheduled proof job.
