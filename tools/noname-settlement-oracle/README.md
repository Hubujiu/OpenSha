# Native identity settlement method oracle

This is a narrow direct source **method** trial, not a full native App run, native game.over UI implementation, or complete identity-mode acceptance.

Pinned libnoname/noname source 8bacf20aa4be118c50b573678a53b12bf7e34280 (tree 295b698d6407be077fbb1d3b25c6d5237e4f1490). Only three source code paths are fetched. Git blob checks bind identity.js 15de4e8e4885e9fe0076bc39c6cfb34f84ad7799, get/index.js 2aa678d3d8be792ec9972784fe00c9f9192797b5, player.js 4351b4824b6c4b7128d1009d9c981271734c78fe. The program extracts the exact method bytes by pinned line ranges, retaining original bodies, and executes original checkResult/checkOnlineResult, get.population and Player.isAlive/isDead in a bounded VM. No source imports, arbitrary source code, media, external dependencies or hand-written settlement rule are executed.

Each trial constructs a fresh synthetic two-seat standard identity board using plain fixture state and a DOM class-membership shim. Population and life rules are original methods. game.over and game.showIdentity are spies: they capture the native settlement method's arguments/call count, not the full UI or network side effects.

The oracle checks:
- On the same terminal board (lord alive, rebel dead), local lord and local rebel get opposite game.over booleans. Two actual _trueMe substitutions test effective local perspective even when client seat differs.
- On a live opposing board, local checkResult must not call over or showIdentity for either seat.
- On the same terminal board with the lord dead and rebel alive, local results reverse.
- The original checkOnlineResult can give opposite booleans even on the live opposing board. It is a separate online-player evaluation, not a terminal event or global winner.

Records distinguish mode, clientSeat, effective perspectiveSeat, resultKind, result, gameOver call count and board digest. The paired board digests are equal independently of local perspective. No global winner protocol, actual full-game legal outcome, accepted production mode, or formal equivalence is claimed.

Run against the clean exact source-only checkout:

    node tools/noname-settlement-oracle/verify-identity-perspective.mjs /path/to/pinned-source

The focused workflow replays these actual source methods with synthetic board inputs and emits an aggregate receipt. The previously observed full App local onover results are a separate evidence source; this oracle is not a replacement for them.
