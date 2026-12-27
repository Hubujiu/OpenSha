export const fifth=[
  {versionKey:"msgs-2889-classic",name:"郭皇后",hp:3,skills:[{"key":"msgs-2889-classic/sk-2918","title":"矫诏"},{"key":"msgs-2889-classic/sk-2919","title":"殚心"}]},
  {versionKey:"msgs-2494-classic",name:"嵇康",hp:3,skills:[{"key":"msgs-2494-classic/sk-2507","title":"清弦"},{"key":"msgs-2494-classic/sk-2508","title":"绝响"}]},
  {versionKey:"msgs-2752-classic",name:"辛宪英",hp:3,skills:[{"key":"msgs-2752-classic/sk-2761","title":"忠鉴"},{"key":"msgs-2752-classic/sk-2765","title":"才识"}]},
  {versionKey:"msgs-14304-classic",name:"势董昭",hp:3,skills:[{"key":"msgs-14304-classic/sk-14287","title":"妙略"},{"key":"msgs-14304-classic/sk-14290","title":"迎驾"}]},
  {versionKey:"msgs-14393-classic",name:"势娄圭",hp:3,skills:[{"key":"msgs-14393-classic/sk-14394","title":"灌沙"},{"key":"msgs-14393-classic/sk-14395","title":"急御"}]},
  {versionKey:"msgs-16130-classic",name:"势邓艾",hp:4,skills:[{"key":"msgs-16130-classic/sk-16132","title":"屯田"},{"key":"msgs-16130-classic/sk-16134","title":"凿险"},{"key":"msgs-16130-classic/sk-16133","title":"急袭"}]},
] as const;
export const rankedFifth=fifth.filter(h=>h.versionKey==="msgs-16130-classic")
  .map(h=>({...h,gender:"男",faction:"魏",skills:h.skills.map(s=>s.key)} as const));
