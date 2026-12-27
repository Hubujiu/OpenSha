# 非装备牌配音清单

在仓库根目录用 Node 24 运行。工具只读取[本地牌表](../../standard/pack.ts)提供的牌名和类别，按首次出现的顺序排列。当前 162 张实体牌共有 45 种牌面，排除 24 种装备后得到基本牌 6 种、锦囊 12 种、延时牌 3 种。「杀」「火杀」「雷杀」各占一行。

## 新建与校验

```sh
node tools/voice-sheet/index.mjs --help
node -e "require('node:fs').mkdirSync('.nsh/voice-sheet', {recursive:true})"
node tools/voice-sheet/index.mjs generate --out .nsh/voice-sheet/draft.json
node tools/voice-sheet/index.mjs check .nsh/voice-sheet/draft.json
```

生成的 UTF-8 JSON 数组可以直接编辑。初稿列出每种牌面的候选短句和普通话读音，授权均为「待核」。`check` 校验全表并分别统计文案已授权、已登记录音、录音已授权、验收通过的牌面数。待核项允许留在清单内。**校验通过只表示登记内容符合约束，授权范围与录音质量仍需人工核对。**

## 录入与补齐

[单行示例](example.json)演示如何登记「雷杀」。编号均为虚构，授权仍待核。示例只含一行，用 `generate` 补齐后再验全表。

```sh
node tools/voice-sheet/index.mjs generate tools/voice-sheet/example.json --out .nsh/voice-sheet/demo.json
node tools/voice-sheet/index.mjs check .nsh/voice-sheet/demo.json
node tools/voice-sheet/index.mjs generate .nsh/voice-sheet/demo.json --out .nsh/voice-sheet/updated.json
```

| 字段 | 填写方法 |
| --- | --- |
| 牌名、类别 | 沿用牌表原文。每种非装备牌面一行。 |
| 候选短句、读音提示 | 按实际文案修改，两项均需填写。若牌表新增了没有试读稿的牌面，先用牌名占位，读音标为「待核」，验收前补齐。 |
| 文案、录音 | 各自填「授权状态」和「来源记录」。状态可取「待核」「已授权」「未授权」。缺少凭据时保留「待核」，其余状态均须有可查的来源编号或说明。 |
| 录音中的录音编号 | 尚未录入时用空字符串。有录音后填内部编号。录音标为「已授权」时必须填编号。勿用破折号、「待核」等占位。 |
| 验收状态 | 取「待验收」「需修改」或「通过」。读音已核对、文案和录音均已授权后才可填「通过」。 |
| 备注 | 可留空，保留读音、修改意见等人工说明。改词或更换录音时，应重新核对对应授权与验收状态。 |

所有单元格都使用字符串，保留示例里的字段和层级。只登记必要的公开编号或说明，避免放入个人信息、授权文件和音频母带。工具离线运行，不访问来源地址，不录制、上传或接入游戏。

`generate` 按牌名匹配，保留整行人工内容，补缺行并按当前牌表顺序输出。遇到错类、重名、撤销或改名的旧牌、未知字段和授权矛盾时会停止，保留原件供人工核对。校验出错会向标准错误输出原因并返回非零退出码。

省略 `--out` 时，生成的 JSON 写到标准输出。推荐使用 `--out` 指定新文件，已有文件会被拒绝。请勿把输出重定向回输入文件，命令行外壳会提前清空它。

## 验证

```sh
node --test tools/voice-sheet/index.test.mjs
node tools/ci.mjs code
```
