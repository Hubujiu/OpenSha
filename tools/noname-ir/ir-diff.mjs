import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {loadSkills,compile,sha} from './ir-converter.mjs';
const eq=(a,b)=>assert.deepEqual(a,b);
const copies=x=>structuredClone(x);
function input(overrides={}){
 const base={mode:'identity',event:'phaseJieshuBegin',owner:0,target:1,accept:true,costAccept:true,activeUseCount:0,selectedTarget:1,chosenTarget:1,selectedChoice:['b'],eventAddedSkills:[],positions:[{alive:true,hp:4,maxHp:4,marks:{},identity:'zhong',shown:.2,identityShown:false,h:[{id:'b',type:'basic',discardable:true},{id:'t',type:'trick',discardable:true},{id:'locked',type:'basic',discardable:false}],e:[{id:'own-e',type:'equip',discardable:true}]},{alive:true,hp:4,maxHp:4,marks:{},identity:'fan',shown:.3,identityShown:false,h:[{id:'eh',type:'equip',discardable:true},{id:'other-basic',type:'basic',discardable:true}],e:[{id:'ee',type:'equip',discardable:true}]}],choices:['t','ee'],cardType:'trick',num:2,numFixed:false,used:0,extraDamage:0,baseDamage:1,customSource:null,eventCard:null,eventCards:[]};
 return {...base,...overrides};
}
const person=(s,w)=>w==='owner'?s.owner:w==='eventPlayer'?s.target:w==='eventSource'?s.eventSource:w==='selectedTarget'?s.selectedTarget:w==='eventTarget'?s.target:null;
function setup(spec){
 const s=copies(spec);s.trace=[];s.choiceIndex=0;s.results={};s.finished=false;s.error=null;s.reservation=null;s.selectedCards=[];
 const pool=(i,zone,family)=>[...(zone.includes('h')?s.positions[i].h:[]),...(zone.includes('e')?s.positions[i].e:[])].filter(c=>c.discardable&&(!family||c.type===family));
 const discard=(i,zone,family,count,log)=>{const legal=pool(i,zone,family),id=s.choices[s.choiceIndex++]??null;s.trace.push({op:'choice',who:i,legal:legal.map(c=>c.id),count});
  if(id===null)return false;
  if(count!==1||!legal.some(c=>c.id===id))throw Error('invalid private choice');
  for(const z of ['h','e'])s.positions[i][z]=s.positions[i][z].filter(c=>c.id!==id);
  if(log)s.trace.push({op:'announce',who:i,skill:log.skill,target:log.target});s.trace.push({op:'discard',who:i,id});return true;
 };
 const draw=(i,count,animation)=>{s.trace.push({op:'draw',who:i,count,nodelay:animation});for(let j=0;j<count;j++)s.positions[i].h.push({id:'draw'+s.trace.length+'-'+j,type:'basic',discardable:true})};
 const damage=i=>{const source=s.customSource??s.owner,actual=s.positions[source]?.alive?source:null,amount=(s.baseDamage||1)+(s.extraDamage||0);s.positions[i].hp-=amount;s.trace.push({op:'damage',target:i,source:actual,count:amount,card:s.eventCard,cards:s.eventCards})};
 const expose=(i,delta)=>{const p=s.positions[i];if(typeof p.shown==='number'&&!p.identityShown&&p.shown<1)p.shown=Math.min(.95,p.shown+delta);s.trace.push({op:'expose',who:i,shown:p.shown})};
 const mark=(i,key,count,log,op)=>{const p=s.positions[i];p.marks[key]=op==='addMark'?(p.marks[key]??0)+count:Math.max(0,(p.marks[key]??0)-count);s.trace.push({op,who:i,mark:key,count,log})};
 const chooseBool=i=>{s.trace.push({op:'choiceBool',who:i,accepted:s.costAccept});return s.costAccept};
 const chooseTarget=(i,filter,forced)=>{const legal=s.positions.map((p,j)=>p.alive&&(filter!=='sourceNotMe'||j!==i)?j:null).filter(j=>j!==null),chosen=s.chosenTarget;s.trace.push({op:'choiceTarget',who:i,legal,forced});
  if(chosen===null){if(forced&&legal.length)throw Error('forced target cannot decline');return null}
  if(!legal.includes(chosen))throw Error('invalid target choice');return chosen};
 const selectCards=(i,zone,min,max)=>{const legal=pool(i,zone,null),ids=s.selectedChoice;s.trace.push({op:'selectCards',who:i,legal:legal.map(c=>c.id),min,max});
  if(ids===null)return null;
  if(ids.length<min||ids.length>max||new Set(ids).size!==ids.length||!ids.every(id=>legal.some(c=>c.id===id)))throw Error('invalid card selection');
  s.reservation={who:i,zone,ids:[...ids],paid:false};s.selectedCards=[...ids];return legal.filter(c=>ids.includes(c.id))};
 const pay=(i,ids)=>{const r=s.reservation; if(!r||r.paid||r.who!==i||JSON.stringify([...r.ids].sort())!==JSON.stringify([...ids].sort())||!ids.every(id=>pool(i,r.zone,null).some(c=>c.id===id)))throw Error('invalid or duplicate reserved payment');
  r.paid=true;for(const z of ['h','e'])s.positions[i][z]=s.positions[i][z].filter(c=>!ids.includes(c.id));s.trace.push({op:'paySelected',who:i,ids:[...ids].sort()})};
 return {s,discard,draw,damage,expose,mark,chooseBool,chooseTarget,selectCards,pay};
}
function summary(s){return {trace:s.trace,positions:s.positions,num:s.num,finished:s.finished,error:s.error}}
function eligible(ir,s){
 const ts=ir.triggers??[ir.trigger];
 if(s.mode!=='identity'||!s.positions[s.owner].alive||!ts.some(t=>s.event===t.event&&(t.actor==='global'||t.actor==='player'&&s.owner===s.target||t.actor==='source'&&s.owner===s.eventSource||t.actor==='target'&&s.owner===s.target)))return false;
 if(ir.usage&&s.activeUseCount>=ir.usage.max)return false;
 if(ir.targetSelection&&(!s.positions[s.selectedTarget]?.alive))return false;
 return true;
}
function val(n,s){
 if(Object.hasOwn(n,'literal'))return n.literal;if(Object.hasOwn(n,'choiceAccepted'))return s.results[n.choiceAccepted];
 if(n.ref){if(['owner','eventPlayer','eventSource','selectedTarget','eventTarget'].includes(n.ref))return person(s,n.ref);return {ownerHp:s.positions[s.owner].hp,ownerIdentity:s.positions[s.owner].identity,eventNumFixed:s.numFixed,eventCardType:s.cardType,mode:s.mode,eventNum:s.num,selectedCardCount:s.selectedCards.length}[n.ref]}
 if(n.op==='isAlive')return s.positions[person(s,n.who)].alive;
 if(n.op==='isHealthy'){const p=s.positions[person(s,n.who)];return p.hp===p.maxHp}
 if(n.op==='countMark')return s.positions[person(s,n.who)].marks[n.mark]??0;
 if(n.op==='hasMark')return (s.positions[person(s,n.who)].marks[n.mark]??0)>0;
 if(n.op==='conditional')return val(n.test,s)?val(n.then,s):val(n.else,s);
 if(n.op==='eventAddedSkill')return s.eventAddedSkills.includes(n.skill);
 if(n.op==='hasCards')return [...(n.zone.includes('h')?s.positions[person(s,n.who)].h:[]),...(n.zone.includes('e')?s.positions[person(s,n.who)].e:[])].length>0;
 if(n.op==='count')return [...(n.zone.includes('h')?s.positions[person(s,n.who)].h:[]),...(n.zone.includes('e')?s.positions[person(s,n.who)].e:[])].length;
 if(n.op==='countUsed')return s.used;
 if(n.op==='not')return !val(n.arg,s);
 const a=val(n.args[0],s);if(n.op==='and')return a&&val(n.args[1],s);if(n.op==='or')return a||val(n.args[1],s);const b=val(n.args[1],s);
 switch(n.op){case '===':return a===b;case '!==':return a!==b;case '==':return a==b;case '!=':return a!=b;case '>=':return a>=b;case '>':return a>b;case '<':return a<b;case '<=':return a<=b}throw Error('unknown expression')
}
function runIR(ir,spec){
 const m=setup(spec),s=m.s;
 function steps(xs){for(const x of xs){if(s.finished)return;switch(x.op){
 case 'if':steps(val(x.test,s)?x.then:x.else);break;
 case 'choiceDiscard':if(x.logSkill)assert.equal(x.logSkill.timing,'beforeDiscardOffline');assert.equal(x.discardable,true);assert.equal(x.optional,true);s.results[x.bind]=m.discard(person(s,x.who),x.zone,x.family,x.count,x.logSkill?{skill:x.logSkill.skill,target:person(s,x.logSkill.target)}:null);break;
 case 'draw':m.draw(person(s,x.who),typeof x.count==='object'?val(x.count,s):x.count,x.nodelay);break;
 case 'choiceTarget':{const i=m.chooseTarget(person(s,x.who),x.filter,x.forced);s.results[x.bind]=i!==null;if(i!==null)s.selectedTarget=i;break;}
 case 'selectDiscardCards':s.results[x.bind]=m.selectCards(person(s,x.who),x.zone,x.min,x.max)!==null;break;
 case 'discardSelected':assert.equal(x.selection,'costResult');m.pay(person(s,x.who),s.selectedCards);break;
 case 'choiceBool':s.results[x.bind]=m.chooseBool(person(s,x.who));if(s.results[x.bind]&&x.targetOnAccept)s.selectedTarget=person(s,x.targetOnAccept);break;
 case 'addMark':case 'removeMark':m.mark(person(s,x.who),x.mark,typeof x.count==='object'?val(x.count,s):x.count,x.log,x.op);break;
 case 'damage':{assert.equal(x.source,'contextSource');assert.equal(x.count,'contextDamage');assert.equal(x.inheritCard,true);m.damage(person(s,x.target));break;}
 case 'expose':m.expose(person(s,x.who),x.delta);break;
 case 'finish':s.finished=true;break;
 case 'addDrawCount':s.num+=x.delta;break;
 default:throw Error('unknown IR operation')
 }}}
 try{if(eligible(ir,s)&&val(ir.guard,s)&&(ir.activation!=='optional'||s.accept)){if(ir.cost){steps(ir.cost);if(s.results.costResult)steps(ir.effect)}else steps(ir.effect)}}catch(e){s.error=e.message}return summary(s)
}
async function runSource(loaded,id,ir,spec){
 const m=setup(spec),s=m.s,players=s.positions.map((p,i)=>({
  isIn:()=>p.alive,hasCards:z=>(z.includes('h')?p.h.length:0)+(z.includes('e')?p.e.length:0)>0,isHealthy:()=>p.hp===p.maxHp,countMark:key=>p.marks[key]??0,hasMark:key=>(p.marks[key]??0)>0,addMark:(key,n=1,log=true)=>m.mark(i,key,n,log,'addMark'),removeMark:(key,n=1,log=true)=>m.mark(i,key,n,log,'removeMark'),chooseBool:()=>({async forResult(){return {bool:m.chooseBool(i)}}}),countCards:z=>(z.includes('h')?p.h.length:0)+(z.includes('e')?p.e.length:0),countUsed:(_x,whole)=>{assert.equal(whole,true);return s.used},get hp(){return p.hp},get identity(){return p.identity},
  hasSkillTag:()=>false,
  chooseTarget(...args){const forced=args.includes(true),filter=args.includes(notMe)?'sourceNotMe':'sourceAll';const r={set(){return r},async forResult(){const t=m.chooseTarget(i,filter,forced);return {bool:t!==null,targets:t===null?[]:[players[t]]}}};return r},
  chooseToDiscard(...args){if(args.length===1&&args[0]?.chooseonly===true){const {position='h',selectCard=1}=args[0];const [min,max]=Array.isArray(selectCard)?selectCard:[selectCard,selectCard];return {async forResult(){const cards=m.selectCards(i,position,min,max);return {bool:cards!==null,cards:cards??[]}}}}let zone='h',family=null,count=1,log=null;for(const a of args){if(['h','he','e'].includes(a))zone=a;else if(typeof a==='number')count=a;else if(a&&typeof a==='object'&&a.type)family=a.type}
   const event={set(k,v){if(k==='logSkill')log={skill:v[0],target:players.indexOf(v[1])};return event},async forResult(){return {bool:m.discard(i,zone,family,count,log)}}};return event},
  discard(cards){m.pay(i,cards.map(c=>c.id))},draw(a){m.draw(i,typeof a==='number'?a:a?.num??1,a?.nodelay===true||a==='nodelay')},damage(){m.damage(i)},addExpose(d){m.expose(i,d)}
 }));
 const notMe=(_card,player,target)=>player!==target;
 const event={player:players[s.target],source:players[s.eventSource],addSkill:s.eventAddedSkills,card:{type:s.cardType},num:s.num,numFixed:s.numFixed};
 const context={lib:{filter:{notMe}},get:{prompt:()=>'',prompt2:()=>'',translation:()=>'',mode:()=>s.mode,type:c=>c.type,damageEffect:()=>0,attitude:()=>0,useful:()=>0,value:()=>0},_status:{event:{player:players[s.owner]}},__owner:players[s.owner],__trigger:event,__event:{name:id+'_cost',skill:id,target:players[s.selectedTarget],targets:[players[s.selectedTarget]],finish(){s.finished=true}}};
 const p=loaded.entries.get(id);assert.equal(sha(loaded.source.slice(p.start,p.end)),ir.sourceSha256);
 const src='({'+loaded.source.slice(p.start,p.end)+'})['+JSON.stringify(id)+']';
 const sandbox=vm.createContext(context,{codeGeneration:{strings:false,wasm:false}});
 const skill=new vm.Script(src).runInContext(sandbox,{timeout:250});
 try{
 const has=(actor)=>{const t=skill.trigger?.[actor];return Array.isArray(t)?t.includes(s.event):t===s.event};
 const active=skill.enable==='phaseUse'&&s.event==='phaseUse'&&s.owner===s.target;
 const triggered=skill.trigger&&(has('global')||has('player')&&s.owner===s.target||has('source')&&s.owner===s.eventSource||has('target')&&s.owner===s.target);
 const allowed=s.mode==='identity'&&s.positions[s.owner].alive&&(active||triggered)&&(!skill.usable||s.activeUseCount<skill.usable)&&(!skill.filterTarget||s.positions[s.selectedTarget]?.alive)&&(!skill.filter||skill.filter(event,players[s.owner]))&&(!skill.frequent||s.accept);
 if(allowed){
  if(skill.cost){await skill.cost(context.__event,event,players[s.owner]);if(context.__event.result?.bool){context.__event.targets=context.__event.result.targets??[];context.__event.cards=context.__event.result.cards??[];await skill.content(context.__event,event,players[s.owner])}}
  else await skill.content(context.__event,event,players[s.owner]);
  s.num=event.num;
 }
 }catch(e){s.error=e.message}
 return summary(s)
}
const codeRoot=process.env.NONAME_CODE_ROOT??'.';const std=loadSkills(codeRoot+'/apps/core/character/standard/skill.js'),sp=loadSkills(codeRoot+'/apps/core/character/sp/skill.js'),yj=loadSkills(codeRoot+'/apps/core/character/yijiang/skill.js'),sp2=loadSkills(codeRoot+'/apps/core/character/sp2/skill.js'),sixiang=loadSkills(codeRoot+'/apps/core/character/sixiang/skill.js'),offline=loadSkills(codeRoot+'/apps/core/character/offline/skill/offline_piracyK.js'),taoyuan=loadSkills(codeRoot+'/apps/core/character/offline/skill/offline_taoyuan.js');
const sets=[
 [std,'biyue',[input({owner:0,target:0}),input({target:0,accept:false}),input({target:1}),input({target:0,event:'phaseDrawBegin2'})]],
 [std,'jizhi',[input({target:0,event:'useCard',cardType:'trick'}),input({target:0,event:'useCard',cardType:'delay'}),input({target:0,event:'useCard',cardType:'trick',accept:false}),input({target:1,event:'useCard'})]],
 [std,'yingzi',[input({target:0,event:'phaseDrawBegin2',num:2}),input({target:0,event:'phaseDrawBegin2',num:4,numFixed:true}),input({target:0,event:'phaseDrawBegin2',accept:false})]],
 [yj,'jingce',[input({target:0,event:'phaseUseEnd',used:4}),input({target:0,event:'phaseUseEnd',used:3}),input({target:0,event:'phaseUseEnd',used:5,accept:false})]],
 [sp,'xiaoguo',[input(),input({choices:['b','eh']}),input({choices:[null]}),input({choices:['t',null]}),input({choices:['locked']}),input({choices:['own-e']}),input({choices:['t','other-basic']}),input({target:0}),input({event:'phaseUseEnd'}),input({choices:['t',null],baseDamage:2,extraDamage:1,eventCard:'fixture-card',eventCards:['fixture-card']}),input({choices:['t',null],customSource:1}),(()=>{const x=input();x.positions[0].identity='nei';return x})(),(()=>{const x=input();x.positions[0].identityShown=true;return x})(),(()=>{const x=input();x.positions[0].shown=.92;return x})(),(()=>{const x=input({choices:['t',null]});x.positions[1].e=[];x.positions[1].h=[];return x})(),(()=>{const x=input();x.positions[0].h=[];return x})(),(()=>{const x=input();x.positions[1].alive=false;return x})()]]
];
const oldCount=sets.reduce((a,x)=>a+x[2].length,0);
sets.push(
 [sp2,'nhxianshou',[input({target:0,event:'phaseUse'}),(()=>{const x=input({target:0,event:'phaseUse'});x.positions[1].hp=2;return x})(),input({target:0,event:'phaseUse',activeUseCount:1}),input({target:0,event:'phaseDrawBegin2'}),(()=>{const x=input({target:0,event:'phaseUse'});x.positions[1].alive=false;return x})()]],
 [sixiang,'stddingyi',[(()=>{const x=input();x.positions[1].e=[];return x})(),(()=>{const x=input({costAccept:false});x.positions[1].e=[];return x})(),input(),input({event:'phaseUseEnd'}),(()=>{const x=input({target:0});x.positions[0].e=[];return x})()]],
 [offline,'pkwuku',[input({event:'useCard',cardType:'equip'}),input({event:'useCard',cardType:'trick'}),(()=>{const x=input({event:'useCard',cardType:'equip'});x.positions[0].marks.pkwuku=2;return x})(),(()=>{const x=input({event:'useCard',cardType:'equip'});x.positions[0].marks.pkwuku=3;return x})(),input({event:'phaseUse',cardType:'equip'})]]
);
const v1Count=sets.reduce((a,x)=>a+x[2].length,0);
function deathFixture(overrides={}){const x=input({event:'die',eventSource:0,chosenTarget:2,...overrides});x.positions[1].alive=false;x.positions.push({alive:true,hp:4,maxHp:4,marks:{},identity:'fan',shown:.1,identityShown:false,h:[],e:[]});return x}
function gainedFixture(overrides={}){return input({event:'changeSkillsAfter',target:0,eventAddedSkills:['pxhefei'],...overrides})}
sets.push(
 [taoyuan,'tybenxiang',[deathFixture(),deathFixture({chosenTarget:0}),deathFixture({chosenTarget:1}),deathFixture({chosenTarget:null}),deathFixture({eventSource:1}),(()=>{const x=deathFixture({chosenTarget:null});x.positions[2].alive=false;return x})()]],
 [sp,'pxhefei',[gainedFixture({selectedChoice:['b']}),gainedFixture({selectedChoice:['t','own-e']}),gainedFixture({selectedChoice:null}),gainedFixture({selectedChoice:['b','b']}),gainedFixture({selectedChoice:['locked']}),gainedFixture({selectedChoice:['other-basic']}),gainedFixture({selectedChoice:['b','t','own-e']}),gainedFixture({eventAddedSkills:['other']}),(()=>{const x=gainedFixture();x.positions[0].h=[];x.positions[0].e=[];return x})()]]
);
let cases=0;const emitted=[];
for(const [pack,id,inputs] of sets){const ir=compile(pack,id);const t=performance.now();let invalid=0,positive=0;
 for(const [i,x] of inputs.entries()){const actual=await runSource(pack,id,ir,x),result=runIR(ir,x);try{eq(result,actual)}catch(e){console.log(JSON.stringify({id,case:i,actual,result}));throw e}cases++;if(result.error)invalid++;if(result.trace.length||result.num!==x.num)positive++}
 emitted.push({id,sourceSha256:ir.sourceSha256,cases:inputs.length,positive,invalid,elapsedMs:performance.now()-t,irSha256:sha(JSON.stringify(ir))});
}
assert.throws(()=>compile(std,'qicai'));assert.throws(()=>compile(sp,'suishi'));
console.log('DIFF '+JSON.stringify({cases,legacyRegressions:v1Count,newCases:cases-v1Count,firstVersionCases:oldCount,skills:emitted,knownUnsupported:2,scope:'pinned source functions vs generated IR; independently read source trigger, mock player API, scripted local human decisions, offline identity-only, not whole engine',productionEligible:false}));
