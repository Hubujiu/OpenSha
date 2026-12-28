// SPDX-License-Identifier: GPL-3.0-only
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const root=path.resolve(process.argv[2]);
const files=new Set(["index.html","browser-driver.mjs","browser-replay-adapter.mjs","controlled-host-timer.mjs","native-generated-resolver.js","resolver-policy.json"]);
http.createServer((req,res)=>{
 const name=(req.url??"").split("?")[0].slice(1)||"index.html";
 if(req.method!=="GET"||!files.has(name)&&!/^policy-[a-z-]+\.json$/.test(name)){res.writeHead(404);return res.end();}
 try{
  const p=path.join(root,name),stat=fs.lstatSync(p);if(!stat.isFile()||stat.isSymbolicLink())throw Error("not a fixture file");
  const body=fs.readFileSync(p),type=name.endsWith(".html")?"text/html":name.endsWith(".json")?"application/json":"text/javascript";
  res.writeHead(200,{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store","Content-Length":body.length});res.end(body);
 }catch{res.writeHead(404);res.end();}
}).listen(8081,"127.0.0.1");
