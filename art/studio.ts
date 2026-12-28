// Existing composite selections, displayed only in the Studio review gallery.
import zhenji from "../docs/art-studio/portraits/zhenji.png";
import xunyu from "../docs/art-studio/portraits/xunyu.png";
import jiezhangfei from "../docs/art-studio/portraits/jiezhangfei.png";
import mouzhaoyun from "../docs/art-studio/portraits/mouzhaoyun.png";
import jiemachao from "../docs/art-studio/portraits/jiemachao.png";
import ganning from "../docs/art-studio/portraits/ganning.png";
import taishici from "../docs/art-studio/portraits/taishici.png";
import zhouyu from "../docs/art-studio/portraits/zhouyu.png";
import daqiao from "../docs/art-studio/portraits/daqiao.png";
import lvbu from "../docs/art-studio/portraits/lvbu.png";
import huangzhong from "../docs/art-studio/portraits/huangzhong.png";
import jiehuanggai from "../docs/art-studio/portraits/jiehuanggai.png";
import caocao from "../docs/art-studio/portraits/caocao.png";
import simayi from "../docs/art-studio/portraits/simayi.png";
import liubei from "../docs/art-studio/portraits/liubei.png";
import huangyueying from "../docs/art-studio/portraits/huangyueying.png";
import caiwenji from "../docs/art-studio/portraits/caiwenji.png";
import wangyi from "../docs/art-studio/portraits/wangyi.png";
import yanliangwenchou from "../docs/art-studio/portraits/yanliangwenchou.png";
import zhangzhaozhanghong from "../docs/art-studio/portraits/zhangzhaozhanghong.png";
import guanxingzhangbao from "../docs/art-studio/portraits/guanxingzhangbao.png";
import { studioRecords } from "./studio-records.ts";
import { b01Records } from "./b01-records.ts";
import b673 from "../style-review/masters/portraits/msgs-673-classic.png";
import b673Figure from "../style-review/masters/portraits/layers/msgs-673-classic/figure.png";
import b673Paper from "../style-review/masters/portraits/layers/msgs-673-classic/paper.png";
import b632 from "../style-review/masters/portraits/msgs-632-classic.png";
import b632Figure from "../style-review/masters/portraits/layers/msgs-632-classic/figure.png";
import b632Paper from "../style-review/masters/portraits/layers/msgs-632-classic/paper.png";
import b649 from "../style-review/masters/portraits/msgs-649-classic.png";
import b649Figure from "../style-review/masters/portraits/layers/msgs-649-classic/figure.png";
import b649Paper from "../style-review/masters/portraits/layers/msgs-649-classic/paper.png";
import b666 from "../style-review/masters/portraits/msgs-666-classic.png";
import b666Figure from "../style-review/masters/portraits/layers/msgs-666-classic/figure.png";
import b666Paper from "../style-review/masters/portraits/layers/msgs-666-classic/paper.png";

const images: Readonly<Record<string, typeof zhenji>> = { zhenji, xunyu, jiezhangfei, mouzhaoyun, jiemachao, ganning, taishici, zhouyu, daqiao, lvbu, huangzhong, jiehuanggai, caocao, simayi, liubei, huangyueying, caiwenji, wangyi, yanliangwenchou, zhangzhaozhanghong, guanxingzhangbao };
const b01Images: Readonly<Record<string, {image: typeof zhenji; figure: typeof zhenji; paper: typeof zhenji}>> = {
  "msgs-673-classic": {image:b673,figure:b673Figure,paper:b673Paper},
  "msgs-632-classic": {image:b632,figure:b632Figure,paper:b632Paper},
  "msgs-649-classic": {image:b649,figure:b649Figure,paper:b649Paper},
  "msgs-666-classic": {image:b666,figure:b666Figure,paper:b666Paper},
};
export const studioPortraits = [
  ...studioRecords.map(record => ({ ...record, image: images[record.id], kind:"studio", layers:undefined as undefined | {figure:typeof zhenji;paper:typeof zhenji} })),
  ...b01Records.map(record => ({ ...record, image:b01Images[record.id].image, kind:"b01", layers:{figure:b01Images[record.id].figure,paper:b01Images[record.id].paper} })),
];
