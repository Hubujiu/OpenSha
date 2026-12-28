import {skillKey} from "./skill-bundles.ts";
export const zhangNi="msgs-13237-classic";
export const rongSkills=[{id:"sk-13244",title:"怃戎"},{id:"sk-13241",title:"矢志"}]
  .map(s=>({...s,key:skillKey(zhangNi,s.id)}));
export const rongKey=rongSkills[0].key;
