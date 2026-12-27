import type {Game} from "../model.ts";
export const versions=([
  [3004,"SP孙尚香","女",3,41422],[3931,"傅肜","男",4,41681],[3899,"周群","男",3,41762],
  [2797,"邓芝","男",3,37907],[3486,"傅佥","男",4,41682],[3562,"谯周","男",3,35626],
  [2213,"胡金定","女",2,35799],[2481,"诸葛果","女",3,39112],[2468,"赵统赵广","男",4,24282]
] as const).map(([id,name,gender,hp,revision])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 08 version");
  return {...row,faction:"蜀" as const,skills:[]};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && !h.skills.length && !h.portable?.length;
}
