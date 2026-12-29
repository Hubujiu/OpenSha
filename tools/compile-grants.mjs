import assert from "node:assert/strict";
import {heroCatalog} from "../content/hero-catalog.ts";
import {skillFields} from "../content/skill-fields.ts";
import {skillProgress} from "../content/skill-progress.ts";
import {compileFields} from "../engine/skill-dsl/fields.ts";
import {bindProgress} from "../engine/skill-dsl/progress.ts";
import {linkGrants} from "../engine/skill-dsl/grants.ts";

export const grants=linkGrants(heroCatalog,compileFields(skillFields),bindProgress(skillProgress));

// Writing a plan precedes building Lean. On verification, require the
// independently derived export to agree on every key and every owner.
export async function checkPublishedGrants(){
  const {progressions}=await import("../engine/generated.ts");
  assert.deepEqual(progressions,grants,"Generated skill grants differ from the linked ability plans");
}
