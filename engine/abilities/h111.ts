import type {Game} from "../model.ts";
export const versions=([
  [2602,"董允","男",3,35829],
  [4116,"赵襄","女",4,35619],
  [4073,"杨仪","男",3,27293],
  [4067,"吕凯","男",3,41563],
  [3068,"鲍三娘","女",3,37603],
  [2590,"刘封","男",4,41480]
] as const).map(([id,name,gender,hp,revision])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 11 version");
  return {...row,faction:"蜀" as const,skills:[]};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && !h.skills.length && !h.portable?.length;
}
