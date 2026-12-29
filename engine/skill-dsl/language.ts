import type { Guard, Operation, Rule, Window, Who } from "../ruleset/language.ts";

export type Predicate = Guard | {all:{items:readonly Predicate[]}} |
  {any:{items:readonly Predicate[]}} | {not:{test:Predicate}};

export type Measure = "amount" | {hand:{who:Who}} | {hp:{who:Who}};
export type SourceProgram = "skip" | {act:{effect:Operation}} |
  {seq:{first:SourceProgram;rest:SourceProgram}} |
  {branch:{test:Predicate;yes:SourceProgram;no:SourceProgram}} |
  {choose:{cases:readonly {test:Predicate;body:SourceProgram}[];otherwise:SourceProgram}} |
  {firstSeat:{seats:readonly number[];test:Predicate;body:SourceProgram;otherwise:SourceProgram}} |
  {ask:{yes:SourceProgram;no:SourceProgram}} |
  {invoke:{body:SourceProgram}} |
  {scale:{from:Measure;cap:number;offset:number;op:"draw"|"heal"|"loseHp"|"loseMaxHp";who:Who}} |
  {batch:{items:readonly SourceProgram[]}} |
  {repeat:{count:number;body:SourceProgram}} |
  {forSeats:{seats:readonly number[];body:SourceProgram}};

export type SourceRule = Omit<Rule,"body"> & {body:SourceProgram};
export type CardTemplate = {forCards:{
  cases:readonly {id:number;name:string}[];
  rule:Omit<SourceRule,"id">;
}};
export type SourceReference = {url:string;revision:number|null};
export type Milestone = {id:number;point:Window;when:Predicate};
export type Mission = {
  order:"any"|"sequence";
  precedence:"success"|"failure";
  steps:readonly Milestone[];
  success:Milestone&{body:SourceProgram};
  failure:Milestone&{body:SourceProgram};
};
export type SkillDefinition = {
  key:string;
  title:string;
  source:SourceReference;
  rules:readonly (SourceRule|CardTemplate)[];
  mission?:Mission;
};
export type HeroDefinition = {
  versionKey:string;
  runtimeName:string;
  skills:readonly SkillDefinition[];
};
export type SkillLibrary = {version:2;heroes:readonly HeroDefinition[]};

export const compilerLimits = Object.freeze({
  sourceBytes:2_000_000, sourceNodes:16_384, libraryVisits:65_536, depth:32, repeat:16,
  seats:10, milestones:16, scale:16, predicateItems:32, cardCases:32,
  loweredNodes:256, loweredDepth:48, rules:1024, heroes:1024,
});
