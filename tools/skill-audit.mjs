// Offline reference inventory. No imports, execution, prose, voices or
// artwork from third-party packs. Exact IDs are keys, not behavior proofs.
import assert from "node:assert/strict";
import {existsSync,readFileSync,readdirSync,mkdirSync,writeFileSync} from "node:fs";
import {join,resolve} from "node:path";
import {actors} from "../standard/lab.ts";
import {bindings} from "../standard/probes.ts";
const reference="8bacf20aa4be118c50b573678a53b12bf7e34280";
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
// Learned abilities can share a title with an initial ability but have
// different rules. jixi isn't an initial entry at this reference revision.
const learned={rejizhi:"集智",reguanxing:"观星",reyingzi:"英姿",rejijiang:"激将"};
const derived={jilue:"极略",chanyuan:"缠怨",drlt_huairou:"怀柔",jixi:"急袭",qingce:"清侧"};
export const mapped=new Map(Object.entries({...ids,...bindings,...learned}));
const read=file=>readFileSync(file,"utf8");
export function cases(xml) {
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
  console.log("Checked exact test IDs for "+mapped.size+" initial skill keys and "+Object.keys(derived).length+" acquired-only keys.");
  return evidence;
}

function characterBlocks(file) {
  // Read only one named, tab-indented object at a time, including
  // conditional Jin packs. Any new syntax fails closed for manual review.
  const text=read(file).replace(/\/\*[\s\S]*?\*\//g,"").replace(/\/\/[^\n]*/g,"");
  const rows=[];
  const pattern=/^\t(?:get )?([^:\r\n()]+?)(?::\s*(?:new Character\()?|\(\) )\{([\s\S]*?)^\t\}\)?,?/gm;
  for(const hit of text.matchAll(pattern)){
    const owner=hit[1].replaceAll('"',"").trim(), body=hit[2];
    if(!/^\s*sex:/m.test(body))continue;
    const fields=Array.from(body.matchAll(/^\s*skills:\s*([^\n]*)/gm),m=>m[1].trim().replace(/,$/,""));
    assert.ok(fields.length===1 || (!fields.length && owner==="key_umi2"),file+" "+owner+" missing array");
    const raw=fields[0]??"[]";
    assert.match(raw,/^(?:(?:bool|jinEx) \? )?\[[^\]]*\](?: : \[[^\]]*\])?$/,file+" "+owner);
    const skills=new Set();
    for(const m of raw.matchAll(/\[[^\]]*\]/g)){
      for(const id of JSON.parse(m[0])){
        assert.match(id,/^[\p{L}\d_]+$/u);
        skills.add(id);
      }
    }
    rows.push({owner,skills:[...skills],variants:raw.includes("?")});
  }
  assert.equal(rows.length,(text.match(/^\s*sex:/gm)??[]).length,file+" unparsed entry");
  return rows;
}

export function inventory(root){
  const base=join(root,"apps/core"),normal=join(base,"character"),national=join(base,"mode/guozhan/src/character");
  const packs=new Map();
  const add=(pack,path)=>packs.set(pack,[...(packs.get(pack)??[]),...characterBlocks(path)]);
  if(existsSync(normal)){
    for(const dir of readdirSync(normal).sort()){
      const file=join(normal,dir,"character.js");
      if(existsSync(file))add(dir,file);
    }
    for(const f of readdirSync(national).sort())if(f.endsWith(".js")&&!["intro.js","sort.js"].includes(f))add("guozhan",join(national,f));
  }else{
    for(const f of readdirSync(root).sort()){
      const main=/^character-(.+)-character\.js$/.exec(f);
      if(main)add(main[1],join(root,f));
      if(/^mode-guozhan-src-character-(?!intro|sort).*\.js$/.test(f))add("guozhan",join(root,f));
    }
  }
  assert.equal(packs.size,27,"Use the pinned checkout "+reference);
  const assigned=[...packs].flatMap(([pack,rows])=>rows.map(r=>({...r,pack})));
  const all=new Set(assigned.flatMap(r=>r.skills));
  const summary=rows=>{
    const keys=[...new Set(rows.flatMap(r=>r.skills))];
    const bound=keys.filter(id=>mapped.has(id)).length;
    return {entries:rows.length,bindings:rows.reduce((n,r)=>n+r.skills.length,0),keys:keys.length,bound,unmapped:keys.length-bound};
  };
  const counts=Object.fromEntries([...packs].map(([key,rows])=>[key,summary(rows)]));
  assert.equal(counts.standard.unmapped,0);
  assert.ok([...mapped.keys()].every(k=>all.has(k)));
  return {assigned,report:{reference,totals:summary(assigned),packs:counts,learned:Object.keys(learned),acquiredOnly:Object.keys(derived)}};
}

if(import.meta.main){
  const root=resolve(process.argv[2]??".nsh/reference"),out=resolve(process.argv[3]??".nsh/ci/skill-audit");
  const proof=cases(read(".nsh/ci/reports/headless.xml"));
  const {assigned,report}=inventory(root);
  mkdirSync(out,{recursive:true});
  const data=["pack\tentry\tskill_id\tconditional\tlocal_name\ttests"];
  for(const {pack,owner,skills,variants} of assigned){
    for(const id of skills)data.push([pack,owner,id,Number(variants),mapped.get(id)??"",(proof.get(id)??[]).join(" | ")].join("\t"));
  }
  writeFileSync(join(out,"bindings.tsv"),"\uFEFF"+data.join("\n")+"\n");
  writeFileSync(join(out,"counts.json"),JSON.stringify(report,null,2)+"\n");
  console.log(report.totals,report.packs.standard);
}
