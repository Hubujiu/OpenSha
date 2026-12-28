// Exact schema-only compatibility: remove ONLY the new unused delegation witness arrays
// and the explicit payer equal to the old source; any semantic delegation in the historical
// policies fails closed rather than pretending that their old byte hashes are unchanged.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
const expected=new Set([
  "c766bf9016e753501dce7fc664dd1f31b4e82086615e27113c62f8a6ff2d57fe",
  "b6be6742b025537ef7b6dc8f3d9493003d7e743a1eee55cddc32a0758dae6904",
  "bb365e123e5da79b45d4bffe24b9e3af6b26117ad2252aeb137e14c777b846d8",
  "d70ea3e1cc078eda007fe3170c54f369b137989017c55b47e88aa6912e2bec93",
  "57f8f72df139b8aaa9cd3bc06912937270616de6d76bdb2c21fd0e8b0ad402fe",
  "3c935cadfead291d1527918158146d38d74333bdbe5b188b2092fb1b5a58fbaf",
  "67901acfb6d0f59535909dbdc5a1d41e1f7d051d6a1262620898aabfd9ea8d18",
  "14de7b13e4d0613dee1cb949dc2b3b159f762bac939bf74862f0e173170d0a9d",
  "f131f9a9d7d329bd2a1453adacb3ebefb924510821feb2e20f7620eb79dd4d62",
  "b12a5f1551f333de32922b6980983840ae0c29b2284873fee001e71ca90e2d46",
  "b2b95315af485df528e5a31067235cbecd9b6b960dc347c0ff394f5f455a6e56",
  "b9b68c77a8110b5a7ed324c0ec9e06a3eb698a85cc767f904378f890149250dd",
  "cc576ac1bdf960187d2afaeb343f28a180a229b32fc878fc11f6dd4f0a992050",
  "4fbf7b2c8f607b847b3cf67e202864614f962a3a92473f4f9cacf9d94a129816",
  "ad880bb9b42668fc8f55a7d3ea24a6cebec755877368f086642a6cc5e30435d0",
  "a697b5f6bdd530b1d682e797924d3306366ac27ffb1ebb718ea495c25bed1e94",
  "af3cdecab98dcbba8e5afc212738232a1723598dc97adbf662d77ef113a11113",
  "1fc809f3d910796d6cf3542725637c71a62ff672c4e07044d1cfb3aaeaa71823",
  "8498a0279191d88402e3e9a5bd51493dbc73522af27eec7cf15b6f34fae42e57",
  "c63fe6e1407cda37c92950250b4d767800c17890b2fe4de7a6ca899b7182614c",
  "b1ba514d2bb0cb5432090dc07b6c23d872bb34c4085944b8ad94428c56be6043",
  "ee1f5265576b0588adcc8d134c19381456ddc6c832577584617f7cf273f4b2b3",
  "2e2626315321bdea918b2ff3695c626188eb585f37980f795582ae93356ed232",
  "5d6b8bbcd35a758d4e174163ad2de65f3b29a19054598d540cf5bb4542293afd",
  "638841153676ba972b50b986820d0f57aa4a46e9e9c22eee8ac4da27508c7659",
  "eb705301bcfea1c3cb803ed79c77d0369354cd747e8d81c6971c64443f52c2c5",
  "0fd304857fc0b3af74bdeffcac2230d8489ea4a1050b29b5959c77392e144b5e",
  "066ba1fb4a19ed583fe19676797431d4df340710f15a1e36b4f99cfff0b6a39f",
  "6bd3507e5735051e53511e98708f724dd205dfb2dc86cdb7effbdadfed58b004",
  "ba1c4c4588a03496e91801d7b90272a4362b953a771496fec764c68e8e11bf11",
  "f620a7a0e037b005bf5abad4959cac02a54daf0cf7eba8518bb071f064ea81ef",
  "fbb3c5437b990200746bb28e694e747f77218228c02f922e585fd7db30124065",
  "d8a4ea38c364a37d6f396a07e62c54fc047514782e9da8c23c868e7e8a20d1b0",
  "1fce7e7f869adcfb1104e47efa8c681ecc882b1e644379078a98e9e10c19dc6d",
  "ff5b21fd3b30a43caa0caa5de56826a92594a804b2e63005c066f507165564c9",
  "cb9c4d7c54911f40bbdff15ccf6e555eea5839675f9bbd6cffc7ceecaeeb3e97",
  "8f77662f6ec019f372628be49eab890889841edbd75528d09e01fb2244bc57d6",
  "57e68e5d52098a551bfc3fd516a371ef276063599c9129e4a08da1b2d196350a",
  "2e67dc8b4235aed5173b9ded2ab442b4ed21ffa418dbd3bed98e960a7754505f",
  "d9e8afe045d9efac4791ddf4626727ea9bff7e1c54a084a9c82db22012b7882e",
  "6e9819aa964842ee99f24bb2315d241f1047de47bc91a6f56c8bc5a6044a67e4",
  "323d6250bf0d728a689004bd43bc7f4619999f0373887b2295b98b7d63a24396",
  "ef12deb7dbdfd35c1f558f4b12ea48e3671180b78bc6f8a577e5c0c32a2eb380",
  "0223ed6ead37cc57dcef414ff6767276faf2c4df75a51adb8bcb955eeb3a6797",
  "d6cba67f5d267acd3cd556af87a9ddb95d929f52ff0530b2b7bdf07480af5c9d",
  "343bf728929a9671fc6f84d136c174572864e35425373d6a84f98f301aa2b150",
  "5aef789c6a30d3be1e75edd13c8b83ab01c9ae827e51bbf1344b0e1f1b9af5d7",
  "957079d528e3c6f17c5b832553c790259f917ffc7fab5c8f5afc13691b70a4c0",
  "5caa9cb16e4e413db36f247501b9798e826b9e48ffe5d0c476294dd9e59fcec3"
]);
const digest=b=>createHash("sha256").update(b).digest("hex");
const seen=new Set(),raw=new Set();
let frames=0,payers=0;
for(const path of process.argv.slice(2)){
 const bytes=readFileSync(path,"utf8"),t=JSON.parse(bytes);
 raw.add(digest(bytes));
 const fs=[t.initial,...t.moves.map(x=>x.next)];
 for(const frame of fs){
  const p=frame.pilot;frames++;
  for(const k of ["lordMenu","lordAsk","lordEvents"]){assert.deepEqual(p[k],[],path+" legacy nondefault "+k);delete p[k];}
  for(const k of ["zhongSources","zhongQueued","zhongConsumed","zhongChecked","zhongOffer","zhongJournal"])for(const row of p[k]){
   assert.equal(row.payer,row.source,path+" legacy distinct payer");assert.notEqual(row.form,"lord",path+" legacy delegated form");payers++;delete row.payer;
  }
 }
 const old=digest(JSON.stringify(t)+"\n");assert.ok(expected.has(old),path+" unexpected historic normalized raw "+old);seen.add(old);
 console.log("LORD_LEGACY_NORMALIZED "+JSON.stringify({path,raw:digest(bytes),normalized:old,moves:t.moves.length}));
}
assert.equal(raw.size,49);assert.deepEqual([...seen].sort(),[...expected].sort());
console.log("LORD_LEGACY_EXACT "+JSON.stringify({unique:seen.size,rawUnique:raw.size,frames,payers,removed:0,added:0}));
