// A catalog identity is independent of display text, gameplay names,
// and a saved scenario's historical roster order. No implicit aliases.
export type HeroVersion = Readonly<{
  versionKey: string;
  name: string;
  version: string;
  legacyName?: string;
}>;

const keyPattern = /^msgs-[1-9][0-9]*-[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const label = (s: unknown): s is string =>
  typeof s === "string" && s.length > 0 && s === s.trim();

export function isHeroVersionKey(key: unknown): key is string {
  return typeof key === "string" && key === key.trim() && keyPattern.test(key);
}

const none: readonly HeroVersion[] = Object.freeze([]);

export function heroRegistry(rows: readonly HeroVersion[]) {
  const byKey = new Map<string,HeroVersion>();
  const byName = new Map<string,HeroVersion[]>();
  const byLegacy = new Map<string,HeroVersion>();
  for (const row of rows) {
    if (!isHeroVersionKey(row.versionKey) || !label(row.name) ||
        !label(row.version) || (row.legacyName !== undefined && !label(row.legacyName))) {
      throw new Error("Invalid hero version entry");
    }
    if (byKey.has(row.versionKey)) throw new Error("Duplicate hero version key: " + row.versionKey);
    if (row.legacyName !== undefined && byLegacy.has(row.legacyName)) {
      throw new Error("Duplicate legacy hero binding: " + row.legacyName);
    }
    const entry = Object.freeze({
      versionKey: row.versionKey, name: row.name, version: row.version,
      ...(row.legacyName === undefined ? {} : {legacyName: row.legacyName}),
    });
    byKey.set(entry.versionKey, entry);
    if (entry.legacyName !== undefined) byLegacy.set(entry.legacyName, entry);
    const group = byName.get(entry.name) ?? [];
    group.push(entry);
    byName.set(entry.name, group);
  }
  for (const group of byName.values()) {
    group.sort((a,b)=>a.versionKey < b.versionKey ? -1 : a.versionKey > b.versionKey ? 1 : 0);
    Object.freeze(group);
  }
  return Object.freeze({
    size: byKey.size,
    get: (key: string) => byKey.get(key),
    named: (name: string): readonly HeroVersion[] => byName.get(name) ?? none,
    legacy: (name: string) => byLegacy.get(name),
  });
}
