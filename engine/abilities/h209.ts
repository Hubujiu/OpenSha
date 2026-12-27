// Printed skills only. This fixture is never registered in the shared roster.
export const versions=([
  [5366,"曹嵩","男",3,37596,[5369,5370]],
  [3664,"杨阜","男",3,38216,[3667,3668]],
  [12848,"牵招","男",4,31846,[12853,12854]],
  [13224,"郭女王","女",3,37545,[13226,13228]],
  [13511,"胡班","男",4,30878,[13552]],
  [4363,"蒋干","男",3,38100,[4364,4365]],
  [14390,"清河公主","女",3,38259,[14391,14392]],
  [13875,"王经","男",3,36868,[13880,13881]],
  [13374,"蒋济","男",3,38315,[13383,13384]],
] as const).map(([id,name,gender,hp,revision,printed])=>{
  const versionKey="msgs-"+id+"-classic";
  return {versionKey,name,gender,hp,revision,skills:printed.map(sk=>versionKey+"/sk-"+sk)};
});
export function trialGeneral(versionKey:string){
  const row=versions.find(h=>h.versionKey===versionKey);
  if(!row)throw Error("Unknown H2 classic version");
  return {...row,skills:row.skills.slice(),faction:"魏" as const};
}
