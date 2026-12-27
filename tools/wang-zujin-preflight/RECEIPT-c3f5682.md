# Exact elemental typed witness receipt
Candidate c3f5682262b525e44948bc797ce1ecdaf034e041, actual CI:
https://github.com/Hubujiu/OpenSha/actions/runs/52178508699/job/161350127323 (Windows Lean)
https://github.com/Hubujiu/OpenSha/actions/runs/52178508699/job/161350127103 (Host).
Both succeeded. 8 actual elemental typed positive, 43 deliberately mutated
negative rejected, 16 missing required fields refused at decode.
Existing independent Frame14/20, trick8/32/16, frozen archive gates and
original unified 24 full games/19 replay-bound hold rejects unchanged.

| seed/offer | original cost card src→table | accepted actual damage sequence | declined sequence |
|---|---|---|---|
| 0/66 | 32 19→2 | fire seat3:1 seq147 | fire seat2:2 seq145 |
| 6/50 | 41 11→2 | thunder seat0:1 seq116 | thunder seat3:1 seq114 |
| 9/54 | 39 19→2 | thunder seat1:1 seq129 → seat0:1 seq135 | thunder seat0:1 seq127 → seat1:1 seq130 |
| 17/30 | 33 15→2 | fire seat2:1 seq64 → seat0:1 seq67 | fire seat1:1 seq62 |

Prefix SHA and accepted/declined result SHA:
- seed0 b490bad5e8d2cf2daa8f81ef9532b17ae6c7639fd12bf36558f80f8989caa2e1;
  a159ad5a592fa3d03c9f6410312309733e108c7134e1780ba945857d2b870af0 /
  903d638dc002db3442bcc3bb5c685cd8e31ed48f469375c0f1366dd6b1ccc35f
- seed6 503d58ece33981df691d6e9ab845ff1548ed3a1eca45eac97d6b487a9e3456b0;
  dfa73a010bb8967cd98da8361c0a0693f7f13d987092a42011d12ebb1a348d08 /
  12a6126d4cb26cb31c943799d50e95fb580fb5ca0793d9cebca394b9dd5e0595
- seed9 89def498f146b015bbaf5c6c63876de82f5c4b1e4f203425c4ec3c0a7df4e8c8;
  b205379898f7722d41e16794b97401ceb0cdec058a0a07cb40fe686ff8259c9e /
  f20fc65a9afd1b673830e48b763d043c6bb324f687d74878609cb134d0d757e9
- seed17 5d6d416cfc9d109edb5b82da4e2a03ba8e648a4216e9f4728f5f99d3240c23f8;
  db7c274295858b4578c14c2ee1692f066e3c96350b538cb6853e79e55fc1baf7 /
  581cb3670f8339b782696005de134240d38575c7d1b529fecfbd205cb2304728

Next comparison uses the same legal-action policy and seeds in the seventh
scenario which differs from sixth only in the already-proven elemental
extension. Original sixth replay gate runs separately and still refuses its
actual 19 holds. Other unsupported mechanics remain recorded as hold.
New clean outcomes are not an assertion that old holds were resolved or
whole-hero registration approved.
