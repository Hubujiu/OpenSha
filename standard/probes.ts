/** Historical names identify headless test fixtures. The keys keep
 * different rules with the same display name separate in the audit. */
import type { General } from "../engine/cards.ts";

export const bindings={
  drlt_yongsi:"庸肆",drlt_weidi:"伪帝",nzry_kuizhu:"溃诛",nzry_zhizheng:"掣政",nzry_lijun:"立军",
  nzry_juzhan:"拒战",dcwanglie:"往烈",
  nzry_feijun:"飞军",nzry_binglve:"兵略",nzry_huaiju:"怀橘",nzry_yili:"遗礼",nzry_zhenglun:"整论",
  drlt_zhengu:"镇骨",xinfu_zuilun:"罪论",xinfu_fuyin:"父荫",
  xinshensu:"神速",shuangxiong:"双雄",qiaobian:"巧变",beige:"悲歌",duanchang:"断肠",
  tuntian:"屯田",zaoxian:"凿险",
  zhiji:"志继",jiang:"激昂",hunzi:"魂姿",zhiba:"制霸",xiangle:"享乐",fangquan:"放权",ruoyu:"若愚",
  qizhi:"奇制",jinqu:"进趋",zhijian:"直谏",guzheng:"固政",jianchu:"鞬出",mashu:"马术",tiaoxin:"挑衅",
  huoshou:"祸首",zaiqixx:"再起",twqiushou:"酋首",juxiang:"巨象",lieren:"烈刃",
  xingshang:"行殇",fangzhu:"放逐",songwei:"颂威",haoshi:"好施",dimeng:"缔盟",
  bazhen:"八阵",huoji:"火计",kanpo:"看破",lianhuan:"连环",oldniepan:"涅槃",
  duanliang:"断粮",jiezi:"截辎",luanji:"乱击",xueyi:"血裔",
  wansha:"完杀",weimu:"帷幕",luanwu:"乱武",jushou:"据守",
  jiuchi:"酒池",roulin:"肉林",benghuai:"崩坏",baonue:"暴虐",
  gzyinghun:"英魂",quhu:"驱虎",jieming:"节命",xinkuanggu:"狂骨",qimou:"奇谋",
  hongyan:"红颜",retianxiang:"天香",releiji:"雷击",guidao:"鬼道",huangtian:"黄天",
  tianyi:"天义",qiangxix:"强袭",xinliegong:"烈弓",
} as const;

function profile(name:string,faction:General["faction"],gender:General["gender"],hp:number,
  ...ids:(keyof typeof bindings)[]):General {
  return {name,faction,gender,hp,skills:ids.map(id=>bindings[id])};
}

export const probes:readonly General[]=[
  profile("卧龙诸葛亮","蜀","男",3,"bazhen","huoji","kanpo"),
  profile("庞统","蜀","男",3,"lianhuan","oldniepan"),
  profile("徐晃","魏","男",4,"duanliang","jiezi"),
  profile("袁绍","群","男",4,"luanji","xueyi"),
  profile("贾诩","群","男",3,"wansha","weimu","luanwu"),
  profile("曹仁","魏","男",4,"jushou"),
  profile("董卓","群","男",8,"jiuchi","roulin","benghuai","baonue"),
  profile("孙坚","吴","男",4,"gzyinghun"),
  profile("荀彧","魏","男",3,"quhu","jieming"),
  profile("魏延","蜀","男",4,"xinkuanggu","qimou"),
  profile("小乔","吴","女",3,"hongyan","retianxiang"),
  profile("张角","群","男",3,"releiji","guidao","huangtian"),
  profile("太史慈","吴","男",4,"tianyi"),
  profile("典韦","魏","男",4,"qiangxix"),
  profile("黄忠","蜀","男",4,"xinliegong"),
  profile("孟获","蜀","男",4,"huoshou","zaiqixx","twqiushou"),
  profile("祝融","蜀","女",4,"juxiang","lieren"),
  profile("曹丕","魏","男",3,"xingshang","fangzhu","songwei"),
  profile("鲁肃","吴","男",3,"haoshi","dimeng"),
  profile("张昭张纮","吴","男",3,"zhijian","guzheng"),
  profile("王基","魏","男",3,"qizhi","jinqu"),
  profile("庞德","群","男",4,"mashu","jianchu"),
  profile("姜维","蜀","男",4,"tiaoxin","zhiji"),
  profile("孙策","吴","男",4,"jiang","hunzi","zhiba"),
  profile("刘禅","蜀","男",3,"xiangle","fangquan","ruoyu"),
  profile("邓艾","魏","男",4,"tuntian","zaoxian"),
  profile("夏侯渊","魏","男",4,"xinshensu"),
  profile("颜良文丑","群","男",4,"shuangxiong"),
  profile("张郃","魏","男",4,"qiaobian"),
  profile("蔡文姬","群","女",3,"beige","duanchang"),
  profile("王平","蜀","男",4,"nzry_feijun","nzry_binglve"),
  profile("陆绩","吴","男",3,"nzry_huaiju","nzry_yili","nzry_zhenglun"),
  profile("郝昭","魏","男",4,"drlt_zhengu"),
  profile("诸葛瞻","蜀","男",3,"xinfu_zuilun","xinfu_fuyin"),
  profile("严颜","蜀","男",4,"nzry_juzhan"),
  profile("陈到","蜀","男",4,"dcwanglie"),
  profile("袁术·雷","群","男",4,"drlt_yongsi","drlt_weidi"),
  profile("孙亮","吴","男",3,"nzry_kuizhu","nzry_zhizheng","nzry_lijun"),
];
