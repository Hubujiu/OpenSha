import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";

const template=readFileSync(new URL("./template.html",import.meta.url),"utf8").replaceAll("\r\n","\n");

// Keep both JSON values inside their original script blocks, including when
// a source clause contains markup, replacement tokens or a literal end tag.
function literal(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,
    c=>"\\u"+c.charCodeAt(0).toString(16).padStart(4,"0"));
}

export function html(map,revision) {
  const js=template.match(/<script>([\s\S]*?)<\/script>/)[1];
  const commit=literal(String(revision||"main"));
  const hash=createHash("sha256").update(js.replace("__COMMIT__",()=>commit)).digest("base64");
  return template.replace(/__(SCRIPT_HASH|COMMIT|JSON_DATA)__/g,(_,key)=>
    key==="SCRIPT_HASH"?hash:key==="COMMIT"?commit:literal(map));
}
