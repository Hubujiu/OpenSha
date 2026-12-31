# 武将立绘与纸牌制版

武将立绘默认使用 [Studio 制图流程](../.agents/skills/opensha-art/references/studio.md)和[孙尚香疾跑定稿](../.agents/skills/opensha-art/references/studio-sun.png)。试画记录见 [Studio 交接](art-studio/HANDOFF.md)和[图鉴试稿目录](art-studio/README.md)。

## 第五稿纸牌布局

以下截图供核对纸底、卡位和状态组件。武将画风以 Studio 定稿为准。

使用 `nsh run Paper.tsx` 进入独立样牌。对局页可点中间的夏侯惇切换护甲，点装备读取名称与作用。在纸牌原样页可切换点数花色、查看原画或缩到 112×160。拆层页能分别开关 15 个武将图层和 7 个手牌图层。这里的演示局面与真实存档隔离。

![纸牌基座、雷杀和夏侯惇](../.agents/skills/opensha-art/references/layout/stock.webp)
![未公开、忠臣和虎队的印签细节](../.agents/skills/opensha-art/references/layout/impressions.webp)

### 真实对局接入

`App.tsx` 的手牌与武将座位已通过 [live-paper.tsx](../ui/live-paper.tsx) 接入这套分层组件。纸底、点数、花色、类别、姓名纸签、生命、护甲和身份印签读取实际局面；原有选牌、目标、技能、装备详情与存档操作继续使用原来的入口。身份数据先经过 `perspective()` 和 [project.ts](../ui/paper/project.ts) 投影，未公开身份显示问号。

[素材总表](../art/assets.ts)保留 45 种牌面和 25 名武将的历史图像。五人局通过[生成的静态引用](../art/released.ts)加载 44 种牌面和 10 名已启用武将的立绘。手牌从各自旧牌面的中央插画区域取图，重新叠加第五稿的纸底与文字，未改写图片文件。只有准入表中与登记版本对应的武将可用原立绘，缺图时显示姓名与纸底。雷杀、夏侯惇的独立样牌资源只用于样牌，不作为其他牌或武将的默认图。旧竞技存档继续使用原有队伍、统帅标记。

## 加一张牌或一名武将

1. 读 [opensha-art](../.agents/skills/opensha-art/SKILL.md)。为武将记录骨相、体型、动作、配色及与最近似角色的差异。对照姓名遮挡后的剪影。原型 25 人中只有夏侯惇经过这一版的审查。
2. 交付无字原画。分离身份证明、队伍、势力与战斗状态。用 [project.ts](../ui/paper/project.ts) 从玩家能看的局面填入独立模型。图层不读取完整游戏、存档或事件总线。自然语言效果说明与规则执行分开。
3. 原始对局资源登记在 [assets.ts](../art/assets.ts)，变更后执行 `node tools/roster/index.mjs --write`。独立样牌资源登记在 [ink.ts](../style-review/ink.ts)。角色角印的纸坯、字图和实时投影可分别替换。压印颜色和索引由 [imprints.ts](../style-review/imprints.ts) 定义。对局内的护甲值与防具装备占用不同位置。
4. 对照角色原画与新稿确认人物辨识、动作和武器比例，对照 Studio 定稿检查平滑度、体积和破框。登记资源时另看 CI 的 Studio 对照和来源许可。只有改动布局时才按需在本地查看相关状态。

## 制版

应用直接读取已经提交的 WebP 与 WAV。开发工具用于重印和检查。

```powershell
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/art/fonts.mjs
node style-review/paper.mjs --check
```

工具链见 [CI 说明](ci.md)。首次下载的两套字体保存在被忽略的 `.nsh/art-tools`，校验散列后使用。断网时可复用已验证的本地文件。`--check` 在临时路径中重印样牌，逐字节比对全部 19 张纹理，保留已提交版本。需要主动重印时去掉该参数，检查运行资产的差异。完整 SVG、PNG 和桌布展示图输出到仓库旁的 `dist/style-review/v5`。

原型的 [print.mjs](../tools/print.mjs) 与 [foley.mjs](../tools/foley.mjs) 是早期批量制图和剪辑工具，依赖本地源图集与录音卷。仓库提供可运行的原型成品与第五稿制版所用的完整原画。扩展第五稿从独立分层组件开始。

## 水墨启动页

在仓库根目录执行 `nsh run App.tsx`。启动页复用 [PR #3](https://github.com/Hubujiu/OpenSha/pull/3) 的已有成稿，按窗口宽高比选用立轴、册页或横卷，保持原画比例。骑将与船队留在画中，题字、「三国」印、朱砂笔触和「启动游戏」字版由 [opening.tsx](../ui/opening.tsx) 分层排放。声音与配乐开关复用第五稿的圆形纸坯，沿用本机音频设置。

这部分复用的是启动界面；点击启动后进入当前五人大厅，继续使用现有选将、存档恢复、退出和终局流程。[原画与提示词](../style-review/masters/opening/prompts.json)和[制版脚本](../tools/art/opening.mjs)保存在仓库中。装好上面的制版依赖后，运行 `node tools/art/opening.mjs --check` 可在内存中重印并比对 [9 张运行贴图](../art/ui/opening/)。修改母稿或字版后，去掉 `--check` 可重新导出。第五稿的样牌和审阅基准各自独立。

## 色彩、纹理与成本

审查界面的两枚纸坯图复用在各种身份与队伍上，四档字图按屏幕像素密度选择。飞鸟、薄雾和电光用 NSH Canvas 独立叠加。未将逐帧序列或整套字体打进样牌包。19 张纹理与 3 段音效共 638,910 字节。若每张纹理都按 RGBA8 同时解码一份，像素共 16,951,880 字节。这项估算不含渲染器、字体、显存副本和应用其余进程开销。
