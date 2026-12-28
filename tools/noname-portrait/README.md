# Noname base portrait metadata and local geometry review

**No skins, no source image downloads, no image blob reads, no published media files.** This independent GPL tool uses exact upstream tree names/IDs and character/translation text metadata, not actual portrait pixels. A candidate path is not an authorization or a completed hero. No actual user-provided image reference/derived portrait or independent distribution grant was supplied in this task.

## Exact source and scope

- [Noname exact source 8bacf20](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280).
- [Base portrait resolver](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/init/polyfill.ts), blob dc294b901be574894ebb731b19ebdd0cd7e98d44. With skin disabled: explicit `img`, first applicable legacy `trashBin` tag, or exact internal ID JPG. Mode-specific, DB/extension/external/dynamic/skin image selection is held. No generic sex fallback counts as original reference.
- [Upstream viewport CSS](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/layout/default/layout.css), blob 3ebf9a1915fd8dc3ba4e43996326f5b986149d29. 90×90 default character buttons, 90×108 long buttons, cover fit. These viewport dimensions are **not actual reference image dimensions or ratios**. Tree metadata gives neither; they remain null until an exact authorized local source is decoded.
- OpenSha's current [asset scope](../../ASSETS.md) and [studio workflow](../../docs/art-studio/README.md) distinguish reviewed reference-based samples from licensed original assets; transparent 1024×1536 and 3% alpha≥128 margin are studio geometry criteria, not a claim of artistic fidelity.

Actual private metadata experiment: 52 character/translation text files and 2,730 base image tree entries; zero image content reads. Canonical exact package/internalId join of 2,589 rows resolves 34 of 35 missing package-local names from separately anchored same-ID translation in another package, no conflicting existing names, one remains unknown. Image choice never uses a display name. Same display name and shared image path are independent signals, not identity merging. See actual-aggregate.json. Full private index is not committed.

## Reproduce privately

Node 24 with bundled Acorn; parsing only, no upstream JS execution. Use the shared source-only cache or private bare clone fetched with `--filter=blob:none`. Allow only exact `apps/core/character/<pack>/{character,translate}.js` text object reads; image tree only. Do not checkout assets or resolve LFS image objects. To bind optional canonical registry, provide its independent digest, exact upstream same commit, and canonical raw IDs.
```sh
GIT_NO_LAZY_FETCH=1 node --expose-internals tools/noname-portrait/noname-portrait-index.cjs <bare-repo> <new-private-index.json> 8bacf20aa4be118c50b573678a53b12bf7e34280 <canonical-registry.json> <registry-sha256>
```
Omit both registry arguments to retain only per-pack names. Index includes sourceCommit, package, internalId, candidatePath, reference Git blob SHA, path status, explicit alias/shared groups, source dimensions/ratio null, rights unknown. Only aggregate is committed; no original image URLs beyond upstream source-code references.

## Local exact-scope geometry review

Use `noname_portrait_gate.py` with an explicitly user-provided local reference directory and a separate output directory, no external fetch. Both exact file permissions must independently match **before any file reads**.
- Request: sourceCommit, characterPack, characterId, noSkin=true, referencePath/Git blob SHA, reference SHA256, candidate SHA256, profileId, referenceLocalFile/candidateLocalFile relative paths, separate referenceAuthorizationId/outputAuthorizationId, optional protectedBounds for full-card and syntheticFixture for a fixture.
- Reference grant: same exact source/package/ID/path/blob/reference SHA + referenceAuthorizationId, rootId, purpose=local-reference-review, userAttested=true, localReviewAllowed=true.
- Output grant: same exact source/package/ID/path/blob/reference SHA/candidate SHA/profile/outputAuthorizationId/optional protectedBounds/syntheticFixture, rootId, purpose=local-output-review, userAttested=true, localReviewAllowed=true. These grants are caller-authenticated local review only, never inferred from source GPL or the user's earlier **audio** declaration.
- Input original reference must match both local SHA256 and exact upstream Git blob (if only a LFS pointer or altered original is available, no exact-source credit; hold for a separately verified source). Local path containment, symlink rejection, bounded read, decode/format/dimensions validated. Output is PNG, no same source bytes. No local filename/path in receipt.
- `opensha-studio-alpha-1024x1536-112x160`: RGBA PNG exact dimensions, alpha≥128 foreground ≥5%, nonempty/nonopaque, margins ≥3%, protected bbox retained by the 112×160 cover viewport.
- `opensha-full-card-1024x1536-112x160`: opaque PNG exact dimensions, explicit caller-reviewed composition protectedBounds required, entire box must remain inside mathematical cover crop. Annotation is not object detection. Both profiles are fixed versioned geometry conventions; override only by another explicitly approved profile.

```sh
python tools/noname-portrait/noname_portrait_gate.py --index <private-index> --request <local-request.json> --reference-grants <reference-local-grants.json> --output-grants <output-local-grants.json> --reference-root <authorized-reference-folder> --candidate-root <authorized-output-folder> --reference-root-id <id> --candidate-root-id <id>
```
Exit 0 means geometry-pass-visual-pending, not acceptance. Receipt contains exact source/candidate SHA, measured reference dimensions/ratio, candidate dimensions, viewport crop and bounding box. Reference/output distribution approval and formalAcceptance always false. Gate cannot judge character identity, action, clothing props, background fidelity, consistency with project style, composition, anatomy or crop appearance. A separate trusted reviewer must make those decisions on exact source & output bytes and actual viewport, using the independent `visual-review.schema.json` shape; the geometry tool never manufactures such a review. All current fixtures are original geometric rectangles only, not real hero portraits; no real art approval or distribution grant. 
