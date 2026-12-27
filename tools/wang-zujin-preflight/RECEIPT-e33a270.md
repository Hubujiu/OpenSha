# Exact typed trick witness e33a270, and unified ordinary candidate gate

Fixed candidate e33a27008a64e7ae6a59eb2f26ace562298ca5d9
https://github.com/Hubujiu/OpenSha/actions/runs/52177261790
Windows job https://github.com/Hubujiu/OpenSha/actions/runs/52177261790/job/161346147838
Host job https://github.com/Hubujiu/OpenSha/actions/runs/52177261790/job/161346148102
Actual standalone Lean: 8 genuine accepted, 32 mutated rejected, 16 missing-field
decode rejected; old 414 moves/14+20/2 action forgery rejects/2 stack rejects/
2 paid prefix and both fixed archive digests independently re-ran.
Four legal prefixes, both genuine branches each (zones 2=table, 1=trash):

| seed/offer | card cost id src→dst | prefix SHA256 | accepted take id src→dst | declined take id src→dst |
| --- | --- | --- | --- | --- |
| 0/34 | 90 19→2 | 6ffb7b41e9bc7a3cbf915d37ea2b34f64f2303dd8b5be808f0a1c01df5f428ee | 150 15→1 | 3 11→1 |
| 2/112 | 92 11→2 | dc865c32146b1d14d70acbf33e87487c8be32120ecd6c81c3b5e0629262b714a | 139 3→11 | 108 19→11 |
| 4/166 | 87 3→2 | 97c4130a6e61538846e02eb37bd87aa983543fb7feda7d9e58ca9e0a27790a1b | 144 19→1 | 64 11→1 |
| 19/17 | 95 19→2 | 560a75656d4e4de015a056e52c68ff6911fa40f30551a137504d19ecc761dfa1 | 19 15→19 | 113 11→19 |

Result save SHA256 (accept, decline):
- 0: d29369e53f76c41e89168ba355c1b97dff8ba775e4e1f19ee0881fa684753a8e,
  77a317c68315020838f606248f4e8f564e40c3534b56b2d5f84c8f8a9befa4f8
- 2: 02ca776418b41e53baa58de47b067e18b2080e663a9d00497113db65aa68255b,
  61055d742fc395c70df5862a2ecd0c3e3567751a342cb758d72b6d27e9e36914
- 4: dfb9c02246567571c6490b441690dff642a8ac6c089b86ebbb479213d1ae4e9d,
  673c67ed8bd954383cb70919fd9c4e407acee728fdc6a9b430f1aacdc906c0de
- 19: 4bae47cc0cf3c048c51da327a9346befee791e41b77ee8cd1f5abf56bc63eea8,
  bfbfd80e0b4d75b7be9e59b07c089b964749e1e439dbe8b618aebc5dc4da2

## Unified ordinary candidate
New explicit sixth scenario combines previously implemented native ordinary Zujin,
gift, Slash/Duel/Dismantle/Snatch redirect and ordinary turn-close reward.
The previous five isolated IDs and frozen archives are unchanged.
Whenever an unsupported potential redirect actually arises (unknown target list,
changed/secondary target, ordinary distance, special card/timing, rescue/judgement,
extra turn), or marked recipient/owner death, repeated outstanding mark, or owner
suppression occurs, an immutable reason is recorded and the candidate's replay
status is hold. Definite normal multi-target is not a sole target; ambiguous
secondary target is held. These observations are independent deployment gates,
not new game skills or a guessed rule implementation.
Driver reconstructs complete legal games and reports supported-only versus hold
separately, with coverage among clean games and actual held reasons. A green
diagnostic run is not production acceptance. Full independent effect interpreter,
formal shared Frame registration, unverified special/extra mechanics, UI/media
remain pending. No whole-hero acceptance.
