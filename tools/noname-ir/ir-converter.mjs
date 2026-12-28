import {parse} from 'acorn';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
export const sha=s=>createHash('sha256').update(s).digest('hex');
const err=m=>{throw Error(m)};
const req=(x,m)=>{if(!x)err(m)};
const propName=p=>p.computed?null:p.key.name??p.key.value;
const props=n=>{req(n?.type==='ObjectExpression','not literal object');const m=new Map();for(const p of n.properties){const k=propName(p);req(k!==null&&!m.has(k)&&p.type==='Property','dynamic/duplicate object property');m.set(k,p)}return m};
const lit=n=>{req(n?.type==='Literal','dynamic literal');return n.value};
const un=n=>n?.type==='AwaitExpression'?n.argument:n;
function path(n){if(n?.type==='Identifier')return n.name;if(n?.type==='MemberExpression'&&!n.computed&&!n.optional)return path(n.object)+'.'+n.property.name;return ''}
function who(n,ctx){const p=path(n);
 if(ctx?.aliases?.has(p))return ctx.aliases.get(p);
 if(n?.type==='MemberExpression'&&n.computed&&path(n.object)==='event.targets'&&n.property.type==='Literal'&&n.property.value===0)return 'selectedTarget';
 return ({player:'owner','trigger.player':'eventPlayer','event.player':'eventPlayer','trigger.source':'eventSource','event.source':'eventSource','event.target':'selectedTarget','trigger.target':'eventTarget'})[p]??err('unknown actor '+n.type);
}
const verb=n=>n?.type==='CallExpression'&&!n.optional&&n.callee.type==='MemberExpression'&&!n.callee.computed?n.callee.property.name:'';
const callee=n=>n.callee.object;
export function loadSkills(file){const source=readFileSync(file,'utf8'),ast=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true});const d=ast.body.flatMap(x=>x.type==='VariableDeclaration'?x.declarations:[]).filter(x=>x.id.name==='skills');req(d.length===1,'skills object absent');return {source,entries:props(d[0].init)}}
function expr(n,ctx){
 if(n.type==='Literal')return {literal:n.value};
 if(n.type==='ConditionalExpression')return {op:'conditional',test:expr(n.test,ctx),then:expr(n.consequent,ctx),else:expr(n.alternate,ctx)};
 if(n.type==='LogicalExpression'&&['&&','||'].includes(n.operator))return {op:n.operator==='&&'?'and':'or',args:[expr(n.left,ctx),expr(n.right,ctx)]};
 if(n.type==='BinaryExpression'&&['===','!==','==','!=','>=','>','<','<='].includes(n.operator))return {op:n.operator,args:[expr(n.left,ctx),expr(n.right,ctx)]};
 if(n.type==='UnaryExpression'&&n.operator==='!')return {op:'not',arg:expr(n.argument,ctx)};
 const p=path(n);
 if(['player','event.player','trigger.player','event.source','trigger.source','event.target','trigger.target'].includes(p)||ctx.aliases?.has(p)||n.type==='MemberExpression'&&n.computed&&path(n.object)==='event.targets')return {ref:who(n,ctx)};
 if(p==='player.hp')return {ref:'ownerHp'};
 if(p==='player.identity')return {ref:'ownerIdentity'};
 if(p==='trigger.num'||p==='event.num')return {ref:'eventNum'};
 if(p==='event.cards.length')return {ref:'selectedCardCount'};
 if(p==='event.numFixed'||p==='trigger.numFixed')return {ref:'eventNumFixed'};
 if(n.type==='MemberExpression'&&n.property.name==='bool'&&ctx.results.has(path(n.object)))return {choiceAccepted:path(n.object)};
 if(n.type==='CallExpression'){
  const v=verb(n),a=n.arguments;
  if(v==='isIn'&&a.length===0)return {op:'isAlive',who:who(callee(n),ctx)};
  if(v==='includes'&&path(callee(n))==='event.addSkill'&&a.length===1&&typeof lit(a[0])==='string')return {op:'eventAddedSkill',skill:lit(a[0])};
  if(v==='hasCards'&&a.length===1&&['h','he','e'].includes(lit(a[0])))return {op:'hasCards',who:who(callee(n),ctx),zone:lit(a[0])};
  if(v==='isHealthy'&&a.length===0)return {op:'isHealthy',who:who(callee(n),ctx)};
  if(['countMark','hasMark'].includes(v)&&a.length===1&&typeof lit(a[0])==='string')return {op:v,who:who(callee(n),ctx),mark:lit(a[0])};
  if(v==='countCards'&&a.length===1&&['h','he','e'].includes(lit(a[0])))return {op:'count',who:who(callee(n),ctx),zone:lit(a[0])};
  if(path(n.callee)==='get.type'&&a.length===1&&['event.card','trigger.card'].includes(path(a[0])))return {ref:'eventCardType'};
  if(path(n.callee)==='get.mode'&&a.length===0)return {ref:'mode'};
  if(v==='countUsed'&&a.length===2&&lit(a[0])===null&&lit(a[1])===true)return {op:'countUsed',who:who(callee(n),ctx),scope:'turn'};
 }
 err('unsupported expression '+n.type+':'+p);
}
const metaFields=new Set(['ai','eff','damage','noe']);
const knownMetaCalls=new Set(['get.prompt','get.prompt2','get.translation','get.effect','get.player','event.name.slice','get.attitude','get.damageEffect','get.useful','get.value','trigger.player.hasSkillTag']);
function metadataOnly(n){
 // Only pure presentation/AI API subset; no state-changing calls. AST retained as a hash; never execute during compilation.
 if(!n)return;
 if(n.type==='CallExpression'&&!knownMetaCalls.has(path(n.callee))&&n.callee.type!=='FunctionExpression')err('unverified metadata operation '+path(n.callee));
 if(['AssignmentExpression','UpdateExpression','NewExpression','AwaitExpression','YieldExpression','ImportExpression'].includes(n.type))err('side effect in metadata');
 for(const [k,v] of Object.entries(n))if(!['loc','start','end'].includes(k)){if(Array.isArray(v)){for(const x of v)if(x?.type)metadataOnly(x)}else if(v?.type)metadataOnly(v)}
}
function buildChoice(n,ctx){
 n=un(n);if(n.type==='Identifier'){const b=ctx.builders.get(n.name);req(b,'unknown pending choice');return structuredClone(b)}
 req(n.type==='CallExpression','not a choice call');
 const v=verb(n);
 if(v==='set'){const b=buildChoice(callee(n),ctx);const [k,value]=n.arguments;req(n.arguments.length===2,'bad set args');const key=lit(k);
  if(key==='logSkill'){req(value.type==='ArrayExpression'&&value.elements.length===2&&lit(value.elements[0])===ctx.id,'unrecognized logSkill');b.logSkill={skill:ctx.id,target:who(value.elements[1],ctx),timing:'beforeDiscardOffline'}}
  else{req(metaFields.has(key),'unsupported choice modifier '+key);metadataOnly(value);b.metadata.push({key,astSha256:sha(ctx.source.slice(value.start,value.end))})}
  return b;
 }
 req(v==='chooseToDiscard','unknown choice '+v);
 let zone='h',family=null,count=1;const args=n.arguments;
 for(const a of args){
  if(a.type==='Literal'&&typeof a.value==='string'&&['h','he','e'].includes(a.value))zone=a.value;
  else if(a.type==='Literal'&&Number.isInteger(a.value)&&a.value>0)count=a.value;
  else if(a.type==='ObjectExpression'){const p=props(a);req(p.size===1&&p.has('type')&&lit(p.get('type').value)==='equip','unsupported discard filter');family='equip'}
  else {metadataOnly(a);req(a.type==='Literal'&&typeof a.value==='string'||a.type==='BinaryExpression'||a.type==='CallExpression','unsupported choice argument')}
 }
 return {op:'choiceDiscard',who:who(callee(n),ctx),zone,family,count,optional:true,discardable:true,metadata:[]};
}
function action(n,ctx){
 n=un(n);const v=verb(n),a=n.arguments??[];
 if(v==='draw'){let count=1,nodelay=false;if(a.length){req(a.length===1,'draw args');if(a[0].type==='ObjectExpression'){const p=props(a[0]);req([...p.keys()].every(k=>['nodelay','num'].includes(k))&&p.size>0,'draw modifiers');if(p.has('nodelay')){req(lit(p.get('nodelay').value)===true,'draw nodelay');nodelay=true}if(p.has('num'))count=expr(p.get('num').value,ctx)}else if(a[0].type==='Literal'&&a[0].value==='nodelay')nodelay=true;else{const x=expr(a[0],ctx);count=Object.hasOwn(x,'literal')?x.literal:x}}req(typeof count==='object'||Number.isInteger(count)&&count>0,'dynamic draw count');return {op:'draw',who:who(callee(n),ctx),count,nodelay}}
 if(v==='damage'&&a.length===0)return {op:'damage',target:who(callee(n),ctx),source:'contextSource',count:'contextDamage',inheritCard:true};
 if(['addMark','removeMark'].includes(v)&&a.length>=1&&a.length<=3){const mark=lit(a[0]);req(typeof mark==='string'&&/^[A-Za-z0-9_]+$/.test(mark),'dynamic mark key');const x=a.length>=2?expr(a[1],ctx):{literal:1};const count=Object.hasOwn(x,'literal')?x.literal:x;req(typeof count==='object'||Number.isInteger(count)&&count>=0,'mark count');const log=a.length===3?lit(a[2]):true;req(typeof log==='boolean','mark log dynamic');return {op:v,who:who(callee(n),ctx),mark,count,log}}
 if(v==='discard'&&a.length===1&&path(a[0])==='event.cards')return {op:'discardSelected',who:who(callee(n),ctx),selection:'costResult'};
 if(v==='addExpose'&&a.length===1&&typeof lit(a[0])==='number')return {op:'expose',who:who(callee(n),ctx),delta:lit(a[0])};
 if(v==='finish'&&path(n.callee)==='event.finish'&&a.length===0)return {op:'finish'};
 if(n.type==='UpdateExpression'&&n.operator==='++'&&path(n.argument)==='trigger.num')return {op:'addDrawCount',delta:1};
 err('unsupported action '+n.type+':'+v);
}
function block(node,ctx){
 const body=node.type==='BlockStatement'?node.body:[node],out=[];
 for(const s of body){
  if(s.type==='VariableDeclaration'){
   req(s.kind==='const'&&s.declarations.length===1,'dynamic variable');const d=s.declarations[0],name=d.id.name,n=un(d.init);req(name&&!ctx.builders.has(name)&&!ctx.results.has(name),'variable collision');
   if(verb(n)==='forResult'&&n.arguments.length===0){const b=buildChoice(callee(n),ctx);out.push({...b,bind:name});ctx.results.add(name)}
   else {try{ctx.aliases.set(name,who(n,ctx))}catch{ctx.builders.set(name,buildChoice(n,ctx))}}
  }else if(s.type==='ExpressionStatement'){
   const n=un(s.expression);
   if(verb(n)==='set'&&callee(n).type==='Identifier'){const name=callee(n).name;req(ctx.builders.has(name),'unknown set receiver');ctx.builders.set(name,buildChoice(n,ctx))}
   else out.push(action(n,ctx));
  }else if(s.type==='IfStatement'){out.push({op:'if',test:expr(s.test,ctx),then:block(s.consequent,{...ctx,builders:new Map(ctx.builders),results:new Set(ctx.results),aliases:new Map(ctx.aliases)}),else:s.alternate?block(s.alternate,{...ctx,builders:new Map(ctx.builders),results:new Set(ctx.results)}):[]})}
  else err('unsupported statement '+s.type);
 }
 return out;
}
const presentation=new Set(['audio','audioname','audioname2','logAudio','ai','check','prompt','prompt2','marktext','intro','animationColor','skillAnimation','delay']);
const structural=new Set(['trigger','enable','frequent','forced','direct','preHidden','filter','content','cost','usable','filterTarget','selectTarget','locked']);
const top=new Set([...presentation,...structural]);
export function fieldPolicy(k){return presentation.has(k)?'presentation-or-ai-preserved':structural.has(k)?'structural-lowering-candidate':['subSkill','group','inherit','sourceSkill','derivation'].includes(k)?'dependency-needs-resolution':'unsupported-field'};
function activationAndTriggers(fields){
 const flag=k=>fields.has(k)?lit(fields.get(k).value)===true:false;
 let triggers=[];
 if(fields.has('trigger')){
  const tr=props(fields.get('trigger').value);for(const[actor,p]of tr){
   req(['player','global','source','target'].includes(actor),'unsupported trigger actor');
   const values=p.value.type==='ArrayExpression'?p.value.elements.map(lit):[lit(p.value)];req(values.length>0&&values.every(x=>typeof x==='string'),'unsupported trigger name');
   triggers.push(...values.map(event=>({actor,event})));
  }
 }
 if(fields.has('enable')){
  req(!triggers.length&&lit(fields.get('enable').value)==='phaseUse','unsupported active timing');
  return {triggers:[{actor:'player',event:'phaseUse'}],activation:'active'};
 }
 req(triggers.length>0,'missing trigger');
 const flags=['direct','forced','frequent'].filter(flag);req(flags.length<=1,'conflicting activation flags');
 const activation=flag('direct')?'direct':flag('forced')?'forced':fields.has('cost')?'optionalCost':flag('frequent')?'optional':err('implicit activation unknown');
 return {triggers,activation};
}
function filterExpr(f,ctx){
 const body=f.body?.body;req(Array.isArray(body)&&body.length>0,'non-block filter');
 function recursively(xs){const a=xs[0];if(xs.length===1&&a.type==='ReturnStatement')return expr(a.argument,ctx);
  if(a.type==='IfStatement'&&!a.alternate){const b=a.consequent.type==='BlockStatement'?a.consequent.body:[a.consequent];req(b.length===1&&b[0].type==='ReturnStatement'&&xs.length>1,'unsupported filter branch');return {op:'conditional',test:expr(a.test,ctx),then:expr(b[0].argument,ctx),else:recursively(xs.slice(1))}}
  err('unsupported filter statement '+a.type)
 }return recursively(body);
}
function costChoice(n,ctx){
 const metadata=[];let call=n;
 while(verb(call)==='set'){
  const [k,v]=call.arguments;req(call.arguments.length===2&&lit(k)==='ai','unsupported cost choice modifier');metadataOnly(v);metadata.push({key:'ai',astSha256:sha(ctx.source.slice(v.start,v.end))});call=callee(call)
 }
 const v=verb(call),actor=who(callee(call),ctx);
 if(v==='chooseBool'){
  for(const a of call.arguments)metadataOnly(a);
  return {op:'choiceBool',who:actor,bind:'costResult',optional:true,promptSha256:sha(ctx.source.slice(call.start,call.end)),...(metadata.length?{metadata}: {})}
 }
 if(v==='chooseTarget'){
  let filter='sourceAll',forced=false,count=1;
  const parseFilter=n=>{if(path(n)==='lib.filter.notMe')return 'sourceNotMe';if(n.type==='Literal'&&n.value===true)return 'sourceAll';err('unrecognized target predicate')};
  if(call.arguments.length===1&&call.arguments[0].type==='ObjectExpression'){
   const p=props(call.arguments[0]);for(const[k,x]of p){
    if(k==='filterTarget')filter=parseFilter(x.value);
    else if(k==='forced'){forced=lit(x.value);req(typeof forced==='boolean','dynamic forced target')}
    else if(k==='selectTarget')count=lit(x.value);
    else if(['prompt','prompt2','ai'].includes(k)){metadataOnly(x.value);metadata.push({key:k,astSha256:sha(ctx.source.slice(x.value.start,x.value.end))})}
    else err('unsupported chooseTarget field '+k)
   }
  }else for(const a of call.arguments){
   if(path(a)==='lib.filter.notMe')filter='sourceNotMe';
   else if(a.type==='Literal'&&typeof a.value==='boolean')forced=a.value;
   else if(a.type==='Literal'&&Number.isInteger(a.value))count=a.value;
   else {metadataOnly(a);req(a.type==='Literal'&&typeof a.value==='string'||a.type==='CallExpression'||a.type==='BinaryExpression','unsupported target prompt')}
  }
  req(count===1,'unsupported target count');
  return {op:'choiceTarget',who:actor,bind:'costResult',count,filter,forced,selection:'selectedTarget',metadata,promptSha256:sha(ctx.source.slice(call.start,call.end))}
 }
 if(v==='chooseToDiscard'){
  // Distinct select-only cost: no removal until the explicit content discard.
  req(call.arguments.length===1&&call.arguments[0].type==='ObjectExpression','discard cost requires reviewed object form');
  const p=props(call.arguments[0]);let zone='h',min=1,max=1,chooseonly=false;
  for(const[k,x]of p){
   if(k==='position')zone=lit(x.value);
   else if(k==='selectCard'){if(x.value.type==='ArrayExpression'){const a=x.value.elements.map(lit);req(a.length===2,'invalid discard range');[min,max]=a}else min=max=lit(x.value)}
   else if(k==='chooseonly')chooseonly=lit(x.value);
   else if(['prompt','prompt2','ai'].includes(k)){metadataOnly(x.value);metadata.push({key:k,astSha256:sha(ctx.source.slice(x.value.start,x.value.end))})}
   else err('unsupported cost discard field '+k)
  }
  req(chooseonly===true&&['h','he','e'].includes(zone)&&Number.isInteger(min)&&Number.isInteger(max)&&min>=1&&min<=max&&max<=8,'unreviewed discard selection/payment');
  return {op:'selectDiscardCards',who:actor,zone,min,max,optional:true,discardable:true,bind:'costResult',selection:'selectedCards',metadata,promptSha256:sha(ctx.source.slice(call.start,call.end))}
 }
 err('unsupported cost choice '+v)
}
function costBlock(f,ctx){
 const body=f.body?.body;req(body?.length>=1&&body.length<=2,'unsupported cost body');
 const a=body[0]?.expression;req(a?.type==='AssignmentExpression'&&a.operator==='='&&path(a.left)==='event.result','unsupported cost assignment');
 const result=un(a.right);req(verb(result)==='forResult'&&result.arguments.length===0,'unsupported cost result call');
 const out=costChoice(callee(result),ctx);
 if(body.length===2){const e=body[1].expression;req(out.op==='choiceBool'&&e?.type==='AssignmentExpression'&&e.operator==='='&&path(e.left)==='event.result.targets'&&e.right.type==='ArrayExpression'&&e.right.elements.length===1,'unsupported cost target binding');out.targetOnAccept=who(e.right.elements[0],ctx)}
 return [out];
}
export function compile(loaded,id){
 const p=loaded.entries.get(id);req(p,'skill absent');const fields=props(p.value);
 for(const k of fields.keys())req(top.has(k),'unsupported skill field '+k);
 const {triggers,activation}=activationAndTriggers(fields);
 const flag=k=>fields.has(k)?lit(fields.get(k).value)===true:false;
 const context={id,source:loaded.source,builders:new Map(),results:new Set(),aliases:new Map()};
 let guard={literal:true};if(fields.has('filter'))guard=filterExpr(fields.get('filter').value,context);
 let cost=[];if(fields.has('cost')){req(activation==='optionalCost','unsupported forced/direct cost interaction');cost=costBlock(fields.get('cost').value,context)}
 req(fields.has('content'),'content missing');const effect=block(fields.get('content').value.body,context);req(effect.length>0,'empty content');
 let usage=null;if(fields.has('usable')){const n=lit(fields.get('usable').value);req(Number.isInteger(n)&&n>0,'dynamic use limit');usage={max:n,scope:'sourceTurnUsage'};}
 let targetSelection=null;if(fields.has('filterTarget')){req(activation==='active'&&lit(fields.get('filterTarget').value)===true,'unsupported target filter');const n=fields.has('selectTarget')?lit(fields.get('selectTarget').value):1;req(Number.isInteger(n)&&n===1,'unsupported target count');targetSelection={count:1,filter:'sourceAnyLegalTarget',requiresDefaultTargetPolicy:!fields.has('selectTarget')}}
 else req(!fields.has('selectTarget'),'unbound selectTarget');
 let locked=null;if(fields.has('locked')){locked=lit(fields.get('locked').value);req(typeof locked==='boolean','dynamic locked flag')}
 const countDiscards=xs=>xs.reduce((n,x)=>n+(x.op==='discardSelected'?1:0)+(x.op==='if'?countDiscards(x.then)+countDiscards(x.else):0),0);const paid=countDiscards(effect);
 if(cost.some(x=>x.op==='selectDiscardCards'))req(paid===1&&effect[0].op==='discardSelected','select-only cost must have one explicit initial discard');else req(paid===0,'unbound selected-card payment');
 const requirements=new Set(['eventDispatch','skillOwnership','resumeAndPrivacy','sourceDecisionPolicy']);
 const scanExpr=x=>{if(!x||typeof x!=='object')return;if(x.ref)requirements.add('query:'+x.ref);if(x.op)requirements.add('expr:'+x.op);if(x.choiceAccepted)requirements.add('query:choiceAccepted');for(const v of Object.values(x)){if(Array.isArray(v))v.forEach(scanExpr);else if(v&&typeof v==='object')scanExpr(v)}};
 const scan=xs=>{for(const x of xs){requirements.add(x.op);if(x.op==='if'){scanExpr(x.test);scan(x.then);scan(x.else)}if(x.count&&typeof x.count==='object')scanExpr(x.count);if(x.metadata?.length)requirements.add('sourceAIChoicePolicy')}};
 scanExpr(guard);scan(cost);scan(effect);
 if(cost.some(x=>x.op==='choiceTarget'))requirements.add('sourceTargetSelectionPolicy');if(cost.some(x=>x.op==='selectDiscardCards'))requirements.add('sourceSelectionReservationAndPayment');
 if(usage)requirements.add('sourceTurnUsage');if(targetSelection)requirements.add('sourceTargetPolicy');if(locked!==null)requirements.add('sourceLockedPolicy');
 if(fields.has('ai')||fields.has('check'))requirements.add('sourceAIChoicePolicy');
 if([...fields.keys()].some(k=>presentation.has(k)&&!['audio','audioname','audioname2','logAudio','ai','check'].includes(k)))requirements.add('sourcePresentationPolicy');
 const metadata={preHiddenOtherModesUnsupported:flag('preHidden'),audioNotImported:true,aiNotTranslated:fields.has('ai')||fields.has('check')||requirements.has('sourceAIChoicePolicy')};
 const staticMetadata=[...fields].filter(([k])=>presentation.has(k)).map(([k,v])=>({field:k,sha256:sha(loaded.source.slice(v.start,v.end))}));
 return {schema:'opensha.skill-ir/2',skill:id,sourceSha256:sha(loaded.source.slice(p.start,p.end)),trigger:triggers[0],...(triggers.length>1?{triggers}:{}),activation,mode:'identity',transport:'offline',guard,...(cost.length?{cost}:{}),...(usage?{usage}:{}),...(targetSelection?{targetSelection}:{}),...(locked!==null?{locked}:{}),effect,requirements:[...requirements].sort(),metadata,staticMetadata,productionEligible:false};
}
