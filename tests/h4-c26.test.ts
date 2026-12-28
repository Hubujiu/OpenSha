import {test} from "nsh/test";
import {h4Cases} from "./h4-c26-cases.ts";
for(const [name,run] of h4Cases)test(name,run);
