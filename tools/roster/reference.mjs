// Only the named, immutable source files are rule oracles. A checkout with
// identical content is also usable offline. The game and builds never load
// external code. Reject a changed digest before evaluating any JS.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {setTimeout as delay} from "node:timers/promises";
import {runInNewContext} from "node:vm";
import {referenceRevision} from "./index.mjs";

const digests = new Map([
  ["character/standard/character.js", "943620d557dadb30e254d088ba1dc6cd317103007d8e362fa7788d4b440fb419"],
  ["character/standard/skill.js", "c249dca508593ec62687178e8b66c32c5ae43ebf1f8bc9029831361ea6c53bf1"],
  ["character/standard/translate.js", "b81717e45e14a881ab3e97e2f5f0ca7ed804d78055911713da8b3c3ed11671a4"],
  ["game/config.json", "2488a94de85553fed31d8cbbe3e251c5f7b186def6544f963e02eeeafa12c77a"],
  ["mode/identity.js", "935bf2579be60f5973142ddd58b076dc7e10a14f49e652df89ee05845805fe8c"],
  ["card/standard.js", "9461c568e3734daf9e4eb1382aba69a8cb5e6a036a0ca4aed1048152277ac301"],
  ["card/extra.js", "8a73678a49b4fc413d6dc0d506733e594fae619d91dc8013cd441a6cd107c35d"],
]);

async function download(path) {
  const url = "https://raw.githubusercontent.com/libnoname/noname/" + referenceRevision + "/apps/core/" + path;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, {signal: AbortSignal.timeout(30000),redirect:"error"});
      assert(res.ok, "Cannot read pinned Noname file " + path + ": " + res.status);
      return await res.text();
    } catch (error) {
      if (attempt >= 2) throw error;
      await delay(1000 * (attempt + 1));
    }
  }
}

export async function sourceText(path, root) {
  assert(digests.has(path), "Unknown reference " + path);
  const raw = root ? await readFile(resolve(root, path),"utf8") : await download(path);
  const text = raw.replaceAll("\r\n", "\n");
  assert.equal(createHash("sha256").update(text).digest("hex"), digests.get(path), "Unexpected reference " + path);
  return text;
}

export async function reference(path, root, env) {
  const src = await sourceText(path,root);
  if (path.endsWith(".json")) return JSON.parse(src);
  // Supply only the specific local callbacks exercised by each probe.
  const expression = src.replace(/^import .*?;\n/gm, "").replace(/^export const type = .*?;\n/m,"")
    .replace(/export default (\w+);/, "$1;").replace("export default {", "({")
    .replace(/};\s*$/, "});");
  return runInNewContext(expression, env, {
    filename:path,timeout:3000,contextCodeGeneration:{strings:false,wasm:false},
  });
}
