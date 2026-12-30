import {contracts,commit} from './contracts.mjs';
import {hash} from '../coverage-input.mjs';
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const docs=new URL('../../../docs/unified/',import.meta.url);
const rows=contracts(),all=rows.flatMap(r=>r.rows),diff=rows.filter(r=>r.rows.some(x=>x.differs));
const link='https://github.com/libnoname/noname/blob/'+commit+'/';
const summary=rows.length+' 项绑定，'+all.length+' 个局部输入，'+diff.length+' 项出现 '+all.filter(x=>x.differs).length+' 个差异。';
const lines=['# P0 绑定契约','',summary+'其余仅在列出的输入内一致。原登记状态保留在[旧判读](adjudication.md)。',
 '','以 [noname 固定提交](https://github.com/libnoname/noname/tree/'+commit+') 中相应技能的行为解释歧义。按版本选择对应实现，将预期条件转写为独立函数，实际值来自 OpenSha 安装参数、合法动作或宿主函数。未运行完整 noname 对局。原四项的预期值均未改变。',
 '','[全部输入、输出、宿主位置和指纹](contracts.json) · [可执行入口](../../tools/skill-materials/witness/contracts.mjs)','',
 '运行 `node tools/skill-materials/witness/publish-contracts.mjs` 可离线重放。每个输入另有两个对照，将实际值换成预期应消除差异，注入不同类型的输出应触发差异。对照仅验证比较逻辑。','',
 '局部构造的事件、窗口或座位状态未必能从正常开局抵达。尤其裸衣的非固定零张摸牌只证明对应函数边界存在差别。奸雄按所选谋曹操版本计算，材料和参考实现的摸牌数不同。请按下列前提解释差异，不能外推整技一致率。',''];
for(const p of rows){
 const n=p.rows.filter(r=>r.differs).length;
 const ref=p.reference.match(/apps\/core\/[\w/.-]+#L\d+/)?.[0];
 assert(ref,p.reference);
 lines.push('## '+p.index+' '+p.name+'（差异 '+n+'/'+p.rows.length+'）','',
 '[材料修订 '+p.revision+'](https://wiki.biligame.com/msgs/index.php?oldid='+p.revision+') · [参考实现]('+link+ref+')','',
 p.unit+'。'+p.explain,'',p.reference,'');
 const x=p.rows.find(r=>r.differs);
 if(x)lines.push('输入 `'+JSON.stringify(x.input)+'`，预期 `'+JSON.stringify(x.expected)+'`，实际 `'+JSON.stringify(x.actual)+'`。','');
}
const out={'contracts.json':JSON.stringify({commit,rows},null,2)+'\n','contracts.md':lines.join('\n')};
for(const [name,content] of Object.entries(out)){
 const path=new URL(name,docs);
 if(process.argv.includes('--publish'))writeFileSync(path,content);
 else assert.equal(hash(readFileSync(path,'utf8')),hash(content),name);
}
console.log(summary);
