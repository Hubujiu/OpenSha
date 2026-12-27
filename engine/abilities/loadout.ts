/** The initial loadout and the append-only awakening history are the
 * authority. Public rule names on custom tables never grant native skills. */
import type { Player } from "../model.ts";

type Bearer = Pick<Player,"general"|"concealed"|"spent"|"silenced"|"benefit">;
const grants = [
  ["志继","观星"],["魂姿","英姿"],["魂姿","英魂"],["若愚","激将"],["凿险","急袭"],["鸿举","清侧"],["破势","怀柔"],
] as const;
const none:readonly string[]=Object.freeze([]);

export function learned(p:Bearer,name:string) {
  if(p.concealed || p.silenced)return false;
  if(p.benefit==="treasure" && name==="集智")return true;
  if(!p.spent?.length)return false;
  return grants.some(([source,key])=>name===key && p.spent!.includes(source));
}
export function has(p:Bearer,skill:string) {
  if(skill==="决堰" && p.spent?.includes("破势"))return false;
  return !p.silenced && !p.concealed && (!!p.general?.skills.includes(skill) || learned(p,skill));
}

export function publicSkills(p:Bearer):readonly string[] {
  if(p.concealed || p.silenced || !p.general)return none;
  const base=p.general.portable??p.general.skills;
  if(!p.spent?.length && p.benefit!=="treasure")return Object.isFrozen(base)?base:[...base];
  const names=new Set(base);
  if(p.spent?.includes("破势"))names.delete("决堰");
  if(p.benefit==="treasure")names.add("集智");
  for(const [source,key] of grants)if(p.spent?.includes(source))names.add(key);
  return [...names];
}
