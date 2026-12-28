# Noname identity source-only feasibility test

This is an isolated upstream source execution experiment, not a game
feature or formal equivalence claim. No source game code is changed.
The upstream GPL-3.0-only project is libnoname/noname, exact commit
8bacf20aa4be118c50b573678a53b12bf7e34280 and tree
295b698d6407be077fbb1d3b25c6d5237e4f1490; original authors and license
are preserved. OpenSha GPL ffd950b remains unchanged.

The scoped push workflow derives an explicit source/style-only lock
from the pinned Git tree, verifies each materialized blob, excludes
media, installs pinned upstream dependencies without scripts, and
launches actual upstream Vite/Chrome app bootstrap. Browser network
routes deny all external requests, actual audio/media and fonts; simple
original inline SVG placeholder substitutes only for image requests.
The local file-system proxy fixture is read-only and only serves
code-lock paths, with all file writes denied. New browser context and
synthetic IndexedDB configuration use actual identity mode and the
original UI/AI; a seeded Math.random controls one known input source.
No actual user data, account, protected imagery, music or voice is used.

The test only reports actual visible/engine-observed progress. It must
observe two actual initialized seats, native UI action, actual useCard
history and terminal before claiming a completed game. It runs the same
seed again only after a complete first match and compares canonical
observed state/history/inputs; unequal replay exits non-zero. Other
randomness/time/state dependencies are not silently normalized into
a proof. If boot or legal action stalls, the workflow fails with its
actual bounded diagnostic. No media/screenshot artifacts are uploaded.

## Recorded first experiment and follow-up

The first scoped run 52209231752 (3f46180c, job 161448929775) reached
native terminal state twice, but the seeded replay gate failed: the
last history segments had 63 versus 40 events and 1890 versus 779 RNG
calls. This is a genuine hold, not a deterministic replay proof.
The follow-up captures full getAllGlobalHistory, the native onover
boolean, strict same character and auto prompt windows, observed deal,
zone state, event switches and random draw ordinals. It compares these
observations strictly; unknown event fields/ancestry and the separation
of wall-clock observations are explicit limitations, not evidence of
complete replay or security. The first divergence is reported without
publishing raw hidden card states. Five seats are not admitted until
the two-seat replay is explained and independently validated.

The second scoped run 52210255426 (6856fa2, job 161452261821)
held during the actual pre-round gameDraw hand replacement prompt:
6 all-history events; 4+4 cards and 153 deck; no page error or
external/media request. It was not a terminal match. Native content.ts
blob b8bbd780a0085f8d6a9ae54787bf9583e8633bc0 calls create.confirm('oc')
and awaits the original human confirmation while the event actor can
be the lord, not the local human. This follow-up declines only that
exact legitimate visible native prompt, records its initial physical
zone observation, and proceeds to the separately bounded first owned
turn input. No source rule or decision semantics are changed.
