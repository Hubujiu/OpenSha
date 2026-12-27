# 透明立绘留白检查

从仓库根目录使用 Node 24 和 `tools/art` 已有的 Sharp。检查在本地逐张读取原图，只向标准输出写报告，不改图、不裁切、不上传，也不更新画风基准。

```sh
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/art/margins/index.mjs --help
node tools/art/margins/index.mjs "立绘 甲.png" "立绘 乙.png"
node tools/art/margins/index.mjs --json --alpha 128 -- "-试稿.png"
```

把示例文件名换成实际路径。选项 `--alpha N` 接受 1 到 255 的整数，默认 128。路径以短横线开头时，在文件列表前加 `--`。传多个文件时按输入顺序逐个报告，单个失败不会中止后续检查。

在仓库里可以直接试读下面的文件。夏侯惇母稿为 RGB，预期返回 `no-alpha` 和退出码 1。

```sh
node tools/art/margins/index.mjs --json style-review/masters/xiahou.png
```

## 读报告

16 位 PNG 保留原始 Alpha 判断是否全透明，阈值和四角数值取高 8 位。默认将 Alpha ≥ 128 的所有像素计入主体。各边余量是从画布边缘到首个主体像素之间的空白列数或行数。左、右各除以原图宽度，上、下各除以原图高度。判定使用整数比较 `100 × 余量 ≥ 3 × 对应尺寸`。例如 1024×1536 的图左右各需至少 31 px，上下各需至少 47 px。

| Status | 含义 |
| --- | --- |
| `pass` | 四边均达到 3% |
| `tight` | 至少一边不足 3%，所有边均有余量 |
| `touching` | 至少一边余量为零，查看 Touching 列 |
| `transparent` | 所有像素 Alpha 均为零 |
| `below-threshold` | 有非零 Alpha，但没有像素达到阈值 |
| `no-alpha` | PNG 缺少透明通道 |
| `not-png` | 可识别的其他文件格式 |
| `decode-error` | 路径不可读或图像无法解码，附错误信息 |

表格用像素和百分比表示左、上、右、下余量。Narrowest 按**比例**列出所有并列最窄边。若四舍五入会掩盖不足，表格显示 `<3%`。Corners 依次列出左上、右上、左下、右下的 Alpha 值，预期均为零。低于阈值的角点仅供复核。

`--json` 输出 `{alphaThreshold, minimumRatio, results}`。每项含原始路径 `file`、`status`、原图 `width` 和 `height`、四边 `margins`、最窄边 `narrowest`、触边 `touching` 和四角 `cornerAlpha`。例如 `margins.left` 为 `{"pixels":3,"ratio":0.03}`，比例不做展示舍入。无法量取时 `margins` 为 `null`，两个边名数组为空。无法解码时另有 `error`。

退出码 0 表示全部通过或显示帮助，1 表示至少一张未通过或无法检查，2 表示命令行参数错误。可在已有目录下重定向保存 JSON，例如 `> .nsh/portrait-margins/report.json`。

## 在检查脚本中复用

从仓库根目录的 ES 模块导入，不会启动命令行。两个接口均返回上述单图结果，调用方自行关联文件名。无效参数会抛出异常，坏图会返回状态。

```js
import {measurePng, measureRgba} from "./tools/art/margins/index.mjs";

// 也可直接传入 PNG 文件的 Buffer。
const master = await measurePng("style-review/masters/xiahou.png");
console.log(master.status); // no-alpha

// 行优先、每像素四字节、无行填充的 RGBA8。坐标从零开始。
const rgba = new Uint8Array(100 * 200 * 4);
rgba[(6 * 100 + 3) * 4 + 3] = 128;
rgba[(193 * 100 + 96) * 4 + 3] = 255;
const result = measureRgba(rgba, 100, 200, {alphaThreshold: 128});
console.log(result.status, result.narrowest); // pass，四边均为 3%
```

`measureRgba` 支持 Buffer、Uint8Array 和 Uint8ClampedArray。若需要区分缺少 Alpha 的源图，直接使用 `measurePng`，避免解码时自行补入全不透明的通道。

工具仅检查几何边界。发丝、烟雾、刀尖是否完整，人物与内框的遮挡、手势、画风与授权仍需人审。轮廓完整但留白偏窄时，可在显示层等比缩到 94% 并居中。若手指或刀尖已截断，应修订原画。

## 验证

```sh
node --test tools/art/margins/index.test.mjs
node tools/ci.mjs art
```

第一条命令用内存合成图和临时 PNG 验证 API、表格、JSON、退出码与源图完整性。第二条运行仓库现有的美术检查。两项独立执行。
