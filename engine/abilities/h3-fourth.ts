export const fourth=[
  {versionKey:"msgs-2161-classic",name:"荀攸",hp:3,skills:[{key:"msgs-2161-classic/sk-2162",title:"奇策"},{key:"msgs-2161-classic/sk-2163",title:"智愚"}]},
  {versionKey:"msgs-2217-classic",name:"李典",hp:3,skills:[{key:"msgs-2217-classic/sk-2220",title:"恂恂"},{key:"msgs-2217-classic/sk-2221",title:"忘隙"}]},
  {versionKey:"msgs-1983-classic",name:"曹洪",hp:4,skills:[{key:"msgs-1983-classic/sk-15408",title:"援护"},{key:"msgs-1983-classic/sk-15409",title:"决助"}]},
  {versionKey:"msgs-2224-classic",name:"乐进",hp:4,skills:[{key:"msgs-2224-classic/sk-2227",title:"骁果"}]},
  {versionKey:"msgs-3300-classic",name:"满宠",hp:3,skills:[{"key":"msgs-3300-classic/sk-3301","title":"峻刑"},{"key":"msgs-3300-classic/sk-3302","title":"御策"}]},
  {versionKey:"msgs-2846-classic",name:"郭淮",hp:4,skills:[{"key":"msgs-2846-classic/sk-2847","title":"精策"}]},
  {versionKey:"msgs-1642-classic",name:"曹真",hp:4,skills:[{"key":"msgs-1642-classic/sk-1664","title":"司敌"}]},
  {versionKey:"msgs-3338-classic",name:"陈群",hp:3,skills:[{"key":"msgs-3338-classic/sk-3339","title":"定品"},{"key":"msgs-3338-classic/sk-3340","title":"法恩"}]},
  {versionKey:"msgs-2731-classic",name:"韩浩史涣",hp:4,skills:[{"key":"msgs-2731-classic/sk-2746","title":"慎断"},{"key":"msgs-2731-classic/sk-2747","title":"勇略"}]},
  {versionKey:"msgs-3170-classic",name:"曹休",hp:4,skills:[{"key":"msgs-3170-classic/sk-3173","title":"千驹"},{"key":"msgs-3170-classic/sk-3174","title":"倾袭"}]},
  {versionKey:"msgs-2325-classic",name:"曹叡",hp:3,skills:[{"key":"msgs-2325-classic/sk-2347","title":"恢拓"},{"key":"msgs-2325-classic/sk-2348","title":"明鉴"},{"key":"msgs-2325-classic/sk-2349","title":"兴衰"}]},
  {versionKey:"msgs-2593-classic",name:"钟繇",hp:3,skills:[{"key":"msgs-2593-classic/sk-2658","title":"活墨"},{"key":"msgs-2593-classic/sk-2659","title":"佐定"}]},
  {versionKey:"msgs-1532-classic",name:"孙资刘放",hp:3,skills:[{"key":"msgs-1532-classic/sk-1549","title":"瑰藻"},{"key":"msgs-1532-classic/sk-1550","title":"讥谀"}]},
] as const;
export const rankedFourth=fourth.filter(h=>h.versionKey==="msgs-2325-classic" || h.versionKey==="msgs-2593-classic")
  .map(h=>({...h,gender:"男",faction:"魏",skills:h.skills.map(s=>s.key)} as const));
export const fourthId=(key:string)=>"contest-pairs-2026-s12-h3-"+key;
