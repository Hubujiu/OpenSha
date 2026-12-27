# Combined exact gate final receipt

Candidate `7c8db7975d4b51588d02d107e59ea13a74f0cec4`, [actual run 52185676850](https://github.com/Hubujiu/OpenSha/actions/runs/52185676850), Linux job 161373279311 completed success. 21/21 actual Node tests, separate real source-route control passed.

Exact baseline f0860314, run52185476234/job161372642741: denied B did not block qualified A; B WAV/listening/rights read 0, generic per-mode playback evidence read attempts 1+1. Spy intercepted all denied reads before any contents. Combined fix now zero denied reads on all five B-targeted paths; B remains pending and A remains pass. For both qualified synthetic controls, their specific WAV/listen/rights/playback evidence still read from in-memory fixtures once per intended path. Joint duplicate event uniqueness and independent claimant isolation unchanged. Real route-only and missing receipt remain pending, 0 artifact reads, pinned actual hashes unchanged. This is an executed gate test, not production actual playback or approved audio.

```json
[
  {
    "baseline": false,
    "rightsNegativeCases": 4,
    "unauthorizedCandidateReadAttempts": 0,
    "actualAudioBytesRead": 0
  },
  {
    "baseline": false,
    "individuallyQualified": 2,
    "sharedSkillEventIds": 2,
    "batchPass": 0,
    "batchPending": 2,
    "actualMedia": false
  },
  {
    "baseline": false,
    "deniedStatuses": [
      "pass",
      "pending"
    ],
    "deniedReadAttempts": {
      "wav": 0,
      "listen": 0,
      "rights": 0,
      "playback-identity": 0,
      "playback-ranked": 0
    },
    "qualifiedCollision": [
      "pending",
      "pending"
    ],
    "differentSkillIds": [
      "pass",
      "pass"
    ],
    "actualMedia": false
  },
  {
    "candidate": "86e7c045e9b01782960a91e29bbc5531b8600cb3",
    "deliverySha256": "c3262a2845b1b4e9a64f0e372d5eea542a1357b3901d8877ffcb723764a2d767",
    "actualRouteReportSha256": "b3e3404e55afded936f880e79247d4f357ce9613f3bb2b2278943e4f6c66f186",
    "actualPublicBranches": 3,
    "routeEvidenceOnly": true,
    "productionApproved": 0,
    "actualAudio": false,
    "missingReceipt": "pending",
    "routeOnly": "pending",
    "issues": [
      "review:untrusted-or-stale"
    ],
    "artifactReadAttempts": 0
  }
]
```

No real recording/video was fetched, opened or played. This pre-read guarantee is explicitly scoped to the exact denied cue paths; other generic source/trace/application artifacts remain independent evidence and their contents are not asserted to be non-media. Both independent task PRs #133 and #135 remain unchanged. No main merge, no formal hero registration or count.
