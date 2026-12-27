import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
// Exact genuine trace digests recorded by ba80aecd and re-confirmed by 40fd9b4c.
const pinned=[
 {seed:0,sha:"8642d1ece7733bbd1b0a7c2beb86756210c04d64cb83a0bd0de9894be7618c27"},
 {seed:1,sha:"3b35a01454180230b9f39681d1df068497888d2edee3b12208dcfa7383128f8a"}
];
const hash=x=>createHash("sha256").update(x).digest("hex");
try{
 const raw=readFileSync(process.argv[2],"utf8"),rows=JSON.parse(raw);
 if(JSON.stringify(rows)!==raw||!Array.isArray(rows)||rows.length!==pinned.length)throw Error("Noncanonical effect trace");
 for(let i=0;i<pinned.length;i++){
  if(rows[i].seed!==pinned[i].seed||!Array.isArray(rows[i].trace)||hash(JSON.stringify(rows[i].trace))!==pinned[i].sha)
   throw Error("Pinned effect trace digest mismatch at index "+i);
 }
 process.stderr.write("Verified pinned effect trace archive SHA256 "+hash(raw)+"\n");
 process.stdout.write(raw);
}catch(e){process.stderr.write(String(e.message??e)+"\n");process.exitCode=1;}
