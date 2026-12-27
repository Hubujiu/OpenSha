# 武将语音公共事件接线（候选）

本候选只准备游戏程序的真实事件→目录→设备请求链路。不含新录音，不改 UI，
也不是任何武将语音、图片或整体验收。当前获批目录为空。

## 事件来源

- 仅经典身份 pilot 和真实 pairs 排位 pilot（排位配置结构以 I2 候选为准）；
  接线使用 App 成功提交后的公开 Perspective，不从武将名、技能名、手牌、
  未确认选择或隐私状态推断语音。
- 印刷技能以精确版本、技能 ID、来源 printed 和分支匹配现有 origin；
  钟会排异使用真实 sk-265 授予来源，要求自立已消耗且来源属于当前武将。
  SP孙尚香枭姬只接受 h108a 实际公布的 derived/sk-3007/base；
  该引擎事件已有隔离试验，不表示身份/排位已接入该版本。
  泛化 granted 或其他 derived 不存在可验证的公开来源时拒绝，不能靠名称补齐。
- 生命周期使用已有最后一次选将、确认阵亡、真实结算事件，附带精确的公开
  版本快照 voiceOrigins；不增加事件序号。sourceId=hero、branchId=base
  与现有交付字幕地址相同。开场和胜负平只路由本地玩家一次，
  阵亡只路由已确认事件中的武将；无公开精确版本、搭档或隐藏状态时拒绝。
  中间选将不附带任何身份信息，隐藏技能发出时移除 origin。
  无入场或复活专门事件的其他模式不推断、不补发。
- 当前固定 I 基线没有 I2 的 ranked 字段；voiceMode 对 I2 的 pairs + 
  contest-pairs-pilot-* + ranked General 结构已准备，并在配对开局的
  非隐藏分支接线。真正 I2 集成仍须合并候选、重新运行排位实际整局和保存恢复；
  此 PR 不修改 I2 分支。

## 目录与播放器

- 生产目录仍是空、审定才可登记。每个条目精确地址、录次、音源和字幕外，
  必须有匹配 SHA-256 元数据与许可凭据；二进制摘要、本地文件和权利仍需
  #50 的独立音频清单/人工审核，不能把填写字段当作许可证明。
  仅测试可注入明确标明的夹具，绝不可登记为生产素材。
- voicePlayback 用实际 NSH AudioPlayer 处理 request、promise accepted、
  end/error 与取消；只有宿主真正 playing 回调才发出 started=true 和同步字幕。
  已知 NSH 接口在此实现只有 play promise 和 end/error，**不产生 playing 或字幕**；
  后续宿主若提供真实回执，可接 playing 回调并由 #50 绑定真实音频摘要做验收。
- 每个 ticket 保留精确 VoiceAddress 和 seq；媒体内部对重建队列分配新的
  运行期 generation（不是独立验收使用的完整对局身份）。不发音、取消、
  静音、恢复、退出、快速演算和迟到回调不得重播旧事件或更新别的票据。
- 通用牌效果声音保留，无命中不伪造武将语音。设备端实际播放、音画同步、
  真实录音授权和独立试听仍是阻塞，不能计为任何正式完成。

## 复验

`nsh test tests/hero-voice.test.ts tests/hero-voice-route.test.ts tests/hero-voice-lifecycle.test.ts`
与 `node tools/ci.mjs code`；生命周期测试使用固定身份实际接受的决策走完整局，
验证 opening/death/result 以及恢复不重播，其目录为空。路由/宿主测试为无音频
假播放器，不证明真实声音。#50 的独立音频驱动保留其固定历史队列快照，
迁移至本候选时使用实际新 queue 源、精确新候选摘要重新出报告。
