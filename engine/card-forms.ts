import type {Action} from "./model.ts";
import type {Seat} from "./cards.ts";
import type {CompiledQuery} from "./skill-dsl/queries.ts";
import {fanConversion} from "./atomic/queries.ts";

// Explanations are derived during enumeration. They never travel in a
// command, authorize a payment, or contain a list of unplayed alternatives.
export type ConversionStep =
  | Readonly<{kind:"skill"; key:string; versionKey:string; query:number; as:string}>
  | Readonly<{kind:"weapon"; key:string; as:string}>;
export type Conversion = Readonly<{
  card:number; as:string; steps:readonly ConversionStep[]; outOfRange:readonly Seat[];
}>;

/** A conversion is always a single card. A spear or a tagged payment may
 * share both the first material and the result with an unrelated skill. */
function single(a:Action): a is Extract<Action,{type:"play"|"respond"}> & {as:string} {
  return (a.type==="play" || a.type==="respond") && a.via===undefined && !a.materials && a.as!==undefined;
}

export function matchesConversion(a:Action, form:Conversion) {
  return single(a) && a.card===form.card && a.as===form.as;
}

/** Exists for one menu enumeration only. Index by material and result,
 * never by target, so different targets share one explanation. */
export class ConversionIndex {
  private rows = new Map<string,{card:number;as:string;steps:ConversionStep[];outOfRange:Seat[]}>();
  add(card:number,as:string,steps:ConversionStep[]) {
    this.rows.set(card+"/"+as,{card,as,steps,outOfRange:[]});
  }
  get(a:Action) {
    return single(a) ? this.rows.get(a.card+"/"+a.as) : undefined;
  }
  legal(actions:readonly Action[]):readonly Conversion[] {
    const visible=new Set<Conversion>();
    for (const a of actions) {
      const row=this.get(a);
      if(row)visible.add(row);
    }
    return [...visible];
  }
}

function skill(row:CompiledQuery):ConversionStep {
  return {kind:"skill", key:row.key, versionKey:row.versionKey, query:row.id, as:row.value};
}

/** Preserve the first distinct face and the original ordering. A printed
 * Slash can use the fan directly even if a red-card skill also matches. */
export function convertedFaces(card:number, face:string, rows:readonly CompiledQuery[],
    weapon:string|undefined, window:Parameters<typeof fanConversion>[3],
    initial:readonly string[], sources?:ConversionIndex) {
  const names=new Set(initial);
  for (const row of rows) {
    if (names.has(row.value)) continue;
    names.add(row.value);
    if (row.value!==face) sources?.add(card,row.value,[skill(row)]);
  }
  if (weapon && fanConversion(weapon,face,names.has("杀"),window) && face!=="火杀" && !names.has("火杀")) {
    names.add("火杀");
    if (sources) {
      const first=face==="杀"?undefined:rows.find(r=>r.value==="杀");
      const fan:ConversionStep={kind:"weapon",key:weapon,as:"火杀"};
      sources.add(card,"火杀",first?[skill(first),fan]:[fan]);
    }
  }
  names.delete(face);
  return [...names];
}
