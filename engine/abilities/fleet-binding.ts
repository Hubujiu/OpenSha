import { skillKey } from "./skill-bundles.ts";

export const wangJun={versionKey:"msgs-4743-classic",skillIds:["sk-4744","sk-4745"]} as const;
export const fleetSkills=wangJun.skillIds.map((id,index)=>({
  id,key:skillKey(wangJun.versionKey,id),title:index===0?"筑舰":"断索",min:index===0?2:1,
}));
