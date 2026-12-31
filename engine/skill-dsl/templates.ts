import {integer,invalid,list,object,plainData,text} from "./data.ts";
import {compilerLimits as limits} from "./language.ts";

// Each case owns a stable rule id. Keep input order for the skill binding
// and leave owner, guard and body validation to the normal rule compiler.
export function expandTemplates(rows:readonly unknown[]):unknown[] {
  list(rows,limits.rules);
  const result:unknown[]=[],ids=new Set<number>();
  const add=(id:number,rule:unknown)=>{
    if (ids.has(id)) invalid("duplicate rule id");
    if (result.length>=limits.rules) invalid("rule budget");
    ids.add(id);
    result.push(rule);
  };
  // The body has its own data and depth budget rooted at the program.
  // Inspect only the rows and arrays needed here, without invoking accessors.
  for (let i=0;i<rows.length;i++) {
    const item=object(Object.getOwnPropertyDescriptor(rows,String(i))?.value);
    if (!Object.hasOwn(item,"forCards")) {
      add(integer(item.id,1,2147483647),item);
      continue;
    }
    const template=object(object(item,"forCards").forCards,"cases rule");
    const scoped=Object.hasOwn(object(template.rule),"markScope");
    const rule=object(template.rule,scoped?"bindTo body markScope order point replace requireAll":
      "bindTo body order point replace requireAll");
    const guards=list(rule.requireAll,limits.predicateItems-1);
    const cases=list(template.cases,limits.cardCases),names=new Set<string>();
    plainData(guards);
    plainData(cases);
    if (!cases.length) invalid("empty card template");
    for (const entry of cases) {
      const c=object(entry,"id name"),name=text(c.name,80);
      if (names.has(name)) invalid("duplicate card case");
      names.add(name);
      const id=integer(c.id,1,2147483647);
      add(id,{id,...rule,requireAll:[...guards,{isCard:{name}}]});
    }
  }
  return result;
}
