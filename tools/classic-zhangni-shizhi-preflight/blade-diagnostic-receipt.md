# Exact classic Zhang Ni Qinglong causal diagnostic

Exact diagnostic `89c7fbb7d9465fa6bdf18a0e07a18230bfa75d22` [run 52203856959/job161431684103](https://github.com/Hubujiu/OpenSha/actions/runs/52203856959/job/161431684103) true. Source exact classic sk3371 oldid39016 and official mobile hero page specify forced ordinary Slash at HP1. General standard equipment timing corroborated by [rules archive](https://gltjk.com/sanguosha/rules/card/equipment.html) and [flow archive](https://gltjk.com/sanguosha/rules/flow/game.html): additional Slash only after blocked by Evade and at same target. No independently frozen modern mobile Qinglong-specificFAQ; do not widen special weapon rule or claim full source-specific universal validation.

Real seed15 turn28 owner2 HP1, weapon142. Original at rev195 converted physical Flash60 -> normal Slash, hand11→table2, play425/sk3371 seq426; actual defender3 at rev196 physical Flash52, hand15→table2→trash1, public respond427. Native menu rev197 launch options [physical Flash58 as ordinary Slash, physical Slash11, decline], both launches owner2 target3. Accepted rev198 actual physical58 hand11→table2, public play428 and printed sk3371 seq429. Same original old prefix/result hashes. The original 24+4 host runs and prior typed both true in same CI; no new narrower blade validation yet in this diagnostic, Qinglong hold maintained pending actual follow-up controls.

```json
{
  "seed": 15,
  "menu": [
    0,
    1
  ],
  "weapon": 142,
  "options": [
    {
      "card": 58,
      "steps": [
        {
          "kind": "launch",
          "use": {
            "actor": 2,
            "target": 3,
            "card": 58,
            "as": "杀"
          }
        }
      ]
    },
    {
      "card": 11,
      "steps": [
        {
          "kind": "launch",
          "use": {
            "actor": 2,
            "target": 3,
            "card": 11
          }
        }
      ]
    },
    {
      "steps": []
    }
  ],
  "steps": [
    {
      "before": 195,
      "after": 196,
      "turn": 28,
      "turnOwner": 2,
      "owner": 2,
      "ownerHP": 1,
      "actor": 2,
      "prompt": "play",
      "title": null,
      "attack": null,
      "action": {
        "actor": 2,
        "at": 195,
        "type": "play",
        "card": 60,
        "as": "杀",
        "target": 3
      },
      "events": [
        {
          "type": "play",
          "actor": 2,
          "card": 60,
          "target": 3,
          "as": "杀",
          "seq": 425,
          "turn": 28
        },
        {
          "type": "skill",
          "actor": 2,
          "name": "矢志",
          "origin": {
            "versionKey": "msgs-3369-classic",
            "skillId": "sk-3371",
            "sourceId": "printed",
            "branchId": "base"
          },
          "seq": 426,
          "turn": 28
        }
      ],
      "transfers": [
        {
          "id": 60,
          "src": 11,
          "dst": 2,
          "bottom": false
        }
      ],
      "prefixSha": "9751ecfa7ced3dff5462b3fa2a92ad55cd50b5824e5e227b24649e48a6876a35",
      "resultSha": "2c339049838569b7517abfe1c6d50dce9be1d3a3c15a916caa3d9e0b29bb1bef"
    },
    {
      "before": 196,
      "after": 197,
      "turn": 28,
      "turnOwner": 2,
      "owner": 2,
      "ownerHP": 1,
      "actor": 3,
      "prompt": "evade",
      "title": null,
      "attack": {
        "kind": "attack",
        "source": 2,
        "target": 3,
        "card": 60,
        "damage": 1,
        "nature": "normal",
        "ignoreArmor": false,
        "needed": 1,
        "as": "杀"
      },
      "action": {
        "actor": 3,
        "at": 196,
        "type": "respond",
        "card": 52
      },
      "events": [
        {
          "type": "respond",
          "actor": 3,
          "card": 52,
          "seq": 427,
          "turn": 28
        }
      ],
      "transfers": [
        {
          "id": 52,
          "src": 15,
          "dst": 2,
          "bottom": false
        },
        {
          "id": 52,
          "src": 2,
          "dst": 1,
          "bottom": false
        }
      ],
      "prefixSha": "2c339049838569b7517abfe1c6d50dce9be1d3a3c15a916caa3d9e0b29bb1bef",
      "resultSha": "c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd"
    },
    {
      "before": 197,
      "after": 198,
      "turn": 28,
      "turnOwner": 2,
      "owner": 2,
      "ownerHP": 1,
      "actor": 2,
      "prompt": "pick",
      "title": "青龙偃月刀",
      "attack": null,
      "action": {
        "actor": 2,
        "at": 197,
        "type": "choose",
        "index": 0
      },
      "events": [
        {
          "type": "play",
          "actor": 2,
          "card": 58,
          "target": 3,
          "as": "杀",
          "seq": 428,
          "turn": 28
        },
        {
          "type": "skill",
          "actor": 2,
          "name": "矢志",
          "origin": {
            "versionKey": "msgs-3369-classic",
            "skillId": "sk-3371",
            "sourceId": "printed",
            "branchId": "base"
          },
          "seq": 429,
          "turn": 28
        }
      ],
      "transfers": [
        {
          "id": 58,
          "src": 11,
          "dst": 2,
          "bottom": false
        }
      ],
      "prefixSha": "c25b1859af7564234314c27482721c0e702d6218f72a07157611f73b83416ddd",
      "resultSha": "369d202fadcef2f47c2033dd98e4f6670eb2a7e10b3aec9f393e8a87c214326c"
    }
  ]
}
```
