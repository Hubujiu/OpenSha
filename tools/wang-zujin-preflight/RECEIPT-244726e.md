# Limited Fire Attack experiment receipt and retained requirement

Candidate `244726e1232061234e9d1af5788bddf840adac9a` [CI 52181694961](https://github.com/Hubujiu/OpenSha/actions/runs/52181694961), Linux 161360449952 and Windows 161360449633 both actual success.

2 true prefixes (linked and plain), 4 redirect accepted/declined paths each with source's independent matching discard vs voluntary cancellation; 1 actual unmatched-suit reveal path; 6 same-color but wrong-suit options actually excluded; 30 rejected wrong actor/stamp/index choices; 19 cold restores. Actual card use and later discard have different physical IDs, one original cost, public revealed card, actual fire primary damage and a true later linked propagation.

```json
[
  {
    "noMatch": true,
    "seed": 1,
    "offerRev": 120,
    "target": 2,
    "showCard": 115,
    "showSuit": "♣",
    "resultSha": "0d634418092f7bb0f8862b6628439b28ac63c6b41d607c31d27ba41876121fcd"
  },
  {
    "seed": 1,
    "step": 120,
    "kind": "linked",
    "source": 1,
    "owner": 3,
    "original": 2,
    "card": 120,
    "cost": {
      "payment": {
        "id": 120,
        "src": 7,
        "dst": 2,
        "bottom": false
      },
      "rev": 120,
      "stamp": 119,
      "owned": [
        120,
        53,
        88
      ]
    },
    "preSha": "e32ea081a6678d5a15ad2384b57322cbc851ea38ec36f4f992a6ebad4b598114",
    "accepted": {
      "target": 3,
      "showCard": 136,
      "showSuit": "♦",
      "showSeq": 250,
      "showSha": "4cfb0bf080d154f179c48c1f6a15806ebfe69cbe7b50a940978733366a52ce26",
      "payCard": 53,
      "paySuit": "♦",
      "discard": {
        "id": 53,
        "src": 7,
        "dst": 1,
        "bottom": false
      },
      "linked": [
        0,
        3
      ],
      "actualHits": [
        {
          "type": "damage",
          "actor": 3,
          "source": 1,
          "amount": 1,
          "nature": "fire",
          "seq": 252,
          "turn": 17
        },
        {
          "type": "damage",
          "actor": 0,
          "source": 1,
          "amount": 1,
          "nature": "fire",
          "seq": 255,
          "turn": 17
        }
      ],
      "actualPayChoice": {
        "actor": 1,
        "at": 122,
        "type": "choose",
        "index": 0
      },
      "actualCancelChoice": {
        "actor": 1,
        "at": 122,
        "type": "choose",
        "index": 1
      },
      "paySha": "7817c4dfb40315d75af670c634ddacf0572c8de8bb4f840b499d2eff0bbd28df",
      "cancelSha": "bf8e85600c9523a88e552c762f38a3459a49a020a1364014e01a99bed5b1907a",
      "noDamageOnDecline": true
    },
    "declined": {
      "target": 2,
      "showCard": 47,
      "showSuit": "♥",
      "showSeq": 248,
      "showSha": "a12929fa277d38cfbb7a5cccf8f021e7cdb09b5e762d63f81dc156e89d54d181",
      "payCard": 88,
      "paySuit": "♥",
      "discard": {
        "id": 88,
        "src": 7,
        "dst": 1,
        "bottom": false
      },
      "linked": [
        0,
        3
      ],
      "actualHits": [
        {
          "type": "damage",
          "actor": 2,
          "source": 1,
          "amount": 1,
          "nature": "fire",
          "seq": 250,
          "turn": 17
        }
      ],
      "actualPayChoice": {
        "actor": 1,
        "at": 122,
        "type": "choose",
        "index": 0
      },
      "actualCancelChoice": {
        "actor": 1,
        "at": 122,
        "type": "choose",
        "index": 1
      },
      "paySha": "adfd91c07a4a02d0d5da83590a76e54bebf5e954d142c5ec2598b964a529e5c7",
      "cancelSha": "18ba8ea1cebc8116634d04c93c23918594372126e9defb1635dcffd90e9c7d2f",
      "noDamageOnDecline": true
    },
    "remainingHold": "fire-source-unconfirmed"
  },
  {
    "seed": 5,
    "step": 12,
    "kind": "plain",
    "source": 3,
    "owner": 2,
    "original": 1,
    "card": 118,
    "cost": {
      "payment": {
        "id": 118,
        "src": 15,
        "dst": 2,
        "bottom": false
      },
      "rev": 12,
      "stamp": 11,
      "owned": [
        118,
        95,
        93,
        73,
        124,
        74
      ]
    },
    "preSha": "0e023219ed8415af09d3625ba71bb0e0e0a9124072b2e2b35f76b2430312968d",
    "accepted": {
      "target": 2,
      "showCard": 56,
      "showSuit": "♦",
      "showSeq": 32,
      "showSha": "cb51f4ac149fb3518e868f9425144424b50e1cdaa36c4c8347e656aa6758ce33",
      "payCard": 95,
      "paySuit": "♦",
      "discard": {
        "id": 95,
        "src": 15,
        "dst": 1,
        "bottom": false
      },
      "linked": [],
      "actualHits": [
        {
          "type": "damage",
          "actor": 2,
          "source": 3,
          "amount": 1,
          "nature": "fire",
          "seq": 34,
          "turn": 2
        }
      ],
      "actualPayChoice": {
        "actor": 3,
        "at": 14,
        "type": "choose",
        "index": 0
      },
      "actualCancelChoice": {
        "actor": 3,
        "at": 14,
        "type": "choose",
        "index": 1
      },
      "paySha": "1e900693a9c03eaff1508413a1c41df49e520ccdea8583c2c05a4b1d8fe10bd5",
      "cancelSha": "caa43be11f43bd9f2138692e2dc8f75bee181a641536d32265a069ffbb8ac664",
      "noDamageOnDecline": true
    },
    "declined": {
      "target": 1,
      "showCard": 161,
      "showSuit": "♦",
      "showSeq": 30,
      "showSha": "d5bdc52fd34c8f4693fd3d969a72f927853db5e65a183743a8d2a3d7a853c5c9",
      "payCard": 95,
      "paySuit": "♦",
      "discard": {
        "id": 95,
        "src": 15,
        "dst": 1,
        "bottom": false
      },
      "linked": [],
      "actualHits": [
        {
          "type": "damage",
          "actor": 1,
          "source": 3,
          "amount": 1,
          "nature": "fire",
          "seq": 32,
          "turn": 2
        }
      ],
      "actualPayChoice": {
        "actor": 3,
        "at": 14,
        "type": "choose",
        "index": 0
      },
      "actualCancelChoice": {
        "actor": 3,
        "at": 14,
        "type": "choose",
        "index": 1
      },
      "paySha": "8632b05aa0ff39715a7f696900aca5b197348837262f39ab696c28973c9c85e6",
      "cancelSha": "9cfed02ce66dfada527c971fdf7581704b9e9134a4d7aff7c57f07b8a941c519",
      "noDamageOnDecline": true
    },
    "remainingHold": "fire-source-unconfirmed"
  },
  {
    "scope": "identity-wangjing-jiejian-fire-experiment-5",
    "seen": [
      "linked",
      "plain"
    ],
    "skipped": 0,
    "restores": 19,
    "negative": 30,
    "unmatched": 1,
    "sameColorExcluded": 6,
    "sourceScope": "unknown exact mobile Fire Attack interaction; held"
  }
]
```

`fire-source-unconfirmed` remains on all experimental branches. Full same-version mobile Fire Attack interaction was not found; no new production eligibility nor eighth-scope status changes. See FIRE-WIP.md. Prior supported-only/hold is still exactly 5/19 in 24 games (81 hold rows).

## Further exact-rule needs
The frozen [mobile Wang Jing](https://www.sanguosha.cn/pc/hero-detail-603.html), [version page](https://wiki.biligame.com/msgs/王经), [revision history](https://wiki.biligame.com/msgs/武将修改相关记录页面（SP）) and [skill](https://wiki.biligame.com/msgs/节谏) establish mark expiry and HP comparison at marked player's actual turn end; they do not specify owner death while mark outstanding, marked recipient dying/death before turn end, revival, or whether death counts as a turn close. The publisher mobile [basic-card overview](https://www.sanguosha.cn/pc/news-detail-2141.html) distinguishes Peach heal/self rescue and Wine attack augmentation/self rescue but does not specify redirect to an uninjured owner, wine recipient/turn-buff ownership, existing wine flag, or active rescue target. [Mobile guide on another platform](https://community-cn.honor.com/cngm/game/topicdetail/topicid-3686994133712897) mentions using marks to restrict enemy healing and Ex Nihilo, corroborating potential ordinary behavior but not its exact effect/legality, target replacement, or rescue timing. This is not a frozen rule or official QA. No direct exact mobile example of those interactions found in bounded public lookup; no assumption from another game's engine, OL, or generic mark-removal rule.

| Eighth-scope hold requirement | Occurrences in true 24-game run | Missing proof |
|---|---:|---|
| Peach | 15 | Self-use vs rescue distinction, actual target eligibility and HP/clamp; when replacement is legal |
| Owner death with marks | 10 | Ownership cleanup, reward prohibition/expiry and possible revival |
| Fire Attack | 9 | Exact mobile legal target/interaction evidence; isolated functional experiment only |
| Marked recipient death | 8 | Clear timing, terminal/early close semantics, reward/no reward |
| Wine | 6 | Self-use and rescue semantics, drink flag actor, existing drink and consumption |
| Other special cards | 8 | Supply Shortage3, Ex Nihilo2, Indulgence1, Peach Garden1, Lightning1 |
| Out of normal range | 11 | Whether forced replacement bypasses normal range and legality |
| Unknown target list | 6 | Explicit selected target provenance, not inferred from final target |
| Ordinary special legality/timing | 6 | Source-specific target conditions and timing |
| Secondary/changed target | 2 | Distinguish true original selection from subsequent effects |

These are occurrence counts, not separate unique defects. Fixed actual candidates remain experimental and unregistered; no media was fetched.
