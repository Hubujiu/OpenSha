// The style reference is separate from the historical card layout proofs.
export const records=".agents/skills/opensha-art/references/characters.json";
export const ref=".agents/skills/opensha-art/references/studio-sun.png";
export const layout="style-review/masters/paper-xiahou.png";
export const control="style-review/masters/xiahou.png";
export const proofs=["style-review/assets/paper/portrait.webp","style-review/assets/paper/xiahou-art.webp"];
export const masterDir="style-review/masters/portraits";
export const renderDir="art/heroes";

export function isPortrait(p){
  return p===ref || p===layout || p===control || proofs.includes(p) ||
    p.startsWith(masterDir+"/") || p.startsWith(renderDir+"/") ||
    p.startsWith("docs/art-studio/portraits/");
}
