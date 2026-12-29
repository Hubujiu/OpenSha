# P8 · 身份武将批次筛选

[筛选器](../../tools/identity-intake/screen.mjs)在同一份[材料计划](../../tools/skill-materials/programs.mjs)上检查每条来源、每个版本和已安装档案。当前 42 个完整组能重编译，其中 38 个已安装。另有 4 个版本共 7 个技能可进入隔离试编。正式武将池仍有 79 个版本。

| 版本键 | 名称 | 现行经典技能页 |
| --- | --- | --- |
| `msgs-1178-classic` | 界司马懿 | 反馈 3506、鬼才 3507 |
| `msgs-467-classic` | 界曹操 | 奸雄 3503、护驾 3504 |
| `msgs-1058-classic` | 典韦 | 强袭 1059 |
| `msgs-2150-classic` | 荀彧 | 驱虎 2151、节命 2152 |

## 查阅报告

运行 `node tools/identity-intake/index.mjs --screen > screen.json` 可直接得到完整报告。下一步见[编译和隔离准入](identity-admission.md)。

`screen(plan)` 返回冻结的 JSON 数据。顶层保留 `admission: "material-only"`、采集状态和计划摘要。同一进程内复用同一份已核验计划时只筛选一次。更换材料、复核记录或程序后应启动新进程重建计划。

| 字段 | 如何核对 |
| --- | --- |
| `materials` | 2,648 条材料按原计划顺序排列。页号、修订、模式、历史标识和规则指纹定位来源。`evidence` 保留技能名、属主、序号和衍生标识。90 条精确复核记录还带有程序类型及摘要 |
| `groups` | 1,010 个保全模式和 32 个额外实收模式。每行保留现行与历史材料编号、缺失程序或排除页、待采页和阻断原因。额外模式的 `versionKey` 为空，不能推测键名。材料的 `groupIndex` 是该数组的下标 |
| `pending` | 分类目录中尚未采集的页面。当前为零。采集状态仍为 `incomplete`，须分别核对分类元数据、未关联属主和正文缺口 |
| `installed` | 79 个档案、133 个技能和 139 个程序均已从生产 DSL 重编译，`catalogDigest` 绑定整个档案及程序。`canRecompile` 单独表示能否从复核材料重新生成该组。`semanticReasons` 列出仍待核实的字段，逐技能保留修订、程序编号、回执及可用的运行时见证 |
| `reviewed` | 计划中有完整候选的版本键，按计划顺序排列。已安装的复核组依然可以重编译 |
| `eligible` | 完整且可试编的新版本键。已安装版本均排除。单组预检调用真实导入编译器，整批链接、运行时验证和正式准入各自还有独立检查 |

`reasons` 记录不能作为新版本试编的原因。一条材料可能同时具有多个原因。643 条历史材料只供追溯，不能补齐现行技能。9 条附属规则和 8 条未关联材料保留独立行，`groupIndex` 为空。窥目 16786 的修订 37845 只有占位文字，按 `source-unavailable` 处理。已有单条程序但同组未齐时仍阻断整组，例如貂蝉的闭月无法补齐离间。详见[材料与复核边界](../skill-materials.md)。

[已安装字段复核](../../tools/skill-materials/installed.mjs)逐项核对参考修订、实际程序、字段信号和复核说明。117 项在所列字段内未观察到差异，12 项待释义，4 项存在差异。7 个[运行时见证](../../tools/skill-materials/witnesses.mjs)中有 4 个重现了差异，涉及离间方向、作为目标时的拼点点数、缮甲距离范围和弃牌范围。另有 3 个档案的势力映射待复核。上述数量描述当前检查范围，整个规则文本与运行时的语义等价性仍需独立验证。

## 本机复验

从仓库根目录运行以下命令可查看摘要并核对隔离试编结果。示例在内存中编译，不写入产品目录。

```sh
node --input-type=module <<'NODE'
import {candidatePlan} from './tools/skill-materials/programs.mjs'
import {screen,selectBatch} from './tools/identity-intake/screen.mjs'
import {compilePlan} from './tools/identity-intake/compile.mjs'

const plan = await candidatePlan()
const {summary,eligible} = screen(plan)
const trial = compilePlan(plan, selectBatch(plan))
console.log(JSON.stringify({summary,eligible,additions:trial.additions}, null, 2))
NODE
node --test tools/identity-intake/screen.test.mjs
```

`selectBatch(plan)` 选择所有完整复核组。`selectBatch(plan, keys)` 接受非空且无重复的版本键数组，始终按原计划顺序输出，每组为一条以换行符结尾的规范 JSON。只试编新增版本时可传入 `screen(plan).eligible`。空名单、无效键、部分组及不支持导入的组会被拒绝。反序列化的计划、筛选报告或重算的摘要均不能代替本进程重新核验的计划。
