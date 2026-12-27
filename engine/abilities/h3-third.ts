export const third=[
  {versionKey:"msgs-3990-classic",name:"李通",hp:4,skills:[{"key": "msgs-3990-classic/sk-3991", "title": "推锋"}]},
  {versionKey:"msgs-3998-classic",name:"程昱",hp:3,skills:[{"key": "msgs-3998-classic/sk-3999", "title": "设伏"}, {"key": "msgs-3998-classic/sk-4000", "title": "贲育"}]},
  {versionKey:"msgs-3956-classic",name:"戏志才",hp:3,skills:[{"key": "msgs-3956-classic/sk-3962", "title": "天妒"}, {"key": "msgs-3956-classic/sk-3963", "title": "先辅"}, {"key": "msgs-3956-classic/sk-3964", "title": "筹策"}]},
  {versionKey:"msgs-4084-classic",name:"杨修",hp:3,skills:[{"key": "msgs-4084-classic/sk-4085", "title": "啖酪"}, {"key": "msgs-4084-classic/sk-4086", "title": "鸡肋"}]},
  {versionKey:"msgs-3776-classic",name:"杜畿",hp:3,skills:[{"key": "msgs-3776-classic/sk-3777", "title": "安东"}, {"key": "msgs-3776-classic/sk-3778", "title": "应势"}]},
  {versionKey:"msgs-263-classic",name:"钟会",hp:4,skills:[{"key": "msgs-263-classic/sk-264", "title": "权计"}, {"key": "msgs-263-classic/sk-265", "title": "自立"}]},
] as const;
export const cheng={...third[1],gender:"男",faction:"魏",skills:third[1].skills.map(s=>s.key)} as const;
export const expel="msgs-263-classic/sk-273";
