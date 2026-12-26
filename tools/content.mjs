// Local data only. Run node tools/verify.mjs once to build the Lean runner.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { createGame, act, chooseBotAction, checkState, perspective, readTable, readPack } from "../engine/index.ts";
import { loadPack } from "../engine/ruleset/pack.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const selected = resolve(root,"content/selected.ts");
const runner = resolve(root,"formal/.lake/build/bin",process.platform === "win32" ? "rules.exe" : "rules");
const source = file => readFileSync(file,"utf8");
const write = (file,data) => writeFileSync(file,JSON.stringify(data)+"\n");
const example = file => resolve(root,"content",file);
const [cmd,arg,seed] = process.argv.slice(2);
const lean = (verb,path) => {
  if (!existsSync(runner)) throw new Error("Build the local verifier with node tools/verify.mjs first.");
  execFileSync(runner,[verb,path],{stdio:"inherit",windowsHide:true});
};
function setting(data) {
  const encoded = data === undefined ? "undefined" : JSON.stringify(data);
  writeFileSync(selected,"// Local build setting. Set with node tools/content.mjs enable FILE.\n"+
    "export const localRulePack: string | undefined = "+encoded+";\n");
}
function main() {
  if (cmd === "disable") {
    setting();
    console.log("Standard rules selected for the next NSH build.");
    return;
  }
  if (cmd === "check" || cmd === "enable") {
    const path = arg ? resolve(arg) : example("muster.rules.json");
    const data = source(path);
    const pack = readPack(data);
    lean("check-pack",path);
    if (cmd === "enable") {
      // Validate the combined registry, including reserved id collisions.
      loadPack(true,data);
      setting(JSON.stringify(pack));
      console.log("Enabled "+pack.rules.length+" rules for the next NSH build. Run node tools/content.mjs disable to revert.");
    }
    return;
  }
  if (cmd === "run") {
    lean("run-pack",arg ? resolve(arg) : example("muster.run.json"));
    return;
  }
  if (cmd === "table") {
    const path = arg ? resolve(arg) : example("duel.table.json");
    const table = readTable(source(path));
    let state = createGame(table,Number(seed ?? 2));
    const journal = [...state.journal];
    checkState(state);
    // The driver may stop a non-winning table. This is not a kernel limit
    // or a termination claim about an entire match.
    while (state.result === null && state.revision < 500) {
      const a = chooseBotAction(perspective(state,state.prompt.actor));
      state = act(state,a);
      checkState(state);
      journal.push(...state.journal);
    }
    const dir = resolve(root,".nsh/verify");
    const bundle = resolve(dir,"table.journal.json");
    mkdirSync(dir,{recursive:true});
    write(bundle,{pack:state.rules,seats:table.seats.length,cards:table.cards.length,journal});
    if (state.result === null) throw new Error("The example driver paused after 500 player decisions.");
    lean("audit-pack",bundle);
    console.log(table.id+" · "+state.revision+" choices · result "+state.result+" · "+bundle);
    return;
  }
  throw new Error("Usage: node tools/content.mjs check|run|table|enable [FILE] [SEED] or disable");
}

try { main(); }
catch (error) { console.error(error.message); process.exitCode=1; }
