import type {Intercept,InterceptAt} from "./intercepts.ts";
import {interceptPrograms} from "./installed.ts";

const at=new Map(interceptPrograms.map(a=>[a.timing+"/"+a.versionKey,a]));
const ids=new Map(interceptPrograms.map(a=>[a.id,a]));
export function interceptAt<T extends Intercept["timing"]>(timing:T,key?:string){
  return key?at.get(timing+"/"+key) as InterceptAt<T>|undefined:undefined;
}
export function interceptById(id:number){
  const a=ids.get(id);
  if(!a)throw Error("Uninstalled intercept");
  return a;
}

export function credit(amount:number|"lostHp",hp:number,cap:number){
  return amount==="lostHp"?Math.max(0,cap-hp):amount;
}
export function discounted(d:number,version:string,enabled:boolean,hp:number,cap:number){
  const a=interceptAt("distance",version);
  return a&&(a.locked||enabled)?Math.max(1,d-credit(a.body[0][1],hp,cap)):d;
}
export function gateAllows(kinds:readonly string[],kind:string,colour:boolean,colours:readonly boolean[]){
  return !kinds.includes(kind)||!colours.length||!colours.every(c=>c===colour);
}
