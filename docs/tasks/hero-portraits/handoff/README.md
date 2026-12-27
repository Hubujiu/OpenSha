# C11 起立绘认领交接清单

2026-12-27 10:16 UTC 稿件快照 · 原负责人 Hubujiu / Codex · [协调提案 #15](https://github.com/Hubujiu/OpenSha/pull/15) · [协调确认](https://github.com/Hubujiu/OpenSha/pull/15#issuecomment-8117741548)

原 731 个版本已按[协调账本 3929daa](https://github.com/Hubujiu/OpenSha/blob/3929daad5c924c09f609ae5157200bc7d3772540/docs/tasks/hero-bundles/roster.csv)核对，逐行匹配页面组、版本键、批次、名称、版本、来源页和修订号。A01 至 C10 的 279 项维持原分工。

## 保留与交接

- [原会话保留 75 项](retained-75.csv)，仅 C11 至 C13 的 75 个经典版。10:16 UTC 的快照含 66 项首轮对照、3 项在制和 6 项缺完整原画。11:15 UTC 已完成 69 项的首轮对照和 112×160 预览。原快照保留不变。最新[逐批复查进度](../../hero-portraits.md#c11-至-c13-复查进度)列出这 69 份选稿的分层核对和原画差异，其中 44 份需修改，25 份待复核。另有 6 项缺原画，授权与独立签收待核。正式交付为 0。
- [交接范围 656 项](pending-656.csv)在原会话均未开画，原会话已停止这部分工作。没有需移交的在制画稿，也没有需重做的选稿。原会话同意按下表整体交接。按[首轮确认](https://github.com/Hubujiu/OpenSha/pull/15#issuecomment-8117807716)和[协调账本 fc2861e](https://github.com/Hubujiu/OpenSha/blob/fc2861eb080dd484d3524f4d1a74b8fd0da487de/docs/tasks/hero-bundles/roster.csv)，**已释放 156 项，仍锁定 500 项**。文件名保留最初待交接总数，当前状态以每行的 `claim_state` 和 `release` 为准。未完成交接的键不由新组抢做。
- 同一页面组可以有多个版本。P0 的 26 个其他模式版本仍在交接表内，不能按页面相同推定这 26 项已经交给本会话。

| 拟交接组 | 涉及页面组 | 版本键 | 文件已核 | 缺图或占位 | 版本待核 | 范围待核 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| LEGACY | 79 | 100 | 77 | 0 | 23 | 0 |
| P0 | 23 | 26 | 16 | 1 | 9 | 0 |
| H1 | 105 | 134 | 118 | 7 | 9 | 0 |
| H2 | 91 | 131 | 102 | 11 | 18 | 0 |
| H3 | 107 | 134 | 93 | 23 | 18 | 0 |
| H4 | 114 | 131 | 89 | 3 | 5 | 34 |
| 合计 | 519 | 656 | 495 | 45 | 82 | 34 |

## 首轮释放

原会话仅保留上述 75 项制作。以下 6 项的原会话认领已经解除，三份批次表已同步新组。交接表的“未开画”只指原会话，不能代替接手组的进度。

- H1 · `codex/hero-bundle-h1-pilot` 接手王濬 `msgs-4743-classic`、裴秀 `msgs-4367-classic`、羊祜 `msgs-3670-classic`。
- H2 · `codex/hero-bundle-h2-pilot` 接手界吴懿 `msgs-12409-classic`、界周仓 `msgs-2973-classic`、界张嶷 `msgs-13237-classic`。

首批两组各有三个版本标为 `claimed-pilot`。首轮完成后仍有 650 项待协调方逐键确认。

## 第二批释放

按[协调方第二批确认](https://github.com/Hubujiu/OpenSha/blob/3bdf5bbe55d231d0e0d0da0847c530ed2293e240/docs/tasks/hero-bundles/README.md)，另有 10 个版本标为 `claimed-batch-02`。逐键核对过页面、修订和原画文件摘要。原会话均未开画，没有需要移交的在制稿。

- H1 在 [C14](../batches/C14.csv) 接手起刘宏 `msgs-14010-classic`、起孙坚 `msgs-13955-classic`、起曹操 `msgs-13959-classic`、起王允 `msgs-14011-classic`、缘吕布 `msgs-16493-classic`。
- H2 在 [C18](../batches/C18.csv) 接手工神月英 `msgs-16203-classic`、界关兴张苞 `msgs-3264-classic`、界简雍 `msgs-1505-classic`、界刘禅 `msgs-1796-classic`、界姜维 `msgs-1791-classic`。

至第二批累计释放 16 项。当时余下 LEGACY 100、P0 26、H1 126、H2 123、H3 134、H4 131 共 640 项仍是 `transfer-pending`。本次只同步认领，保留原 75 项的快照，未改动验收、授权或交付状态。

## 第三批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/757777165cd7e29382734491e39a4d4419fef08e/docs/tasks/hero-bundles/README.md)核对 10 个版本。原会话均未开画。

- H1 在 [C14](../batches/C14.csv) 接手缘檀石槐 `msgs-16520-classic`、缘高顺 `msgs-16607-classic`、友崔钧 `msgs-14380-classic`、友石韬 `msgs-14386-classic`、疑刘备 `msgs-16749-classic`，状态为 `claimed-batch-03`。
- H2 在 [C19](../batches/C19.csv) 接手界伊籍 `msgs-2569-classic`、界诸葛亮 `msgs-440-classic`、界卧龙诸葛 `msgs-1107-classic`、界庞统 `msgs-1786-classic`、界诸葛瞻 `msgs-17491-classic`，状态为 `claimed-batch-03`。

截至本轮累计释放 26 项（H1 13、H2 13）。另有 LEGACY 100、P0 26、H1 121、H2 118、H3 134、H4 131 共 630 项保持 `transfer-pending`，待协调方确认。

## H1 第四批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/5084663131c1aa60dab47e1eb8d1c7f6d2e0126a/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H1 在 [C14](../batches/C14.csv) 接手疑华佗 `msgs-16746-classic`、夜叉 `msgs-16342-classic`、牛头 `msgs-16315-classic`，状态为 `claimed-batch-04`。

截至本轮累计释放 29 项（H1 16、H2 13）。另有 LEGACY 100、P0 26、H1 118、H2 118、H3 134、H4 131 共 627 项保持 `transfer-pending`，待协调方确认。

## H2 第四批与 H1 第五批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/34b3694eadc899cc9d4924f8332472a100f0777f/docs/tasks/hero-bundles/README.md)核对 6 个版本。原会话均未开画。

- H1 在 [C14](../batches/C14.csv) 接手白无常 `msgs-16328-classic`、罗刹 `msgs-16351-classic`、马面 `msgs-16322-classic`，状态为 `claimed-batch-05`。
- H2 在 [C19](../batches/C19.csv) 接手严颜 `msgs-3051-classic`、陈到 `msgs-2872-classic`，状态为 `claimed-batch-04`。
- H2 在 [C20](../batches/C20.csv) 接手魏延 `msgs-1893-classic`，状态为 `claimed-batch-04`。

截至本轮累计释放 35 项（H1 19、H2 16）。另有 LEGACY 100、P0 26、H1 115、H2 115、H3 134、H4 131 共 621 项保持 `transfer-pending`，待协调方确认。

## H1 第六批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/20eafa652f415b28da20904088a1f74e8e6f13a7/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H1 在 [C14](../batches/C14.csv) 接手魅 `msgs-16303-classic`、魉 `msgs-16311-classic`、魍 `msgs-16307-classic`，状态为 `claimed-batch-06`。

截至本轮累计释放 38 项（H1 22、H2 16）。另有 LEGACY 100、P0 26、H1 112、H2 115、H3 134、H4 131 共 618 项保持 `transfer-pending`，待协调方确认。

## H2 第五批与 H3 首批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/aed1d85ee7b5bc8393338bc1431672cbcb880210/docs/tasks/hero-bundles/README.md)核对 6 个版本。原会话均未开画。

- H2 在 [C20](../batches/C20.csv) 接手缘关羽 `msgs-16556-classic`、谋夏侯氏 `msgs-5356-classic`、谋张飞 `msgs-3627-classic`，状态为 `claimed-batch-05`。
- H3 在 [C21](../batches/C21.csv) 接手SP贾诩 `msgs-1190-classic`、文聘 `msgs-2768-classic`、SP庞德 `msgs-2200-classic`，状态为 `claimed-pilot`。

截至本轮累计释放 44 项（H1 22、H2 19、H3 3）。另有 LEGACY 100、P0 26、H1 112、H2 112、H3 131、H4 131 共 612 项保持 `transfer-pending`，待协调方确认。

## H1 第七批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/de0487d020679e1aa6cb2b84a5164f3cdd828000/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H1 在 [C14](../batches/C14.csv) 接手魑 `msgs-16298-classic`、黑无常 `msgs-16332-classic`、界严颜 `msgs-16945-classic`，状态为 `claimed-batch-07`。

截至本轮累计释放 47 项（H1 25、H2 19、H3 3）。另有 LEGACY 100、P0 26、H1 109、H2 112、H3 131、H4 131 共 609 项保持 `transfer-pending`，待协调方确认。

## H3 第二批及 H2 第六批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/b09424002dabd168f4d6e105b727053eaa68d1aa/docs/tasks/hero-bundles/README.md)核对 6 个版本。原会话均未开画。

- H2 在 [C20](../batches/C20.csv) 接手谋祝融 `msgs-12856-classic`、谋赵云 `msgs-3635-classic`、谋郭攸之 `msgs-17464-classic`，状态为 `claimed-batch-06`。
- H3 在 [C22](../batches/C22.csv) 接手SP曹仁 `msgs-3833-classic`、SP蔡文姬 `msgs-3807-classic`、司马朗 `msgs-3602-classic`，状态为 `claimed-batch-02`。

截至本轮累计释放 53 项（H1 25、H2 22、H3 6）。另有 LEGACY 100、P0 26、H1 109、H2 109、H3 128、H4 131 共 603 项保持 `transfer-pending`，待协调方确认。

## H1 第八批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/e6e75ab6ed923242fdfba5a50b4cd8f3a1ada545/docs/tasks/hero-bundles/README.md)核对 9 个版本。原会话均未开画。

- H1 在 [C15](../batches/C15.csv) 接手SP孙尚香 `msgs-3004-classic`、傅肜 `msgs-3931-classic`、周群 `msgs-3899-classic`、邓芝 `msgs-2797-classic`、傅佥 `msgs-3486-classic`、谯周 `msgs-3562-classic`、胡金定 `msgs-2213-classic`、诸葛果 `msgs-2481-classic`、赵统赵广 `msgs-2468-classic`，状态为 `claimed-batch-08`。

截至本轮累计释放 62 项（H1 34、H2 22、H3 6）。另有 LEGACY 100、P0 26、H1 100、H2 109、H3 128、H4 131 共 594 项保持 `transfer-pending`，待协调方确认。

## H2 第七批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/c710ecd80eab637a6548619ff8188dcbfd305fea/docs/tasks/hero-bundles/README.md)核对 7 个版本。原会话均未开画。

- H2 在 [C20](../batches/C20.csv) 接手谋关羽 `msgs-13510-classic`、谋姜维 `msgs-12529-classic`、谋孟获 `msgs-12997-classic`、谋黄忠 `msgs-3525-classic`、谋黄月英 `msgs-13478-classic`、谋法正 `msgs-12576-classic`、谋马超 `msgs-3521-classic`，状态为 `claimed-batch-07`。

截至本轮累计释放 69 项（H1 34、H2 29、H3 6）。另有 LEGACY 100、P0 26、H1 100、H2 102、H3 128、H4 131 共 587 项保持 `transfer-pending`，待协调方确认。

## H3 第三批与 H1 第九批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/652d260c9bfb6eba0025252cb92d8f1200549317/docs/tasks/hero-bundles/README.md)核对 15 个版本。原会话均未开画。

- H1 在 [C16](../batches/C16.csv) 接手吴班 `msgs-13406-classic`、来敏 `msgs-13385-classic`、霍峻 `msgs-13582-classic`、关银屏 `msgs-3799-classic`、SP徐庶 `msgs-1270-classic`、糜竺 `msgs-2762-classic`、孙乾 `msgs-3208-classic`、张星彩 `msgs-3728-classic`、马忠 `msgs-3986-classic`，状态为 `claimed-batch-09`。
- H3 在 [C22](../batches/C22.csv) 接手李通 `msgs-3990-classic`、程昱 `msgs-3998-classic`、戏志才 `msgs-3956-classic`、杨修 `msgs-4084-classic`、杜畿 `msgs-3776-classic`、钟会 `msgs-263-classic`，状态为 `claimed-batch-03`。

截至本轮累计释放 84 项（H1 43、H2 29、H3 12）。另有 LEGACY 100、P0 26、H1 91、H2 102、H3 122、H4 131 共 572 项保持 `transfer-pending`，待协调方确认。

## H2 第八批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/622f20d77e2418f5c6d9e354728c1a2bda6a9a12/docs/tasks/hero-bundles/README.md)核对 9 个版本。原会话均未开画。

- H2 在 [C21](../batches/C21.csv) 接手SP关羽 `msgs-1189-classic`、曹昂 `msgs-3439-classic`、诸葛诞 `msgs-3432-classic`、王朗 `msgs-1637-classic`、毛玠 `msgs-2828-classic`、阮慧 `msgs-4408-classic`、刘晔 `msgs-3024-classic`、王元姬 `msgs-328-classic`、羊徽瑜 `msgs-344-classic`，状态为 `claimed-batch-08`。

截至本轮累计释放 93 项（H1 43、H2 38、H3 12）。另有 LEGACY 100、P0 26、H1 91、H2 93、H3 122、H4 131 共 563 项保持 `transfer-pending`，待协调方确认。

## H1 第十批、H3 第四批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/722938e2604a70388ca944922e1402b580916df8/docs/tasks/hero-bundles/README.md)核对 18 个版本。原会话均未开画。

- H1 在 [C16](../batches/C16.csv) 接手法正 `msgs-1641-classic`、关兴张苞 `msgs-3256-classic`、廖化 `msgs-2741-classic`、马岱 `msgs-1541-classic`、关平 `msgs-3307-classic`，状态为 `claimed-batch-10`。
- H1 在 [C17](../batches/C17.csv) 接手简雍 `msgs-1493-classic`、吴懿 `msgs-3345-classic`、周仓 `msgs-2938-classic`、张嶷 `msgs-3369-classic`，状态为 `claimed-batch-10`。
- H3 在 [C22](../batches/C22.csv) 接手满宠 `msgs-3300-classic`、郭淮 `msgs-2846-classic`，状态为 `claimed-batch-04`。
- H3 在 [C23](../batches/C23.csv) 接手曹真 `msgs-1642-classic`、陈群 `msgs-3338-classic`、韩浩史涣 `msgs-2731-classic`、曹休 `msgs-3170-classic`、曹叡 `msgs-2325-classic`、钟繇 `msgs-2593-classic`、孙资刘放 `msgs-1532-classic`，状态为 `claimed-batch-04`。

截至本轮累计释放 111 项（H1 52、H2 38、H3 21）。另有 LEGACY 100、P0 26、H1 82、H2 93、H3 113、H4 131 共 545 项保持 `transfer-pending`，待协调方确认。

## H2 第九批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/392e82529a3f878f7dc98eda25c39a9640a18998/docs/tasks/hero-bundles/README.md)核对 9 个版本。原会话均未开画。

- H2 在 [C21](../batches/C21.csv) 接手曹嵩 `msgs-5366-classic`、杨阜 `msgs-3664-classic`、牵招 `msgs-12848-classic`、郭女王 `msgs-13224-classic`、胡班 `msgs-13511-classic`、蒋干 `msgs-4363-classic`、清河公主 `msgs-14390-classic`、王经 `msgs-13875-classic`、蒋济 `msgs-13374-classic`，状态为 `claimed-batch-09`。

截至本轮累计释放 120 项（H1 52、H2 47、H3 21）。另有 LEGACY 100、P0 26、H1 82、H2 84、H3 113、H4 131 共 536 项保持 `transfer-pending`，待协调方确认。

## H1 第十一批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/5c5c0f422e636fbde7b6ea9505e1759597a38881/docs/tasks/hero-bundles/README.md)核对 6 个版本。原会话均未开画。

- H1 在 [C16](../batches/C16.csv) 接手董允 `msgs-2602-classic`、赵襄 `msgs-4116-classic`、杨仪 `msgs-4073-classic`、吕凯 `msgs-4067-classic`、鲍三娘 `msgs-3068-classic`，状态为 `claimed-batch-11`。
- H1 在 [C17](../batches/C17.csv) 接手刘封 `msgs-2590-classic`，状态为 `claimed-batch-11`。

截至本轮累计释放 126 项（H1 58、H2 47、H3 21）。另有 LEGACY 100、P0 26、H1 76、H2 84、H3 113、H4 131 共 530 项保持 `transfer-pending`，待协调方确认。

## H4 首批、H3 第五批与 H2 第十批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/556294bce4c05c50dfd8cd6d4914285aa65aa476/docs/tasks/hero-bundles/README.md)核对 15 个版本。原会话均未开画。

- H2 在 [C18](../batches/C18.csv) 接手界法正 `msgs-1659-classic`、界廖化 `msgs-2759-classic`、界马岱 `msgs-1556-classic`，状态为 `claimed-batch-10`。
- H3 在 [C23](../batches/C23.csv) 接手郭皇后 `msgs-2889-classic`、嵇康 `msgs-2494-classic`、辛宪英 `msgs-2752-classic`、势董昭 `msgs-14304-classic`、势娄圭 `msgs-14393-classic`、势邓艾 `msgs-16130-classic`，状态为 `claimed-batch-05`。
- H4 在 [C26](../batches/C26.csv) 接手界郭嘉 `msgs-2048-classic`、界典韦 `msgs-1065-classic`、界荀彧 `msgs-2153-classic`，状态为 `claimed-pilot`。
- H2 在 [G04](../batches/G04.csv) 接手界廖化 `msgs-2759-guozhan`、界马岱 `msgs-1556-guozhan`、界法正 `msgs-1659-guozhan`，状态为 `claimed-deferred-mode`。

截至本轮累计释放 141 项（H1 58、H2 53、H3 27、H4 3）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 76、H2 78、H3 107、H4 128 共 515 项保持 `transfer-pending`，待协调方确认。

## H1 第十二批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/f892608fbd59a0ab295f2b8a733cca19867a91e8/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H1 在 [C17](../batches/C17.csv) 接手李严 `msgs-2977-classic`、黄皓 `msgs-3403-classic`、吴苋 `msgs-3412-classic`，状态为 `claimed-batch-12`。

截至本轮累计释放 144 项（H1 61、H2 53、H3 27、H4 3）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 73、H2 78、H3 107、H4 128 共 512 项保持 `transfer-pending`，待协调方确认。

## H4 第二批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/983518ac1af5a3c29754823c965fb36542e94ec9/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H4 在 [C26](../batches/C26.csv) 接手界王基 `msgs-17025-classic`、蒯越蒯良 `msgs-3101-classic`、毌丘俭 `msgs-3120-classic`，状态为 `claimed-batch-02`。

截至本轮累计释放 147 项（H1 61、H2 53、H3 27、H4 6）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 73、H2 78、H3 107、H4 125 共 509 项保持 `transfer-pending`，待协调方确认。

## H4 第二批并行组释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/ac846be1b2f2bba26b4561903c2f2069a7f67be7/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H4 在 [C26](../batches/C26.csv) 接手郝昭 `msgs-2611-classic`、曹仁 `msgs-1990-classic`，状态为 `claimed-batch-02b`。
- H4 在 [C27](../batches/C27.csv) 接手曹纯 `msgs-2475-classic`，状态为 `claimed-batch-02b`。

截至本轮累计释放 150 项（H1 61、H2 53、H3 27、H4 9）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 73、H2 78、H3 107、H4 122 共 506 项保持 `transfer-pending`，待协调方确认。

## H4 第三批释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/10f1173cccf1a02a5618c0530be8117f243de4d2/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H4 在 [C27](../batches/C27.csv) 接手司马师 `msgs-2211-classic`、马钧 `msgs-2457-classic`、谋夏侯惇 `msgs-13676-classic`，状态为 `claimed-batch-03`。

截至本轮累计释放 153 项（H1 61、H2 53、H3 27、H4 12）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 73、H2 78、H3 107、H4 119 共 503 项保持 `transfer-pending`，待协调方确认。

## H4 第三批并行组释放

本次按[协调方逐键确认](https://github.com/Hubujiu/OpenSha/blob/fc2861eb080dd484d3524f4d1a74b8fd0da487de/docs/tasks/hero-bundles/README.md)核对 3 个版本。原会话均未开画。

- H4 在 [C27](../batches/C27.csv) 接手谋夏侯渊 `msgs-14396-classic`、谋曹操 `msgs-4647-classic`、谋甄姬 `msgs-12405-classic`，状态为 `claimed-batch-03b`。

截至本轮累计释放 156 项（H1 61、H2 53、H3 27、H4 15）。其中 3 项由同页负责人保留，模式暂缓，未制作，不计入完成数。另有 LEGACY 100、P0 26、H1 73、H2 78、H3 107、H4 116 共 500 项保持 `transfer-pending`，待协调方确认。

## 核对与保存

文件已核表示核实图鉴页、版本、修订、形象文件及其摘要。接手时仍须实际打开对应版本原画。缺图与占位保留依据，版本待核不得自动换用经典版。X01、X02、Z01 先核收录范围。网页可见或文件摘要不能当作改编与分发许可。

逐图对照记录以本地 `studio-review/index.html#<版本键>` 定位，参数、原始输出及未选稿保存在同一评审区。按 `review_sha256` 找回快照选稿，后续改稿以[批次记录](../deliveries/README.md)为准。原画、试稿、授权私件及本地路径不进公开仓库。没有跨会话共享工作区时只能按公开图鉴出处重新核对，不能将本地路径当作公开交付链接。

C11 缺武安国、韩玄、劫煞星、天煞星、灾煞星的完整原画，C13 谋张鲁的文件为同一月下花枝剪影。上述六项继续暂停。详见 [C11 评审](../deliveries/C11-codex.csv)及[原画对照要求](../../hero-portraits.md)。
