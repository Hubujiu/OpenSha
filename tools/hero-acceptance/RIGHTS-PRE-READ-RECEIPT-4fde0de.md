# Voice rights-before-read exact fix receipt

Candidate `4fde0debe02ae327a698333061b2701dfcd12868` [actual CI 52183872999](https://github.com/Hubujiu/OpenSha/actions/runs/52183872999), Linux job 161367468225 completed success. Node actual 17 tests 17 pass. Baseline 13bc6b5 had 4 intercepted unauthorized read attempts; fixed 4fde0de has 0 for the same four denied-rights cases, all still pending. Actual decoded or fetched audio bytes 0. The real route-only comparison was unchanged and actual report/delivery digests remained exact. No independent approval or production sound claimed.

```json
[
  {
    "baseline": false,
    "rightsNegativeCases": 4,
    "unauthorizedCandidateReadAttempts": 0,
    "actualAudioBytesRead": 0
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

See RIGHTS-PRE-READ.md for base and original gate trust limitations. Real review rights, listening, and physical device playback remain required. No scope weakening or hero registration.
