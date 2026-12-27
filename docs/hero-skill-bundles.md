# H1/H2 技能规则模块接入

每个页面组独立提交 `engine/abilities/<unit_key>.ts` 和 `tests/<unit_key>.test.ts`。每版导出一份 `SkillBundle`，只编译本场需要的版本。由集成人根据独立核对的来源修订、版本键和精确外部技能 ID 提供 `SkillManifest[]`，不可从规则声明反推验收清单。版本键取协调工单，禁止按标题、译名或拼音猜测 ID。以下为虚构试验数据。

```ts
import { skillKey } from "./skill-bundles.ts";
import { actOn, askOwner, definePack } from "../ruleset/pack.ts";

const versionKey = "msgs-999999-trial";
export const trial = {
  versionKey,
  rulePack: definePack([{
    id: 82001, title: "试策", point: "prepare",
    bindTo: {skill:{name:skillKey(versionKey,"trial_gain")}},
    requireAll: [{isTurn:{who:"owner"}}],
    body: askOwner(actOn({draw:{who:"owner",n:1}})),
  }]),
};
```

- 一个技能可以有多条规则。每条数值 ID 固定、全局唯一，跨版不得重用，变更来源映射须分配新 ID。组合后按 ID 排序，并用 `loadPack(true,…)` 核对标准包冲突和总上限。每场连同基础规则最多 1024 条。外部 ID 区分大小写，允许 ASCII 字母、数字、下划线、连字符，完整订阅键最多 80 字符。
- 自定义明置试验桌用 `const c = compileSkillBundles([{versionKey:trial.versionKey,skillIds:["trial_gain"]}], [trial])`。把 `c.rulePack` 交给 Scenario，在无原生技能的测试将上设 `skills:[], portable:c.portable(trial.versionKey)`。已有 `portable` 会取代公开原生技能列表。不可将此包直接塞入身份局，TS 内核和 Lean 都从旧 Roster 重建身份技能。
- 标准身份试验用 `identitySkillBundles(standardHeroRegistry, manifest, modules)`，将返回的 `rulePack` 放入 `{...identity(5),rulePack}`。E1 提供的 `get(versionKey)` 必须返回相同键与唯一、在旧 roster 中的 `legacyName`。只在这个边界转为既有 general 绑定。E2 不会替换原生技能，避免把已有技能再次叠加。没有精确映射的版本暂不可进入身份局。此路径不适用于双将、隐藏模式、技能转移或依赖动态技能失效的能力。
- 两个入口都可用 `c.source(ruleId)` 查回精确订阅键，未知 ID 返回 undefined。身份规则经转换后，外部 ID 元数据不进入旧档签名。E1/I 需冻结映射与场景版本，按既有兼容策略处理变更。不要把订阅表作为选将结果或私有事件发给界面。
- 只接受既有 JSON DSL。标记读写须在本版闭合，试验桌的 hasSkill 只能引用本版订阅。身份适配不支持 hasSkill。跨模块 signal、动态获得或衍生、独立原生回调等需要单独协调能力、调度和 Lean 边界。纯播报或只有标记的技能会被拒绝。结构校验不能证明效果可达、成本、目标、清理和时机正确。

## 验证

参见 `tests/skill-bundles.test.ts` 的同名版本、选择、拒绝、过期、私有手牌、身份选将和回放。每个真实技能另交带精确 [ID] 的语义测试。不要把本例计入具体武将交付。

运行 `node tools/ci.mjs code proof art` 和 `node tools/verify.mjs --generate`，核对生成差异。Lean 构建完成后另跑 `node tools/verify-skill-bundles.mjs`。它在隔离场景给一个已注册的旧版本增加虚构测试监听，核对实际回答和摸牌，提交整局给现有 Lean 检查器并篡改监听 ID 复验。该脚本单独运行，未修改共享 CI 或形式化入口。
