/** The initial loadout and the append-only awakening history are the
 * authority. Public rule names on custom tables never grant native skills. */
import type { Game,Player } from "../model.ts";

type Bearer = Pick<Player,"general"|"concealed"|"spent"|"silenced"|"benefit"|"resent"|"hp"|"seized"|"withheld"|"breaches"|
  "pressure"|"mountedSilence"|"finalBlow">;
const grants = [
  ["msgs-3120-classic/sk-3122","msgs-3120-classic/sk-3123"],
  ["msgs-3004-classic/sk-3642","msgs-3004-classic/sk-3007"],
  ["msgs-263-classic/sk-265","msgs-263-classic/sk-273"],
  ["拜印","极略"],["志继","观星"],["魂姿","英姿"],["魂姿","英魂"],["若愚","激将"],["凿险","急袭"],["鸿举","清侧"],["破势","怀柔"],
] as const;
const none:readonly string[]=Object.freeze([]);

// During the empowered rescue window, bystanders keep compulsory abilities.
const locked = new Set([
  "msgs-3120-classic/sk-3121","msgs-3120-classic/sk-3122",
  "咆哮","空城","马术","奇才","救援","谦逊","无双","狂斧","耀武","义从","妄尊","八阵","截辎","血裔","完杀","帷幕",
  "肉林","崩坏","红颜","祸首","巨象","志继","魂姿","享乐","若愚","凿险","断肠","兵略","怀橘","父荫","庸肆","掣政",
  "存目","鸿举","谦节","破势","缠怨","武神","武魂","绝境","飞影","龙怒","结营","军略","狂暴","无谋","止啼","忍戒","拜印",
]);
const suppressed=(p:Bearer,name:string)=>!!(p.pressure || p.mountedSilence) && !locked.has(name) &&
  !(name==="英姿" && p.spent?.includes("魂姿"));

export const muted=(p:Bearer)=>!!p.silenced || !!p.resent && p.hp===1;

export function learned(p:Bearer,name:string) {
  if(p.withheld===name || p.concealed || muted(p) || suppressed(p,name))return false;
  if(p.finalBlow && name==="完杀")return true;
  if(p.breaches?.length && name==="无双")return true;
  if(p.benefit==="treasure" && name==="集智")return true;
  if(!p.spent?.length)return false;
  return grants.some(([source,key])=>name===key && p.spent!.includes(source));
}
export function has(p:Bearer,skill:string) {
  if(skill==="msgs-3004-classic/sk-3641" && p.spent?.includes("msgs-3004-classic/sk-3642"))return false;
  if(skill==="缠怨")return !!p.resent;
  if(suppressed(p,skill))return false;
  if(skill==="决堰" && p.spent?.includes("破势"))return false;
  return p.withheld!==skill && !muted(p) && !p.concealed &&
    (p.seized?.skill===skill || !!p.general?.skills.includes(skill) || learned(p,skill));
}

export function publicSkills(p:Bearer):readonly string[] {
  if(p.concealed || !p.general)return none;
  if(muted(p))return p.resent?["缠怨"]:none;
  const base=p.general.portable??p.general.skills;
  if(!p.pressure && !p.mountedSilence && !p.finalBlow && !p.seized && !p.withheld && !p.resent && !p.spent?.length &&
      p.benefit!=="treasure" && !p.breaches?.length)return Object.isFrozen(base)?base:[...base];
  const names=new Set(base);
  if(p.spent?.includes("msgs-3004-classic/sk-3642"))names.delete("msgs-3004-classic/sk-3641");
  if(p.breaches?.length)names.add("无双");
  if(p.finalBlow)names.add("完杀");
  if(p.resent)names.add("缠怨");
  if(p.spent?.includes("破势"))names.delete("决堰");
  if(p.benefit==="treasure")names.add("集智");
  for(const [source,key] of grants)if(p.spent?.includes(source))names.add(key);
  if(p.seized)names.add(p.seized.skill);
  if(p.withheld)names.delete(p.withheld);
  return [...names].filter(name=>!suppressed(p,name));
}

/** Suppression follows the seat for the turn, even after replacing armor. */
export function suppressedArmor(g:Game,p:Player) {
  return g.players[g.turn.seat].breaches?.includes(p.seat)??false;
}

export function dropRage(p:Player) {
  delete p.breaches;
  delete p.rage;
}
