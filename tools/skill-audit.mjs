// Match the local skill roster to directed passing JUnit cases.
// Exact IDs distinguish local versions and acquired abilities.
import assert from "node:assert/strict";
import {actors} from "../standard/lab.ts";
import {bindings} from "../standard/probes.ts";
const ids = {
  stdxiaoguo:"骁果",xunxun:"恂恂",wangxi:"忘隙",stdshushen:"淑慎",shenzhi:"神智",stdkuangfu:"狂斧",
  jianxiong:"奸雄",hujia:"护驾",fankui:"反馈",guicai:"鬼才",ganglie:"刚烈",tuxi:"突袭",luoyi:"裸衣",
  tiandu:"天妒",yiji:"遗计",luoshen:"洛神",qingguo:"倾国",rende:"仁德",jijiang:"激将",wusheng:"武圣",
  paoxiao:"咆哮",guanxing:"观星",kongcheng:"空城",longdan:"龙胆",mashu:"马术",tieji:"铁骑",jizhi:"集智",
  qicai:"奇才",zhiheng:"制衡",jiuyuan:"救援",qixi:"奇袭",keji:"克己",kurou:"苦肉",yingzi:"英姿",
  fanjian:"反间",guose:"国色",liuli:"流离",qianxun:"谦逊",lianying:"连营",xiaoji:"枭姬",jieyin:"结姻",
  qingnang:"青囊",jijiu:"急救",wushuang:"无双",lijian:"离间",biyue:"闭月",yaowu:"耀武",reyicong:"义从",
  xinfu_jijie:"机捷",xinfu_jiyuan:"急援",rewangzun:"妄尊",retongji:"同疾",
};
// Learned abilities can share a title with an initial ability but use
// different local rules. Acquired-only abilities are checked separately.
export const learned={rejizhi:"集智",reguanxing:"观星",reyingzi:"英姿",rejijiang:"激将"};
export const derived={jilue:"极略",chanyuan:"缠怨",drlt_huairou:"怀柔",jixi:"急袭",qingce:"清侧"};
export const mapped=new Map(Object.entries({...ids,...bindings,...learned}));
export function cases(xml,verbose=true) {
  assert.ok(xml.includes("<testcase")&&!/<(failure|error|skipped)\b/.test(xml),"Expected a passing suite");
  const tests=Array.from(xml.matchAll(/<testcase classname="([^"]+)" name="([^"]+)"/g),m=>[m[1],m[2]]);
  const skills=new Set([...actors.flatMap(h=>h.skills),...Object.values(derived)]);
  const evidence=new Map();
  for(const [id,skill] of [...mapped,...Object.entries(derived)]){
    assert.ok(skills.has(skill),"No actor for "+id);
    const hits=tests.filter(([,name])=>name.includes(skill) && name.includes("["+id+"]"))
      .map(([file,name])=>file+" / "+name);
    assert.ok(hits.length,"No directed passing test for "+id+" ("+skill+")");
    evidence.set(id,hits);
  }
  if(verbose)console.log("Checked exact test IDs for "+mapped.size+" initial skill keys and "+Object.keys(derived).length+" acquired-only keys.");
  return evidence;
}
