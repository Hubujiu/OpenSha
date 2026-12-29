import { canonicalIdentity } from "../standard/unified-identity.ts";
import { heroCatalog } from "../content/hero-catalog.ts";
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
  if(s.identity?.generals.some(h=>h.versionKey!==undefined||pilotRoster.some(row=>row.name===h.name)))
    throw Error("Unsupported identity composition");
  return s;
}
