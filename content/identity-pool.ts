// Only the reviewed receipt can supply candidates for a product game.
import { admittedKeys, admittedProfile } from "../engine/skill-dsl/catalog.ts";
import { catalogDefinition, productionCatalog } from "./identity-profiles.ts";
export { ruleIdentity, reviewedRule, productionCatalog, releasedPoolFromId as poolFromId } from "./identity-profiles.ts";
export { inIdentityPool, ruleEdition } from "../standard/unified-identity.ts";

export const poolKeys = admittedKeys(productionCatalog);
export const profileFor = (key: string) => admittedProfile(productionCatalog, key);
export const poolDefinition = (keys?: readonly string[]) => catalogDefinition(productionCatalog, keys);
