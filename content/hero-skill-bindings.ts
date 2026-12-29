import { heroCatalog } from "./hero-catalog.ts";
import type { General } from "../engine/cards.ts";

export type SkillBinding = Readonly<{
  key:string;
  source:Readonly<{url:string;revision:number|null;scope:"general-page"}>;
  implementation:"dsl"|"hybrid"|"native";
  dslSourceSchema:1|2|3|null;
  dslRuleIds:readonly number[];
  dslRuleSchemas:readonly (1|2|3)[];
  nativeModules:readonly string[];
  nativeModuleCoverage:"not-required"|"partial"|"unresolved";
  requirements:readonly string[];
}>;
export type HeroSkillBinding = Readonly<{
  versionKey:string;
  general:General;
  skills:readonly SkillBinding[];
  executableDslComplete:boolean;
}>;

const declarative = new Map<string,{schema:1|2|3;rules:readonly number[];formats?:readonly (1|2|3)[]}>([
  ["msgs-3670-classic/sk-3674",{schema:3,rules:[1500001]}],
  ["msgs-3670-classic/sk-3676",{schema:3,rules:[1500002]}],
  ["msgs-12409-classic/sk-12410",{schema:3,rules:[1500003]}],
  ["msgs-3004-classic/sk-3641",{schema:3,rules:[1400001]}],
  ["msgs-3004-classic/sk-3642",{schema:3,rules:[1400002]}],
  ["msgs-2468-classic/sk-2469",{schema:3,rules:[1400003]}],
  ["msgs-2468-classic/sk-2470",{schema:3,rules:[1400004]}],
  ["msgs-3998-classic/sk-3999",{schema:3,rules:[1300001]}],
  ["msgs-3998-classic/sk-4000",{schema:3,rules:[1300002]}],
  ["msgs-3776-classic/sk-3777",{schema:3,rules:[1300003]}],
  ["msgs-3776-classic/sk-3778",{schema:3,rules:[1300004]}],
  ["msgs-3101-classic/sk-3102",{schema:3,rules:[1300005]}],
  ["msgs-3101-classic/sk-3103",{schema:3,rules:[1300006]}],
  ["msgs-3956-classic/sk-3962",{schema:3,rules:[300019]}],
  ["msgs-2828-classic/sk-2829",{schema:3,rules:[1200001]}],
  ["msgs-3956-classic/sk-3963",{schema:3,rules:[1200002]}],
  ["msgs-3956-classic/sk-3964",{schema:3,rules:[1200003]}],
  ["msgs-4084-classic/sk-4085",{schema:3,rules:[1200004]}],
  ["msgs-4084-classic/sk-4086",{schema:3,rules:[1200005]}],
  ["msgs-2762-classic/sk-2772",{schema:3,rules:[1100001]}],
  ["msgs-2762-classic/sk-2773",{schema:3,rules:[1100002]}],
  ["msgs-3986-classic/sk-3987",{schema:3,rules:[1100003]}],
  ["msgs-2797-classic/sk-2833",{schema:3,rules:[1100004]}],
  ["msgs-2797-classic/sk-2834",{schema:3,rules:[1100005]}],
  ["msgs-17464-classic/sk-17496",{schema:3,rules:[1100006]}],
  ["msgs-17464-classic/sk-17498",{schema:3,rules:[1100007]}],
  ["msgs-1642-classic/sk-1664",{schema:3,rules:[1000001]}],
  ["msgs-3990-classic/sk-3991",{schema:3,rules:[1000002]}],
  ["msgs-263-classic/sk-264",{schema:3,rules:[1000003]}],
  ["msgs-263-classic/sk-265",{schema:3,rules:[1000004]}],
  ["msgs-3120-classic/sk-3121",{schema:3,rules:[1000005]}],
  ["msgs-3120-classic/sk-3122",{schema:3,rules:[1000006]}],
  ["msgs-2200-classic/sk-2202",{schema:3,rules:[900001]}],
  ["msgs-2224-classic/sk-2227",{schema:3,rules:[900002]}],
  ["msgs-3300-classic/sk-3301",{schema:3,rules:[900003]}],
  ["msgs-3300-classic/sk-3302",{schema:3,rules:[900004]}],
  ["msgs-3833-classic/sk-3845",{schema:3,rules:[900005]}],
  ["msgs-3833-classic/sk-3848",{schema:3,rules:[900006]}],
  ["msgs-4743-classic/sk-4744",{schema:3,rules:[800001]}],
  ["msgs-4743-classic/sk-4745",{schema:3,rules:[800002]}],
  ["msgs-4367-classic/sk-4369",{schema:3,rules:[800003]}],
  ["msgs-4367-classic/sk-4368",{schema:3,rules:[800004]}],
  ["msgs-3602-classic/sk-3609",{schema:3,rules:[800005]}],
  ["msgs-3602-classic/sk-3610",{schema:3,rules:[800006]}],
  ["msgs-3439-classic/sk-3440",{schema:3,rules:[700001]}],
  ["msgs-2938-classic/sk-2971",{schema:3,rules:[700002]}],
  ["msgs-2973-classic/sk-4835",{schema:3,rules:[700003]}],
  ["msgs-3170-classic/sk-3173",{schema:3,rules:[600001]}],
  ["msgs-1556-classic/sk-4778",{schema:3,rules:[600002]}],
  ["msgs-3170-classic/sk-3174",{schema:3,rules:[600003]}],
  ["msgs-1541-classic/sk-1540",{schema:3,rules:[600004]}],
  ["msgs-1556-classic/sk-4780",{schema:3,rules:[600005]}],
  ["msgs-3664-classic/sk-3667",{schema:3,rules:[300016]}],
  ["msgs-12848-classic/sk-12854",{schema:3,rules:[300017]}],
  ["msgs-2611-classic/sk-2649",{schema:3,rules:[300018]}],
  ["msgs-1065-classic/sk-4656",{schema:3,rules:[500001]}],
  ["msgs-2153-classic/sk-4658",{schema:3,rules:[500002]}],
  ["msgs-3664-classic/sk-3668",{schema:3,rules:[500003]}],
  ["msgs-12848-classic/sk-12853",{schema:3,rules:[500004]}],
  ["msgs-13406-classic/sk-13408",{schema:3,rules:[134081,134082,134083,134084,400001],formats:[2,2,2,2,3]}],
  ["msgs-2846-classic/sk-2847",{schema:3,rules:[400002]}],
  ["msgs-3345-classic/sk-3346",{schema:3,rules:[400003]}],
  ["msgs-1990-classic/sk-1991",{schema:3,rules:[300012]}],
  ["msgs-2048-classic/sk-3570",{schema:3,rules:[300013]}],
  ["msgs-2048-classic/sk-3572",{schema:3,rules:[300014]}],
  ["msgs-2153-classic/sk-4660",{schema:3,rules:[300015]}],
  ["msgs-228-classic/武圣",{schema:3,rules:[100001]}],
  ["msgs-355-classic/龙胆",{schema:3,rules:[100002,100003]}],
  ["msgs-12405-classic/sk-12407",{schema:3,rules:[100004]}],
  ["msgs-2027-classic/倾国",{schema:3,rules:[100005]}],
  ["msgs-1016-classic/奇袭",{schema:3,rules:[100006]}],
  ["msgs-1379-classic/国色",{schema:3,rules:[100007]}],
  ["msgs-2136-classic/急救",{schema:3,rules:[100008]}],
  ["msgs-359-classic/空城",{schema:3,rules:[100009]}],
  ["msgs-561-classic/谦逊",{schema:3,rules:[100010]}],
  ["msgs-367-classic/奇才",{schema:3,rules:[100011]}],
  ["msgs-2078-classic/无双",{schema:3,rules:[100012]}],
  ["msgs-2122-classic/救援",{schema:3,rules:[100013]}],
  ["msgs-458-classic/护驾",{schema:3,rules:[100014]}],
  ["msgs-141-classic/激将",{schema:3,rules:[100015]}],
  ["msgs-1932-classic/克己",{schema:3,rules:[100016]}],
  ["msgs-1536-classic/苦肉",{schema:3,rules:[200001]}],
  ["msgs-2122-classic/制衡",{schema:3,rules:[200002]}],
  ["msgs-141-classic/仁德",{schema:3,rules:[200003]}],
  ["msgs-1416-classic/反间",{schema:3,rules:[200004]}],
  ["msgs-2136-classic/青囊",{schema:3,rules:[200005]}],
  ["msgs-1602-classic/结姻",{schema:3,rules:[200006]}],
  ["msgs-2086-classic/离间",{schema:3,rules:[200007]}],
  ["msgs-1166-classic/鬼才",{schema:3,rules:[100017]}],
  ["msgs-2027-classic/洛神",{schema:3,rules:[300001]}],
  ["msgs-359-classic/观星",{schema:3,rules:[300002]}],
  ["msgs-1931-classic/突袭",{schema:3,rules:[300003]}],
  ["msgs-679-classic/裸衣",{schema:3,rules:[300004]}],
  ["msgs-2017-classic/刚烈",{schema:3,rules:[300005]}],
  ["msgs-1166-classic/反馈",{schema:3,rules:[300006]}],
  ["msgs-2047-classic/遗计",{schema:3,rules:[300007]}],
  ["msgs-458-classic/奸雄",{schema:3,rules:[300008]}],
  ["msgs-2047-classic/天妒",{schema:3,rules:[300009]}],
  ["msgs-363-classic/铁骑",{schema:3,rules:[300010]}],
  ["msgs-1379-classic/流离",{schema:3,rules:[300011]}],
  ["msgs-351-classic/咆哮",{schema:2,rules:[9]}],
  ["msgs-2086-classic/闭月",{schema:2,rules:[1]}],
  ["msgs-367-classic/集智",{schema:2,rules:[2]}],
  ["msgs-561-classic/连营",{schema:2,rules:[3]}],
  ["msgs-1602-classic/枭姬",{schema:2,rules:[4]}],
  ["msgs-1416-classic/英姿",{schema:2,rules:[6,7]}],
  ["msgs-363-classic/马术",{schema:2,rules:[8]}],
  ["msgs-4647-classic/sk-4644",{schema:3,rules:[2100001]}],
  ["msgs-4647-classic/sk-4645",{schema:3,rules:[2100002]}],
  ["msgs-4647-classic/sk-4646",{schema:3,rules:[2100003]}],
  ["msgs-1532-classic/sk-1549",{schema:3,rules:[2200001]}],
  ["msgs-1532-classic/sk-1550",{schema:3,rules:[2200002]}],
  ["msgs-3338-classic/sk-3339",{schema:3,rules:[2300001]}],
  ["msgs-3338-classic/sk-3340",{schema:3,rules:[2300002]}],
  ["msgs-2731-classic/sk-2746",{schema:3,rules:[2400001]}],
  ["msgs-2731-classic/sk-2747",{schema:3,rules:[2400002]}],
  ["msgs-14393-classic/sk-14394",{schema:3,rules:[2500001]}],
  ["msgs-14393-classic/sk-14395",{schema:3,rules:[2500002]}],
  ["msgs-13676-classic/sk-13702",{schema:3,rules:[2600001]}],
  ["msgs-13676-classic/sk-13704",{schema:3,rules:[2700001]}],
  ["msgs-14396-classic/sk-14402",{schema:3,rules:[2000001]}],
  ["msgs-14396-classic/sk-14401",{schema:3,rules:[2000002]}],
  ["msgs-12405-classic/sk-12406",{schema:3,rules:[1900001]}],
  ["msgs-2475-classic/sk-2476",{schema:3,rules:[1900002]}],
  ["msgs-3807-classic/sk-3808",{schema:3,rules:[1800001]}],
  ["msgs-3807-classic/sk-3809",{schema:3,rules:[1800002]}],
  ["msgs-13237-classic/sk-13244",{schema:3,rules:[1700001]}],
  ["msgs-13237-classic/sk-13241",{schema:3,rules:[1700002]}],
  ["msgs-3521-classic/sk-3523",{schema:3,rules:[1600001]}],
  ["msgs-3525-classic/sk-3527",{schema:3,rules:[1600002]}],
  ["msgs-3521-classic/sk-3522",{schema:1,rules:[23522]}],
  ["msgs-1541-classic/sk-1539",{schema:1,rules:[31539]}],
  ["msgs-2200-classic/sk-2201",{schema:1,rules:[22201]}],
]);
const partial = new Map<string,{rules:readonly number[];modules:readonly string[];requires:readonly string[]}>([]);

export const heroSkillBindings:readonly HeroSkillBinding[]=Object.freeze(heroCatalog.map(row=>{
  const skills=row.general.skills.map((key):SkillBinding=>{
    const qualified=key.includes("/sk-")?key:row.versionKey+"/"+key;
    const full=declarative.get(qualified),part=partial.get(qualified);
    const ids=full?.rules??part?.rules??[];
    const formats=full?.formats??ids.map(()=>full?.schema??2);
    if(formats.length!==ids.length)throw Error("Missing rule format "+qualified);
    const page=row.versionKey.match(/^msgs-(\d+)-/)![1];
    const revision=row.general.revision??null;
    const url="https://wiki.biligame.com/msgs/index.php?curid="+page+(revision===null?"":"&oldid="+revision);
    return Object.freeze({key,source:Object.freeze({url,revision,scope:"general-page" as const}),
      implementation:full?"dsl":part?"hybrid":"native",
      dslSourceSchema:full?.schema??(part?2:null),
      dslRuleIds:Object.freeze([...ids]),dslRuleSchemas:Object.freeze([...formats]),
      nativeModules:Object.freeze([...(part?.modules??[])]),
      nativeModuleCoverage:full?"not-required":part?"partial":"unresolved",
      requirements:Object.freeze(full?[]:part?[...part.requires]:["native skill lowering"]),
    });
  });
  return Object.freeze({versionKey:row.versionKey,general:row.general,skills:Object.freeze(skills),
    executableDslComplete:skills.every(skill=>skill.implementation==="dsl")});
}));

export const heroSkillBindingCounts=Object.freeze({
  versions:heroSkillBindings.length,
  initialSkills:heroSkillBindings.reduce((sum,row)=>sum+row.skills.length,0),
  dsl:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="dsl").length,
  hybrid:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="hybrid").length,
  native:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="native").length,
  completeDslHeroes:heroSkillBindings.filter(row=>row.executableDslComplete).length,
});
