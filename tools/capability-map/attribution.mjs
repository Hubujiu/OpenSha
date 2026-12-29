import assert from 'node:assert/strict';
import {distinct,exact,index,words} from './shared.mjs';

// A skill reference inside a common switch, helper, or internal state name
// need not own the constructor. Keep the raw AST site and give the reviewer
// the reason for excluding it from the direct reading of that skill.
const exceptions=[
  ['兵略','discard flag','neighbor','飞军先弃牌并计次，随后才检查兵略。'],
  ['再起 双雄 涉猎','draw','alternative','拒绝替换时进入正常摸牌分支。'],
  ['制衡','endurance flag draw payment','homonym','这里的构造点来自极略调用制衡。孙权的同类支付和摸牌另由主动程序处理。'],
  ['奇制','payment','neighbor','进趋根据奇制次数补足差额或要求支付。'],
  ['奇袭','damage logSkill strategy','homonym','摧克的内部状态也叫奇袭。甘宁只用查询转换牌面。'],
  ['完杀','endurance flag','homonym','神司马懿的极略支付和解除流程。贾诩的完杀只参与救援许可检查。'],
  ['巧变','ability launch provision','neighbor','阶段入口还处理神速和橘。巧变不执行其中的虚拟杀或橘结算。'],
  ['巨象','draw','neighbor','南蛮收尾中摸牌属于酋首。'],
  ['放逐 集智','endurance','homonym','极略选用同名子能力时还需支付忍。'],
  ['无谋','ability damage flag gift payment','neighbor','共享暴怒分发与支付辅助函数。无谋只会扣暴怒或失去体力。'],
  ['烈刃','flag','neighbor','拼点分支明确排除了烈刃的次数标记。'],
  ['神愤 绽火','gift','neighbor','共同支付函数也能交给他人。这里只进入弃牌分支。'],
  ['英魂','loseMaxHp','neighbor','孙策觉醒的减上限属于魂姿，随后才检查英魂。'],
  ['酋首','gain','neighbor','南蛮收尾中获得剩余材料属于巨象。'],
  ['鞬出','flag','neighbor','共用移牌选项只在奇制分支记录次数。'],
  ['鬼才','endurance flag logSkill','homonym','极略的改判与其他子能力共用决定函数。鬼才程序独立处理牌区和改判。'],
  ['鬼道','endurance','neighbor','同一改判窗口还可以进入极略。'],
];

export function attribution(skills,effects){
  const notes=index(exceptions.flatMap(([keys,kinds,relation,reason])=>words(keys).flatMap(key=>
    words(kinds).map(kind=>({key,kind,relation,reason})))),x=>x.key+'/'+x.kind,'constructor note');
  const seen=new Set();
  for(const skill of skills){
    const {key}=skill;
    skill.staticLinks=skill.effectKinds.map(kind=>{
      const producers=skill.producerRefs[kind]??[];
      const backend=skill.executableRules.filter(r=>r.backend.includes(kind)).map(r=>r.id);
      const id=key+'/'+kind,note=notes.get(id);
      if(note){
        assert(producers.length,'No constructor to review '+id);
        seen.add(id);
      }
      const inContext=skill.context.some(c=>c.split('.')[0]===kind);
      assert(inContext||backend.length||note||kind==='logSkill','Review new skill/Effect association '+id);
      return {kind,producers,backend,inContext,...(note?{relation:note.relation,reason:note.reason}:{})};
    });
    // Published command candidates are derived only from the corresponding
    // typed calls. Retain the unfiltered list under commandCandidates.
    const commands=skill.staticLinks.flatMap(link=>{
      if(link.relation)return [];
      const e=effects.find(e=>e.kind===link.kind);
      return link.producers.flatMap(i=>e.producers[i].viaAtomic??[]);
    });
    skill.contextCommands=distinct(commands);
  }
  exact(notes.keys(),seen,'Unused constructor notes');
}
