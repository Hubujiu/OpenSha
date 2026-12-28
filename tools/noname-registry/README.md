# Noname 静态 canonical registry（候选清单，非运行时武将）

固定上游 [libnoname/noname @ 8bacf20](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280)，完整 Git tree `295b698d6407be077fbb1d3b25c6d5237e4f1490`。上游 GPL 文本逐字保存于 [LICENSES/noname-GPL-3.0.txt](../../LICENSES/noname-GPL-3.0.txt)，上游作者及各文件来源沿用原仓库记录。本工具是 OpenSha 新增的 GPL-3.0-only 代码，基于此前 QA 的静态 AST 命题编写；没有拷入上游技能实现或媒体，没有把上游运行时加入 OpenSha。上游 README 等其他声明仍应在将来实际代码迁移时逐版本审核。

## 使用

```sh
npm ci --prefix tools/noname-registry --ignore-scripts
node tools/noname-registry/prepare-source.mjs /tmp/noname-metadata
node tools/noname-registry/prepare-legacy.mjs /tmp/opensha-old-metadata /tmp/legacy.csv
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/import.mjs /tmp/noname-metadata - /tmp/registry.json /tmp/legacy.csv
NONAME_SOURCE_REPO=/tmp/noname-metadata NONAME_LEGACY_CSV=/tmp/legacy.csv GIT_NO_LAZY_FETCH=1 node --test tools/noname-registry/import.test.mjs
```

两份 fetch 工具要求**不存在的**临时目录。仅下载 commit/tree 和白名单中的 metadata blob，验证已下载 blob 集合恰好等于清单；没有 checkout、submodule 下载、安装 Noname 依赖或执行任何上游 JS。若事先已有已固定 Git 对象树及静态文件目录，可把第二个参数从 `-` 改成该目录，仍逐字节验证对应 Git blob。不会联网补齐缺失对象。Acorn 8.15.0 固定在独立构建工具包中，未引入产品运行时依赖。输出 JSON 留在调用者选择的路径（不根植到现行选将逻辑）。

## 字段与门槛

- [schema.json](schema.json) 描述版本化输出。主键 `package/internalId`，每条记录保留原始名字、体力、性别、势力、原始技能 ID、角色来源文件/行/精确 Git blob/SHA256/属性哈希，以及名字和包注册来源。显式名字前缀与 replacement 组作为关系保留，绝不折叠主键。技能 ID 不等同于技能实现；正式接线 QA 应另外核对技能定义版本和运行权限。
- [source-manifest.json](source-manifest.json) 固定106个路径、94个唯一 blob（包含 LICENSE）；真实精确输入产生26包、2589条：2333默认静态身份候选、225可选包候选、27隐藏/AI禁用、2明确模式拒绝、2动态条件待核。1动态名字和1动态技能列表显式为 null 并列入 unknownFields 与 hold-unknown-fields。身份状态只是依据配置/有限静态过滤得出的候选判定，并非运行时资格。
- `mode.ranked` 永远是 unknown-not-inferred。没有读取或使用 Noname 2v2/4v4 或 rank 强度分类作为现行身份排位资格。其他模式 unknown-not-evaluated。所有条目 `playability=unimplemented-not-accepted`，不自动签收或注册到现行标准身份选将池。
- [legacy-manifest.json](legacy-manifest.json) 单独固定旧 OpenSha 1010 版本行；可选映射按原版本 ID 生成，名字相同或前缀相近只列为候选，不标记等价，不修改旧 ID、排位或历史数据。省略第四个参数则没有旧映射。
- 未知 AST/动态表达式不运行，不把人工推断变成已实现；复杂过滤和外部状态留待验收。输出文件和完整源校验只做静态，不能替代技能执行、终局回放、Lean 证明、媒体授权或正式排位验收。

CI 有独立 metadata-only 检查；实际源引入、固定哈希、篡改拒绝、旧 ID 不合并、动态代码不执行均有测试。本分支不替换已有标准51/52/54或任何旧游戏状态。

### Static skill dependency candidate closure

```sh
node tools/noname-registry/prepare-closure.mjs /tmp/noname-closure-git
GIT_NO_LAZY_FETCH=1 node tools/noname-registry/closure.mjs /tmp/noname-closure-git - /tmp/closure.json
NONAME_CLOSURE_REPO=/tmp/noname-closure-git GIT_NO_LAZY_FETCH=1 node --test tools/noname-registry/closure.test.mjs
```

The closure fetches only pinned metadata plus 66 character/core skill source paths; it never checks out or imports upstream JS, and explicitly verifies the fetched blob set excludes media. `closure-manifest.json` pins exact source blobs, full roster digest and deterministic output digest. The generated JSON is not committed.

The `opensha-noname-skill-closure/1` output is a graph of **candidate dependencies**, not a proof of runtime behavior or a registration list. Each definition has qualified ID, parent key (or null), path, line, Git blob and property/body SHA-256. A qualified label alone is NOT its identity. Printed roots and each edge retain all candidate definition keys (resolved/ambiguous/missing), while traversal visits every possible alternative and terminates on cycles. Subskill containment retains its declared key even where runtime binding is ambiguous. The two actual nested/top-level `tw/twgongsun_shadow` and `tw/twgongsun_shadow2` collisions are never collapsed. Core definitions, explicit global edges, core global-array and underscore-global candidates are distinct; the ambient registration state is unknown, not silently treated as resolved.

Literal `group`, `inherit`, `sourceSkill`, `global`, `subSkill`, selected member calls for skill registration/check/removal and direct `lib.skill` references are captured, including dynamic argument/key cases and registry writes as unknown. Receiver types, dynamic/nonliteral helper calls, runtime pack loading/overwrites, computed registration names, card/mode-specific skills, inherited execution semantics, and actual event timing are not proven by static AST traversal. The skill candidate universe is character pack definitions and core library only; unresolved target IDs outside it remain missing, not auto-substituted. An enumerated row is **not** accepted: every role retains `playability: unimplemented-not-accepted` until independent engine, official source and runtime verification. No role is registered here. GPL-3.0 upstream attribution is as above.
