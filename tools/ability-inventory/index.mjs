import {auditAcquisitions} from './acquisitions.mjs';
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {ts, sourceFiles, sourceFile, sourceKey, relativeSourcePath, makeProgram, variable, staticValue} from './ast.mjs';
import {effectUniverse, scanRuntime} from './effects.mjs';
import {installedBindings} from './bindings.mjs';
import {collectSkills} from './skills.mjs';
import {shapeLinks} from './shape-evidence.mjs';

export function inventory(root) {
  const files = sourceFiles(root);
  const program = makeProgram(files);
  const universe = effectUniverse(program, root);
  const skills = collectSkills(program, root, files);
  if (skills.runtimeOnly.length) throw new Error('Unclassified literal skill queries: '+JSON.stringify(skills.runtimeOnly));
  const acquisitions = auditAcquisitions(program, root, skills);
  const atomicFile = sourceFile(program, 'engine/atomic/registry.ts', root);
  const capabilities = staticValue(variable(atomicFile, 'definitions').initializer, universe.checker);
  if (new Set(capabilities.map(row => row.id)).size !== capabilities.length) throw new Error('Duplicate atomic capability ID');
  const atomicNames = new Set(capabilities.map(row => row.operation));
  const analysis = scanRuntime(program, root, files, universe, skills.keys, atomicNames, installedBindings(program, root, skills, atomicNames));
  const effects = [...universe.byKind.values()].sort((a, b) => a.kind.localeCompare(b.kind, 'en'));
  const shapes = effects.flatMap(shapeLinks);
  for (const effect of effects) {
    if (effect.runtimeDispatch.length !== 1 || !effect.runtimeBehavior || !effect.producers.some(row => row.precision === 'typed-effect'))
      throw new Error('Expected a typed producer and one runtime dispatch case for ' + effect.kind);
    const {effects: next, helpers, writes, hostCalls, indirectCalls} = effect.runtimeBehavior;
    if (indirectCalls.length || !(next.length || helpers.length || writes.length || hostCalls.length))
      throw new Error('Empty or unresolved runtime dispatch for ' + effect.kind);
  }
  const mappings = [...analysis.mappings].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([key, value]) => ({key, ...value}));
  const gaps = mappings.filter(m => m.unresolved.length);
  if (gaps.length) throw new Error('Unresolved skill mappings: ' + JSON.stringify(gaps.map(m => [m.key,m.unresolved])));
  const products = skills.products.map(row => ({...row, skills: row.skills.map(skill => ({
    ...skill, mappingKey: skill.key,
    effectKinds: analysis.mappings.get(skill.key)?.effectKinds ?? [],
    nativeHostCalls: analysis.mappings.get(skill.key)?.hostCalls.length ?? 0,
    stateWriteCandidates: analysis.mappings.get(skill.key)?.stateWriteCandidates.length ?? 0,
    mappingPrecision: analysis.mappings.get(skill.key)?.precision ?? 'unresolved',
  }))}));
  const productSkills = products.flatMap(row => row.skills);
  const unresolved = {
    effectDispatch: effects.filter(row => row.handlerStatus === 'unresolved').map(row => row.kind),
    skillsWithoutStaticEffects: mappings.filter(row => !row.effectKinds.length).map(row => ({key: row.key, hostCalls: row.hostCalls.length, stateWriteCandidates: row.stateWriteCandidates.length})),
    skillMappings: mappings.filter(row => row.unresolved.length).map(row => ({key: row.key, reasons: row.unresolved})),
    dynamicEffectDiscriminators: analysis.unresolved,
    dynamicSkillAcquisition: skills.dynamicAcquisition,
    dynamicSkillPresenceQueries: skills.dynamicQueries,
  };
  return {
    schemaVersion: 4, generator: 'tools/ability-inventory/index.mjs', typescriptVersion: ts.version,
    scope: {
      sourceDirectories: ['engine', 'standard', 'content'],
      effectEnumeration: 'TypeScript checker resolves the complete Effect alias including imported aliases, unions, and intersections; unresolved or nonliteral discriminators fail generation.',
      skillEnumeration: 'Product catalog, generated roster/trials, probe profiles/bindings, lab rules, loadout grant table, conditional public skills, and literal native presence queries.',
      mappingPrecision: 'Static overapproximation from literal, constant, binding-record, and bounded declarative-data references through conditional regions and resolved local/helper calls; generic engine host calls are recorded as boundaries.',
      limitations: [
        'Runtime dispatch requires an explicit typed switch case in advance or resolveEffect. Comparisons, including validators, remain separate candidates. This does not certify all payload branches.',
        'A split id requires a unique version witness within its module. Only installed rules with matching binding, identifier and an executable body or modifier produce DSL evidence.',
        'Returned loadout predicates are read-only observations. Resolved callback targets are scoped to callers in this source set; external consumers are outside the analysis.',
        'Literal constructor candidates can include structurally similar non-Effect objects; each producer records its type confidence.',
        'Nearest containing if/case regions narrow shared dispatchers; other function bodies and nested callbacks remain path-insensitive. This is not symbolic execution or argument-sensitive call specialization.',
        'Data factories support only static expressions and bounded array maps; throwing validation guards are not executed, so extracted keys are references rather than admission decisions.',
        'General union-valued parameters are not treated as exact skill references. Dynamic imports and unresolved callback targets are not expanded.',
        'Host calls and member writes are inspectable native-behavior candidates; mutation evidence may include local containers and does not establish state-transition semantics.',
        'Native Effect kinds remain legacy/native even when an atomic operation lowers to that existing host backend.',
        'This inventory does not prove skill semantics, interpreter refinement, or complete native-to-atomic migration.',
      ],
    },
    summary: {
      sourceFiles: files.length, effectKinds: effects.length,
      effectShapes: shapes.length,
      directShapes: shapes.filter(s => s.direct.length).length,
      factoryOnlyShapes: shapes.filter(s => !s.direct.length).length,
      atomicCapabilities: capabilities.length, productHeroes: products.length, productInitialSkills: productSkills.length,
      productDslSkills: productSkills.filter(row => row.implementation === 'dsl').length,
      productHybridSkills: productSkills.filter(row => row.implementation === 'hybrid').length,
      productNativeSkills: productSkills.filter(row => row.implementation === 'legacy/native').length,
      trainingActors: skills.training.length, probeActors: skills.training.filter(row => row.group === 'probes').length,
      probeBindingKeys: Object.keys(skills.probeBindings).length,
      trainingInitialSkillSlots: skills.training.reduce((sum, row) => sum + row.skills.length, 0),
      derivedGrantEdges: skills.grants.length, derivedKeys: new Set(skills.grants.map(row => row.key)).size,
      unclassifiedRuntimeQueryKeys: skills.runtimeOnly.length, knownSkillKeys: skills.keys.size,
      skillsWithInstalledRules: mappings.filter(row => row.executableRules.length).length,
      skillsWithQueryReturns: mappings.filter(row => row.queryReturns.length).length,
      skillsWithResolvedCallbacks: mappings.filter(row => row.callbacks.length).length,
      runtimeDispatchCases: effects.filter(row => row.runtimeBehavior).length,
      analyzedFunctions: analysis.functionCount, analyzedRegions: analysis.regionCount, unresolvedEffectDispatch: unresolved.effectDispatch.length,
      skillsWithoutStaticEffects: unresolved.skillsWithoutStaticEffects.length,
      unresolvedSkillMappings: unresolved.skillMappings.length,
      skillsWithoutExecutableEntrypoint: mappings.filter(row => !row.entrypoints.length).length,
      skillsWithNativeHostCalls: mappings.filter(row => row.hostCalls.length).length,
      skillsWithStateWriteCandidates: mappings.filter(row => row.stateWriteCandidates.length).length,
    },
    atomicCapabilities: capabilities.map(row => ({...row, nativeBackendKinds: effects.filter(effect => effect.atomicOperations.includes(row.operation)).map(effect => effect.kind)})),
    products, training: skills.training, probeBindings: skills.probeBindings, labRules: skills.labRules,
    derivedGrants: skills.grants, acquisitions, unclassifiedRuntimeQueries: skills.runtimeOnly,
    effects, skillMappings: mappings, unresolved,
    sourceHashes: Object.fromEntries(files.map(file => [relativeSourcePath(root, file), createHash('sha256').update(sourceFile(program, file, root).text).digest('hex')])),
  };
}

export function assertSnapshot(actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) return;
  const oldKinds = new Set(expected.effects?.map(row => row.kind) ?? []);
  const newKinds = new Set(actual.effects?.map(row => row.kind) ?? []);
  const added = [...newKinds].filter(kind => !oldKinds.has(kind));
  const removed = [...oldKinds].filter(kind => !newKinds.has(kind));
  const sources = new Set([...Object.keys(actual.sourceHashes ?? {}), ...Object.keys(expected.sourceHashes ?? {})]);
  const changed = [...sources].filter(file => actual.sourceHashes?.[file] !== expected.sourceHashes?.[file]).sort();
  throw new Error(`Ability inventory drift: added Effect kinds [${added.join(', ')}], removed [${removed.join(', ')}], changed sources [${changed.slice(0, 12).join(', ')}]. Regenerate with node tools/ability-inventory/index.mjs --write and review mappings/unresolved entries.`);
}

export function markdown(report) {
  const s = report.summary;
  const lines = [
    '# 技能与底层能力库存', '',
    '> 由 `node tools/ability-inventory/index.mjs --write` 生成。完整逐技能、逐 Effect、声明位置、生产位置与分派引用位于同目录的 `ability-inventory.json`。', '',
    '本报告覆盖整个历史安装目录。为兼容既有工具，JSON 中的 products 及 product 前缀字段保留原义。实际可玩版本见[武将准入表](../roster.md)。', '',
    '## 可重跑核验', '',
    '```sh', 'npm ci --prefix tools/ability-inventory --ignore-scripts',
    'node tools/ability-inventory/index.mjs --check', 'node --test tools/ability-inventory/index.test.mjs', '```', '',
    '`--check` 重新解析实际 TypeScript 图并比较快照，任何来源、类型、映射或未解析项变化均需重新生成并审阅。不会执行仓库模块或使用正则替代类型求解。', '',
    '## 当前库存', '', '| 项目 | 数量 |', '| --- | ---: |',
    `| 运行时/内容源文件 | ${s.sourceFiles} |`, `| Effect kind | ${s.effectKinds} |`,
    `| Effect 结构形态（按 kind 分组后） | ${s.effectShapes} |`,
    `| 统一原子目录 | ${s.atomicCapabilities} |`, `| 安装目录武将版本 | ${s.productHeroes} |`,
    `| 安装目录初始技能槽位 | ${s.productInitialSkills} |`,
    `| 已声明 DSL / 混合 / 原生技能 | ${s.productDslSkills} / ${s.productHybridSkills} / ${s.productNativeSkills} |`,
    `| 训练武将 / 其中 probes | ${s.trainingActors} / ${s.probeActors} |`,
    `| probes 精确绑定键 | ${s.probeBindingKeys} |`, `| 训练初始技能槽位 | ${s.trainingInitialSkillSlots} |`,
    `| 衍生授予边 / 唯一衍生键 | ${s.derivedGrantEdges} / ${s.derivedKeys} |`,
    `| 原生查询中的未分类候选值（不计为技能） | ${s.unclassifiedRuntimeQueryKeys} |`, `| 已知运行时技能键合计 | ${s.knownSkillKeys} |`,
    `| 具备实际调度分支和类型化生产位置的 Effect | ${s.runtimeDispatchCases} |`,
    `| 由单一结构的生产点定位 / 由工厂调用参数定位的结构 | ${s.directShapes} / ${s.factoryOnlyShapes} |`,
    `| 含已安装规则 / 返回值查询 / 已定位回调的技能键 | ${s.skillsWithInstalledRules} / ${s.skillsWithQueryReturns} / ${s.skillsWithResolvedCallbacks} |`,
    `| 未定位类型化分派引用的 Effect | ${s.unresolvedEffectDispatch} |`,
    `| 没有静态可达 Effect 构造的技能键 | ${s.skillsWithoutStaticEffects} |`,
    `| 含原生宿主调用证据的技能键 | ${s.skillsWithNativeHostCalls} |`,
    `| 含状态/容器修改候选的技能键 | ${s.skillsWithStateWriteCandidates} |`,
    `| 有未解析映射事项 / 未定位可执行入口 | ${s.unresolvedSkillMappings} / ${s.skillsWithoutExecutableEntrypoint} |`, '',
    '技能槽位、精确绑定键、同名技能和武将版本是不同计数单位，不能相加。训练内容不是产品选将池。原生 has(p, e.name) 一类查询参数的联合类型可能同时含“发动”“补牌”等内部步骤名；这些值列为未分类候选，不冒充新增技能。', '',
    '## 动态授予的来源域', '',
    '| 路径 | 来源条目 | 不同技能键 | 赋值或公开位置 |', '| --- | ---: | ---: | ---: |',
    ...report.acquisitions.domains.map(row => `| ${row.kind} | ${row.sources.length} | ${row.keys.length} | ${row.sites.map(s=>s.file+'#L'+s.line).join(', ')} |`), '',
    '每个来源的可授予键、调用来源检查的位置、实际赋值或公开位置逐项保存在 JSON。保留所有动态位置，来源域的并集不授予跨武将借用权。', '',
    '## 原子目录到原生后端', '',
    '| 能力 | DSL 操作 | 直接降级到 Effect | 边界 |', '| --- | --- | --- | --- |',
    ...report.atomicCapabilities.map(row => `| ${row.id} | ${row.operation} | ${row.nativeBackendKinds.join(', ') || '由解释器控制或纯查询实现'} | ${row.boundary} |`), '',
    '上述对应来自 `engine/atomic/lower.ts` 、`engine/atomic/actions.ts` 与 `engine/atomic/events.ts` 的 AST 分支和类型化支付返回值。它只说明某个已检查 DSL 操作可以调用既有后端，所有 Effect 仍标记为 `legacy/native`。原子能力目录数量不代表这些原生实现已被通用契约取代。', '',
    '## 安装技能到 Effect 的映射', '',
    '| 武将版本 | 技能键 | 实现声明 | Effect / 宿主调用 / 修改候选数 |', '| --- | --- | --- | ---: |',
    ...report.products.flatMap(row => row.skills.map(skill => `| ${row.name} (${row.versionKey}) | ${skill.key} | ${skill.implementation} | ${skill.effectKinds.length} / ${skill.nativeHostCalls} / ${skill.stateWriteCandidates} |`)), '',
    '逐技能的候选 Effect 列表、绑定引用、可执行入口、宿主调用和状态修改位置保留在 JSON。解析覆盖导入常量、绑定对象 key、数组 map、解构及有限纯数据工厂；宽泛联合类型中的所有字符串不会自动视为技能入口。', '',
    '映射选取最近的 if/case 语法区域并跟随可解析的局部/能力辅助函数；通用引擎函数保留为宿主调用边界，以免把整个调度器的 Effect 集合归到一个技能上。分支内部仍不做路径或参数求值，成员写入也可能是局部容器，因此这些都是可审阅候选。数据工厂的验证分支不会执行，提取键不代表通过运行时准入。', '',
    '分离存储的版本与技能 ID 须有唯一的模块内版本依据。已安装 DSL 规则同时核对实际归属、ID、操作和分派函数。纯查询记录返回表达式，回调记录形参、调用位置和实参函数。', '',
    '### 代表性追踪', '',
    '| 精确技能键 | Effect 候选 | 代表性执行证据 |', '| --- | --- | --- |',
    ...['msgs-13406-classic/sk-13408', 'msgs-2846-classic/sk-2847', 'msgs-1990-classic/sk-1991'].map(key => {
      const row = report.skillMappings.find(item => item.key === key);
      if (!row) return `| ${key} | 未找到 | 未解析 |`;
      const names = [...new Set([...row.hostCalls.filter(item => ['draw', 'dispatch', 'statusChange'].includes(item.function)).map(item => `${item.target}:${item.function}`), ...row.executableRules.flatMap(rule => rule.operations)])];
      return `| ${key} | ${row.effectKinds.join(', ') || '0（并不等于无行为）'} | ${names.join(', ') || '详见 JSON 入口与引用'} |`;
    }), '',
    '## Effect 类型总表', '',
    '每个 kind 必须找到类型化构造和实际执行的 switch 分支。共用标签指向同一实现。JSON 中另列后续 Effect、宿主调用、辅助函数、写入目标和未解间接调用。', '',
    '| kind | 声明模块 | 生产位置数 | 分派引用数 | 执行分支 |', '| --- | --- | ---: | ---: | --- |',
    ...report.effects.map(row => `| ${row.kind} | ${[...new Set(row.declarations.map(item => item.file))].join(', ')} | ${row.producers.length} | ${row.handlerCandidates.length} | ${row.runtimeBehavior.implementation.file}#L${row.runtimeBehavior.implementation.line} |`), '',
    '## 尚未静态闭合的部分', '',
    `未定位分派引用：${report.unresolved.effectDispatch.join(', ') || '无'}。`, '',
    `没有静态可达 Effect 构造的技能共 ${s.skillsWithoutStaticEffects} 个，逐项列于 JSON。它们可能只有宿主调用、状态修改或查询规则，0 个 Effect 不自动判成缺失技能。`, '',
    `有未解析映射事项的技能：${report.unresolved.skillMappings.map(item => `${item.key}（${item.reasons.join(', ')}）`).join('、') || '无'}。无未解析事项也只说明找到了本工具支持的静态证据，不代表技能语义已被完整识别。`, '',
    `动态技能获得或展示位置 ${report.unresolved.dynamicSkillAcquisition.length} 处，动态能力查询 ${report.unresolved.dynamicSkillPresenceQueries.length} 处，动态 Effect 判别值 ${report.unresolved.dynamicEffectDiscriminators.length} 处，全部保留于 JSON。静态来源集合无法证明某个时点的角色具备该技能。`, '',
    '类型求解完整列举 Effect 的有限判别值；技能映射不承担事件顺序、选择窗口、宿主行为或技能文字等价的证明。P0 库存完成也不等于 P1–P8 的所有迁移完成。', '',
  ];
  return lines.join('\n');
}

function main() {
  const mode = process.argv[2] ?? '--check';
  if (!['--check', '--write'].includes(mode) || process.argv.length > 3) throw new Error('Usage: node index.mjs [--check|--write]');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
  const report = inventory(root);
  const path = resolve(root, 'docs/unified/ability-inventory.json');
  const text = markdown(report);
  if (mode === '--check') {
    assertSnapshot(report, JSON.parse(readFileSync(path, 'utf8')));
    if (readFileSync(path.replace('.json', '.md'), 'utf8') !== text) throw new Error('Ability inventory Markdown drift');
  } else {
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(path.replace('.json', '.md'), text);
  }
  console.log(JSON.stringify({mode, ...report.summary}, null, 2));
}

if (process.argv[1] && sourceKey(process.argv[1]) === sourceKey(fileURLToPath(import.meta.url))) {
  try { main(); } catch (error) { console.error(error.stack); process.exitCode = 1; }
}
