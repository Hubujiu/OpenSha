# 武将转绘试稿

[应用内浏览与整合记录](runtime-review.md) · [交接与复验](HANDOFF.md) · [技能说明](../../.agents/skills/opensha-art/SKILL.md) · [图鉴](https://wiki.biligame.com/msgs/武将图鉴) · [素材范围](../../ASSETS.md)

用 `nsh run tests/Studio.tsx` 打开独立评审入口，进入 **图鉴 → 立绘**，可逐张查看以下 21 张现有选稿，切换深浅底和 112×160 卡位。界面显示准确的版本、原画师及评审状态。同一入口还恢复了 [B01 四位神将](../tasks/hero-portraits/deliveries/B01/README.md)的原创母稿及独立图层，共有 25 幅现有成品可见。这些评审稿保留原有素材许可，未进入五人局试玩包。

三轮共 21 张透明 PNG，每张 1024×1536。点击武将名查看选稿，点击原画版本查看图鉴。提示词记录包含原画链接和画师署名。所有转绘使用内置 ImageGen，初稿先输入角色原图，再输入[孙尚香风格样稿](../../.agents/skills/opensha-art/references/studio-sun.png)。后续局部修订使用上一版，刘备修订时也参照了原画。

![三轮武将试稿，按下表顺序从左到右排列](overview.jpg)

**6 张**四边留足 3%，其余 **15 张**留白偏窄。没有主体触及画布外沿。留边按 alpha ≥ 128 的轮廓计算，和画框内的截断分开判断。所有试稿均待美术及使用权限复核，已绑定应用内评审图鉴，未绑定对局数据。

## 首轮 · 人物与服饰

| 武将 | 图鉴原画 | 原画师 | 记录 | 留边 | 观察 |
| --- | --- | --- | --- | --- | --- |
| [甄姬](portraits/zhenji.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%94%84%E5%A7%AC) | KayaK | [首稿](prompts/zhenji.md) | 偏窄 | 保留白裘、紫藤与坐姿，右手下方的水面倒影越框。 |
| [荀彧](portraits/xunyu.png) | [荀令留香](https://wiki.biligame.com/msgs/%E8%8D%80%E4%BB%A4%E7%95%99%E9%A6%99*%E8%8D%80%E5%BD%A7) | NOVART | [首稿](prompts/xunyu.md) | 偏窄 | 回望与书箱清楚，林间逆光较弱。 |
| [界张飞](portraits/jiezhangfei.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%95%8C%E5%BC%A0%E9%A3%9E) | SONGQIJIN | [复跑](prompts/jiezhangfei.md) | 偏窄 | 同词第二稿。蛇矛和马鬃越框，伸出的手指仍需复核。 |

## 第二轮 · 骑战、持械和静景

| 武将 | 图鉴原画 | 原画师 | 记录 | 留边 | 观察 |
| --- | --- | --- | --- | --- | --- |
| [谋赵云](portraits/mouzhaoyun.png) | [经典形象](https://wiki.biligame.com/msgs/%E8%B0%8B%E8%B5%B5%E4%BA%91) | 匠人绘 | [修订](prompts/mouzhaoyun.md) | 充足 | 收回红带，骑手、白马和枪作为整体调整。 |
| [界马超](portraits/jiemachao.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%95%8C%E9%A9%AC%E8%B6%85) | 木美人、张帅、KayaK | [首稿](prompts/jiemachao.md) | 偏窄 | 握缰清晰，马嘴比原图更醒目。 |
| [甘宁](portraits/ganning.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%94%98%E5%AE%81) | KayaK | [首稿](prompts/ganning.md) | 偏窄 | 扛刀和船帆保留，眼角疤痕变淡。 |
| [太史慈](portraits/taishici.png) | [经典形象](https://wiki.biligame.com/msgs/%E5%A4%AA%E5%8F%B2%E6%85%88) | Tuu | [首稿](prompts/taishici.md) | 偏窄 | 双戟角度分明，柄端略虚。 |
| [周瑜](portraits/zhouyu.png) | [英姿白袍](https://wiki.biligame.com/msgs/%E8%8B%B1%E5%A7%BF%E7%99%BD%E8%A2%8D*%E5%91%A8%E7%91%9C) | depp | [首稿](prompts/zhouyu.md) | 充足 | 横笛与水面倒影完整，笛端轻微出框。 |
| [大乔](portraits/daqiao.png) | [绝世之姿](https://wiki.biligame.com/msgs/%E7%BB%9D%E4%B8%96%E4%B9%8B%E5%A7%BF*%E5%A4%A7%E4%B9%94) | 凝聚永恒 | [修订](prompts/daqiao.md) | 偏窄 | 加强披风和剑尖出框，修正金线穿发。 |

## 第三轮 · 透视、光源和双人构图

| 武将 | 图鉴原画 | 原画师 | 记录 | 留边 | 观察 |
| --- | --- | --- | --- | --- | --- |
| [吕布](portraits/lvbu.png) | [经典形象](https://wiki.biligame.com/msgs/%E5%90%95%E5%B8%83) | KayaK | [修订](prompts/lvbu.md) | 充足 | 补全月牙戟左刃，恢复深绛披风和暗甲。 |
| [黄忠](portraits/huangzhong.png) | [经典形象](https://wiki.biligame.com/msgs/%E9%BB%84%E5%BF%A0) | KayaK | [修订](prompts/huangzhong.md) | 充足 | 弓梢与箭尾分开，近处握弓拳仍略大。 |
| [界黄盖](portraits/jiehuanggai.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%95%8C%E9%BB%84%E7%9B%96) | G.G.G. | [首稿](prompts/jiehuanggai.md) | 充足 | 铁链和火箭清楚，按膝手拇指被遮挡。 |
| [曹操](portraits/caocao.png) | [魏武霸业](https://wiki.biligame.com/msgs/%E9%AD%8F%E6%AD%A6%E9%9C%B8%E4%B8%9A*%E6%9B%B9%E6%93%8D) | 三叠纪 | [首稿](prompts/caocao.md) | 偏窄 | 盔脊和兽肩突出，右侧红旗尾也越过画框。 |
| [司马懿](portraits/simayi.png) | [鹰视狼顾](https://wiki.biligame.com/msgs/%E9%B9%B0%E8%A7%86%E7%8B%BC%E9%A1%BE*%E5%8F%B8%E9%A9%AC%E6%87%BF) | 宋其金 | [首稿](prompts/simayi.md) | 偏窄 | 月下狼影可辨，检查袖毛后的杖杆轴线。 |
| [刘备](portraits/liubei.png) | [织屦编芒](https://wiki.biligame.com/msgs/%E7%BB%87%E5%B1%A6%E7%BC%96%E8%8A%92*%E5%88%98%E5%A4%87) | 砚对溪华 | [修订](prompts/liubei.md) | 偏窄 | 横图取编鞋主景，恢复竹林逆光。 |
| [黄月英](portraits/huangyueying.png) | [经典形象](https://wiki.biligame.com/msgs/%E9%BB%84%E6%9C%88%E8%8B%B1) | KayaK | [修订](prompts/huangyueying.md) | 充足 | 移除裙摆金线，保留竹林萤火和帽影。 |
| [蔡文姬](portraits/caiwenji.png) | [经典形象](https://wiki.biligame.com/msgs/%E8%94%A1%E6%96%87%E5%A7%AC) | SoniaTang | [修订](prompts/caiwenji.md) | 偏窄 | 分离披帛与长发，右侧发梢接近边界。 |
| [王异](portraits/wangyi.png) | [经典形象](https://wiki.biligame.com/msgs/%E7%8E%8B%E5%BC%82) | 木美人 | [首稿](prompts/wangyi.md) | 偏窄 | 近拳和斜向剑势清楚，剑身中段有小凸起。 |
| [颜良文丑](portraits/yanliangwenchou.png) | [经典形象](https://wiki.biligame.com/msgs/%E9%A2%9C%E8%89%AF%E6%96%87%E4%B8%91) | KayaK | [修订](prompts/yanliangwenchou.md) | 偏窄 | 补画银甲武将的收拳、红甲武将的角与靴尖。 |
| [张昭张纮](portraits/zhangzhaozhanghong.png) | [经典形象](https://wiki.biligame.com/msgs/%E5%BC%A0%E6%98%AD%E5%BC%A0%E7%BA%AE) | 废柴男 | [修订](prompts/zhangzhaozhanghong.md) | 偏窄 | 补出近景拇指，复核掌面朝向。 |
| [关兴张苞](portraits/guanxingzhangbao.png) | [经典形象](https://wiki.biligame.com/msgs/%E5%85%B3%E5%85%B4%E5%BC%A0%E8%8B%9E) | HOOO | [修订](prompts/guanxingzhangbao.md) | 偏窄 | 补出前臂与握柄，需核对横杆和弧刃的归属。 |
