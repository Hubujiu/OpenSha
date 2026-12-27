# Exact voice-event router repair: actual CI receipt

Fixed candidate `ad8bb7323b4500eaf396479b72e5081de5e25338` [CI 52182819401](https://github.com/Hubujiu/OpenSha/actions/runs/52182819401), Linux job 161364058261 success. Base comparison and failing semantics reproduced at 184f8ac in VOICE-EXACT-REPRO.md.

The exact six accepted actual gameplay prefixes and result save SHA256 are unchanged across baseline and fix. Baseline mixed real event + synthetic repeated conflicting-sequence row returned two diagnostic receipts, one fake host ticket, on 6/6 cases. Fixed candidate reports one matching diagnostic row and one ticket, 6/6, and ignores non-safe sequence then accepts the following valid event in all six instances. Six actual skill branches, four private cancel paths, 12 actual illegal command rejections, 6 actual restores without old event replay, 18 wrong catalog keys rejected. Previous actual voice-life 2/2 still passed. Production approved assets 0. No real audio file, device playback or audible/subtitle acceptance. This is not an additional registered or complete hero.

```json
{
  "baseline": false,
  "routed": 6,
  "cancelled": 4,
  "restored": 6,
  "privateCount": 4,
  "invalid": 12,
  "duplicateCases": 6,
  "baselineDiscrepancies": 0,
  "hostRequests": 6,
  "wrongCatalog": 18,
  "rows": [
    {
      "key": "msgs-2828-classic",
      "branch": "draw",
      "origin": "printed",
      "skill": "sk-2829",
      "step": 12,
      "seq": 24,
      "actor": 0,
      "viewer": 1,
      "prefixSha": "a8cf888457025cd8f060803119ee97f7c3eb5241c868bb0178ba146c3f2bf6c0",
      "resultSha": "e5af86221e283d9f66cc8090ff9bc4dda33854fa65003e887a6a33502eda7253",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    },
    {
      "key": "msgs-2828-classic",
      "branch": "discard",
      "origin": "printed",
      "skill": "sk-2829",
      "step": 15,
      "seq": 28,
      "actor": 0,
      "viewer": 1,
      "prefixSha": "c1276403770841d27ed00c94900682af297530533719e107068f0080bc0e7da5",
      "resultSha": "3fb4ace019e8455e9dc92bd683a7b3f1d6467b5fa4c724d5121da5277fc6ef70",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    },
    {
      "key": "msgs-2828-classic",
      "branch": "damage",
      "origin": "printed",
      "skill": "sk-2829",
      "step": 19,
      "seq": 35,
      "actor": 0,
      "viewer": 1,
      "prefixSha": "fdf31e83ca01e537e59a654de6601a8717eddb8dec310a78f4f2e186fba45e62",
      "resultSha": "bf530028bfbe7a45d4b9e361ed8987446324053575106a5ca7b2c05507fe6958",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    },
    {
      "key": "msgs-4367-classic",
      "branch": "both",
      "origin": "printed",
      "skill": "sk-4369",
      "step": 13,
      "seq": 25,
      "actor": 2,
      "viewer": 0,
      "prefixSha": "8ab16dd0f1267b4bfb90a79aa5dd6ea213d61cc1b0844de71d11d18489fe14fe",
      "resultSha": "a7d2068b73a3c1b92de9803db13120227f2ce169480025884e1a4d5be52c8605",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    },
    {
      "key": "msgs-4367-classic",
      "branch": "divisor",
      "origin": "printed",
      "skill": "sk-4369",
      "step": 61,
      "seq": 121,
      "actor": 2,
      "viewer": 0,
      "prefixSha": "3f571665c53fad9f3aeada94585718e91f4bab3dbec7db972645c1b698af1095",
      "resultSha": "35bd64ca6435e1ad4ac37f7f8ca3a4b68bb738748991aeee9b9d8527b9e2f3fa",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    },
    {
      "key": "msgs-4367-classic",
      "branch": "base",
      "origin": "printed",
      "skill": "sk-4368",
      "step": 21,
      "seq": 37,
      "actor": 0,
      "viewer": 1,
      "prefixSha": "d0ef05af49c2475a94abedb8306f225740d9521659b89d87574b05db9c4c65fc",
      "resultSha": "2867e3f1174b61434e24e5bee715c910b168cf4ad629d691391f71767604dcba",
      "diagnosticRows": 1,
      "hostTickets": 1,
      "actualAudio": false
    }
  ],
  "actualAudio": false,
  "productionApproved": 0
}
```
