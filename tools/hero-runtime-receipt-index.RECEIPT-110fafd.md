# Exact runtime index final lightweight receipt

Tool candidate `110fafd25119fba8ede90b581d220cb8c66a4897` [actual run 52187969204](https://github.com/Hubujiu/OpenSha/actions/runs/52187969204), Linux job 161380712651 completed success. All 6 unit tests passed. Actual wrong-tree manifest write rejected with exit 2, no output file; strict actual historical 49 coverage check rejects missing runtime reports with exit 1. Actual public safe index artifact [18007551574](https://github.com/Hubujiu/OpenSha/actions/runs/52187969204/artifacts/18007551574), 7,358-byte ZIP, SHA256 26225dffba87e940a938cf4f1fde7f8ab7f891bb82aae69d180684c591d420ad.

```json
{
  "candidate": "a566da41e10ad60bc79214d95f7bac5d953d363f",
  "summary": {
    "versions": 49,
    "deliveryFiles": 6,
    "integrationFiles": 35,
    "declaredIntegrationValid": 30,
    "historicalSummaryOnly": 5,
    "currentSummaryOnly": 0,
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
  "historicalSummaries": [
    {
      "versionKey": "msgs-1541-classic",
      "summary": {
        "executionCommit": "a9fe8afc5cae67ba65f623a29e730dc37ed2b4ce",
        "sourceRevision": "35819",
        "reportedRuns": 2
      },
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-1539",
        "missing-or-invalid-branch-declaration:sk-1540"
      ]
    },
    {
      "versionKey": "msgs-3345-classic",
      "summary": {
        "executionCommit": "a9fe8afc5cae67ba65f623a29e730dc37ed2b4ce",
        "sourceRevision": "41572",
        "reportedRuns": 2
      },
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-3346"
      ]
    },
    {
      "versionKey": "msgs-3439-classic",
      "summary": {
        "executionCommit": "0dec66c5e1fc78a6a3c0b5a7c06c63161336ac4b",
        "sourceRevision": "38931",
        "reportedRuns": 3
      },
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-3440"
      ]
    },
    {
      "versionKey": "msgs-2938-classic",
      "summary": {
        "executionCommit": "5ef88e2beca6aa18fc5aafda52b66f092a15cf87",
        "sourceRevision": "41579",
        "reportedRuns": 4
      },
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-2971"
      ]
    },
    {
      "versionKey": "msgs-13676-classic",
      "summary": {
        "executionCommit": "8f5aaa04243b0adf2a0984d76c307d5eb45b95cb",
        "sourceRevision": "39231",
        "reportedRuns": 0
      },
      "gaps": [
        "missing-or-invalid-branch-declaration:sk-13702",
        "missing-or-invalid-branch-declaration:sk-13704"
      ]
    }
  ],
  "invalidDeclarations": [],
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

Five separately referenced real historical delivery records were verified at their exact commits/metadata in hero-runtime-receipt-index.md; old summary schema is not treated as broken rule, and cannot fill per-branch current report proof. The helper source blob for the next naturally scheduled standard proof post-step is b8cea293d8b9c10c7e63e0a75f69bd3b1f41d22d. No old proof rerun. Scope is a566's historical 49; current 50 is separate. Route-only anchors remain other-candidate public data, not audio/playback/rights or full acceptance.
