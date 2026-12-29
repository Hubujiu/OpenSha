import { canonicalIdentity, heroVersion } from "../standard/unified-identity.ts";
import { heroCatalog, catalogHero } from "../content/hero-catalog.ts";
import { object, plainData } from "./skill-dsl/data.ts";
import { pilotRoster, roster } from "./generated.ts";
import type { General, Scenario } from "./cards.ts";

const specifications = new Map<string,General>([...roster,...pilotRoster].map(row => [row.name,row]));

for (const row of heroCatalog) {
  const general = row.general;
  const spec = specifications.get(general.versionKey ?? general.name);
  if (!spec || spec.hp !== general.hp || spec.gender !== general.gender || spec.faction !== general.faction ||
      spec.skills.length !== general.skills.length || spec.skills.some((key,index) => key !== general.skills[index])) {
    throw new Error("Hero catalog disagrees with generated specification: "+row.versionKey);
  }
}

// A reserved ID always denotes a complete layout. Custom, unrelated local
// scenarios cannot install a qualified identity profile by changing the ID.
export function checkIdentityRoster(s:Scenario):Scenario {
  const exact=canonicalIdentity(s);
  if(exact)return exact;
  if(!("identity" in s))return s;
  object(s);
  const local=s.identity;
  if(local===undefined)return s;
  // The intent projection reconstructs stock skills from the printed name.
  // A mutable or partial profile would give it a different set of skills
  // from the live seat. Keep local IDs and ordering, pin each whole profile.
  plainData(local);
  object(local,"generals roles");
  if(!Array.isArray(local.generals)||!Array.isArray(local.roles))throw Error("Invalid identity setup");
  const generals=local.generals.map(h=>{
    const key=heroVersion(h);
    if(!key||h.versionKey!==undefined)throw Error("Unsupported identity composition");
    return catalogHero(key).general;
  });
  return Object.freeze({...s,identity:Object.freeze({
    roles:Object.freeze([...local.roles]),generals:Object.freeze(generals),
  })});
}
