# Branch preservation gate

This Node 24 tool checks whether the exact original commits of every recorded
branch are retained in an audited commit. It never creates, updates or deletes
Git refs and never fetches missing objects implicitly. Run it in a repository
with complete commit history and the relevant commit objects already available.

Historical preservation is not feature activation. A candidate can be preserved
and remain subject to an unresolved design decision. The report carries the
manifest's declared disposition and always sets `activeContentVerified: false`.
It does not certify gameplay, CI results, media rights or runtime acceptance.

## Manifest

`docs/consolidation/branches.json` uses this structure. The example hashes below
are placeholders; use actual full commit and tree SHAs from Git.

```json
{
  "schema": "opensha.branch-consolidation/v1",
  "repository": "Hubujiu/OpenSha",
  "capturedAt": "2026-12-28T10:00:00.000Z",
  "defaultBranch": "main",
  "baseMain": "<40-character commit SHA>",
  "branchCount": 2,
  "branches": [
    {"name":"main","sha":"<commit>","tree":"<tree>","disposition":"integrated"},
    {"name":"feature/example","sha":"<commit>","tree":"<tree>","disposition":"archived-pending","decisionIds":["D01"]}
  ]
}
```

Allowed dispositions are `integrated`, `equivalent`, `historical` and
`archived-pending`. Pending records require a decision reference. Several branch
names may point at the same commit; duplicate names are rejected.

## Current remote snapshot

Read **every page** of GitHub's branches endpoint, then write the following JSON.
The tool cannot establish whether an externally supplied file was honestly
collected; `complete: true` is the collector's attestation. It requires the exact
branch count and a fresh timestamp, checks that `main` is present, and rejects
duplicate or malformed records. Do not mark a first page as a complete snapshot.

```json
{
  "schema": "opensha.remote-refs/v1",
  "repository": "Hubujiu/OpenSha",
  "capturedAt": "<time all pages were collected>",
  "defaultBranch": "main",
  "source": "github-branches",
  "complete": true,
  "branchCount": 2,
  "branches": [
    {"name":"main","sha":"<current main SHA>","protected":true},
    {"name":"feature/example","sha":"<current feature SHA>","protected":false}
  ]
}
```

`--remote origin` reads live refs with `git ls-remote --heads`. That protocol does
not report protection state, so this mode can inspect history but cannot produce
final deletion approval. The configured remote must identify the manifest's
GitHub repository. The tool does not print credential-bearing remote URLs.

## Verify before and after the PR merge

```bash
node --test tools/branch-consolidation/index.test.mjs
node tools/branch-consolidation/index.mjs --candidate FULL_PR_HEAD_SHA --remote-refs current-remote.json
node tools/branch-consolidation/index.mjs --target FULL_REMOTE_MAIN_SHA --remote-refs current-remote.json
```

Both modes verify exact commit/tree identity, commit ancestry and complete
availability of all objects reachable from the target. The object walk uses
`git rev-list --objects --no-object-names --missing=print` with lazy fetching
disabled. A missing historical blob blocks verification even when every commit
and tree is present. `objectCount` counts available objects enumerated by this
walk; `missingObjectCount`, `missingObjects` and `objectGraphComplete` report
missing-object evidence. If a tree is missing, descendants behind it cannot be
fully enumerated, so the available count is not a complete repository size.
This verifies availability rather than rehashing every stored object.

`--candidate`
also requires the supplied snapshot's `main` to be an ancestor, but always reports
`deleteReady: false`. A covered, unrecorded integration branch is reported
separately and does not invalidate candidate verification.

Candidate CI may use the checked-in historical capture at
`docs/consolidation/remote-refs-at-start.json`. Candidate mode reports snapshot
age and freshness but treats age as informational, so this permanent history
check continues working after the capture date. It is not a check of today's
remote branch list and cannot authorize deletion. Final `--target` verification,
including maintenance refs, still requires a fresh complete remote snapshot.

`--target` accepts only a full commit SHA that matches the supplied remote
`main`. A local branch named `main`, or another local commit containing all
archived parents, is insufficient. Shallow history, stale snapshots, moved
recorded branches, newly introduced branches, unknown protection, protected
non-main branches and missing original commits block final cleanup approval.
`main` is always retained, even if an input reports it as unprotected.

New refs are listed under `dynamicRefs` with their own object and ancestry
results. They remain ineligible until explicitly accounted for. A recorded ref
that was already removed is still checked for recoverability; it does not need
deleting again. No automatic delete command is generated.

The result is JSON. Exit code `0` means verification passed for the selected
mode; always check `mode` and `deleteReady` separately. Exit code `1` means the
verification failed or the input was invalid. `deleteReady` applies only to the
supplied snapshot. Recheck immediately before a later deletion and require the
remote ref to still have the same full SHA. This read-only tool cannot provide
an atomic guarantee against another process pushing after its check.

## The temporary consolidation PR branch

The consolidation PR's own branch did not exist at the original snapshot. Its
final SHA cannot be placed in a manifest committed on that same branch without
creating another commit and changing the SHA again. After the PR has merged,
declare this one temporary maintenance ref explicitly at verification time:

```bash
node tools/branch-consolidation/index.mjs --target FULL_REMOTE_MAIN_SHA --remote-refs current-remote.json --maintenance-ref integrate/single-main-consolidation=FULL_PR_HEAD_SHA
```

`--maintenance-ref` is repeatable for explicitly identified maintenance refs.
Each name must be a live branch absent from the original manifest, and the
declared SHA must equal its current full SHA. Its commit and tree must exist,
its commit must be an ancestor of the audited remote `main`, and the fresh
snapshot must report `protected: false`. The report retains its exact name,
SHA, tree and recovery command under `dynamicRefs`, with
`explicitMaintenance: true` and `acceptedMaintenance: true` only on success.
Save that final report with the consolidation records.

This option is unavailable in candidate mode. It cannot exempt any original
recorded branch, waive a moved original head, bypass protection or admit an
undeclared new branch. A wrong SHA, unknown name, duplicate declaration,
unpreserved head or protected branch fails verification. It resolves the
temporary PR branch's self-reference problem without weakening the original
branch snapshot.

## Recover a preserved candidate

```bash
node tools/branch-consolidation/index.mjs --target FULL_REMOTE_MAIN_SHA --remote-refs current-remote.json --restore feature/example
```

The result contains a shell-quoted `git switch -c 'restore/feature/example' SHA`
command. Inspect and run it in a suitable worktree if the candidate is needed.
It recovers the exact original tree and history; it does not mean the candidate
is accepted for the current product.
