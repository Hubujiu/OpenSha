import type {Game} from "../model.ts";
export const versions=([
  [13406,"吴班","男",4,41760],[13385,"来敏","男",3,32844],[13582,"霍峻","男",4,37579],
  [3799,"关银屏","女",3,41684],[1270,"SP徐庶","男",4,41717],[2762,"糜竺","男",3,26947],
  [3208,"孙乾","男",3,41608],[3728,"张星彩","女",3,41653],[3986,"马忠","男",4,8133]
] as const).map(([id,name,gender,hp,revision])=>({versionKey:"msgs-"+id+"-classic",name,gender,hp,revision}));

export function trialGeneral(versionKey:string){
  const row=versions.find(r=>r.versionKey===versionKey);
  if(!row)throw Error("Unknown H1 09 version");
  return {...row,faction:"蜀" as const,skills:[]};
}
export function exactSeat(g:Game,owner:number,key:string){
  const h=g.players[owner]?.general;
  const row=versions.find(r=>r.versionKey===key);
  return !!row && !!h && "versionKey" in h && h.versionKey===key &&
    "revision" in h && h.revision===row.revision && h.name===row.name &&
    h.hp===row.hp && h.faction==="蜀" && h.gender===row.gender && !h.skills.length && !h.portable?.length;
}
