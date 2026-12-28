import type { Guard, Operation, Rule } from "../ruleset/language.ts";

export type Predicate = Guard | {all:{items:readonly Predicate[]}} |
  {any:{items:readonly Predicate[]}} | {not:{test:Predicate}};

export type SourceProgram = "skip" | {act:{effect:Operation}} |
  {seq:{first:SourceProgram;rest:SourceProgram}} |
  {branch:{test:Predicate;yes:SourceProgram;no:SourceProgram}} |
  {ask:{yes:SourceProgram;no:SourceProgram}} |
  {batch:{items:readonly SourceProgram[]}} |
  {repeat:{count:number;body:SourceProgram}} |
  {forSeats:{seats:readonly number[];body:SourceProgram}};

export type SourceRule = Omit<Rule,"body"> & {body:SourceProgram};
export type SourceReference = {url:string;revision:number|null};
export type SkillDefinition = {
  key:string;
  title:string;
  source:SourceReference;
  rules:readonly SourceRule[];
};
export type HeroDefinition = {
  versionKey:string;
  runtimeName:string;
  skills:readonly SkillDefinition[];
};
export type SkillLibrary = {version:2;heroes:readonly HeroDefinition[]};

export const compilerLimits = Object.freeze({
  sourceBytes:2_000_000, sourceNodes:16_384, depth:32, repeat:16,
  seats:10, predicateItems:32, loweredNodes:256, rules:1024, heroes:1024,
});
