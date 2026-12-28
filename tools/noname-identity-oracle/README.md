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
