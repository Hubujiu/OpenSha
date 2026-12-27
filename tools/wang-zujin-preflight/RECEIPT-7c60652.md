# Exact unified ordinary scope diagnostic (before elemental extension)
Candidate 7c6065272858bde760f3ae0b5b1546b043e3f706 verified run
https://github.com/Hubujiu/OpenSha/actions/runs/52177770439/job/161347822082
and Windows old gates https://github.com/Hubujiu/OpenSha/actions/runs/52177770439/job/161347822316.
24/24 actual full games, 4521 moves, no host error, every cold restore exact.
19 games HOLD, 5 no-hold supported-only (counter/dodge only); total 96
distinct observed hold records. All routes observed across games, NOT among
clean games. Missing clean: slash, gift, redirect, reward, noReward and
all four redirected ordinary card faces. No hero acceptance.

| reason | records |
|---|---:|
| special-card-or-target | 57 |
| owner-death-with-marks | 9 |
| marked-recipient-death | 10 |
| out-of-normal-range | 8 |
| ordinary-card-special-legality-or-timing | 6 |
| changed-or-secondary-target | 2 |
| unknown-target-list | 4 |

57 special-card records: Peach15, Chain10, Fire Attack8, Thunder Slash6,
Wine5, Fire Slash4, Supply Shortage3, Indulgence2, Ex Nihilo2,
Peach Garden1, Lightning1. Other records: normal Slash out-of-range7,
Snatch out-of-range1; ordinary Dismantlement3/Slash3 special legality/timing;
Borrowed Sword secondary2; unknown target list Supply Shortage2,
Indulgence1, Lightning1.
Single-hold useful repros: seed0/9/16 owner death with mark; seed1 step56
out-of-range Slash; seed6 step64 Wine.
Exact old verified gates remain intact.

Mobile official https://www.sanguosha.cn/index.php/pc/news-detail-2141.html
identifies Fire Slash and Thunder Slash as variants of ordinary Slash with
elemental damage; frozen Wang Jing skill oldid37404 applies to non-equipment
sole-target cards. This next measured subset concerns ONLY ordinary legal
single elemental Slash, in independent seventh scope, preserving the original sixth gate;
normal range and no native redirect/weapon timing ambiguity. Linked damage propagation is explicitly tested separately from original unique target selection; not assumed equivalent. Other special cards, extra turn, owner/recipient death and other unclear
cases remain held. The unified replay gate rejects any actual held save
after canonical reconstruction, not merely a claimed report flag.
No formal registration.
