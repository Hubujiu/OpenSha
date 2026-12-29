import assert from 'node:assert/strict';
import {compileHistory} from '../../engine/skill-dsl/history.ts';
import {compileTransfers} from '../../engine/skill-dsl/transfers.ts';
import {compileGifts} from '../../engine/skill-dsl/gifts.ts';
import {compileSkillLibrary} from '../../engine/skill-dsl/library.ts';

// These forms have only been reviewed for already installed profiles. Each
// program is generated from a pinned source, then independently compiled
// and compared with all installed clauses of that exact skill.
function history(form,ids,versionKey,key,title,source){
  const base={id:ids.at(-1),versionKey,key,title,scope:'play'};
  if(form==='drawAtUseThreshold'){
    const data={...base,listen:'published',shape:'any',responses:['counter','evade'],branch:'draw',
      body:[['atClose','hp',['draw',2]]]};
    return {key,program:{kind:'history',data},compiled:compileHistory([data])};
  }
  if(form==='orderedAttackUses'){
    // Range is queried on each effective face. The allowance and the
    // committed-use record are shared across all three faces and targets.
    const bindTo={skill:{name:key}},order={layer:0,priority:0,later:false},self={isActor:{who:'owner'}};
    const rule={bindTo,order,body:'skip'};
    const rules=['杀','火杀','雷杀'].map((name,i)=>({...rule,id:ids[i],point:'@targetInRange',
      requireAll:[self,{isCard:{name}}],replace:{fix:{n:1}}}));
    rules.push({...rule,id:ids[3],point:'@cardUsable',requireAll:[self],replace:{add:{n:1}}});
    const library={versionKey,runtimeName:versionKey,skills:[{key,title,
      source:{url:source.revisionUrl,revision:source.revisionId},rules}]};
    const data={...base,listen:'commit',shape:'slash',responses:[],branch:'base',
      body:[['onCount',1,['denyResponse']],['onCount',2,['addUseDamage',1]]]};
    const compiled=compileSkillLibrary(JSON.stringify({version:2,heroes:[library]}));
    return {key,program:[{kind:'library',data:library},{kind:'history',data}],
      compiled:[...compiled.pack.rules,...compileHistory([data])]};
  }
}

function gift(form,input){
  const base={...input,cue:'base'};
  const active={...base,trigger:'activate',limit:['phase'],target:'other',delivery:'each'};
  if(form==='giveThirteen')return {...active,payment:['rankSum','owned',13],reward:['heal','recipient',1]};
  if(form==='initialHandBonus')return {...base,trigger:'deal',body:[['draw','maxHp'],['handLimit','maxHp']]};
  if(form==='trackGiftedAttack')return {...active,limit:['recipient',base.title+'/'],
    payment:['single','hand','attack'],reward:['trackUse','printed','throughRecipientEnd',['draw','owner',1]]};
  if(form==='obtainAndReturn'||form==='revealForGift'){
    const obtain=form==='obtainAndReturn';
    return {...base,trigger:'phase',phase:obtain?'play':'discard',minimum:obtain?0:2,select:'otherOwned',
      before:obtain?['obtain','hiddenHandOrEquipment']:['reveal','hand'],
      transfer:obtain?['giveExact','owner','target','hpOrAvailable','owned']:
        ['giveExact','target','owner',1,'owned']};
  }
  if(form==='giveAbsentNames')return {...active,cue:'view',payment:['absentNames','hand','attackFamily'],
    target:'inspectOther',delivery:'batch',reward:['refill','distinctNames','optional']};
  if(form==='returnDiscarded')return {...base,cue:'return',trigger:'close',watch:['discard','turnSeat','thisTurn'],
    payment:['select','stillDiscarded',1],reward:['return','turnSeat',['mayUse','samePhysical','ignoreAttackCount']]};
}

function transfer(form,base){
  const attack={...base,on:'attack',decline:'放弃'};
  if(form==='nearbyTargetGift')return {...attack,trigger:'targeted',limit:1,prompt:'',branches:[
    {when:'always',recipient:'target',label:'发动'+base.title,priority:2,
      body:[['announce','assist'],['draw',1],['giveOther','owned','交牌'],
        ['revealCard','gift'],['useEquipment','gift','使用装备',2]]},
  ]};
}

const families=[['gift',gift,compileGifts],['transfer',transfer,compileTransfers]];

export function installedForm(form,ids,versionKey,key,title,source){
  if(!ids)return;
  const base={id:ids[0],versionKey,key,title};
  let result=history(form,ids,versionKey,key,title,source);
  for(const [kind,build,compile] of families){
    const data=build(form,base);
    if(!data)continue;
    assert(!result,'Ambiguous installed form');
    result={key,program:{kind,data},compiled:compile([data])};
  }
  if(!result)return;
  assert.deepEqual(result.compiled.map(p=>p.id),ids,'Wrong installed review program order');
  return result;
}
