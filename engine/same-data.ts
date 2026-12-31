export function sameData(a:unknown,b:unknown):boolean {
  if(a===b)return true;
  if(!a || !b || typeof a!=="object" || typeof b!=="object")return false;
  if(Array.isArray(a))return Array.isArray(b) && a.length===b.length && a.every((v,i)=>sameData(v,b[i]));
  if(Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length && keys.every(k=>Object.hasOwn(b,k) &&
    sameData((a as Record<string,unknown>)[k],(b as Record<string,unknown>)[k]));
}
