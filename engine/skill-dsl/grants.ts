import type {HeroAdmission} from "../../content/hero-catalog.ts";
import type {FieldProgram} from "./fields.ts";
import type {ProgressProgram} from "./progress.ts";
import {freezeData,invalid} from "./data.ts";

export type Grant=Readonly<{
  version:string;program:number;receipt:"threshold"|"growth";
  source:string;grant:string;revoke:string;
}>;

// Link the output of the two validated compilers to the same printed
// profiles as the roster compiler. No generated table is an input here.
export function linkGrants(heroes:readonly HeroAdmission[],fields:readonly FieldProgram[],
    progress:readonly ProgressProgram[]):readonly Grant[]{
  const rows:Grant[]=[],programs=new Set<number>(),sources=new Set<string>(),granted=new Set<string>();
  function register(r:Grant){
    const owner=heroes.filter(h=>h.general.skills.includes(r.source));
    if(owner.length!==1||owner[0].versionKey!==r.version||owner[0].general.versionKey!==r.version||
       !r.source.startsWith(r.version+"/sk-")||!r.grant.startsWith(r.version+"/sk-")||
       heroes.some(h=>h.general.skills.includes(r.grant))||
       r.revoke&&(!owner[0].general.skills.includes(r.revoke)||r.revoke===r.source))
      invalid("unbound grant "+r.source);
    if(programs.has(r.program)||sources.has(r.source)||granted.has(r.grant))invalid("duplicate grant "+r.source);
    programs.add(r.program);sources.add(r.source);granted.add(r.grant);rows.push(r);
  }
  for(const a of fields)if(a.form==="threshold"){
    if(!fields.some(b=>b.versionKey===a.versionKey&&b.form==="collect"))invalid("missing grant pile");
    register({program:a.id,version:a.versionKey,source:a.key,grant:a.grant.key,revoke:"",receipt:"threshold"});
  }
  for(const a of progress)if("grant" in a){
    if(a.require[2]!==a.revoke||!progress.some(b=>b.versionKey===a.versionKey&&b.key===a.revoke&&b.watch==="healed"))
      invalid("missing grant source");
    register({program:a.id,version:a.versionKey,source:a.key,grant:a.grant.key,revoke:a.revoke,receipt:"growth"});
  }
  return freezeData(rows);
}
