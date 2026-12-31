# OpenSha 立绘交接

2026-12-27 · 交接范围为 `opensha-art` 和三轮图鉴转绘。先看[选稿与原画出处](README.md)，再按[Studio 流程](../../.agents/skills/opensha-art/references/studio.md)复测。

## 已确认的方向

新武将、转绘和修稿都以[孙尚香疾跑定稿](../../.agents/skills/opensha-art/references/studio-sun.png)校对低噪点、人物立体感和跟拍虚化。有原画时，先输入角色原画，再输入孙尚香定稿。保留原角色的脸、视角、动作、兵器尺度、前后遮挡和背景事件。[白发女将](../../.agents/skills/opensha-art/references/layout/breakout-preview.png)只帮助目检越框位置，纸牌截图只供检查界面。

- 皮肤、布料和甲片用连续明暗表现体积，眼睫、握点、发束与锋刃保留清晰边缘。先看脸，再看环境。
- 内框和画布外沿分开验收。前景可以越过纸边，背景和倒影止于纸边。框线遇到人物就中断。端点应落在画布内，原来就在画外的长杆按语义处理。
- 疾驰看方向，静景看光。跟拍时近景拖影长，中景保留结构。孙尚香脑后的尖端连着船首，下方长枪来自画外。不能把两者画到她身上，也不能把战船抹成空雾。

## 完成情况

三轮分别选出 3、6、12 张，共 21 张。双将每张按一个构图计数。最近一轮有 12 张首稿，其中 8 张做了局部修订。源文件为无字透明合成试稿，均保留原尺寸。选稿、提示词和署名见[目录](README.md)。修订记录附在对应提示词后。

21 张选稿中，6 张四边留足 3%，15 张留白偏窄。以 alpha ≥ 128 的轮廓衡量，没有主体触及画布外沿。

第三轮首稿中，界黄盖和黄月英两张四边留足 3%。修订后吕布、黄忠也达到目标，共 4/12。此数字只描述可见主体到画布边缘的距离。姿态、动作合理性、背景动势及署名需另行核对。

## 接手后先做什么

1. 对照[关兴张苞](portraits/guanxingzhangbao.png)的前臂、刀柄和背后横杆，核对两人的武器归属。对照[张昭张纮](portraits/zhangzhaozhanghong.png)的大透视五指与袖口。原图截断肢体处的补画包含推断。
2. 复核[刘备](portraits/liubei.png)的编织动作。原画为横卷，竖版保留左侧主场景，省略独立的掌心特写。不要把这种取景方法直接用于两位主角都重要的画面。
3. 补测真正疾驰、有人追赶的场景。先留存首稿，再比较同词复跑与局部修订。区分主体清晰度、动作方向、背景事件和透明边，不把静景的成功计入跟拍测试。
4. 若仅边距不足且轮廓完整，可在预览时将整图等比缩至 94% 居中。若手指、枪尖或发梢被截断，回到转绘阶段补画。不要用缩放后的预览重算首稿成绩。

## 本地复验

从仓库根目录使用 Windows PowerShell。预览脚本不会覆盖已有文件。

```powershell
$skill = '.agents/skills/opensha-art'
$files = (Get-ChildItem 'docs/art-studio/portraits' -Filter '*.png' | Sort-Object Name).FullName
$out = New-Item -ItemType Directory -Force '.nsh/studio'
$preview = Join-Path $out.FullName ('review-' + [guid]::NewGuid() + '.png')
& "$skill/scripts/check-breakout.ps1" -Images $files -Preview $preview | Format-Table -AutoSize
```

需要原画对照时，使用本地可用的参考图，按相同顺序增加 `-References`。详见[脚本参数和边距判读](../../.agents/skills/opensha-art/references/breakout.md#复查与交付)。1024×1536 的稿件以 alpha ≥ 128 计，左右至少 31 像素、上下至少 47 像素才达到 3%。半透明发丝单独目检。

## 仓库边界

这些试稿使用内置 ImageGen 参考图鉴转绘，保留来源链接，未打包图鉴原图。现已由 `art/studio.ts` 直接引用原有文件，仅在 `nsh run tests/Studio.tsx` 的「图鉴 → 立绘」中展示。这些稿件不参与已登记正式母稿的风格统计，也不替换默认对局立绘。每张原图的提交、blob、内容摘要及版本对应见 `art/studio-records.ts`，CI 检查文件完整性和实际运行时绑定。正式转入对局前要复核来源和使用权限，分离人物、纸片与实时状态，再按[制版和 CI 流程](../ci.md#新立绘)登记。不要用试稿替换第五稿基准。

C11–C13 的 75 条任务中，69 条仅有本地选稿摘要，6 条尚无选稿。它们的原 PNG 未在相关远端分支中提交，不能从 CSV 重建；逐项状态与来源提交见[缺文件清单](unavailable-selections.csv)，不计入本次 21 张可见成品。
