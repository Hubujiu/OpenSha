export type Fields = Record<string,unknown>;

export function invalid(where:string):never {throw new Error("Invalid skill DSL: "+where);}

export function object(value:unknown,keys?:string):Fields {
  if (!value || typeof value!=="object" || Array.isArray(value) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(value))) invalid("object");
  const descriptors=Object.getOwnPropertyDescriptors(value);
  if (Reflect.ownKeys(value).some(key=>typeof key!=="string") ||
      Object.values(descriptors).some(d=>!("value" in d) || !d.enumerable)) invalid("data properties");
  if (keys!==undefined && Object.keys(value).sort().join(" ")!==keys) invalid("fields "+keys);
  return value as Fields;
}

export function variant(value:unknown):[string,unknown] {
  const fields=object(value),keys=Object.keys(fields);
  if (keys.length!==1) invalid("variant");
  return [keys[0],fields[keys[0]]];
}

export function integer(value:unknown,lo:number,hi:number):number {
  if (typeof value!=="number" || !Number.isSafeInteger(value) || value<lo || value>hi) invalid("integer");
  return value;
}

export function text(value:unknown,max=160):string {
  if (typeof value!=="string" || !value.length || [...value].length>max) invalid("text");
  return value;
}

export function list(value:unknown,max:number):unknown[] {
  if (!Array.isArray(value) || value.length>max) invalid("list");
  return value;
}

export function plainData(value:unknown,maxNodes=16_384):void {
  const seen=new Set<object>();
  let nodes=0;
  const visit=(v:unknown,depth:number)=>{
    if (++nodes>maxNodes || depth>96) invalid("data budget");
    if (v===null || typeof v==="string" || typeof v==="boolean" ||
        typeof v==="number" && Number.isFinite(v)) return;
    if (typeof v!=="object" || !v) invalid("plain JSON data");
    if (seen.has(v)) invalid("cyclic data");
    seen.add(v);
    if (Array.isArray(v)) {
      if (Object.getPrototypeOf(v)!==Array.prototype ||
          v.length>maxNodes || Object.keys(v).length!==v.length ||
          Reflect.ownKeys(v).length!==v.length+1) invalid("dense array");
      for (let i=0;i<v.length;i++) {
        const d=Object.getOwnPropertyDescriptor(v,String(i));
        if (!d || !("value" in d) || !d.enumerable) invalid("array data properties");
        visit(d.value,depth+1);
      }
    } else for (const v2 of Object.values(object(v))) visit(v2,depth+1);
    seen.delete(v);
  };
  visit(value,0);
}

export function freezeData<T>(value:T):T {
  if (value && typeof value==="object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeData(child);
    Object.freeze(value);
  }
  return value;
}
