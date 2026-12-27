// NSH's synthetic audio backend accepts WAV only. Exercise compressed assets on
// the target decoder in an explicit platform suite outside headless discovery.
import {spawnSync} from "node:child_process";
import {mkdirSync, writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";

process.chdir(fileURLToPath(new URL("../../",import.meta.url)));
const platform = process.argv[2] ?? "web";
assert.ok(["windows","web","macos","linux"].includes(platform),"Choose a desktop or web target");
mkdirSync(".nsh/ci",{recursive:true});
const path = ".nsh/ci/decoder-"+platform+".test.tsx";
writeFileSync(path,`import { expect,open,test } from "nsh/test";
test("all runtime cues decode with positive duration",async()=>{
  const app=await open("../../tools/ci/Decode.tsx",{width:840,height:480});
  await app.press("START");
  await app.waitFor("OK 50",{timeout:14000});
  expect(app.shows("OK 50")).toBe(true);
});
`);
const result=spawnSync(process.platform==="win32"?"nsh.exe":"nsh",
  ["test",path,"--target",platform,"--release"],{windowsHide:true,stdio:"inherit",timeout:180000});
if(result.error)throw result.error;
process.exitCode=result.status??1;
