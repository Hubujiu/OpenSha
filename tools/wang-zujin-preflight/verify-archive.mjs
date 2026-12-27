import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
// These digests were fixed by the prior actual ba80aecd / 37d6a61 CI
// before this verifier existed. Never compute expected values from input.
const pinned=[
 {seed:0,sha:"0b112bf33561b2621aec764652dd6a8966e4629054680e86988cd731ca6f6a5c"},
 {seed:1,sha:"cca3c3afcf8f02eab8c611aabb18c81db441d9d48c1986f6d6a066b2fb892878"}
];
const hash=b=>createHash("sha256").update(b).digest("hex");
export function verifiedArchive(path){
 const bytes=readFileSync(path),raw=bytes.toString("utf8"),rows=JSON.parse(raw);
 if(!Array.isArray(rows)||rows.length!==pinned.length||JSON.stringify(rows)!==raw)throw Error("Noncanonical or substituted archive bytes");
 for(let i=0;i<rows.length;i++){
  if(rows[i].seed!==pinned[i].seed||hash(JSON.stringify(rows[i]))!==pinned[i].sha)throw Error("Pinned canonical save digest mismatch at index "+i);
 }
 const sha=hash(bytes);
 if(sha!=="2056b7fac05ae21308ba4e48da5ff1bc641476fd850c3e7b70216150c349fc78")throw Error("Pinned entire canonical archive digest mismatch");
 return {raw,sha};
}
try{
 const r=verifiedArchive(process.argv[2]);
 // The caller parses precisely these verified bytes; it does not reopen the path.
 process.stderr.write("Verified pinned canonical archive SHA256 "+r.sha+"\n");
 process.stdout.write(r.raw);
}catch(e){process.stderr.write(String(e.message??e)+"\n");process.exitCode=1;}
