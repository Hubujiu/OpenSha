# 五人本地试玩：交付与验证

## 范围

本轮交付五人本地身份局：1 名玩家、4 名本机 AI、25 名现有武将、162 张实体牌。新局固定五人，保留选将、操作、响应、托管接管、存档与终局。其它模式和迁移实验保存为后续成果。

开发基线：`b4d4f4d220772b09362a5d91a15752358bebba99`。这是开发试玩构建，不创建 GitHub Release，不修改 `nsh.json` 版本号。

## 本轮验证

最终整合者补齐提交与 CI 证据。未完成项保持待验证，历史分支结果不计入本次。

| 项目 | 实际结果 | 证据与待补项 |
| --- | --- | --- |
| 最终整合提交 | 待提交 | 待记录完整 SHA |
| 本地代码检查 | 通过 | `node tools/ci.mjs code`：类型检查通过；594/594 NSH 测试，27.6 秒；音频校验与 CLI 测试通过；总计 32.8 秒 |
| 五人完整应用用例 | 通过本地 NSH 用例 | 从空存档到 201 次操作的终局；最终提交待固定 |
| Web 五人完整应用用例 | 真实浏览器通过 | Chrome for Testing 159.0.8154.112；使用 `nsh test App.test.tsx --target web` 指定实际浏览器并筛选 `a five-player game completes`，1/1 通过，29.5 秒；这是整局专项，不是全套 Web 用例 |
| OpenSha CI | 待最终整合树验证 | 待记录 run URL、checkout SHA 与实际检查 |
| Windows 试玩目录 | 待 CI 构建与验证 | `opensha-five-player-windows` |
| Web 试玩目录 | 本地打包成功，CI 与浏览器验证待补 | `nsh package --target web` 已构建；最终产物及实际启动结果待记录 |
| 对应源码目录 | 待 CI 生成 | `opensha-five-player-source`，保留许可和构建清单 |
| Noname 完整交接归档 | 文件树重建通过 | [manifest](../archive/noname-mapping-20261228.manifest.json) |

归档重建只保证成果保存完整，不是迁移运行验收。各平台构建成功和实际交互测试分别记录，不相互替代。旧档兼容与替换保护应覆盖旧模式恢复后新局固定五人、取消选将及保存失败保护。

## 产物

在 [OpenSha 工作流](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)对应成功运行的 Artifacts 获取三个试玩产物。以包内清单和本次源码提交为准；未生成时不提供不存在的下载链接。

Windows 保留完整便携目录，Web 静态目录通过 HTTP 加载。对应源码与同次 Windows/Web 构建来自同一已提交树。

## 已保留的迁移成果

归档提交 `f0e21832552530b82dedf38b0250eaac10e9ebfe`。补丁保存 95 个文件变更：94 个新增，1 个原文件修改。在临时独立 Git index 中从基线应用后得到：

```text
6683506d77074caa38a21fc1f729a3acd84b8dad
```

该 tree 与原 handoff 一致。补丁、原交接、blob 清单和隔离恢复步骤见[归档目录](../archive/README.md)。

## 下一步

本轮交付完成后只逐批补武将。每批实际选将、技能、恢复和终局通过后开放；更多玩法、全量兼容和全量新媒体仍保留在后续队列。
