import {guoH4a,jingceSkill} from "./h4a-guo-binding.ts";
import {caoH4a,sidiSkill} from "./h4a-cao-binding.ts";
// Compatibility collection for existing replay drivers; registrations bind each version explicitly.
export const fourthA=[{...guoH4a,skills:[jingceSkill]},{...caoH4a,skills:[sidiSkill]}] as const;
export const fourthASkills=[jingceSkill,sidiSkill];
