// The archived five-seat rules pay only the complete compulsory batch.
// Optional payment batches have their own provenance and trigger timing.
export const skillRefunds=[{
  id:2700001,versionKey:"msgs-13676-classic",key:"msgs-13676-classic/sk-13704",
  title:"清俭",refundRule:"afterDiscard",scope:"any",
  batch:["compulsory","hand",1],limit:["round","recipient",1,"accept"],
  offer:["返还","返还并摸牌","不发动","base"],
  settle:[["return","recipient","sameCard"],["draw","owner",1]]
}] as const;
