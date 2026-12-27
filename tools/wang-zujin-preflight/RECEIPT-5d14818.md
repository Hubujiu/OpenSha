# Single-target Chain native receipt

Candidate `5d14818222fe11cc6554f5bd3beb1ec0a0847bdf`; [actual CI 52180030931](https://github.com/Hubujiu/OpenSha/actions/runs/52180030931), Linux 161355012508 success, Windows 161355012269 success (previous proofs). Scope identity-wangjing-jiejian-chain-preflight-5.

2 legal actual prefixes and 4 accept/decline branches; 6 rejected wrong-actor/stale/index choices, 2 actual two-target alternatives, 2 actual recast alternatives, 10 cold restores. Both alternatives were legal commands in the original actual pre-payment state, not edited fixtures. Recast discarded physical card and drew one for source, no redirect; two-target resolved both targets without redirect. No damage on ordinary single target; exact linkage toggled, accepted draw one and redirect cue, no leak of private choice to other seats.

```json
[
  {
    "seed": 0,
    "step": 44,
    "source": 0,
    "original": 2,
    "owner": 3,
    "linkedBefore": [
      false,
      false,
      false,
      false,
      false
    ],
    "card": 115,
    "cost": {
      "id": 115,
      "src": 3,
      "dst": 2,
      "bottom": false
    },
    "originRev": 44,
    "originalSelection": [
      2
    ],
    "accepted": [
      {
        "type": "link",
        "actor": 3,
        "active": true,
        "seq": 91,
        "turn": 6
      }
    ],
    "declined": [
      {
        "type": "link",
        "actor": 2,
        "active": true,
        "seq": 89,
        "turn": 6
      }
    ],
    "prefixSha": "ee3264b10ae39ca9b60acb0107dd89364cad73f6cca5bf7b76942a90056e31ef",
    "acceptedSha": "34ff93e3f11de5fe7507cbe4994e683f850ab201aa5a43edcc0cf1ec7df1fbb8",
    "declinedSha": "673cc82e68ed97e9df63499a5430d536833f795384e2c12275c2d8ec3e4b9212",
    "twoTarget": true,
    "recast": true
  },
  {
    "seed": 1,
    "step": 48,
    "source": 0,
    "original": 2,
    "owner": 3,
    "linkedBefore": [
      false,
      false,
      false,
      true,
      false
    ],
    "card": 114,
    "cost": {
      "id": 114,
      "src": 3,
      "dst": 2,
      "bottom": false
    },
    "originRev": 48,
    "originalSelection": [
      2
    ],
    "accepted": [
      {
        "type": "link",
        "actor": 3,
        "active": false,
        "seq": 94,
        "turn": 6
      }
    ],
    "declined": [
      {
        "type": "link",
        "actor": 2,
        "active": true,
        "seq": 92,
        "turn": 6
      }
    ],
    "prefixSha": "102aae5dc011411c49e5ffbddc29ae52e6266b68ff7b54f87cff6bb9f27a8fb7",
    "acceptedSha": "5e53d0cbac2a64e515b81c06a68708e19525b344180bb76687309af235b76916",
    "declinedSha": "983c9148f0d590c8653dc47f4c8d538fb01294439731a3092badda350603ffa1",
    "twoTarget": true,
    "recast": true
  }
]
```

This is an isolated direct-physical-card subset, not a formal shared hero registration. Source limits recorded in CHAIN-WIP.md. Older 24/24 six and seventh scope hold-gate results remain unchanged and are not replaced by this trial. No claim of death or extra-turn rules, special conversions, all source constraints, engine-wide independent cause proof, or media.
