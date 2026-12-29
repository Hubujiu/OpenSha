import assert from 'node:assert/strict';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';

// A source receipt chooses one of these complete forms. Do not extend a
// selection to another edition merely because its title or trigger matches.
function event(form,base,title){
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
  if(form==='claimAvailableThenDraw')return {...base,...printed,point:'injured',when:[],
    body:choose(['button','获得伤害牌并摸牌',1],[announce,['claim','availableCosts'],['draw','owner',1,0]])};
  if(form==='claimDamageCard')return {...base,point:'injured',when:['processingCosts'],
    body:choose(['button','获得{costs}',1],[announce,['claim','costs']])};
  if(form==='livingDeckOrder')return {...base,point:'prepare',when:[],
    body:choose(['button','观看牌堆顶',1],[announce,['arrangeTop',5,'living','survey']])};
  if(form==='redirectAfterPayment')return {...base,...printed,point:'targeted',when:[],preference:1,
    body:choose(['cardSeat','owned','afterPaymentReach',1],
      [announce,['pay','owner','single'],['resumeUse','selected']],
      {prompt:'弃牌改换目标',decline:[['resumeUse','original']]})};
  if(form==='drawThenFlip')return {...base,...printed,point:'end',when:[],witness:'jushou',
    body:choose(['button','发动',1],[announce,['draw','owner',3,0],['turnOver','owner']],{prompt:'摸三张并翻面'})};
  const perPoint=form==='takePerPoint';
  if(form==='takeAfterDamage'||perPoint){
    const selection=['zone','source','obtain',false];
    const accept=[['take','source','selected','obtain']];
    if(title)accept.unshift(announce);
    return {...base,point:'injured',when:['livingSource'],...printed,
      ...(perPoint?{repeat:'point'}:{}),body:choose(selection,accept)};
  }
}

function query(form,base,title,ids){
  const view=(filter,value,id=base.id)=>({...base,id,point:'viewAs',
    when:{zone:['hand','storage','equipment'],...filter},value,...(title?{announce:title}:{})});
  if(form==='diamondDelay')return [view({suit:['♦']},'乐不思蜀')];
  if(form==='redRescue')return [view({color:['red'],window:['rescue'],turn:['other']},'桃')];
  if(form==='emptyDefense')return [{...base,point:'prohibit',
    when:{shape:['attack','challenge'],hand:['empty']},value:'yes'}];
  if(form==='blockTheftAndDelay')return [{...base,point:'prohibit',
    when:{face:['顺手牵羊','乐不思蜀']},value:'yes'}];
  if(form==='requestDodge'||form==='requestAttack'){
    const dodge=form==='requestDodge';
    return [{...base,point:'recruit',when:{lord:['yes'],need:dodge?['evade']:['slash','playSlash']},
      value:dodge?'魏':'蜀'}];
  }
  if(form==='redAttack')return [view({color:['red']},'杀')];
  if(form==='blackDiscardTrick')return [view({color:['black']},'过河拆桥')];
  // Keep both conversions in the same slot. The first matches the printed
  // dodge face, the second the whole attack family including elemental cards.
  if(form==='swapAttackEvade')return [view({face:['闪']},'杀'),view({shape:['attack']},'闪',ids[1])];
  if(form==='trickRange')return [{...base,point:'unlimitedRange',when:{shape:['trick']},value:'yes'}];
  if(form==='doubleResponse')return [{...base,point:'responseCount',when:{request:['evade','duel']},value:'2'}];
  if(form==='alliedPeach')return [{...base,point:'recoveryBonus',
    when:{lord:['yes'],other:['yes'],faction:['吴']},value:'1'}];
  if(form==='noAttackSkip')return [{...base,point:'skipPhase',
    when:{phase:['discard'],attacked:['no']},value:'yes'}];
  if(form==='replaceWithHand'||form==='replaceWithOwned'){
    const zone=form==='replaceWithHand'?['hand']:['hand','equipment'];
    return [{...base,point:'retrial',when:{zone},value:'discard',...(title?{announce:title}:{})}];
  }
}

export function responseForm(form,ids,versionKey,key,title){
  const base={id:ids?.[0],versionKey,key};
  const data=event(form,base,title);
  if(data){
    const compiled=compileEvents([data]);
    return {key,program:{kind:'event',data},compiled};
  }
  const clauses=query(form,base,title,ids);
  if(!clauses)return;
  const compiled=compileQueries(clauses);
  assert.deepEqual(compiled.map(p=>p.id),ids,'Unreviewed query count or order');
  const programs=clauses.map(data=>({kind:'query',data}));
  return {key,program:programs.length===1?programs[0]:programs,compiled};
}
