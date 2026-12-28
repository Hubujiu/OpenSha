# Noname metadata-only voice interface

This independent tool accepts an exact upstream Git tree and *text metadata* blobs, not media. It never downloads, reads, decodes, transcodes or plays an audio file, does not reproduce subtitles/lyrics, and excludes all background, card, effect, win and generic voice audio directories from this migration. GPL source licensing is separate from recording rights and actual playback.

## Source and scope

Upstream `libnoname/noname@8bacf20aa4be118c50b573678a53b12bf7e34280`, [GPL code license](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/LICENSE), core GPL-3.0-only declaration, [real metadata resolver](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/get/audio.ts) (blob 17e7ec78b752ac10f7fdec8511e6b4bdd00cb548). The index is an independently implemented, conservative static interpretation for a single base character without skin or dual-character overrides. Default skill audio is false; default death audio true. Numeric variants, literal aliases/recursive limits, per-character `audioname` and `audioname2`, and a matching dynamic `logAudio2`/dynamic `logAudio` priority are handled without executing source. Inherited/runtime-only/unknown values and circular aliases remain HOLD; no name-only cross-version matching. Explicit external/data/blob/background paths are never candidates.

Metadata-only `captionScriptHint` comes from script classification of source key value; never stores the value, never proves language of recording. Audio language stays unverified. Nested declared subskills link to exact parent skill. Distinct internal IDs remain distinct even when display names coincide.

Rights: the user stated authorization for skill/death voice; CLI can record this as a separate user-attestation flag. No rights grant from GPL is inferred. Noname [README](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/README.md) discusses code usage; the project's [2023 GPL claim](https://github.com/github/dmca/blob/master/2023/09/2023-09-20-noname.md) concerns source code. Original game rights are separately described by [Youka's EULA](https://www.sanguosha.cn/index.php/pc/news-detail-445.html) and [user agreement, sections 4.1–4.2](https://www.sanguosha.cn/pc/news-detail-446.html). No independent recording grant or precise redistribution scope established from those texts. The empty root .nomedia marker is not permission. Neither a path nor a matching voice key confers ownership; no distribution or playback approved by this tool.

## Private generation

Use Node 24 and `--expose-internals` for its bundled Acorn. Tool does not execute upstream JS. Obtain an isolated bare partial clone using `--filter=blob:none` (no checkout), then fetch only object hashes for exact `apps/core/character/<pack>/{character,skill,voices}.js` from its tree. Do **not** clone/check out audio files or use blob readers for asset paths. The index CLI's sole Git object reader is strict text metadata whitelist; the media directory is scanned only through ls-tree. Use the result only in a private workspace; do not commit the full index. Example:

```sh
node --expose-internals tools/noname-voice/noname-media-index.cjs <bare-repository> <new-private-index.json> 8bacf20aa4be118c50b573678a53b12bf7e34280 --user-attested-skill-die
```

Omit attestation flag unless the user has actually declared this scope. `metadata-index.schema.json` describes the metadata result. `sourceCommit+characterPack+characterId+kind+skillId` is the exact lookup identity, `parentSkillId` and `skillClass` differentiate nested declaration origin. `assetBlobSha` is a Git object identity from the tree (not audio SHA256 or decoded bytes). Source SHA, path and voice key evidence remain separate.

## Routing without playback

```js
const {createVoiceRouter}=require("./tools/noname-voice/noname-voice-routing.cjs");
const r=createVoiceRouter(metadataIndex);
r.reset(matchId, restoredThroughSequence); // current exact persisted cursor
const tickets=r.observe(projectedPublicEvents);
// each event: {matchId,sequence,sourceCommit,characterPack,characterId,
//               kind:"skill"|"die",skillId:null|internalId,
//               committed:true,visibility:"public",cancelled:false}
```

This interface intentionally accepts no executable callbacks or audio content. It returns metadata candidates only, always `actualPlayback:false`, `playbackAllowed:false`. Duplicate/conflicting sequences, crossed package/version/source, unresolved/dynamic/unrouted/path-tampered rows, private/cancelled/uncommitted events fail closed. A later integration must bind trusted public event projection, concrete branch and rights/consent, and actual audio playback. This fixture router is not a game-play test or a media acceptance gate. It does not change any shared game UI or source runtime.

Actual fixed source metadata experiment is summarized in `actual-aggregate.json` (private full index digest; no full index, captions or recordings committed). It is not equal to the older mobile roster, and a static candidate row is not a completed hero.
