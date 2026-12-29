// Public pool queries. Both the draft and the possession checks use the
// receipt of the same sealed identity layout, including old pilot saves.
export { poolDefinition, poolFromId, poolKeys, profileFor, ruleIdentity } from "./identity-profiles.ts";
export { inIdentityPool, ruleEdition } from "../standard/unified-identity.ts";
