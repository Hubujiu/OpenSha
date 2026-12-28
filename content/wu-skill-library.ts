import type { SkillLibrary } from "../engine/skill-dsl/language.ts";

export const wuSkillLibrary = {
  version:2,
  heroes:[{
    versionKey:"msgs-13406-classic",runtimeName:"msgs-13406-classic",
    skills:[{
      key:"msgs-13406-classic/sk-13408",title:"进讨",
      source:{url:"https://wiki.biligame.com/msgs/index.php?curid=13408&oldid=36700",revision:36700},
      rules:[
        {id:134081,point:"@targetInRange",bindTo:{skill:{name:"msgs-13406-classic/sk-13408"}},
          order:{layer:0,priority:0,later:false},
          requireAll:[{isActor:{who:"owner"}},{isCard:{name:"杀"}}],replace:{fix:{n:1}},body:"skip"},
        {id:134082,point:"@targetInRange",bindTo:{skill:{name:"msgs-13406-classic/sk-13408"}},
          order:{layer:0,priority:0,later:false},
          requireAll:[{isActor:{who:"owner"}},{isCard:{name:"火杀"}}],replace:{fix:{n:1}},body:"skip"},
        {id:134083,point:"@targetInRange",bindTo:{skill:{name:"msgs-13406-classic/sk-13408"}},
          order:{layer:0,priority:0,later:false},
          requireAll:[{isActor:{who:"owner"}},{isCard:{name:"雷杀"}}],replace:{fix:{n:1}},body:"skip"},
        {id:134084,point:"@cardUsable",bindTo:{skill:{name:"msgs-13406-classic/sk-13408"}},
          order:{layer:0,priority:0,later:false},requireAll:[{isActor:{who:"owner"}}],
          replace:{add:{n:1}},body:"skip"},
      ],
    }],
  }],
} as const satisfies SkillLibrary;

export const wuSkillCoverage = Object.freeze({
  execution:"hybrid",
  dslRuleIds:[134081,134082,134083,134084],
  nativeModules:["engine/abilities/h109-binding.ts","engine/use.ts"],
  missingCapabilities:["scoped use counter","current use response policy","current use damage bonus","qualified skill event"],
  fullSkillMigrated:false,
});
