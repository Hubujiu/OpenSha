// Exact classic prints for the isolated identity verifier only. Derived
// skills are granted by their own rules, never in the starting loadout.
export const versions=([
  [1189,"SP关羽","男",4,41418,[1237,1239]],
  [3439,"曹昂","男",4,38931,[3440]],
  [3432,"诸葛诞","男",4,6526,[3433,3434]],
  [1637,"王朗","男",3,37640,[1635,1636]],
  [2828,"毛玠","男",3,38309,[2829]],
  [4408,"阮慧","女",3,35841,[4409,4410]],
  [3024,"刘晔","男",3,41482,[3027,3028]],
  [328,"王元姬","女",3,34642,[332,335]],
  [344,"羊徽瑜","女",3,37605,[345,348]],
] as const).map(([id,name,gender,hp,revision,printed])=>{
  const versionKey="msgs-"+id+"-classic";
  return {versionKey,name,gender,hp,revision,skills:printed.map(sk=>versionKey+"/sk-"+sk)};
});
export function trialGeneral(versionKey:string){
  const row=versions.find(h=>h.versionKey===versionKey);
  if(!row)throw Error("Unknown H2 classic version");
  return {...row,skills:row.skills.slice(),faction:"魏" as const};
}
