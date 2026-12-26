// Both the CI planner and the art checker use this list. Only the fifth
// draft's two proof images have a fixed owner. New heroes use the registry.
export const records=".agents/skills/opensha-art/references/characters.json";
export const ref="style-review/masters/paper-xiahou.png";
export const control="style-review/masters/xiahou.png";
export const proofs=["style-review/assets/paper/portrait.webp","style-review/assets/paper/xiahou-art.webp"];
export const masterDir="style-review/masters/portraits";
export const renderDir="art/heroes";

export function isPortrait(p){
  return p===ref || p===control || proofs.includes(p) ||
    p.startsWith(masterDir+"/") || p.startsWith(renderDir+"/");
}
