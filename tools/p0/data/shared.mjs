// These selectors have explicit comparisons, but another part of the same
// dispatcher carries out the state change or opens the next choice.
export const shared = [
  ["mouCao.reduce","h4b-mou-cao.mouCaoStep","No 治世 to remove","p.mouMarks=n-1","奸雄四个阶段共用入口。排除回收、回收询问与减标询问后，复核治世仍有余量，扣一枚并播报。"],
  ["privateCompare.owner","h2-yang-compare.compareStep","const r=seal(","g.privateCompare=r.pending","扞难首次提交时检查尚无首牌，密封发动者所选手牌，保存待比记录，转由对方密选。"],
  ["qianCompare.owner","h2-qian.qianStep","const r=seal(","g.qianCompare=r.pending","势吓首次提交时检查尚无首牌，密封发动者所选手牌，保存待比记录，转由对方密选。"],
  ["forecast.大雾","weather.forecast","if(cards.length){","emit(g,{type:\"discard\",actor,card});","选星和选人完成后复核实体与目标去重。非狂风分支写入 fog 名单并保留已有风，随后逐张弃星。"],
  ["matching.七星","deposits.matching","if(e.done){","else if(hand.length)emit","确认后调用 swapDeposits 交换整组手牌与星。非鸿举分支仅在实际交换时播报。"],
  ["mask.亮出","masks.mask","const hero=revealable(","announce(g,actor,\"化身\")","先关闭声明窗口。未选保留则验证持有和可借技能，再据原武将重建性别、势力与技能列表。"],
  ["mask.回合结束","masks.mask","const choices:Option[]=[],start=","pick(g,actor,\"化身 · \"","结束时按收尾优先级列出可用化身，已有化身时可保留。记下当前窗口并由本人选择。"],
];
