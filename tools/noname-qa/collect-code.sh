#!/usr/bin/env bash
# SPDX-License-Identifier: GPL-3.0-only
# Private, code-only source collection. No checkout or media download.
set -euo pipefail
pin=8bacf20aa4be118c50b573678a53b12bf7e34280
coord=448b582906744048d9c25f67551d66cc66980e7b
old=0e4568f17958e603f9d4dda75afa1f97fb6c429a
out=${1:?distinct new private directory}
test ! -e "$out"
mkdir -p "$out"
cd "$out"
git init -q
git remote add origin https://github.com/libnoname/noname.git
git config remote.origin.promisor true
git config remote.origin.partialclonefilter blob:none
git fetch --depth=1 --filter=blob:none origin "$pin"
test "$(git rev-parse "$pin^{tree}")" = 295b698d6407be077fbb1d3b25c6d5237e4f1490
git ls-tree -r "$pin" | grep -E 'apps/core/character/[^/]+/(character|translate|skill|index|characterFilter|dynamicTranslate)\.(js|ts)$|apps/core/character/offline/skill/[^/]+\.(js|ts)$|apps/core/(character/(rank|replace)\.js|mode/(identity|versus)\.js|game/config\.(js|json)|noname/library/(skill|index|element/character)\.js|noname/(get|game)/index\.js)$' > code-files.tsv
git fetch --no-tags origin $(awk '{print $3}' code-files.tsv | sort -u)
while IFS=$'\t' read -r mode path; do
  mkdir -p "code/$(dirname "$path")"
  git cat-file blob "${mode##* }" > "code/$path"
done < code-files.tsv
mkdir target
git -C target init -q
git -C target remote add origin https://github.com/Hubujiu/OpenSha.git
git -C target config remote.origin.promisor true
git -C target config remote.origin.partialclonefilter blob:none
git -C target fetch --depth=1 --filter=blob:none origin "$coord" "$old"
git -C target ls-tree "$coord" docs/tasks/hero-bundles/roster.csv > target-files.tsv
git -C target ls-tree -r "$old" | grep -E '(engine/generated\.ts|engine/abilities/[^/]+\.ts|tests/pilot-roster-contract\.ts|docs/tasks/hero-bundles/integration/[^/]+\.json)$' > target54-files.tsv
git -C target fetch --no-tags origin $(awk '{print $3}' target-files.tsv target54-files.tsv | sort -u)
for f in target-files.tsv target54-files.tsv; do
 while IFS=$'\t' read -r mode path; do
  mkdir -p "metadata/$f/$(dirname "$path")"
  git -C target cat-file blob "${mode##* }" > "metadata/$f/$path"
 done < "$f"
done
