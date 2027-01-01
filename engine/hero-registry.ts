// Version keys are unique. Several versions can share a display name.
export type HeroVersion = Readonly<{
  versionKey: string;
  name: string;
  version: string;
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
  for (const row of rows) {
    if (!isHeroVersionKey(row.versionKey) || !label(row.name) ||
        !label(row.version)) {
      throw new Error("Invalid hero version entry");
    }
    if (byKey.has(row.versionKey)) throw new Error("Duplicate hero version key: " + row.versionKey);
    const entry = Object.freeze({versionKey:row.versionKey, name:row.name, version:row.version});
    byKey.set(entry.versionKey, entry);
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
  });
}
