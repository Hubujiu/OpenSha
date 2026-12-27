// Printed skills only. This fixture is never registered in the shared roster.
export const versions=([
  [1659,"界法正","男",3,22192,[4723,4725]],
  [2759,"界廖化","男",4,39005,[4775,4777]],
  [1556,"界马岱","男",4,35820,[4778,4780]],
] as const).map(([id,name,gender,hp,revision,printed])=>{
  const versionKey="msgs-"+id+"-classic";
  return {versionKey,name,gender,hp,revision,skills:printed.map(sk=>versionKey+"/sk-"+sk)};
});
export function trialGeneral(versionKey:string){
  const row=versions.find(h=>h.versionKey===versionKey);
  if(!row)throw Error("Unknown H2 classic version");
  return {...row,skills:row.skills.slice(),faction:"蜀" as const};
}
