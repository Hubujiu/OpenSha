import assert from 'node:assert/strict';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';

// A source receipt chooses one of these complete forms. Do not extend a
// selection to another edition merely because its title or trigger matches.
function event(form,base,title,expression){
  const printed=title?{title}:{};
  const announce=title?['announce','base']:['announce'];
  const choose=(selection,accept,{prompt='',fallback='放弃',decline=[]}={})=>
    [['choose','owner',prompt,selection,fallback,accept,decline]];
  const normal={fallback:'正常摸牌',decline:[['draw','owner','normal',0]]};
  if(form==='claimOwnJudgement'){
    const accept=[['claim','judgement']];
    if(title)accept.unshift(announce);
    return {...base,...printed,point:'judged',when:title?['unclaimed']:[],
      body:choose(['button','获得判定牌',2],accept,{prompt:title?'{card}':'{pip}'})};
  }
  if(form==='distributeDeckPair')return {...base,point:'injured',when:[],repeat:'point',
    body:choose(['button','分配两张牌',1],[announce,['distribute',2,'all',2,'freeOrder']])};
  if(form==='requiredDamageSample')return {...base,...printed,point:'recorded',when:[],
    body:[['recordChoice','actualDamage','nonParticipants','obtainable','选择其他角色',null,[
      ['sampleOwned','recipient'],['moveCard','recipient','owner'],['revealCard','owner'],
      ['announce','take'],['useEquipment','owner']]]]};
  if(form==='drawAndShare')return {...base,...printed,point:'injured',when:[],repeat:'point',
    body:choose(['button','发动',2],[['announce','draw'],['draw','owner',2,0],
      ['giveUpTo','hand',2,'others','gift','可再分配 {n} 张','保留']],{prompt:'摸两张'})};
  if(form==='repeatBlackJudgement')return {...base,point:'prepare',when:[],
    body:choose(['button','判定',1],[announce,['judge',['♠','♣'],[['claim','judgement'],['again']],[]]])};
  if(form==='shieldAfterDiscard')return {...base,...printed,point:'recorded',when:[],
    body:[['recordChoice','discardLoss','others','any','选择获得护甲角色','放弃',[
      ['shield','recipient',1],['announce','shield']]]]};
  if(form==='matchAtBothCloses')return {...base,...printed,point:'recorded',when:[],
    body:[['recordChoice','closing','others','any','选择其他角色','放弃',[
      ['schedule','ownClose','nextRecipientClose',['matchHand','owner','recipient',5,'弃置手牌']],announce]]]};
  if(form==='drawFromHands')return {...base,point:'replaceDraw',when:[],
    body:choose(['seats','otherHands',1,2,-1,1],[announce,['take','seats','randomHand','obtain']],normal)};
  if(form==='tradeDrawForDamage')return {...base,point:'replaceDraw',when:[],
    body:choose(['button','发动{skill}',-1],[announce,['turnBonus',['slash','duel'],1],
      ['draw','owner','normal',-1]],normal)};
  if(form==='refillByCap'||form==='recipientBonus'){
    const refill=form==='refillByCap';
    const draws=refill?[['drawTo','recipient','maxHp',5]]:[['draw','recipient',2,0],
      ['ifHandBelow','recipient','maxHp',[['announce','bonus'],['draw','owner',1,0]]]];
    const prompt=refill?'令一名角色补足手牌':'令一名角色摸两张';
    return {...base,...printed,point:'injured',when:[],repeat:'point',
      body:choose(['living','all',2,0],[['announce','draw'],...draws],{prompt})};
  }
  if(form==='livingDeckOrder')return {...base,point:'prepare',when:[],
    body:choose(['button','观看牌堆顶',1],[announce,['arrangeTop',5,'living','survey']])};
  if(form==='redirectAfterPayment')return {...base,...printed,point:'targeted',when:[],preference:1,
    body:choose(['cardSeat','owned','afterPaymentReach',1],
      [announce,['pay','owner','single'],['resumeUse','selected']],
      {prompt:'弃牌改换目标',decline:[['resumeUse','original']]})};
  if(form==='drawThenFlip')return {...base,...printed,point:'end',when:[],witness:'jushou',
    body:choose(['button','发动',1],[announce,['draw','owner',3,0],['turnOver','owner']],{prompt:'摸三张并翻面'})};
  if(expression?.family!=='gain')return;
  const {from,after,draw}=expression;
  if(from==='costs'){
    assert.equal(after,'event','Damage-card receipts belong to one injury event');
    if(draw)return {...base,...printed,point:'injured',when:[],
      body:choose(['button','获得伤害牌并摸牌',1],[announce,['claim','availableCosts'],['draw','owner',draw,0]])};
    return {...base,...printed,point:'injured',when:['processingCosts'],
      body:choose(['button','获得{costs}',1],[announce,['claim','costs']])};
  }
  assert(from==='source'&&!draw,'Unreviewed source-card combination');
  const accept=[['take','source','selected','obtain']];
  if(title)accept.unshift(announce);
  return {...base,point:'injured',when:['livingSource'],...printed,
    ...(after==='point'?{repeat:'point'}:{}),body:choose(['zone','source','obtain',false],accept)};
}

function query(form,base,title,ids,expression){
  const view=(filter,value,id=base.id)=>({...base,id,point:'viewAs',
    when:{zone:['hand','storage','equipment'],...filter},value,...(title?{announce:title}:{})});
  if(expression?.family==='convert'){
    const {from,property,filter,window,face,respond}=expression;
    assert.equal(from,'owned','Resolve stored-card eligibility before compiling hand-only conversions');
    const when={[property]:[filter]};
    if(window==='otherTurn'){
      assert(face==='桃'&&!respond,'Unsupported conversion outside the owner turn');
      when.window=['rescue'];
      when.turn=['other'];
    }else if(window==='play'){
      assert(['过河拆桥','乐不思蜀','火攻'].includes(face)&&!respond,'Unsupported active face');
    }else assert(window==='any'&&(respond&&['杀','闪'].includes(face)||!respond&&face==='无懈可击'),
      'Unreviewed conversion window');
    return [view(when,face)];
  }
  if(expression?.family==='swap'){
    // Face identity matches a printed dodge, shape covers the entire
    // elemental attack family. Preserve the observed menu order.
    const {first,second}=expression;
    assert(first==='杀'&&second==='闪','Unsupported face family');
    return [view({face:[second]},first),view({shape:['attack']},second,ids[1])];
  }
  if(expression?.family==='retrial'){
    const {from,color,change}=expression;
    const zone=from==='hand'?['hand']:['hand','equipment'];
    return [{...base,point:'retrial',when:{zone,...color?{color:[color]}:{}},
      value:change==='exchange'?'obtain':'discard',...(title?{announce:title}:{})}];
  }
  if(expression?.family==='recruit'){
    const {face,faction}=expression;
    return [{...base,point:'recruit',when:{lord:['yes'],need:face==='闪'?['evade']:['slash','playSlash']},
      value:faction}];
  }
  if(form==='emptyDefense')return [{...base,point:'prohibit',
    when:{shape:['attack','challenge'],hand:['empty']},value:'yes'}];
  if(form==='blockTheftAndDelay')return [{...base,point:'prohibit',
    when:{face:['顺手牵羊','乐不思蜀']},value:'yes'}];
  if(form==='trickRange')return [{...base,point:'unlimitedRange',when:{shape:['trick']},value:'yes'}];
  if(form==='doubleResponse')return [{...base,point:'responseCount',when:{request:['evade','duel']},value:'2'}];
  if(form==='alliedPeach')return [{...base,point:'recoveryBonus',
    when:{lord:['yes'],other:['yes'],faction:['吴']},value:'1'}];
  if(form==='noAttackSkip')return [{...base,point:'skipPhase',
    when:{phase:['discard'],attacked:['no']},value:'yes'}];
}

export function responseForm(form,ids,versionKey,key,title,expression){
  const base={id:ids?.[0],versionKey,key};
  const data=event(form,base,title,expression);
  if(data){
    const compiled=compileEvents([data]);
    return {key,program:{kind:'event',data},compiled};
  }
  const clauses=query(form,base,title,ids,expression);
  if(!clauses)return;
  const compiled=compileQueries(clauses);
  assert.deepEqual(compiled.map(p=>p.id),ids,'Unreviewed query count or order');
  const programs=clauses.map(data=>({kind:'query',data}));
  return {key,program:programs.length===1?programs[0]:programs,compiled};
}
