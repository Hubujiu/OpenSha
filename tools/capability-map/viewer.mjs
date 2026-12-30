// Serialized by report.mjs. Keep this function self-contained and insert
// repository data only through textContent or encoded local fragment links.
export function browse(){
  const $=s=>document.querySelector(s),m=JSON.parse($('#data').textContent);
  const nav=$('nav'),list=$('#list'),panel=$('article'),search=$('input'),filter=$('select');
  const skills=new Map(m.skills.map(s=>[s.key,s]));
  const versions=new Map(m.programs.versionCases.map(v=>[v.id,v]));
  const witnesses=new Map(m.execution?.programs.map(p=>[p.id,p])??[]);
  const statuses={different:'存在差异',unresolved:'待核实',bounded:'有界核对',narrower:'范围较窄',wider:'范围较宽'};
  const grades={candidate:'局部示例',lowering:'仅转换路径',gap:'缺见证'};
  const route={command:'命令工厂','host-queue':'续体工厂',native:'直接构造'};
  const authority={command:'绑定命令',scheduler:'调度',host:'宿主',installed:'已安装程序',training:'训练场',contest:'赛制'};
  const area={any:'所有场景',identity:'身份局',training:'训练场',contest:'赛制'};
  const venue={identity:'身份局',laboratory:'训练场',contest:'赛制'};
  const table=g=>g.formation?g.scenario+' · '+g.formation.seats.map((name,i)=>
    i===g.formation.captain?name+'（主公）':name).join('、'):g.scenario;
  const operationIds=new Map(m.operations.map(o=>[o.operation,o.id]));
  const contracts=new Map(m.operations.map(o=>[o.operation,m.effects.filter(e=>e.contract.operations.includes(o.operation)).map(e=>e.kind)]));
  const tabs={skill:'技能',effect:'Effect',operation:'操作',material:'材料',tag:'需求标签',
    concept:'语义',card:'卡牌',mode:'赛制与流程',domain:'动态来源'};
  const groups={},byId={};
  const name=p=>p.owner+' · '+p.title;
  const version=r=>r.ownerName+' · '+r.name+' / '+r.version+(r.historical?' / '+r.historical:'');
  const distinct=a=>[...new Set(a)];
  function add(tab,id,title,subtitle,item,keys,filters=[]){
    const index=[id,title,subtitle,...keys,...(item.concepts??[]).flatMap(k=>[k,byId.concept?.get(k)?.title])]
      .filter(x=>x!=null).join(' ').toLowerCase();
    const row={tab,id,title,subtitle,item,index,filters:filters.filter(Boolean)};
    (groups[tab]??=[]).push(row);
    (byId[tab]??=new Map()).set(id,row);
  }
  for(const c of m.concepts)add('concept',c.id,c.title,c.id,c,[...c.demands,...c.operations]);
  for(const p of m.profiles){
    const s=skills.get(p.key);
    const label=p.product?'产品初始':p.initial?'实验台初始':p.derivedMaterial?'产品衍生':'实验台追加';
    const names=p.ruleIds.map(n=>s.executableRules.find(r=>r.id===n));
    const hits=p.product?p.ruleIds.map(id=>witnesses.get(id)).filter(Boolean):[];
    const cases=p.ruleIds.map(id=>versions.get(id)).filter(v=>v?.key===p.key);
    add('skill',p.id,name(p),label+' · '+p.timing,p,
      [p.key,p.version,p.meaning,p.product?.qualifiedKey,...p.context,...p.ruleIds,
        ...hits.flatMap(w=>[w.first.kind,m.execution.fixtures[w.first.game].seed,m.execution.fixtures[w.first.game].scenario]),
        ...cases.flatMap(v=>[v.scope,v.earlier,v.current]),
        ...names.flatMap(r=>[...r.operations,...r.capabilities,...r.context,...r.backend]),...s.variants?.map(v=>v.kind+'.'+v.value)??[]],
      [p.product&&'产品初始',p.training&&'实验台初始',!p.initial&&'追加技能',s.inline&&'无直接构造',
        p.product&&p.product.assessment!=='bounded'&&'差异或待核',s.staticLinks.some(l=>l.reason)&&'归属例外',
        cases.length&&'新旧版本对照',hits.length&&'已有实效记录']);
  }
  for(const e of m.effects){
    const c=e.contract,issuer=authority[c.authority];
    const games=distinct(e.shapes.flatMap(s=>s.delivery?.games??[])).map(i=>m.runtime.fixtures[i]);
    const locations=distinct(games.map(g=>venue[g.domain]));
    const keys=e.shapes.flatMap(s=>[s.id,...Object.keys(s.fieldTypes),...[...s.branches,...s.parameters??[]]
      .flatMap(b=>[b.value,e.kind+'.'+b.value,e.kind+'.'+b.field+'.'+b.value])]);
    const coverage=m.runtime?' · 实战 '+e.liveShapes+'/'+e.shapes.length:' · '+e.shapes.length+' 个结构';
    add('effect',e.kind,e.kind,issuer+' · '+route[e.binding]+coverage,e,
      [e.meaning,...keys,...e.contextSkills,...e.backend,...e.rules.map(r=>r.id),...e.cards,c.authority,
        c.scope,c.family,c.command,c.obligation,...c.programIds??[],...c.operations,...c.operations.map(o=>operationIds.get(o)),
        ...games.flatMap(g=>[table(g),g.seed,venue[g.domain]])],
      [route[e.binding],'权限 · '+issuer,...locations.map(x=>'实战 · '+x),
        m.runtime&&(e.liveShapes===e.shapes.length?'全部结构有实战':'仍有结构仅探针'),
        e.shapes.length>1&&'多结构',e.shapes.some(s=>s.evidence==='typed-factory')&&'依赖工厂实参',
        e.versionRules.length&&'新旧版本对照']);
  }
  for(const o of m.operations)add('operation',o.id,o.id,o.operation+' · '+(o.suspends?'可暂停':'同步'),o,
    [o.operation,...o.reads,...o.writes,...o.skills,...o.nativeBackendKinds,...contracts.get(o.operation),...o.demands,...o.contracts],
    [o.suspends?'可暂停':'同步',o.skills.length?'有技能规则':'无技能规则',o.commands.length&&'共用命令']);
  for(const r of m.materials.rows)add('material',r.id,version(r),r.page+'@'+r.revision+' · '+
    (r.missing?'来源未给规则':r.binding?'已安装':r.reviewedProgram?'候选程序':'仅材料'),r,
    [r.ruleFingerprint,r.review?.note,r.binding?.key,r.reviewedProgram?.key,...r.types,...r.flags,
      ...r.candidateCapabilities,...r.needs.map(n=>n.tag),...r.lexicalOnly,...r.unselected.map(t=>t.tag)],
    [r.historical?'历史':'现行',r.derived&&'衍生',r.binding&&'已安装',r.reviewedProgram&&!r.binding&&'仅候选程序',
      r.blocked.length&&'能力有缺口',r.review&&'复核说明',r.missing&&'来源未给规则',!r.owner&&'归属未定',
      r.lexicalOnly.length&&'仅整段命中',r.differentAnnotations.length&&'同文不同标注']);
  for(const t of m.materials.demands)add('tag',t.tag,t.tag,grades[t.evidence]+' · '+t.counts.selected+' 个版本',t,
    [t.scope,t.remaining,...t.capabilities,...t.backend],[grades[t.evidence]]);
  for(const c of m.cards)add('card',c.name,c.name,c.family+' · '+c.count+' 张',c,[c.meaning,c.effect.kind,...c.context,...c.ruleIds],[c.family]);
  for(const x of [...m.contests,...m.system])add('mode',x.id,x.title,x.timing??'系统流程',x,
    [x.meaning,...x.context],[x.timing?'兼容赛制':'系统流程']);
  for(const d of [...m.domains.acquisitions,...m.domains.presence])add('domain',d.id??d.kind,d.id??d.kind,
    (d.id?'持有查询':'授予来源')+' · '+d.keys.length+' 个键',d,[...d.keys,d.file,...d.sources?.map(s=>s.name)??[]],
    [d.id?'持有查询':'授予来源']);

  function el(tag,text,parent=panel,cls){
    const n=document.createElement(tag);
    n.textContent=text??'';
    if(cls)n.className=cls;
    parent.append(n);
    return n;
  }
  const link=(tab,id,label,parent)=>{
    const node=el('a',label??byId[tab].get(id).title,parent);
    node.href='#'+tab+'/'+encodeURIComponent(id);
    return node;
  };
  const title=(label,parent)=>el('h3',label,parent);
  const note=(text,warn=false,parent)=>el('p',text,parent,warn?'note warn':'note');
  const detail=(label,parent)=>{
    const box=el('details','',parent);
    el('summary',label,box);
    return box;
  };
  const raw=(item,label='查看对应 JSON',parent)=>{
    const box=detail(label,parent);
    box.addEventListener('toggle',()=>{if(box.open&&!box.querySelector('pre'))el('pre',JSON.stringify(item,null,2),box);});
  };
  const site=p=>p.file+':'+p.line+(p.column?':'+p.column:'')+(p.function?' · '+p.function:p.symbol?' · '+p.symbol:'');
  const owners=keys=>distinct(keys.flatMap(k=>skills.get(k).profiles));
  function chips(tab,ids,parent,heading){
    if(!ids?.length)return;
    const values=distinct(ids);
    const body=values.length>20?detail((heading??tabs[tab]??'条目')+' · '+values.length,parent):parent;
    if(heading&&values.length<=20)el('small',heading,body);
    const box=el('div','',body,'links');
    let n=0;
    function more(){
      for(const id of values.slice(n,n+45)){
        if(tab)link(tab,id,null,box);
        else el('span',id,box);
      }
      n+=45;
      if(n<values.length){
        const button=el('button','再显示 '+Math.min(45,values.length-n)+' 项',box);
        button.onclick=()=>{button.remove();more();};
      }
    }
    more();
  }
  function line(text,body){return el('div',text,body,'row');}
  function versionNote(v,parent){
    el('strong','新旧版本对照 · '+v.scope,parent);
    el('p','旧五人池 · '+v.earlier,parent);
    el('p','新五人池 · '+v.current,parent);
    for(const ref of v.sites)el('small',site(ref),parent);
  }
  function skill(p){
    const s=skills.get(p.key);
    el('code',p.key+(p.version?' · '+p.version:''));
    el('p',p.meaning,panel,'lead');
    chips('concept',p.concepts);
    if(p.product){
      const x=p.product;
      note(statuses[x.assessment]+' · '+x.scope,x.assessment!=='bounded');
      chips('material',[x.material],panel,'已安装版本的材料');
    }
    if(p.derivedMaterial)chips('material',[p.derivedMaterial],panel,'衍生材料');
    if(p.grantedBy)chips('skill',[p.grantedBy],panel,'授予来源');
    chips('skill',m.grants.filter(g=>g.from===p.id).map(g=>g.holder),panel,'授予的能力');
    chips('skill',s.profiles.filter(id=>id!==p.id),panel,'复用同一运行时键');
    if(p.ruleIds.length)title('持有者对应的程序');
    for(const id of p.ruleIds){
      const r=s.executableRules.find(row=>row.id===id);
      const box=line('');
      el('strong',id+' · '+r.point,box);
      el('small',site(r.dispatcher),box);
      const hit=p.product&&witnesses.get(id);
      if(hit){
        const {game,owner,actor,kind,revision}=hit.first,fixture=m.execution.fixtures[game];
        el('p','实效记录 '+hit.count+' 次 · 首次见于技能核对第 '+(game+1)+' 局 · '+kind,box);
        el('small',fixture.scenario+' · 种子 '+fixture.seed+' · 提交前修订 '+revision+
          ' · 持有席 '+(owner+1)+' · 操作席 '+(actor+1),box);
        raw({program:id,version:hit.versionKey,first:hit.first,fixture},'查看实效和对局记录',box);
      }
      chips('operation',r.capabilities,box,'登记操作');
      chips('effect',r.backend,box,'操作可能使用的后端');
      const v=versions.get(id);
      if(v?.key===p.key){
        versionNote(v,box);
        chips('effect',v.effects,box,'涉及的结算步骤');
        const old=m.programs.editions.find(x=>x.id===id);
        if(old)raw(old,'新旧事件程序体',box);
      }
      raw(m.programs.rules.find(x=>x.id===id),'程序内容',box);
    }
    if(s.inline)note('同步结果 · '+s.inline.result+'（'+s.inline.basis.join('、')+'）');
    const refs=distinct([...p.context,...p.ruleIds.flatMap(id=>s.executableRules.find(r=>r.id===id).context)]);
    chips('effect',refs.map(v=>v.split('.')[0]),panel,'当前持有者的结算环境');
    title('技能键的交叉引用');
    el('small','以下合并同键持有者，仅作静态定位。分支条件和授予状态会限制实际路径。');
    chips('effect',s.effectKinds,panel,'构造或后端候选');
    chips(null,s.variants?.map(v=>v.kind+'.'+v.value),panel,'命名和阶段');
    for(const [reason,items] of Object.entries(Object.groupBy(s.staticLinks.filter(l=>l.reason),l=>l.reason)))
      note(items.map(l=>l.kind).join('、')+' · '+reason,true);
    chips('tag',s.witnessFor,panel,'作为局部示例的材料需求');
    chips('domain',s.acquisitionDomains,panel,'动态授予');
    chips('domain',s.queries,panel,'动态查询');
    const locations=detail('可执行入口和构造点');
    for(const p of s.entrypoints)el('small',site(p),locations);
    for(const [kind,ids] of Object.entries(s.producerRefs)){
      const e=byId.effect.get(kind).item;
      for(const i of ids)el('small',kind+' · '+site(e.producers[i]),locations);
    }
    raw(s,'技能键的全部证据');
  }

  function effect(e){
    el('p',e.meaning,panel,'lead');
    chips('concept',e.concepts);
    const c=e.contract;
    title('调度契约 · '+authority[c.authority]+' / '+area[c.scope]);
    el('small',[c.family,c.authority,c.scope,c.command].filter(Boolean).join(' · '));
    el('p',c.obligation);
    chips('operation',c.operations.map(o=>operationIds.get(o)),panel,'契约关联操作');
    chips(null,c.programIds,panel,'授权程序');
    chips(null,c.modes,panel,'适用赛制');
    el('small','分发 · '+site(e.runtimeDispatch[0]));
    el('small','执行 · '+site(e.runtimeBehavior.implementation));
    chips('operation',e.backend,panel,'登记的后端操作');
    for(const id of e.versionRules){
      const v=versions.get(id),box=detail('新旧版本对照 · '+id+' · '+v.scope);
      chips('skill',skills.get(v.key).profiles.filter(k=>byId.skill.get(k).item.ruleIds.includes(id)),box);
      versionNote(v,box);
    }
    const typed=e.producers.filter(p=>p.precision==='typed-effect');
    title('结构与子步骤 · '+e.shapes.length);
    if(m.runtime)note(e.liveDeliveries+' 次实战出栈，覆盖 '+e.liveShapes+' / '+e.shapes.length+
      ' 个结构。仅统计终局前的出栈，独立探针只检查准入和调度。');
    el('small',typed.length+' 个有类型的构造位置。字段取值表示类型边界，实际路径还受规则限制。');
    for(const shape of e.shapes){
      const body=line(''),names=shape.branches.map(b=>b.field+' = '+b.value);
      el('strong',names.join(' / ')||shape.id,body);
      if(shape.probe){
        const hit=shape.delivery;
        if(hit){
          const {game,revision,segment,offset}=hit.first,fixture=m.runtime.fixtures[game];
          el('small','实战 '+hit.count+' 次，涉及 '+hit.games.length+' 局 · 探针 '+shape.probe,body);
          const runs=detail('首次见于第 '+(game+1)+' 局 · '+venue[fixture.domain]+' · 种子 '+fixture.seed+' · 修订 '+revision,body);
          el('small','段下标 '+segment+' · 编辑下标 '+offset+' · '+table(fixture),runs);
          for(const i of hit.games){
            const f=m.runtime.fixtures[i];
            el('small','第 '+(i+1)+' 局 · '+venue[f.domain]+' · 种子 '+f.seed+' · '+f.moves+' 步 · '+table(f),runs);
          }
        }else note('仅有结构探针 '+shape.probe+'。本次样本未见实战出栈。',true,body);
      }
      el('small','必要字段 · '+shape.required.join('、'),body);
      if(shape.optional.length)el('small','可选字段 · '+shape.optional.join('、'),body);
      for(const b of shape.branches){
        if(shape.branches.length>1)el('small',b.value,body);
        chips('concept',b.concepts,body);
        chips('skill',owners(b.skills),body);
      }
      const params=shape.parameters??[];
      if(params.length){
        const box=detail('参数取值 · '+params.length,body);
        for(const b of params){
          el('small',b.field+' = '+b.value,box);
          chips('concept',b.concepts,box);
          chips('skill',owners(b.skills),box);
        }
      }
      const sites=detail(shape.id+' · '+(shape.sites.direct.length?'直接构造':'工厂实参'),body);
      for(const i of shape.sites.direct)el('small',site(e.producers[i]),sites);
      for(const [i,j] of shape.sites.factory){
        const use=e.producers[i].payloads[j];
        el('small',use.stage+' · '+site(use),sites);
      }
      el('pre',JSON.stringify(shape.fieldTypes,null,2),sites);
    }
    title('关联与分发');
    chips('skill',owners(e.contextSkills),panel,'相关流程的技能键');
    chips('skill',owners(e.candidates),panel,'静态候选，含相关分支和同名引用');
    chips('card',e.cards,panel,'牌与装备');
    chips('mode',[...e.contests,...e.flows],panel,'赛制与流程');
    chips('effect',e.predecessors,panel,'可能产生本项的分发');
    chips('effect',e.runtimeBehavior.effects,panel,'可能继续构造');
    chips(null,e.runtimeBehavior.hostCalls,panel,'宿主函数');
    chips('tag',e.demands,panel,'已有局部示例的需求');
  }

  function material(r){
    el('code',r.id);
    el('small','BWIKI · '+r.page+'@'+r.revision+' · '+r.types.join('、'));
    if(r.missing){
      note('来源修订未给出技能规则，无法推断能力。保留空需求。',true);
    }else{
      note('本页保留材料证据。候选操作只提供局部示例，不能用它推断效果顺序或证明完整等价。');
    }
    if(r.binding){
      chips('skill',[r.binding.profile],panel,r.binding.scope==='initial'?'已安装初始技能':'已安装衍生技能');
      if(r.binding.boundary)note(statuses[r.binding.assessment]+' · '+r.binding.boundary,r.binding.assessment!=='bounded');
    }
    if(r.review){
      title('本版复核说明');
      el('p',r.review.note);
      chips('concept',r.review.concepts);
    }
    if(r.reviewedProgram){
      const {installed,rules,groupReasons}=r.reviewedProgram;
      title(installed?'已核对的安装程序':'仅候选程序');
      for(const rule of rules){
        el('small',rule.kind+' · '+rule.id+' · '+rule.point);
        chips('operation',rule.capabilities);
      }
      chips(null,groupReasons,panel,'候选整将的限制');
    }
    if(r.needs.length)title('分句需求 · '+r.needs.length);
    const dimensions={trigger:'时机',condition:'条件',target:'对象',cost:'代价',state:'状态',choice:'决策',timing:'顺序',atom:'需求'};
    for(const n of r.needs){
      const body=line('');
      link('tag',n.tag,null,body);
      el('small',grades[n.evidence]+' · '+n.family+' · 分句位置 '+n.positions.join('、'),body);
      chips('operation',byId.tag.get(n.tag).item.capabilities,body);
    }
    if(r.clauses.length){
      const box=detail('分句证据 · '+r.clauses.length);
      for(const c of r.clauses){
        const body=line('位置 '+c.position,box);
        for(const [key,v] of Object.entries(c))if(key!=='position')el('small',dimensions[key]+' · '+v.join('、'),body);
      }
    }
    chips('tag',r.lexicalOnly,panel,'仅整段命中，未计入');
    if(r.unselected.length)raw(r.unselected,'未选中的标签位置');
    chips('material',r.differentAnnotations,panel,'相同正文指纹但标注组存在差异');
    chips(null,r.exclusions,panel,'候选编译的限制');
    if(r.expression)raw(r.expression,'结构化表达式');
    el('small','规则指纹 · '+r.ruleFingerprint);
    el('small','来源 · '+r.revisionUrl);
  }

  function show(row){
    panel.replaceChildren();
    if(!row){el('h2','没有匹配项');el('p','可以更换搜索词或清除筛选。');return;}
    const {item:x,tab}=row;
    el('h2',row.title);
    el('small',row.subtitle);
    if(tab==='skill')skill(x);
    if(tab==='effect')effect(x);
    if(tab==='material')material(x);
    if(tab==='operation'){
      el('p',x.boundary,panel,'lead');
      chips('concept',x.concepts);
      chips(null,x.reads,panel,'读取');
      chips(null,x.writes,panel,'写入');
      chips('effect',x.nativeBackendKinds,panel,'登记后端');
      chips('effect',contracts.get(x.operation),panel,'关联此操作的调度契约');
      chips(null,x.commands,panel,'共用命令');
      chips('skill',owners(x.skills),panel,'有程序使用的技能键');
      chips('skill',owners(x.constructorSkills),panel,'构造调用的静态候选');
      chips('card',x.cards,panel,'卡牌程序');
      chips('tag',x.demands,panel,'局部需求示例');
      chips('material',x.reviewedMaterials,panel,'复核程序材料');
      chips(null,x.contracts,panel,'契约');
    }
    if(tab==='tag'){
      if(x.scope)el('p',x.scope,panel,'lead');
      note(x.remaining,true);
      chips('concept',x.concepts);
      chips('operation',x.capabilities,panel,'候选操作');
      chips('effect',x.backend,panel,'候选操作对应后端');
      for(const w of x.witnesses){
        if(w.key)chips('skill',m.profiles.filter(p=>p.key===w.key&&p.ruleIds.includes(w.rule)).map(p=>p.id),panel,
          '见证 · '+w.rule+' / '+w.point);
        else el('small','转换见证 · '+site(w.lowering));
      }
      chips('material',x.versions,panel,'已选版本');
      chips('material',x.clauseOnly,panel,'仅分句命中');
      chips('material',x.lexicalOnly,panel,'仅整段命中');
    }
    if(tab==='concept'){
      note('同类能力可用于查找相关实现。具体参数、条件和契约需要按条目核对。');
      chips('skill',x.profiles,panel,'持有者');
      chips('effect',x.effects,panel,'Effect');
      chips('operation',x.operations,panel,'登记操作');
      chips('tag',x.demands,panel,'材料标签');
      chips('card',x.cards,panel,'卡牌');
      chips('mode',x.contests,panel,'赛制');
    }
    if(tab==='card'||tab==='mode'){
      el('p',x.meaning,panel,'lead');
      chips('concept',x.concepts);
      chips('effect',x.context,panel,'相关结算步骤');
      if(x.ruleIds?.length)chips('operation',x.capabilities,panel,'程序 '+x.ruleIds.join('、'));
      for(const p of x.sites??[])el('small',site(p));
    }
    if(tab==='domain'){
      note('可能的来源集合，当前持有者和发动许可还需根据场景与时点判断。');
      for(const p of x.sites??[x])el('small',site(p));
      chips('skill',owners(x.keys),panel,'可能涉及的技能键及同键持有者');
    }
    raw(x);
  }

  let current,selected;
  const states=new Map();
  const links=new Map();
  for(const [tab,label] of Object.entries(tabs)){
    const a=link(tab,'',label,nav);
    el('small',groups[tab].length,a);
    links.set(tab,a);
  }
  function matches(){
    const q=search.value.toLowerCase().trim(),tokens=q.split(/\s+/);
    const rows=groups[current].filter(r=>(!filter.value||r.filters.includes(filter.value))&&tokens.every(t=>r.index.includes(t)));
    function rank(r){
      if([r.id,r.title,r.item.title,r.item.name,r.item.key,r.item.operation].some(x=>x?.toLowerCase()===q))return 0;
      return tokens.every(t=>r.title.toLowerCase().includes(t))?1:2;
    }
    return q?rows.sort((a,b)=>rank(a)-rank(b)):rows;
  }
  function render(rows,id){
    const active=rows.findIndex(r=>r.id===id);
    selected=rows[Math.max(0,active)];
    $('#count').textContent=rows.length+' / '+groups[current].length+' 条';
    const content=document.createDocumentFragment();
    for(const row of rows){
      const a=link(current,row.id,row.title,content);
      if(row===selected)a.setAttribute('aria-current','true');
      el('small',row.subtitle,a);
    }
    list.replaceChildren(content);
    const item=list.querySelector('[aria-current]');
    if(item)list.scrollTop=item.offsetTop-list.offsetTop;
    else list.scrollTop=0;
    show(selected);
  }
  function navigate(){
    let [tab,encoded]=location.hash.slice(1).split('/');
    if(!Object.hasOwn(tabs,tab))tab='skill';
    let id;
    try{id=decodeURIComponent(encoded??'');}catch{id='';}
    if(current!==tab){
      if(current)states.set(current,[search.value,filter.value]);
      current=tab;
      for(const [k,a] of links){
        if(k===tab)a.setAttribute('aria-current','page');
        else a.removeAttribute('aria-current');
      }
      filter.replaceChildren();
      el('option','全部',filter).value='';
      for(const text of distinct(groups[tab].flatMap(x=>x.filters)))el('option',text,filter).value=text;
      [search.value,filter.value]=states.get(tab)??['',''];
    }
    let rows=matches();
    if(id&&!rows.some(r=>r.id===id)){
      filter.value=search.value='';
      rows=matches();
    }
    render(rows,id);
    if(window.scrollY>100)window.scrollTo(0,Math.max(0,$('main').offsetTop-14));
  }
  function searchNow(){render(matches());}
  search.addEventListener('input',searchNow);
  filter.addEventListener('change',searchNow);
  window.addEventListener('hashchange',navigate);
  document.addEventListener('click',e=>{
    const a=e.target.closest('a');
    if(a&&a.hash===location.hash){e.preventDefault();navigate();}
  });
  navigate();
}
