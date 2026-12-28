// Isolated training reference. Production identity uses compiled progression programs.
import {skillKey} from "../engine/abilities/skill-bundles.ts";
import type {Game} from "../engine/model.ts";
export const versions=([
  [3004,"SP孙尚香","女",3,41422,["sk-3641", "sk-3642"]],[3931,"傅肜","男",4,41681,["sk-3935", "sk-3939"]],[3899,"周群","男",3,41762,["sk-3902"]],
  [2797,"邓芝","男",3,37907,["sk-2833", "sk-2834"]],[3486,"傅佥","男",4,41682,["sk-3487", "sk-3488"]],[3562,"谯周","男",3,35626,["sk-3563", "sk-3564"]],
  [2213,"胡金定","女",2,35799,["sk-2240", "sk-2241", "sk-2242"]],[2481,"诸葛果","女",3,39112,["sk-2482", "sk-2483"]],[2468,"赵统赵广","男",4,24282,["sk-2469", "sk-2470"]]
] as const).map(([id,name,gender,hp,revision,printed])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision,printed}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 08 version");
  const {printed,...profile}=row;
  return {...profile,faction:"蜀" as const,skills:printed.map(id=>skillKey(versionKey,id))};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && h.skills.length===row.printed.length &&
    row.printed.every((id,i)=>h.skills[i]===skillKey(key,id)) && !h.portable?.length;
}
