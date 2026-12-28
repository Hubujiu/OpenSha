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
const who=n=>({'player':'owner','trigger.player':'eventPlayer','event.player':'eventPlayer','trigger.source':'eventSource','event.source':'eventSource'})[path(n)]??err('unknown actor '+n.type);
const verb=n=>n?.type==='CallExpression'&&!n.optional&&n.callee.type==='MemberExpression'&&!n.callee.computed?n.callee.property.name:'';
const callee=n=>n.callee.object;
export function loadSkills(file){const source=readFileSync(file,'utf8'),ast=parse(source,{ecmaVersion:'latest',sourceType:'module',locations:true});const d=ast.body.flatMap(x=>x.type==='VariableDeclaration'?x.declarations:[]).filter(x=>x.id.name==='skills');req(d.length===1,'skills object absent');return {source,entries:props(d[0].init)}}
function expr(n,ctx){
 if(n.type==='Literal')return {literal:n.value};
 if(n.type==='LogicalExpression'&&['&&','||'].includes(n.operator))return {op:n.operator==='&&'?'and':'or',args:[expr(n.left,ctx),expr(n.right,ctx)]};
 if(n.type==='BinaryExpression'&&['===','!==','==','!=','>=','>','<','<='].includes(n.operator))return {op:n.operator,args:[expr(n.left,ctx),expr(n.right,ctx)]};
 if(n.type==='UnaryExpression'&&n.operator==='!')return {op:'not',arg:expr(n.argument,ctx)};
 const p=path(n);
 if(['player','event.player','trigger.player','event.source','trigger.source'].includes(p))return {ref:who(n)};
 if(p==='player.hp')return {ref:'ownerHp'};
 if(p==='player.identity')return {ref:'ownerIdentity'};
 if(p==='event.numFixed'||p==='trigger.numFixed')return {ref:'eventNumFixed'};
 if(n.type==='MemberExpression'&&n.property.name==='bool'&&ctx.results.has(path(n.object)))return {choiceAccepted:path(n.object)};
 if(n.type==='CallExpression'){
  const v=verb(n),a=n.arguments;
  if(v==='isIn'&&a.length===0)return {op:'isAlive',who:who(callee(n))};
  if(v==='countCards'&&a.length===1&&['h','he','e'].includes(lit(a[0])))return {op:'count',who:who(callee(n)),zone:lit(a[0])};
  if(path(n.callee)==='get.type'&&a.length===1&&['event.card','trigger.card'].includes(path(a[0])))return {ref:'eventCardType'};
  if(path(n.callee)==='get.mode'&&a.length===0)return {ref:'mode'};
  if(v==='countUsed'&&a.length===2&&lit(a[0])===null&&lit(a[1])===true)return {op:'countUsed',who:who(callee(n)),scope:'turn'};
 }
 err('unsupported expression '+n.type+':'+p);
}
const metaFields=new Set(['ai','eff','damage','noe']);
const knownMetaCalls=new Set(['get.prompt','get.translation','get.attitude','get.damageEffect','get.useful','get.value','trigger.player.hasSkillTag']);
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
  if(key==='logSkill'){req(value.type==='ArrayExpression'&&value.elements.length===2&&lit(value.elements[0])===ctx.id,'unrecognized logSkill');b.logSkill={skill:ctx.id,target:who(value.elements[1]),timing:'beforeDiscardOffline'}}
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
 return {op:'choiceDiscard',who:who(callee(n)),zone,family,count,optional:true,discardable:true,metadata:[]};
}
function action(n,ctx){
 n=un(n);const v=verb(n),a=n.arguments??[];
 if(v==='draw'){let count=1,nodelay=false;if(a.length){req(a.length===1,'draw args');if(a[0].type==='ObjectExpression'){const p=props(a[0]);req(p.size===1&&p.has('nodelay')&&lit(p.get('nodelay').value)===true,'draw modifiers');nodelay=true}else count=lit(a[0])}req(Number.isInteger(count)&&count>0,'dynamic draw count');return {op:'draw',who:who(callee(n)),count,nodelay}}
 if(v==='damage'&&a.length===0)return {op:'damage',target:who(callee(n)),source:'contextSource',count:'contextDamage',inheritCard:true};
 if(v==='addExpose'&&a.length===1&&typeof lit(a[0])==='number')return {op:'expose',who:who(callee(n)),delta:lit(a[0])};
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
   else ctx.builders.set(name,buildChoice(n,ctx));
  }else if(s.type==='ExpressionStatement'){
   const n=un(s.expression);
   if(verb(n)==='set'&&callee(n).type==='Identifier'){const name=callee(n).name;req(ctx.builders.has(name),'unknown set receiver');ctx.builders.set(name,buildChoice(n,ctx))}
   else out.push(action(n,ctx));
  }else if(s.type==='IfStatement'){out.push({op:'if',test:expr(s.test,ctx),then:block(s.consequent,{...ctx,builders:new Map(ctx.builders),results:new Set(ctx.results)}),else:s.alternate?block(s.alternate,{...ctx,builders:new Map(ctx.builders),results:new Set(ctx.results)}):[]})}
  else err('unsupported statement '+s.type);
 }
 return out;
}
const top=new Set(['audio','audioname','audioname2','trigger','frequent','forced','direct','preHidden','filter','content','ai']);
export function compile(loaded,id){
 const p=loaded.entries.get(id);req(p,'skill absent');const fields=props(p.value);
 for(const k of fields.keys())req(top.has(k),'unsupported skill field '+k);
 const tr=props(fields.get('trigger')?.value);req(tr.size===1,'multiple triggers');
 const [actor,v]=[...tr][0],event=lit(v.value);req(['player','global','source','target'].includes(actor)&&typeof event==='string','unsupported trigger');
 const flag=k=>fields.has(k)?lit(fields.get(k).value)===true:false;
 const activation=flag('direct')?'direct':flag('forced')?'forced':flag('frequent')?'optional':err('implicit activation unknown');
 const context={id,source:loaded.source,builders:new Map(),results:new Set()};
 let guard={literal:true};if(fields.has('filter')){const f=fields.get('filter').value;req(f.body?.body?.length===1&&f.body.body[0].type==='ReturnStatement','multi-statement filter');guard=expr(f.body.body[0].argument,context)}
 req(fields.has('content'),'content missing');const effect=block(fields.get('content').value.body,context);req(effect.length>0,'empty content');
 const requirements=new Set(['eventDispatch','skillOwnership','resumeAndPrivacy','sourceDecisionPolicy']);const scan=xs=>{for(const x of xs){requirements.add(x.op);if(x.op==='if'){scan(x.then);scan(x.else)}if(x.metadata?.length)requirements.add('sourceAIChoicePolicy')}};scan(effect);
 return {schema:'opensha.skill-ir/0',skill:id,sourceSha256:sha(loaded.source.slice(p.start,p.end)),trigger:{actor,event},activation,mode:'identity',transport:'offline',guard,effect,requirements:[...requirements].sort(),metadata:{preHiddenOtherModesUnsupported:flag('preHidden'),audioNotImported:true,aiNotTranslated:fields.has('ai')||requirements.has('sourceAIChoicePolicy')},productionEligible:false};
}
