// The only editable release list is the six-column table in docs/roster.md.
// Refuse to silently drop an unknown line, a missing skill or a new version.
import assert from "node:assert/strict";
import {readFileSync, writeFileSync} from "node:fs";
import {compareInstalled, installedInputs} from "../skill-materials/installed.mjs";
import {compileMedia} from "./media.mjs";

const table = new URL("../../docs/roster.md", import.meta.url);
const output = new URL("../../content/compiled/release.ts", import.meta.url);
const lean = new URL("../../formal/OpenSha/Release.lean", import.meta.url);
const media = new URL("../../art/released.ts", import.meta.url);
export const referenceRevision = "15c898ce02fef4fe9c0da7aba7b2e6dd3b255b29";
export const source = () => readFileSync(table, "utf8").replaceAll("\r\n", "\n");

export function readRoster(text = source(), report = compareInstalled(installedInputs())) {
  assert(text.includes("libnoname/noname/tree/" + referenceRevision + "/apps/core/character/standard"),
    "Update the pinned Noname comparisons with the table");
  const lines = text.split("\n").filter(s => s.includes("|"));
  assert.equal(lines.shift(), "| 版本键 | 武将 | 初始技能 | 状态 | Noname 角色 / 技能 | 已核对行为或待办 |");
  assert.equal(lines.shift(), "| --- | --- | --- | --- | --- | --- |");
  assert.equal(lines.length, report.owners.length, "Account for every installed version exactly once");
  const upstream = new Set();
  const rows = lines.map((line, i) => {
    assert.match(line, /^\|(?:[^|]+\|){6}$/);
    const [key, name, titles, status, ref, reason] = line.slice(1, -1).split("|").map(s => s.trim());
    const owner = report.owners[i];
    assert.equal(key, owner.versionKey, "Missing, reordered or duplicated version");
    assert.equal(name, owner.name, key);
    const skills = report.rows.filter(r => r.versionKey === key);
    const display = titles.split("、");
    assert.deepEqual([...display].sort(), skills.map(s => s.name).sort(), key + " must retain the whole skill set");
    assert(["启用", "差异", "待核"].includes(status) && reason.length > 0, "Unknown decision: " + key);
    const active = status === "启用";
    if (!active) {
      assert.equal(ref, "—", "Held versions have no release binding: " + key);
      return {key, name, skills, active, status};
    }
    assert.equal(owner.faction, "exact", key + " has unresolved faction");
    for (const skill of skills) {
      assert.equal(skill.status, "bounded", name + " " + skill.name + " has unresolved fields");
    }
    assert.match(ref, /^\w+ \/ \w+(?: \w+)*$/);
    const [character, names] = ref.split(" / "), ids = names.split(" ");
    assert(!upstream.has(character), "Duplicate reference version: " + character);
    upstream.add(character);
    assert.equal(ids.length, skills.length, "Missing reference skill: " + key);
    assert.equal(new Set(ids).size, ids.length, "Duplicate reference skill: " + key);
    const order = display.map(title => skills.find(s => s.name === title).key);
    return {key, name, skills, status, active, character, ids, order};
  });
  assert(upstream.size >= 5, "Not enough distinct generals for a five-player game");
  return rows;
}

export function compile(rows) {
  const active = rows.filter(r => r.active);
  const keys = active.map(r => [r.key, ...r.skills.map(s => s.key)]);
  const display = active.filter(r => r.order.some((key, i) => key !== r.skills[i].key))
    .map(r => [r.key, r.order]);
  return "// Generated from docs/roster.md by node tools/roster/index.mjs --write.\n" +
    "export const reviewedVersions = [\n" + keys.map(row => "  " + JSON.stringify(row) + ",\n").join("") +
    "] as const;\n" +
    "\nexport const displayOrder: readonly (readonly [string, readonly string[]])[] = " + JSON.stringify(display) + ";\n";
}

function leanSource(rows) {
  const keys = rows.filter(row => row.active).map(({key}) => {
    assert.match(key,/^msgs-[1-9]\d*-classic$/);
    return JSON.stringify(key);
  });
  return "-- Generated from docs/roster.md by node tools/roster/index.mjs --write.\n" +
    "import OpenSha.Roster\n\nnamespace OpenSha.Roster\n\n" +
    "def reviewedVersions : List String := [\n  " + keys.join(",\n  ") + "]\n\n" +
    'def reviewedNames := reviewedVersions.map fun k => (identityBindings.lookup k).getD ""\n\n' +
    "end OpenSha.Roster\n";
}

export function checkRoster(report) {
  const rows = readRoster(source(), report);
  assert.equal(readFileSync(output, "utf8").replaceAll("\r\n","\n"), compile(rows),
    "Stale release catalog. Review docs/roster.md and regenerate the approved entries");
  assert.equal(readFileSync(lean, "utf8").replaceAll("\r\n","\n"), leanSource(rows),
    "Stale Lean release list");
  assert.equal(readFileSync(media, "utf8").replaceAll("\r\n","\n"), compileMedia(rows),
    "Stale product media. Regenerate the approved assets");
  return rows;
}

if (import.meta.main) {
  const [action = "--check"] = process.argv.slice(2);
  assert(process.argv.length <= 3 && ["--check","--write"].includes(action));
  if (action === "--write") {
    const rows = readRoster();
    const assets = compileMedia(rows);
    writeFileSync(output, compile(rows));
    writeFileSync(lean, leanSource(rows));
    writeFileSync(media, assets);
  }
  const rows = checkRoster();
  console.log(JSON.stringify(Object.fromEntries(["启用","差异","待核"].map(s => [s, rows.filter(r => r.status === s).length]))));
}
