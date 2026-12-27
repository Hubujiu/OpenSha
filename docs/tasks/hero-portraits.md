# 逐将立绘制作任务

**按批次认领** · `collab/hero-portraits` · 基于 [main 的 bd7d310](https://github.com/Hubujiu/OpenSha/commit/bd7d3105ff3ea439def2ccb6c0c443714a705758) · 2026-12-27

Hubujiu / Codex 原从 [C11 何进](hero-portraits/batches/C11.csv) 起认领 33 批共 731 个版本。按[逐键交接清单](hero-portraits/handoff/README.md)，原会话保留 C11 至 C13 的 75 项，原会话停工的 656 项中，已转交 156 项（H1 61、H2 53、H3 27、H4 15），其余 500 项仍锁定待确认。A01 至 C10 分工不变。各批武将以 [Studio 定稿](https://github.com/Hubujiu/OpenSha/blob/main/.agents/skills/opensha-art/references/studio.md)为准，旧水墨人物画风停用。

**每一位武将、每一个列出的版本都要有可交付的独立人物立绘。交无字母稿、透明人物与纸底分层、卡位预览、人物记录和授权凭据。** [BWIKI《武将图鉴》](https://wiki.biligame.com/msgs/武将图鉴)同时用于核对收录范围和逐张查找对应版本原画。

[本地立绘对照册](../../tools/art/atlas/README.md)支持按版本键并排查看原画、选稿与各轮修订。它会验证原画出处记录、双图输入及透明留白。没有实际传入原画的试稿不能补写记录冒充合格稿。

## C11 至 C13 复查进度

每批 25 个经典版。点「逐版记录」可查看对应图鉴修订、原画文件、署名、选稿差异及分层结果。表中仅统计本会话保留的 75 项。[#16](https://github.com/Hubujiu/OpenSha/pull/16) 中的 37 稿为 C11 首次核对时的历史记录。

| 批次 | 评审 PR | 固定版本 | 试稿 | 选稿 | 需修改 | 待复核 | 缺原画 | 署名待核 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [C11](hero-portraits/batches/C11.csv) | [#43](https://github.com/Hubujiu/OpenSha/pull/43) | [逐版记录](https://github.com/Hubujiu/OpenSha/blob/5008a9699a74f364e0dce1fc32c0149e5790c2a9/docs/tasks/hero-portraits/deliveries/C11-codex.csv) | 74 | 20 | 7 | 13 | 5 | 2 |
| [C12](hero-portraits/batches/C12.csv) | [#46](https://github.com/Hubujiu/OpenSha/pull/46) | [逐版记录](https://github.com/Hubujiu/OpenSha/blob/b03e907a34c0eddb64f26fe3480135e05a6e3abe/docs/tasks/hero-portraits/deliveries/C12-codex.csv) | 69 | 25 | 16 | 9 | 0 | 4 |
| [C13](hero-portraits/batches/C13.csv) | [#59](https://github.com/Hubujiu/OpenSha/pull/59) | [逐版记录](https://github.com/Hubujiu/OpenSha/blob/001cb522bd174dbcfddaf062e5c0cee718b65727/docs/tasks/hero-portraits/deliveries/C13-codex.csv) | 50 | 24 | 21 | 3 | 1 | 1 |
| 合计 | 3 批 | 75 个经典版 | 193 | 69 | 44 | 25 | 6 | 7 |

- **需修改和待复核只统计选稿**。按各自的图鉴原画核对动作、器物、镜头与遮挡。人物层和互补纸底均从选稿原位拆出，按人物层透明度非零取人物，其余位置取纸底。69 份选稿合计 108,527,616 个位置，逐通道差异与两层重叠均为零。这个结果只证明可还原选稿，轮廓归属与原画一致性仍须逐张审核。
- **透明边**按 alpha ≥ 128 检查，全部选稿四边均有至少 3% 余量。每批有 4 份选稿的一个角点仍为 1/255。为保留原始像素，未清除这些值。它们随互补纸底保存，人物层的最外一圈完全透明。
- **缺原画的 6 项已暂停**。武安国、韩玄、谋张鲁的经典形象均为同一张月下花枝占位图。劫煞星、天煞星、灾煞星只有头像或上传占位。暂不以其他版本或文字补画。
- **署名待核的 7 项包含在选稿内**。何进、邴原、少年张辽、缘梅成、缘蹋顿、缘陈兰、集蜜袁术。图鉴署名和来源记录不代表获得许可。按 [#15](https://github.com/Hubujiu/OpenSha/pull/15) 保留现有评审工作，素材许可与独立签收待核，正式交付为 0。公开记录仅含文字、链接与摘要。

## 原画对照优先

1. 从图鉴进入该武将和版本，打开真正的立绘大图。核实页名、修订号、文件页、画师及图像。头像、集合页、上传占位图和其他模式的立绘不能自动代替。对应版本未展示完整原画时标记待核，写清缺图或版本冲突，暂停该行。
2. 看图记下五官年龄、动作、衣甲主色、器物归属与握法、镜头、光向和背景事件。人物档案仅辅助查找与辨识。图鉴原画与文字草案冲突时以已核对的对应版本原画为准，禁止凭名字或草案自行补画。
3. 按 [Studio 流程](https://github.com/Hubujiu/OpenSha/blob/main/.agents/skills/opensha-art/references/studio.md)做静态评审。图一为该版本原画，图二为孙尚香疾跑定稿，仅参考平滑度、体积光影和破框层次。记录实际输入顺序、提示词和修订，逐图对照原画。评审记录保留出处链接和署名，图鉴原图不入库。
4. 评审图与正式游戏资源分开。需核对许可、构图、分层、人物辨识及留白，未经确认不能改为已交付、接入游戏或发布。

[C11 逐图评审记录](hero-portraits/deliveries/C11-codex.csv)包括 20 份选稿、5 条缺图依据和 37 稿的选用情况。见[读表说明](hero-portraits/deliveries/README.md)。目前未通过分层、许可和最终验收。

[C11 待核](hero-portraits/batches/C11.csv)中，武安国与韩玄的经典形象文件均为相同的月下花枝剪影，劫煞星、天煞星和灾煞星只有头像或上传占位。找到对应版本的完整原画前暂停这五项。

先看 [A01 现有 25 将](hero-portraits/batches/A01.csv) 或 [B01 四位神将](hero-portraits/batches/B01.csv)。两批的文字建议只供辨识。所有批次都要核对对应版本原画。

[按武将查找](hero-portraits/roster.csv) · [皮肤核对表](hero-portraits/skins.csv) · [差异与缺项](hero-portraits/exceptions.csv) · [交付记录表头](hero-portraits/art-template.csv)

## 从哪里开始

1. 检出本分支，或从它另开个人短分支，在下方找到一个批次。按“批次、版本键”登记负责人。每个批次最多 25 个版本，允许只认领其中几行。
2. 打开对应图鉴页，核对版本、名称、资料修订、是否确有独立形象。有歧义先标“待核”并写明证据。不要按名字或拼音自动合并。不同别名、界、谋、神、SP、国战、1V1 和使命形态分别保留。
3. 把交付表头复制到 `docs/tasks/hero-portraits/deliveries/<批次>-<个人代号>.csv`。保留原始版本键。每项填“负责人、进度、交付链接、授权依据、验收”。可先在自己的批次中提交，不要改别组的文件。仓库内只放可公开的授权记录，私人合同、声线样本或签名不入库。
4. 进度按“待认领、已认领、制作中、待验收、已交付”更新。验收填“待复核、需修改、通过”。仅在负责人、交付和授权记录齐全、进度为“已交付”且验收为“通过”时计完成。需要暂缓或不适用的条目留“待核”，记录理由，禁止用空文件占位。未获授权的图不得用于发布。

例如 [神张辽](https://wiki.biligame.com/msgs/神张辽) 的 `msgs-666-classic` 在 B01。普通张辽侧身勒缰，神张辽正面横臂止步。两版并排看头肩线和动作，缩小、去字、去掉武器后仍须能区分。建议母稿为 `style-review/masters/portraits/msgs-666-classic.png`。

本分支可以独立完成美术交付。另一组负责[武将语音](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices.md)，辅助工具组负责[透明留白检查](https://github.com/Hubujiu/OpenSha/blob/collab/portrait-margins/docs/tasks/portrait-margins.md)。它们不构成前置条件。正式接入时再协调共享的资源索引、角色表或界面文件。

## 清单范围

图鉴首页列出的 **770 个页面** 按版本展开成 **1,009 项**。其中经典 745、国战 165、1V1 54、巅峰及其分支 24、使命成功或失败及其分支 21。界限突破等带前缀的独立页面按原名保留，统计时沿用图鉴的版本字段。这里既有一人多版，也有双将、器械和集合页，不宜称作 1,009 名武将。

[武将分类](https://wiki.biligame.com/msgs/分类:武将)另列 [吕虔](https://wiki.biligame.com/msgs/吕虔)，单放 Z01 待核。因此主表共 **1,010 个版本键**。X 批包含集合页、废案等，核实是否要做、由谁出场后再制作。孙邵和吴景按单页补齐，吴景保留经典和国战两个版本。版本键由 `msgs-页面编号-版本代号` 组成，页面修订号另存，资料更新时沿用原键。

[角色档案草案 #2](https://github.com/Hubujiu/OpenSha/pull/2) 共 826 条，此清单仅给出其中与图鉴页名完全相同的 315 个名字的候选 ID，便于在[固定版本的档案](https://github.com/Hubujiu/OpenSha/blob/e1eba6092a3fd63bcd8c977de6afdd3b6006fbbd/.agents/skills/opensha-art/references/characters.json)中查找。空栏不表示没有同一人物。不得以相同名字推断某版已画好，或要求先合入 #2 和 #5。

皮肤表单列 [皮肤分类](https://wiki.biligame.com/msgs/分类:皮肤) 的 **1,330 个语义索引条目**。皮肤名、所属名和版本逐一对照，明确是否另绘、采用哪个版别和如何分层后，另建交付记录。其中 1,329 项另见分类成员列表。「命理通玄*谯周」只在语义索引出现，与未匹配、标题后缀与所属名不同或仅见于补充页的条目共 16 项，见差异表。皮肤不抵扣基础版本。

## 立绘交付与验收

只使用原创或明确获准改编与分发的素材。禁止复制、描摹受保护的游戏资产或直接收录网站原画。网页可见、标注画师、二次转绘都不能证明授权。

1. **认领一批。** 按批次表登记认领后，逐张核对对应版本原画。原版、界、谋、神、国战分别核对，保留版本名。双将按一条一幅构图，两人都要清晰可辨。皮肤另列所属版本和皮肤名，不抵扣基础形象。遇到重名或异名先标待核，勿按拼音自动合并。
2. **画出人物。** 原画对照通过后，依照 [opensha-art](https://github.com/Hubujiu/OpenSha/blob/main/.agents/skills/opensha-art/SKILL.md) 的孙尚香疾跑定稿，按平滑低噪点、半写实国风、近 3D 立体感绘制。连续明暗塑造体积，手、衣袖或兵器遮住内框，外缘保留透明留白。每个版本提交一份无字 2∶3 PNG 母稿至 `style-review/masters/portraits/<id>.png`，建议 1024×1536，最低 720×1080。逐张另交透明人物和纸片背景，分别放在同目录的 `layers/<id>/figure.png` 与 `layers/<id>/paper.png`。破框时山水止于纸边。姓名、势力、体力、护甲、身份、队伍和各装备槽均由界面独立绘制。
3. **逐张登记。** 先把人物记录放在本批次交付表。接入时再向 `.agents/skills/opensha-art/references/characters.json` 的 `characters` 填入唯一的 `id`（小写字母、数字、短横线）、带版本的 `name`、`portrait` 路径，以及 `face`、`build`、`pose`、`palette`、`contrast`（与最相似武将的区别）。同一人物的不同版本如经审查允许复用，逐版登记同一母稿依据、适配及预览，不得直接勾选完成。若分支含 [#2](https://github.com/Hubujiu/OpenSha/pull/2) 的 826 条 `drafts`，只将匹配的待绘文字档案移入，勿重复登记或按草案数计成图。同步替换 `art/heroes/` 导出图时才填 `render`。依 [ASSETS.md](https://github.com/Hubujiu/OpenSha/blob/main/ASSETS.md) 记录作者、来源、创作工具、许可与改动。项目原创美术按 CC BY 4.0 署名，第三方须有允许相应用途、改编和分发的授权凭据，权利未清先搁置。
4. **一批一份 PR。** 在仓库根运行 `node tools/ci.mjs art`，查看 `.nsh/ci/reports/art/` 或 CI 对照图。遮名、去道具、缩到 112×160 卡位，复核面孔、剪影、手指、器物归属与裁切。改布局再用 `nsh run Paper.tsx` 查分层。逐条回填文件路径、PR 和审查结果，CI 通过且画风、辨识度及权利经人工确认后才计完成。第五稿只供纸牌布局与印签核对，不再指导人物画风。

### 已有试稿如何计数

[#5 三轮选稿](https://github.com/Hubujiu/OpenSha/blob/c1b916cb923ad772745e28339daff753852ff505/docs/art-studio/README.md)共 21 张透明合成图（三轮各 3、6、12 张），均未接入游戏，也不在项目原创授权范围内。全部待美术和授权复核，均不计完成。荀彧、周瑜、大乔、曹操、司马懿、刘备六张取自皮肤版本。

按[破框复验方法](https://github.com/Hubujiu/OpenSha/blob/c1b916cb923ad772745e28339daff753852ff505/docs/art-studio/HANDOFF.md)，1024×1536 画布以 alpha ≥ 128 测主体轮廓，左右各留 31 像素、上下各留 47 像素达到 3% 目标。谋赵云、周瑜、吕布、黄忠、界黄盖、黄月英 6 张达标，另 15 张偏窄，均未触及画布外沿。发丝和内框遮挡仍需目检。

## 按批次认领

批次文件可用 UTF-8 打开。请用版本键找回原行，避免按行号同步。总索引和皮肤表来自 2026-12-27 核对的[图鉴首页修订 43539](https://wiki.biligame.com/msgs/武将图鉴?oldid=43539)、各武将页及相关分类。首页动态筛选和分类内容可随后续编辑变化，批次内保留页名或页号以供复查。本清单仅记录名称、归属、版本、字段状态和来源链接，没有保存网页图像、录音或台词原文。

| 批次 | 范围 | 版本数 | 立绘工单 | 首项 | 末项 |
| --- | --- | ---: | ---: | --- | --- |
| [A01](hero-portraits/batches/A01.csv) | 现有对局阵容 | 25 | 25 | 曹操 · 经典 | 貂蝉 · 经典 |
| [B01](hero-portraits/batches/B01.csv) | 本轮四名神将 | 4 | 4 | 神陆逊 · 经典 | 神张辽 · 经典 |
| [C01](hero-portraits/batches/C01.csv) | 其余经典及界限突破等 | 25 | 25 | 丁奉 · 经典 | 程普 · 经典 |
| [C02](hero-portraits/batches/C02.csv) | 其余经典及界限突破等 | 25 | 25 | 韩当 · 经典 | 势鲁肃 · 经典 |
| [C03](hero-portraits/batches/C03.csv) | 其余经典及界限突破等 | 25 | 25 | 吕范 · 经典 | 界全琮 · 经典 |
| [C04](hero-portraits/batches/C04.csv) | 其余经典及界限突破等 | 25 | 25 | 界孙休 · 经典 | 陆抗 · 经典 |
| [C05](hero-portraits/batches/C05.csv) | 其余经典及界限突破等 | 25 | 25 | 周泰 · 经典 | 地咒巫祭 · 经典 |
| [C06](hero-portraits/batches/C06.csv) | 其余经典及界限突破等 | 25 | 25 | 寒渊水羌 · 经典 | 胡车儿 · 经典 |
| [C07](hero-portraits/batches/C07.csv) | 其余经典及界限突破等 | 25 | 25 | 陈登 · 经典 | SP黄月英 · 经典 |
| [C08](hero-portraits/batches/C08.csv) | 其余经典及界限突破等 | 25 | 25 | 严白虎 · 经典 | 高顺 · 经典 |
| [C09](hero-portraits/batches/C09.csv) | 其余经典及界限突破等 | 25 | 25 | 公孙瓒 · 经典 | 张仲景 · 经典 |
| [C10](hero-portraits/batches/C10.csv) | 其余经典及界限突破等 | 25 | 25 | 孔融 · 经典 | SP孙策 · 经典 |
| [C11](hero-portraits/batches/C11.csv) | 其余经典及界限突破等 | 25 | 25 | 何进 · 经典 | 界袁术 · 经典 |
| [C12](hero-portraits/batches/C12.csv) | 其余经典及界限突破等 | 25 | 25 | 界貂蝉 · 经典 | 庞德公 · 经典 |
| [C13](hero-portraits/batches/C13.csv) | 其余经典及界限突破等 | 25 | 25 | 祢衡 · 经典 | 起刘备 · 经典 |
| [C14](hero-portraits/batches/C14.csv) | 其余经典及界限突破等 | 25 | 25 | 起刘宏 · 经典 | 王濬 · 经典 |
| [C15](hero-portraits/batches/C15.csv) | 其余经典及界限突破等 | 25 | 25 | 裴秀 · 经典 | 李遗 · 经典 |
| [C16](hero-portraits/batches/C16.csv) | 其余经典及界限突破等 | 25 | 25 | 吴班 · 经典 | 关平 · 经典 |
| [C17](hero-portraits/batches/C17.csv) | 其余经典及界限突破等 | 25 | 25 | 刘封 · 经典 | 王甫赵累 · 经典 |
| [C18](hero-portraits/batches/C18.csv) | 其余经典及界限突破等 | 25 | 25 | 糜夫人 · 经典 | 界姜维 · 经典 |
| [C19](hero-portraits/batches/C19.csv) | 其余经典及界限突破等 | 25 | 25 | 界孟获 · 经典 | 陈到 · 经典 |
| [C20](hero-portraits/batches/C20.csv) | 其余经典及界限突破等 | 25 | 25 | 魏延 · 经典 | 谋孙尚香 · 经典 |
| [C21](hero-portraits/batches/C21.csv) | 其余经典及界限突破等 | 25 | 25 | SP关羽 · 经典 | SP庞德 · 经典 |
| [C22](hero-portraits/batches/C22.csv) | 其余经典及界限突破等 | 25 | 25 | SP曹仁 · 经典 | 郭淮 · 经典 |
| [C23](hero-portraits/batches/C23.csv) | 其余经典及界限突破等 | 25 | 25 | 曹真 · 经典 | 崔琰 · 经典 |
| [C24](hero-portraits/batches/C24.csv) | 其余经典及界限突破等 | 25 | 25 | 张昌蒲 · 经典 | 绝尘妙才 · 经典 |
| [C25](hero-portraits/batches/C25.csv) | 其余经典及界限突破等 | 25 | 25 | 星周不疑 · 经典 | 界夏侯惇 · 经典 |
| [C26](hero-portraits/batches/C26.csv) | 其余经典及界限突破等 | 25 | 25 | 界张辽 · 经典 | 骥李典 · 经典 |
| [C27](hero-portraits/batches/C27.csv) | 其余经典及界限突破等 | 25 | 25 | 苏越 · 经典 | 兴诸葛诞 · 经典 |
| [C28](hero-portraits/batches/C28.csv) | 其余经典及界限突破等 | 14 | 14 | 疑荀彧 · 经典 | 魔曹操 · 经典 |
| [G01](hero-portraits/batches/G01.csv) | 国战 | 25 | 25 | 吴景 · 国战 | 界黄盖 · 国战 |
| [G02](hero-portraits/batches/G02.csv) | 国战 | 25 | 25 | 陆逊 · 国战 | 君袁绍 · 国战 |
| [G03](hero-portraits/batches/G03.csv) | 国战 | 25 | 25 | 张绣 · 国战 | 刘琦 · 国战 |
| [G04](hero-portraits/batches/G04.csv) | 国战 | 25 | 25 | 界廖化 · 国战 | 界魏延 · 国战 |
| [G05](hero-portraits/batches/G05.csv) | 国战 | 25 | 25 | 祝融 · 国战 | 李典 · 国战 |
| [G06](hero-portraits/batches/G06.csv) | 国战 | 25 | 25 | 臧霸 · 国战 | 崔琰 · 国战 |
| [G07](hero-portraits/batches/G07.csv) | 国战 | 10 | 10 | 曹冲 · 国战 | 夏侯霸 · 国战 |
| [D01](hero-portraits/batches/D01.csv) | 1V1 | 25 | 25 | 孙尚香 · 1V1 | 界颜良文丑 · 1V1 |
| [D02](hero-portraits/batches/D02.csv) | 1V1 | 25 | 25 | 界张角 · 1V1 | 界夏侯渊 · 1V1 |
| [D03](hero-portraits/batches/D03.csv) | 1V1 | 3 | 3 | 界曹仁 · 1V1 | 王基 · 1V1 |
| [F01](hero-portraits/batches/F01.csv) | 巅峰及使命分支 | 25 | 25 | 濮阳兴 · 巅峰 | 周处 · 使命成功 |
| [F02](hero-portraits/batches/F02.csv) | 巅峰及使命分支 | 20 | 20 | 朱绩 · 使命成功 | 谋孙尚香 · 使命失败2 |
| [X01](hero-portraits/batches/X01.csv) | 集合页和特殊条目待核 | 25 | 25 | 孙邵（罪辞） · 经典 | 谋张郃（巧变） · 经典 |
| [X02](hero-portraits/batches/X02.csv) | 集合页和特殊条目待核 | 8 | 8 | 贾逵（忠佐） · 经典 | 牛金 · 1V1 |
| [Z01](hero-portraits/batches/Z01.csv) | 武将分类单列补充 | 1 | 1 | 吕虔 · 经典 | 吕虔 · 经典 |
