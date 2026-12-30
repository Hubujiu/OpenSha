// Minimal projections of real host functions. These are neither whole games
// nor a route for submitting synthetic state to the game or admission system.
import '../../../engine/game.ts';
import assert from 'node:assert/strict';
import {compileProgram,programSize} from '../../../engine/skill-dsl/compiler.ts';
import {compileQueries,matchesQuery} from '../../../engine/skill-dsl/queries.ts';
import {prepareStatus} from '../../../engine/atomic/status.ts';
import {deliverOwned} from '../../../engine/atomic/materials.ts';
import {scheduled} from '../../../engine/schedule.ts';
import {shuffle,randomIndex} from '../../../engine/zones.ts';
import {closeSlots} from '../../../engine/abilities/slots.ts';
import {canSwap} from '../../../engine/skill-dsl/field-book.ts';
import {atomicCapabilities} from '../../../engine/atomic/registry.ts';
import {trialVitals} from '../../../engine/health.ts';
import {surface} from './surface.mjs';
import {publicSkills} from '../../../engine/abilities/loadout.ts';
import {spendOnce,spent} from '../../../engine/abilities/filters.ts';
import {privateAttachment} from '../../../engine/atomic/attachments.ts';
import {knowsTeam} from '../../../engine/contest/public.ts';

export function probes(scan=surface()){
 const rows=[];
 function observe(id,what,actual,expected){
   assert.deepEqual(actual,expected,id+' '+what);
   rows.push({id,what,actual,expected});
 }
 const draw={act:{effect:{draw:{who:'owner',n:1}}}};
 function reject(id,name,fn){
   let reason;
   try{fn()}catch(e){
     if(!e.message.startsWith('Invalid skill DSL:'))throw e;
     reason=e.message;
   }
   assert(reason,'Re-evaluate '+id+' '+name);
   rows.push({id,what:name,actual:reason,expected:'DSL rejection'});
 }
 const scale=from=>compileProgram({scale:{from,cap:3,offset:1,op:'draw',who:'owner'}});
 observe('D1','手牌数加一并封顶三可编译',programSize(scale({hand:{who:'owner'}}))>0,true);
 reject('E1','同一 scale 不能取动态分组数',()=>scale({distinct:{field:'name'}}));
 observe('D4','固定重复两次可展开',programSize(compileProgram({repeat:{count:2,body:draw}})),3);
 reject('E2','repeat 不接受动态终止条件',()=>compileProgram({repeat:{count:'until',body:draw}}));
 reject('E2','固定展开上限 16',()=>compileProgram({repeat:{count:17,body:draw}}));
 observe('D5','可选分支编译为一次请求',Object.hasOwn(compileProgram({ask:{yes:draw,no:'skip'}}),'ask'),true);
 const query={id:100001,key:'probe',versionKey:'probe',point:'unlimitedRange',when:{shape:['attack']},value:'yes'};
 const [q]=compileQueries([query]);
 observe('D8','攻击与普通锦囊按形状区分',[matchesQuery(q,{shape:'attack'}),matchesQuery(q,{shape:'trick'})],[true,false]);
 reject('R9','查询接口拒绝写势力',()=>compileQueries([{...query,point:'setFaction'}]));
 const status={players:[{seat:0,life:'alive',shield:2,faceDown:false,linked:true}]};
 observe('A06','护甲扣一与授一分别计算',['absorb','shield'].map(k=>prepareStatus(status,0,[k,1]).shield),[1,3]);
 observe('A25','同时复原两个状态',prepareStatus(status,0,['restoreStatus']).linked,false);
 observe('R7','翻面不改变将位公开状态',Object.hasOwn(prepareStatus(status,0,['turnOver']),'concealed'),false);
 const player=(seat,hand)=>({seat,life:'alive',hand,equipment:{},storage:[],delays:[]});
 const g={players:[player(0,[0]),player(1,[1,2])],scenario:{cards:[{},{},{}]},rules:{rules:[]},transfers:[],resolving:[]};
 deliverOwned(g,0,1,'swapHands');
 observe('A26','不等长整手交换并登记三个转移',[...g.players.map(p=>p.hand),g.transfers.length],[[1,2],[0],3]);
 observe('A26','附属区等量交换',canSwap([0,1],[2],[2],[0]),true);
 closeSlots(g,g.players[0],['weapon']);
 observe('A11','废除空武器栏',g.players[0].disabled,['weapon']);
 observe('A01','隐藏队友仅对本人可见',[0,1].map(i=>knowsTeam({contest:{visible:[false,false]},result:null},i,1)),[false,true]);
 const replay=()=>{const state={rng:77},ids=[0,1,2,3];shuffle(state,ids);return [ids,randomIndex(state,4),state.rng]};
 const [order,index,seed]=replay();
 observe('A15','牌序可回放且实体守恒',[[...order].sort(),seed],[[0,1,2,3],replay()[2]]);
 observe('A23','非牌索引同种子可重演',[order,index,seed],replay());
 const start={turn:1,owner:0,anchor:0,phase:2,round:1,extra:false,first:0,extras:[],people:[{life:0},{life:0},{life:0}]};
 const phase=(...values)=>scheduled(start,{...start,phase:values.at(-1),ticks:values.map(value=>({kind:2,value}))});
 observe('R6','正常阶段推进与重复插入出牌阶段',[phase(3,4),phase(3,3,4)],[true,false]);
 const next=owner=>scheduled({...start,phase:5},{...start,phase:-1,turn:2,owner,anchor:owner,ticks:[{kind:0,value:owner}]});
 observe('R10','存活座次固定时不能改用第二个后继',[next(1),next(2)],[true,false]);
 const byWrite=w=>atomicCapabilities.filter(a=>a.writes.includes(w));
 observe('R1','通用规则标记两条写入路径',byWrite('ruleMarks').map(a=>a.id).sort(),['mark.persist','mark.write']);
 observe('R2','同一持有者两张附件不能按牌独立切换公开性',privateAttachment({fields:[0,1]}),false);
 const owner={seat:1,hp:3,general:{skills:['x','y']},partner:{skills:['y']}};
 observe('R3','屏蔽已有绑定只移除被屏蔽项',publicSkills({...owner,withheld:'x'}),['y']);
 spendOnce(owner,'probe');
 assert.throws(()=>spendOnce(owner,'probe'),/Skill exhausted/);
 observe('R4','再次消费被拒，换技能列表不重开已消费资格',spent({...owner,general:{skills:[]}},'probe'),true);
 observe('R5','注册表中写 source 的路径仍须保留原来源',byWrite('source').map(a=>[a.id,a.boundary.includes('preserving the amount and original source')]),[['damage.redirectHit',true]]);
 observe('R7','同席隐藏现有实现遮蔽全部技能',publicSkills({...owner,concealed:true}),[]);
 observe('R8','直接写入副将的宿主函数只有开局选将',scan.sites.filter(s=>s.key==='partner').map(s=>s.owner),['chooseContest']);
 const changes=[];
 for(let kind=0;kind<=5;kind++)for(let amount=0;amount<=13;amount++){
   let v;
   try{v=trialVitals({hp:3,cap:4,life:0},{kind,amount},true)}catch(e){
     if(!/Illegal health transition|Unauthorized growth/.test(e.message))throw e;
     continue;
   }
   if(v.hp===1&&v.cap===4&&v.life===0)changes.push([kind,amount]);
 }
 observe('R11','原上限不变，3 到 1 的单步只有伤害或流失',changes,[[0,2],[1,2]]);
 observe('R12','未登记可读逻辑截止时刻',atomicCapabilities.filter(a=>a.reads.some(f=>/deadline|elapsed|clock/i.test(f))).map(a=>a.id),[]);
 return rows;
}
if(import.meta.main)console.log(probes().length);
