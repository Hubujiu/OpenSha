# 立绘对照册

这是逐图检查用的离线页面。图鉴原画放左侧，选用稿放右侧。可以按姓名、版本键、批次、状态筛选，切换全部稿次、深浅底与 112×160 卡位。点击图片放大，按左右键翻页。原始 PNG 的留白按主体 Alpha ≥ 128 测量。卡位展示的缩放不会改变原稿或测量结果。

## 使用

按[逐将任务](../../../docs/tasks/hero-portraits.md)核对图鉴与来源，再按 [Studio 流程](../../../.agents/skills/opensha-art/references/studio.md)准备本地评审目录。在项目根目录运行以下命令，将示例中的 `../review` 换成自己的工作目录。

```sh
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/art/atlas/index.mjs ../review C11 C12
node --test tools/art/atlas/index.test.mjs
```

工作目录在仓库外。需要以下文件，目录名和版本键区分大小写。

| 相对路径 | 内容 |
| --- | --- |
| `eval/skill.png` | 从仓库复制的[孙尚香定稿](../../../.agents/skills/opensha-art/references/studio-sun.png)，文件内容须一致 |
| `reference/C11.json` | 以版本键为属性名的对象，逐条记录下表所列的来源信息。每个批次单独一份 |
| `reference/originals/<版本键>.jpg` | 实际查看并传入的版本原画，也接受 PNG 或 WebP |
| `studio-review/<版本键>.png` | 本地无字 2∶3 透明评审图 |
| `studio-review/<版本键>.json` | 本次实际使用的图像生成参数 |
| `studio-review/<版本键>.record.json` | 逐图对照结果 |

在 `studio-review/` 中生成 `index.html` 和 `atlas.json`。再次运行会更新两份报告。用浏览器打开页面。图片保留在相对路径下，页面不会自动下载素材，只有点击出处链接才访问图鉴。对照册包含本地评审资料，不能公开发布。请勿上传图鉴原图、无分发许可的试稿或含私人路径的参数文件。

## 来源信息

| 字段 | 核对方法 |
| --- | --- |
| `id`、`batch`、`name`、`version`、`article`、`rev` | 分别对应[总索引](../../../docs/tasks/hero-portraits/roster.csv)中的版本键、批次、武将、版本、图鉴页和数字修订号 |
| `page`、`verified` | 图鉴页面的数字编号及是否核对通过。页面与版本必须相符 |
| `status`、`reason` | `matched` 表示已找到对应原画。`placeholder` 占位、`missing` 缺图、`scope` 范围未定时写明原因并暂停。其余待核实的记录可用 `review` |
| `candidate`、`artist`、`url` | 以“文件:”开头的准确图鉴文件名、该版本署名、原画地址。无署名时留空，不能借用其他版画师 |
| `original`、`digest`、`width`、`height` | 原画在 originals 下的文件名、原始字节的 SHA-256、实际宽高 |
| `checkedCard`、`cards` | 若异版共图或文件名无法直接表明版本，必须核对具体版面，设为 true 并记录版面数组。每项写明 `version`、`alt`（文件名）、`url`、`story`（页面标出的姓名和版本数组，无该字段时填空数组）。不得从名字相同推断可以复用 |

## 生成与修订

首稿的实际参数包含 `prompt`、`transparent_background`（true）和 `referenced_image_paths`（先该版原画，后风格定稿）。工具对照路径记录与本地内容，不读取参数里任意指定的外部文件。遇到图鉴标注的后缀与真实格式不同，可在核对同一文件的内容摘要后用 `priorFile` 记录原文件名 `name`、摘要 `digest` 与改名说明 `note`。保留生成时的原始参数。

人物记录须有 `face`、`build`、`pose`、`palette`、`contrast`、`scene`、`review` 七项。分别写骨相、身量、动作与握点、主色与光向、近似角色区别、场景和与原画的实际差异。明显错绘加 `needsRevision: true`。

局部修订保留首稿，新增 `<版本键>-r2.png` 和对应的参数文件，后续依次递增。人物记录中的 `selected` 填选用文件名（不含扩展名），`firstReview` 写首稿复核意见，`review` 写选稿意见。也可在 `revisions/<组号>/first/`、`second/` 等子目录中保存原有同名三件套，并在顶层放选用稿。按实际顺序记录每次传入的原画和待修稿。

对照册检查输入记录、文件、尺寸和版本的一致性。自动检查无法判断实际构图、角色辨识或权利归属。待复核和待修都不计入已交付。人物母稿、透明人物层、纸底层、正式许可及人工验收按任务书单独登记。

## 按选稿原位拆分

此流程在本地把已经选定的静态评审稿拆成互补的两层。先查看该版图鉴原画与选稿，再只按选稿标注二值蒙版。人物、贴身器具、坐骑和必要的前景遮挡归白区。背景及可见金线归黑区。前后景交错时沿现有边界分配，包括被人物挡住的框线、衣带间透出的天空和落在衣甲上的雪点。保留选稿的截口，不补画被挡住的部位。

使用与选稿等大的 8 位单通道灰度 PNG，黑为 0，白为 255，蒙版没有 Alpha 通道和中间灰阶。选稿须为 8 位 RGBA PNG。在仓库外已有的 `layers/<版本键>/` 下指定一个尚不存在的 `split` 目录。以下示例假设选稿是何进的首稿，实际路径以该版当前选稿为准。

```sh
node tools/art/atlas/split.mjs ../review/studio-review/msgs-2865-classic.png ../review/mask.png ../review/studio-review/layers/msgs-2865-classic/split
```

工具写出 `figure.png`、`paper.png` 和 `mask.png`，拒绝覆盖已有目录。白区中透明度非零的像素逐通道复制到人物层，其余全部交给原位纸底，包括全透明像素下的 RGB。另一层在对应位置的四个通道均为零。脚本重新解码 PNG，逐像素验证颜色、透明度、遗漏和重叠。核对的是解码后的数据，PNG 的压缩字节和元数据可以不同。原位纸底在人形区域透明，不能拿补全背景替换它。

查看两层后在 `split/review.json` 填写以下内容，最后再重建对照册。

| 字段 | 内容 |
| --- | --- |
| `id`、`name`、`method` | 图鉴版本键、图鉴页名、固定值 `rgba-partition-v1` |
| `source_sha256`、`selection_sha256` | 该版图鉴原画及选稿的实际文件摘要 |
| `mask_sha256`、`figure_sha256`、`paper_sha256` | 本次蒙版、人物层、原位纸底各自的文件摘要 |
| `figure`、`paper`、`review`、`status` | 两层各自的内容说明、分层复核意见及“待复核”或“需修改” |
| `basis` | 直接标注选稿时填 `selection-only`，无需生成或登记补全背景 |
| `seed_figure_sha256`、`underpaint_sha256` | 仅在采用下述已有分层试稿辅助定位时填写，分别对应上一级的试稿人物和补全背景，此时省略 `basis` |

网页原尺寸叠放互补图层后再统一缩放，防止画布缩小时边缘出现细缝。点击“拆看图层”可换看各层，另可从记录中查看二值蒙版。像素一致仅证明对应坐标可精确还原选稿。即使一块盔甲分错了层，合成也可能完全一致。须逐项比对原画与选稿，另将人物、纸底各自放大检查。独立复核、授权与验收分别记录。

## 已有分层试稿

当本地已有单独生成的试稿时，为该版建立 `studio-review/layers/<版本键>/`。在其中放置 `figure.png`、`paper.png` 和各自同名的真实参数 JSON。两图与选稿同尺寸，均须是透明 PNG。分层以当前选稿为依据，局部调整时可同时参考原画。重做某一层时可将首稿 PNG 和参数放在同目录的 `first/` 下。

两层齐备、实图已核对后，最后写入 `review.json`。具体字段如下。

| 字段 | 内容 |
| --- | --- |
| `id`、`name` | 版本键和图鉴页名 |
| `source_sha256`、`selection_sha256` | 实际版本原画、当前选稿的 SHA-256 |
| `figure_sha256`、`paper_sha256` | 本轮两份独立 PNG 的 SHA-256 |
| `figure`、`paper` | 这两层各自保留的内容 |
| `review`、`status` | 对照结论、未决差异及“待复核”或“需修改” |

未提供原位拆分记录时，“拆看图层”将当前选稿与两层按原坐标叠放的结果并排显示，也可单独查看人物或纸底。按 Alpha ≥ 128 对比两侧轮廓，交并比是两边共有的主体像素数除以任一边属于主体的像素数。相同轮廓内部也可能存在不同的人物、握点和背景，须继续目检。请特别核对发丝、衣带、原本被遮住的纸底、破框处以及截断的长杆与圆角。工具不会修改原图或自动认定分层合格。

没有 `review.json` 的在制图层不参加报告。分层记录的版本、选稿、来源、文件摘要或画幅不符时构建报错，避免错用另一版的图层。任一层留白不足或标为“需修改”，该行显示为“待修”。更换选稿后须重新核对分层。

## 独立复核

选定画稿和两层后，可在 `studio-review/inspection/<版本键>.json` 保存另一位复核者对这组图片的意见。用分层记录中的 `id`、`name` 和四项 SHA-256 字段指定本次实际查看的原画、选稿、人物和纸底。使用原位拆分时，还要登记实际核对的二值蒙版摘要 `mask_sha256`。若有补全背景，另填 `underpaint_sha256`。换稿、改动分层或版本不符时，对照册拒绝沿用旧意见。保留旧版复核记录时请另存到本地存档目录。

- `face`、`clothes`、`pose`、`props`、`camera`、`scene` 逐项写下相貌体态、冠服、姿势、器物握持、取景裁切、背景光向与原画的异同。
- `review` 和 `layerReview` 分列选稿与分层问题。`imageStatus` 和 `layerStatus` 分别填写“待复核”或“需修改”。任何一项需改，列表都标为待修。人工验收和权利核验仍需单独进行。
- 有记录时，展开逐图记录下的“独立复核”查看。缺少独立意见的旧目录可以照常浏览。
