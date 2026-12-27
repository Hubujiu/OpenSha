# A01 技能语音验收

以 `main@bd7d310` 为准，25 将、40 项技能见 `engine/generated.ts:6–33`。以下是静态核对结果和拟测步骤。尚未接入录音或验证播放。

- 24 项有具名 `skill`。只在当前视角能确认武将、版本、技能和来源时使用。主动技能见 `engine/skills.ts:163–220`，响应见 `engine/game.ts:207–210`，规则包公告见 `engine/triggers.ts:43–45`，统一记录见 `engine/effects.ts:64`。
- 铁骑单独看 `judge.name`。有判定结果才播，红黑均可。洛神、刚烈已有 `skill`，判定不另播。见 `engine/judge.ts:32–46,94–109`。
- 15 项待接入。反馈只有通用取牌，天妒只有获牌步骤，见 `engine/skills.ts:99–102`、`engine/judge.ts:111–115`。六项转化缺技能来源，`as` 只表示牌名，丈八蛇矛也能转为杀，见 `engine/rules.ts:115–142`、`engine/use.ts:67`、`engine/responses.ts:67–83`。其余七项为咆哮、空城、马术、奇才、救援、谦逊、无双，只影响规则计算，见 `engine/generated.ts:6`、`engine/rules.ts:65–83`、`engine/use.ts:152–185`。只允许新增已公开结算的事件。若只有私下试选，始终静默，不公开该尝试。
- 消费 `Perspective.events`，按对局和 `seq` 去重，读档从末尾继续。不得查询隐藏身份、手牌或私有选项来推测来源。见 `engine/view.ts:23–43`、`engine/model.ts:172–188`、`engine/zones.ts:28–31`。

| 可复用局面 | 模拟播放器应收到的技能请求 |
| --- | --- |
| `tests/skills.test.ts:58–67` 突袭两人，再改选正常摸牌 | 前者一次，后者零次。字幕不带手牌信息。 |
| `tests/identity.test.ts:184–202` 鬼才改判后天妒收牌 | 鬼才一次，天妒暂时静默。改成不改判则两项均静默。 |
| `tests/identity.test.ts:309–326` 无双下连续两次请求护驾 | 两次请求各一次。首轮全员拒绝时仅播首次请求。不能据双闪推断无双。 |
| `tests/skills.test.ts:136–148` 铁骑，另测黑判和放弃 | 红判和黑判各一次，放弃零次。吴将救主的回血事件不触发救援。 |
| `tests/skills.test.ts:150–162` 龙胆与 `tests/identity.test.ts:415–423` 丈八蛇矛 | 同一公开牌名不能区分全部来源，缺来源时都不播放转化技能语音。 |
