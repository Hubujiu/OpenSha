# Noname canonical catalog and QA scope

This is an original read-only mapping/QA tool. It does not contain upstream program bodies, rule text, images, voice lines, or other media. It does not evaluate upstream JavaScript, mutate the OpenSha registry, approve a hero, or authorize a mode. The repository's GPL transition does not imply artwork or recording rights.

## Reproduce

Use Node 24, Acorn 8.15.0, Python 3 and Git. The code-only collector pins the exact upstream and historical OpenSha trees and materializes only named code/metadata blobs; never checkout the upstream asset tree.

```sh
bash collect-code.sh ../noname-private-review
cd ../noname-private-review
# Copy the original QA scripts into this private scratch directory.
npm install --no-save --ignore-scripts acorn@8.15.0
node map.mjs . code metadata/target-files.tsv/docs/tasks/hero-bundles/roster.csv metadata/target54-files.tsv/engine/generated.ts result
python verify-catalog.py
```

The private catalog must not be included in an ordinary PR. The checked-in aggregate has no descriptions, source bodies or media. The exact mapping SHA is fixed in that aggregate. The historical roster and identity54 generated registry are only migration context, not truth for new production. New canonical key is **package/internal hero ID**, with each printed skill bound to the exact source file blob and property-span SHA. Same visible names/replacement groups must not collapse IDs. Core engine skills are separate from character-pack objects; unsupported dynamic semantics must remain blocked.

The ordinary single-general offline identity census is based on the upstream default pack configuration, unseen/AI-ban flags and statically resolved character filters. It is not actual human selection, online admission or ranked legality. Optional packs are separately marked. Dynamic conditions and generated translations stay unknown. Upstream `rank.js` describes strength/rarity, not a ranked season roster; `chooseCharacterTwo` is four-seat 2v2, while the inspected `ladder` scoring branch belongs to eight-seat `chooseCharacterFour`. Ranked eligibility requires separate scoped evidence.

## Diff evidence interface

`evidence-contract.mjs` verifies independently pinned bytes and exact canonical source IDs against the catalog. Its historical join consumes the converter's actual lowering and native comparison receipts. The tested two-skill example matches source property SHA and canonical IR digest (recursively sorted object keys and retained array order), byte-equivalent native pack/generated code, and three actual historical replay rows. It explicitly does **not** establish actual Noname runtime execution.

```sh
node evidence-contract.mjs CATALOG LOWERING DIFFERENTIAL CATALOG_SHA256 LOWERING_SHA256 DIFFERENTIAL_SHA256
CATALOG=... LOWERING=... DIFFERENTIAL=... node --test evidence-contract.test.mjs
```

The future differential interface is deliberately structural: `checkDifferentialStructure(catalogBytes, independentScopeBytes, independentlyVerifiedReceiptBytes, trustedPins)`. Its scope must list exact `hero`, `skill`, `mode`, and ordered required `{id,expect,inputSha256}` cases, with both positive and negative controls. Ranked additionally needs a separately approved qualification digest. Its receipt binds exact source commit/tree/blob/property hash, target tree, IR hash, actual source/target runner hashes, and each case's input/trace/before/after/visible-event hash. It rejects missing source runtime execution, synthetic evidence, wrong origin, incomplete coverage, incompatible results, and mutations on rejected commands. An independently verified actual runner and raw trace bytes are still required; a structurally valid manifest cannot authenticate a runner or approve a skill by itself.

Before real production admission, the coordinator must establish same initial semantic state, cards/RNG mapping, actual source and target legal choices, public/hidden information, transfer/payment/effect order, terminal replay and restore, and negative behavior. Normalize only independently reviewed irrelevant schema differences. Every printed/derived skill requires its own source-bound evidence even if a family shares an implementation. Unknown dynamic hooks, unsupported native APIs, exact branch differences, and unavailable source-runtime evidence remain holds. Separate formal proof, whole-hero name/portrait/dialogue/audio/rights and actual playback gates are unchanged.
