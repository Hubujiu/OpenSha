# OpenSha 协作

从最新的 main 建分支。使用 gh 创建 PR，等待 OpenSha CI，通过 PR 更新 main。不要直推 main、绕过检查或擅自发布新版本。

当前只维护本地五人身份局，一名真人和四名本机 AI。只保留长期分支 main，临时分支在 PR 合入后清理。采用当前主线的水墨启动页、宴席大厅和第五稿牌桌。以 `docs/roster.md` 作为唯一武将准入与待办表，含争议或未对齐技能的精确版本整组暂缓。按 `docs/mvp-status.md` 的固定 Noname 规则做行为对照，不引入运行时依赖、源码缓存、素材或自动迁移工具。安装与试编目录不能自动扩大产品范围。

旧分支已按 `docs/consolidation/branches.json` 保全原提交历史。祖先可达性不表示候选功能已启用；历史合并可能使旧分支显示 already up to date。继续候选时先读 `docs/consolidation/decisions.md`，在最新 main 上选取具体改动，通过新 PR 验证，不要整树覆盖当前产品。清理分支前使用保全门禁重新核对最新远端 SHA。

涉及武将、插画、纸牌材质或印签时使用仓库的 `$opensha-art`。武将立绘默认按 Studio 的孙尚香疾跑定稿绘制，保持平滑低噪点、半写实国风、近 3D 立体感和破框层次。旧水墨人物方案已停用。图鉴批次必须逐版打开原画并与定稿一起作图，缺图先待核，禁止按文字补画。第五稿供纸牌布局、纸材与印签参考。人物和战斗状态分层，详情见 `.agents/skills/opensha-art/SKILL.md`。

按改动运行 `node tools/ci.mjs art`、`code` 或 `proof`。修改规则时维护 Lean 源码与导出结果的一致性。不要让 UI 执行说明文字或读取完整私有局面。PR 不要求重复做像素级界面验收。
