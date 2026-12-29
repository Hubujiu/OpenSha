# P0 技能与 Effect 能力映射

[阅读映射](../../docs/unified/p0/README.md) · [静态清单](../ability-inventory/README.md) · [技能材料边界](../../docs/skill-materials.md)

## 复现

在仓库根目录使用 Node 24 及固定的 TypeScript 版本。生成、检索和测试全部离线，沿用仓库已固定的模型证据，不读取密钥。

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts
node tools/ability-inventory/index.mjs --check
node --test tools/ability-inventory/index.test.mjs tools/capability-map/index.test.mjs
node tools/capability-map/index.mjs --check
```

`--check` 对照六份阅读表和完整结果的 SHA-256。源码或清单改变后，先用 `node tools/ability-inventory/index.mjs --write` 更新静态清单，再审阅结构、持有者、程序与材料证据的变化。补齐相应语义表后运行 `node tools/capability-map/index.mjs --write`，审阅 `docs/unified/p0/` 的差异并重跑上述检查。CI 的 `code` 会独立重建清单、核验材料并检查 P0，不会自动重写已提交的文件。

`--check` 和 `--write` 同时在 `.nsh/ci/reports/` 生成 `p0-map.json` 与 `p0-map.html`。也可以下载 GitHub Actions 的 `opensha-review`，解压后单独打开 HTML。检索页内嵌同一份数据，只导航到本地片段，不载入游戏或联网。页内搜索按空白分词，输入名称、编号、上下文或标签，精确名称优先。

## 按键查证

每次选择一个查询，结果为 JSON 数组。精确同名会返回所有命中版本。找不到、数据过期或选项错误时退出码非零。`--json` 直接输出完整报告。

```sh
node tools/capability-map/index.mjs --hero msgs-263-classic
node tools/capability-map/index.mjs --skill 孙策/英姿
node tools/capability-map/index.mjs --skill msgs-263-classic/sk-273
node tools/capability-map/index.mjs --rule 1000004
node tools/capability-map/index.mjs --rule 1300002
node tools/capability-map/index.mjs --effect field.grant
node tools/capability-map/index.mjs --effect endurance.skill.鬼才
node tools/capability-map/index.mjs --operation card.draw
node tools/capability-map/index.mjs --concept draw
node tools/capability-map/index.mjs --domain loan
node tools/capability-map/index.mjs --card 木牛流马
node tools/capability-map/index.mjs --mode 烽火
node tools/capability-map/index.mjs --material 16786@37845
node tools/capability-map/index.mjs --tag turn.extra
```

## JSON 模式 1

- `products`、`training` 和 `profiles` 保留身份、技能槽、标题、时机和行为。按 `profiles[].id` 定位持有者，再按 `key` 进入 `skills`。只有当前持有者的 `ruleIds` 才属于该行。实验台、复制订阅或暂时获得的技能都不会新增产品武将。
- `grants` 记录授予处、授予者与实际持有者。用 `has` 和 `publicSkills` 比对条件前后。在隔离的持有状态下核验，不代表已经遍历获得它的每一种对局。
- `programs.rules` 对比实际已装程序与独立 AST 绑定。关联的主键为技能键加规则编号。衍生技可与来源共用编号。`programs.cards`、`clones`、`restricted`、`editions` 分别保留卡牌程序、复制关系、持有守卫和旧回放差异。
- `programs.versionCases` 将两个五人池的程序体、宿主分支和回放凭据分别比较。只有替换了事件程序体的行会同时出现在 `programs.editions` 中。可按技能、规则或 Effect 类反查，离线页可筛选「新旧版本对照」。例如 1300002 的补摸上限由宿主按结算版本解释。BWIKI 的历史标签另由材料行保存。
- `skills[].staticLinks` 将静态候选拆为 `producers` 和 `backend` 两种证据。前者为对应 Effect 的构造点下标，后者为操作可能使用此后端的规则编号。存在同名、相邻分支、放弃替代等已知情况时保留 `reason`。原生代码的 `commandCandidates` 同样是静态上界。`context` 列出相关时机和中间步骤。`inline` 解释没有构造候选时实际改变的查询或许可。
- `effects[].runtimeDispatch` 为实际分发，`handlerCandidates` 还含其他引用。`runtimeBehavior.producerRefs` 指向后继种类的构造点。`shapes[].sites.direct` 为本类构造点下标，`factory` 中每对下标依次指向构造点和它的 `payloads`。数组下标从零起，源码行列从一起。`branches` 描述名字、阶段或必填字段分支，`parameters` 描述次级字面量。结构 ID 由字段、类型、可选性和字面量集合生成。类型允许的组合不一定可达。
- `operations` 以能力 ID 为键，记录读写、暂停、登记后端、契约、引用规则和材料示例。`commands` 为共用命令，`mark` 与 `signal` 同步执行。`concepts` 只用于语义导航，既不新增权限，也不证明相同概念下的操作行为等价。
- `domains.assignments` 和 `domains.presence` 对照固定名单、程序键、字面调用者与转发入口。未知或改变的查询必须重新定位。实际持有者仍取决于具体局面。
- `materials.rows` 按唯一材料 ID 组织，保留页号、修订、版本、指纹和分句位置。`needs` 只计已选中的标签。`lexicalOnly` 与 `unselected` 是未采用的整段候选及分句位置。`differentAnnotations` 标出同一正文指纹内存在差异的版本组。`review` 仅补充需注意的规则问题，不改变原分析。对来源没有提供规则的条目保留 `missing`，需求为空。
- `materials.demands` 只按现有能力证据关联规则和操作。`candidate` 为已有规则的局部示例，`lowering` 只有转换路径，`gap` 缺少已验证的局部示例。反查时 `versions`、`clauseOnly` 和 `lexicalOnly` 三组互斥。`candidateCapabilities` 不是该技能的执行计划。
- `materials.rows[].binding` 指向实际产品技能或版本化衍生技能。`reviewedProgram` 是独立候选编译的结果，是否已安装由 `installed` 标明。`exclusions` 说明材料为何不能进入该候选集，已安装技能也可能没有单独的候选复核。P0 的映射不会改变规则包或分配准入凭证。
