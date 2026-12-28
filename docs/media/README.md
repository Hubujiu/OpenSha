# 已有武将语音成果

本次将原 PR [#21](https://github.com/Hubujiu/OpenSha/pull/21) 和 [#22](https://github.com/Hubujiu/OpenSha/pull/22) 的 **34 条原创试音**实际取回 main 的 `art/voice/hero/`，共四个版本：王濬、羊祜、界周仓、界张嶷。

每条的原提交、版本、事件地址、字幕、录次、文件摘要与原始授权说明见[逐条清单](voice-candidates.json)。导入时实际逐字节核对原记录的 SHA-256，并校验单声道 24 kHz PCM16 文件头。未重新生成声音、未取第三方游戏录音。

原交付明确记载为 Sound 原创虚构普通话声线、CC BY 4.0，仅提交成片，未提交私人声线或母带。录音仍保留原 `approved=false`：逐字听审与最终设备播放尚未完成；没有把保存文件误记成全部技能已自动配音。现有游戏音效、装备报牌和配乐不受影响。

在当前 `ui/hero-voice.ts` 的精确公开事件路由中，经过录音听审后才能登记对应地址。取消、私有选择、存档恢复等保持不重播。原始制作记录随累计实现保存在 `docs/tasks/hero-bundles/H1.md` 与 `H2.md`。
