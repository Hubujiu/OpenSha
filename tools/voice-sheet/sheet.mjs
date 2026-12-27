import { pack } from "../../standard/pack.ts";

// 仅给首次登记的牌面提供试读文案。已有台本和读音一律从原表保留。
const drafts = new Map([
  ["杀", ["出招！", "chū zhāo"]],
  ["火杀", ["烈焰起！", "liè yàn qǐ"]],
  ["雷杀", ["雷霆落！", "léi tíng luò"]],
  ["闪", ["避开！", "bì kāi"]],
  ["桃", ["来颗桃。", "lái kē táo"]],
  ["酒", ["满上！", "mǎn shàng"]],
  ["过河拆桥", ["撤桥！", "chè qiáo"]],
  ["顺手牵羊", ["顺手取来。", "shùn shǒu qǔ lái"]],
  ["决斗", ["来较量！", "lái jiào liàng"]],
  ["借刀杀人", ["借刀一用。", "jiè dāo yí yòng"]],
  ["无中生有", ["计上心头。", "jì shàng xīn tóu"]],
  ["无懈可击", ["此计难成！", "cǐ jì nán chéng"]],
  ["铁索连环", ["铁索相连。", "tiě suǒ xiāng lián"]],
  ["火攻", ["举火！", "jǔ huǒ"]],
  ["万箭齐发", ["齐射！", "qí shè"]],
  ["南蛮入侵", ["南境告急！", "nán jìng gào jí"]],
  ["桃园结义", ["同饮此杯。", "tóng yǐn cǐ bēi"]],
  ["五谷丰登", ["好收成！", "hǎo shōu cheng"]],
  ["闪电", ["电光乍现！", "diàn guāng zhà xiàn"]],
  ["乐不思蜀", ["乐而忘返。", "lè ér wàng fǎn"]],
  ["兵粮寸断", ["粮道已断！", "liáng dào yǐ duàn"]],
]);

function blank(name, family) {
  const [line, reading] = drafts.get(name) ?? [name, "待核"];
  return {
    牌名: name, 类别: family, 候选短句: line, 读音提示: reading,
    文案: {授权状态: "待核", 来源记录: ""},
    录音: {授权状态: "待核", 来源记录: "", 录音编号: ""},
    验收状态: "待验收", 备注: "",
  };
}

function faces(cards) {
  const all = new Map();
  for (const {name, family} of cards) {
    if (typeof name !== "string" || !name.trim() || !["基本","锦囊","延时","装备"].includes(family))
      throw Error("牌表含无效的牌名或类别");
    if (all.has(name) && all.get(name) !== family) throw Error("牌表同名异类：" + name);
    all.set(name, family);
  }
  return new Map([...all].filter(([, family]) => family !== "装备"));
}

// 拒绝有歧义的输入，避免拼错列名后在重建时悄悄丢失数据。
function checkFields(value, template, location) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error(location + "应为对象");
  for (const key of Object.keys(template)) {
    if (!Object.hasOwn(value, key)) throw Error(location + "缺少" + key);
    if (typeof template[key] === "object") checkFields(value[key], template[key], location + key);
    else if (typeof value[key] !== "string") throw Error(location + key + "应为文本");
  }
  if (Object.keys(value).length !== Object.keys(template).length)
    throw Error(location + "含未识别字段，请核对列名或将补充说明写入备注");
}

function hasRecord(value) {
  const text = value.normalize("NFKC").replace(/[\p{P}\p{Z}\s]/gu, "");
  return /[\p{L}\p{N}]/u.test(text) &&
    !/^(?:待核|待补|无|暂无|暂缺|未填|未录|未提供|未知|缺少|NA|TBD|NULL|NONE)(?:录音|来源|授权|记录|依据|编号|读音|文件|凭据|材料)*$/iu.test(text);
}

function checkStatus(row) {
  const name = row.牌名;
  for (const key of ["候选短句", "读音提示"]) {
    if (!row[key].trim()) throw Error(name + "缺少" + key);
  }
  for (const key of ["文案", "录音"]) {
    const {授权状态: status, 来源记录: source} = row[key];
    if (!["待核", "已授权", "未授权"].includes(status)) throw Error(name + key + "授权状态无效");
    if (status !== "待核" && !hasRecord(source)) throw Error(name + key + "缺少来源记录，请保持待核");
  }
  const id = row.录音.录音编号;
  if ((row.录音.授权状态 === "已授权" || id.trim()) && !hasRecord(id))
    throw Error(name + "缺少录音编号");
  if (!["待验收", "需修改", "通过"].includes(row.验收状态)) throw Error(name + "验收状态无效");
  if (row.验收状态 === "通过" && (row.文案.授权状态 !== "已授权" ||
      row.录音.授权状态 !== "已授权" || !hasRecord(row.读音提示) || !hasRecord(row.候选短句)))
    throw Error(name + "须先核对读音，文案及录音均已授权后才能通过验收");
}

// 只在生成时补齐缺行。两种操作都拒绝失去牌表对应关系的旧记录。
export function reconcile(rows, {fillMissing = false, cards = pack} = {}) {
  if (!Array.isArray(rows)) throw Error("清单应为 JSON 数组");
  const expected = faces(cards);
  const existing = new Map();
  const template = blank("", "");
  for (const [i, row] of rows.entries()) {
    const location = "第 " + (i + 1) + " 行";
    checkFields(row, template, location);
    const name = row.牌名;
    if (!expected.has(name)) throw Error(location + "为未知牌面或装备");
    if (existing.has(name)) throw Error("重复牌面：" + name);
    if (row.类别 !== expected.get(name)) throw Error(name + "类别与牌表不符");
    checkStatus(row);
    existing.set(name, row);
  }
  return [...expected].map(([name, family]) => {
    if (existing.has(name)) return existing.get(name);
    if (!fillMissing) throw Error("清单缺少牌面：" + name);
    return blank(name, family);
  });
}
