import { test } from "nsh/test";
import { registryCases } from "./hero-registry-cases.ts";

for (const [name,run] of registryCases) test(name,run);
