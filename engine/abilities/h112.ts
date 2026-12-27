import type {Game} from "../model.ts";
export const versions=([
  [2977,"李严","男",3,40916],
  [3403,"黄皓","男",3,40926],
  [3412,"吴苋","女",3,41577]
] as const).map(([id,name,gender,hp,revision])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 12 version");
  return {...row,faction:"蜀" as const,skills:[]};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && !h.skills.length && !h.portable?.length;
}
