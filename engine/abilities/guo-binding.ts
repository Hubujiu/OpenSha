import {skillKey} from "./skill-bundles.ts";
export const guo="msgs-17464-classic";
export const guoSkills=[{id:"sk-17496",title:"裨阙"},{id:"sk-17498",title:"忠纯"}]
  .map(s=>({...s,key:skillKey(guo,s.id)}));
export const bique=guoSkills[0].key;
