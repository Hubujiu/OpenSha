# Pinned Noname source cache (GPL-3.0-only)

A common source-only cache for the canonical registry (#172), dependency graph (#174), QA catalog (#170), AST corpus (#168), and voice metadata (#167). Upstream is libnoname/noname fixed to `8bacf20aa4be118c50b573678a53b12bf7e34280`, tree `295b698d6407be077fbb1d3b25c6d5237e4f1490`. The checked-in `source-lock.json` records the exact union and profile membership, not an inference from current HEAD. Each path is checked against the pinned tree. Upstream GPL text is included in the allowlist and source attribution retained. No source or media bytes are committed by this tool.

```sh
node tools/noname-source/hydrate.mjs /tmp/noname-cache all
node tools/noname-source/hydrate.mjs /tmp/noname-cache all --verify-only
# Alternatively, start with registry, later request all to fetch only new blobs.
```

The JSON receipt contains `repo` (partial Git object store), `source` (sealed read-only source tree, same path for a given path/blob set), `seal` (SHA-256 of commit/tree and path/blob list), profiles, required/cached/new unique blob count and elapsed milliseconds. Use the *same all-profile receipt* for each consumer:

- Registry: `GIT_NO_LAZY_FETCH=1 node tools/noname-registry/import.mjs "$repo" "$source" registry.json`
- Closure: `GIT_NO_LAZY_FETCH=1 node tools/noname-registry/closure.mjs "$repo" "$source" closure.json`
- QA: `GIT_NO_LAZY_FETCH=1 node tools/noname-qa/map.mjs "$repo" "$source" "$legacyRoster" "$legacyGenerated" "$output"` (historical OpenSha inputs excluded from this cache)
- AST: `GIT_NO_LAZY_FETCH=1 node tools/noname-ir/cli.mjs --source-root "$source" --include-nodes --emit-ir`
- Media: `GIT_NO_LAZY_FETCH=1 node --expose-internals tools/noname-voice/noname-media-index.cjs "$repo" "$output" 8bacf20aa4be118c50b573678a53b12bf7e34280` (retain original rights options; no audio files; tree entries may include media names but not contents).

The Git store is owner-managed, mutable only by the hydrator. It explicitly fetches the pinned tree with a blob-none partial clone and only missing approved source blobs. It validates the actual list of stored blobs, every stored source SHA-1 and all paths on every reuse; it does not checkout or execute upstream code. Cached state and view inventory reject missing or unknown entries, wrong commit/tree, wrong bytes, writable view files, extra paths or symlinks. A new profile adds only previously absent blobs. The receipt is a content identity, not an OS-level sandbox or a signature; trusted local processes should not change the cache, and consumers must keep independent source checks. Failed/incomplete caches are not silently repaired or upgraded: make a new cache after investigating, and use a new cache for a different upstream pin. A lock extension at the same pin may only select additional whitelisted source files, never bypass the fixed tree. Scope is Ubuntu/Linux tested, not a Windows filesystem-permissions claim. Source-only media metadata does not confer any right to use media or make characters playable.

### Measured local acceptance (single same-environment executions; not whole-development speed)

| Scenario | New Git blobs measured | Time |
|---|---:|---:|
| cold all five profiles (232 paths) | 217 | 34.444 s |
| cold registry (106 paths) | 94 | 18.362 s |
| add all profiles on registry cache | 123 | 26.356 s |
| hot all-profile verify-only | 0 | 0.768 s |

Cold-to-hot all-scope source hydration measured 44.8× time ratio on this pair, not a general performance guarantee. Separately, a new incremental test observed 94 new / 123 new / 0 new and 15.299 / 16.999 / 0.858 seconds. No media bytes, no checkout. Individual profile locks sum to 587 unique-per-profile blobs (94+160+191+66+76); this is a theoretical independent lock count, not five separately measured cold downloads.

All five existing static consumers ran against a single sealed all-profile view and independently checked pinned source. Canonical registry output SHA256 050fcff9694a101857607bb57584b234e1996a1fa40d2c4a154c256dc169ca41; closure db669155c88bff5a63a69fdf521e46f9f9288dfcc122d9e96bfdf7618885d0ee; QA catalog 573abe064a4f58f8ace0926307cadd7d805af4159484a1606b54a852cf23a2b5; media metadata 12dbd72114248155c5464753810bf815355efe131a4cbb4c62217cb8b76ad3ba (same existing rights options). AST node vector (9,867 entries; excludes timing) SHA256 7abd0c13e764861a0450dfe82f2b0dd9b5c1469cb772cdedf496eac41e2edddb. Each matches previous standalone output; existing gameplay qualification remains unchanged. The generated files are private/local and not committed.
