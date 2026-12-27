import type {Game} from "../model.ts";
export const versions=([
  [1641,"法正","男",3,21042],
  [3256,"关兴张苞","男",4,41462],
  [2741,"廖化","男",4,41642],
  [1541,"马岱","男",4,35819],
  [3307,"关平","男",4,41463],
  [1493,"简雍","男",3,36569],
  [3345,"吴懿","男",4,41572],
  [2938,"周仓","男",4,41579],
  [3369,"张嶷","男",4,41648]
] as const).map(([id,name,gender,hp,revision])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 10 version");
  return {...row,faction:"蜀" as const,skills:[]};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && !h.skills.length && !h.portable?.length;
}
