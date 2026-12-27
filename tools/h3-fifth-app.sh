#!/bin/sh
# Run in a clean, isolated checkout. Restore even if an application test fails.
set -eu
config=content/hero-pilot.ts
git diff --quiet HEAD -- "$config" || exit 2
backup=$(mktemp)
cp "$config" "$backup"
trap 'cp "$backup" "$config"; unlink "$backup"' EXIT
for id in 2889 2494 2752 14304 14393 16130; do
  sed -e 's/enableHeroPilot=false/enableHeroPilot=true/' -e "s/pilotVersion=\"[^\"]*\"/pilotVersion=\"msgs-$id-classic\"/" "$backup" > "$config"
  grep -q 'enableHeroPilot=true' "$config"
  grep -q "pilotVersion=\"msgs-$id-classic\"" "$config"
  nsh test H3Fifth.test.tsx
done
